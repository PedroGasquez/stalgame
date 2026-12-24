import { describe, expect, it } from 'vitest';
import { hitEnemy } from '../src/sim/combat';
import { dropItem, spawnDrops, updateDrops } from '../src/sim/drops';
import { spawnEnemy } from '../src/sim/enemies';
import type { Drop, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld as newMatch, step } from '../src/sim/world';

/** A match on an empty field: the tests put their own creatures. */
function createWorld(seed: number): World {
  const w = newMatch(seed);
  w.enemies.length = 0;
  return w;
}

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

/** Runs only the drops. */
function run(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) updateDrops(w, DT);
}

const pickups = (events: GameEvent[]) => events.filter((e) => e.type === 'pickup');
const xpOnGround = (w: World) =>
  w.drops.reduce((sum, d) => sum + (d.kind === 'xp' ? d.value : 0), 0);
const xpReceived = (events: GameEvent[]) =>
  pickups(events).reduce((sum, e) => sum + (e.kind === 'xp' ? e.value : 0), 0);

/** Kills one creature at (x, z) and returns what it dropped. */
function deathAt(w: World, x: number, z = 0): Drop[] {
  w.drops.length = 0;
  spawnDrops(w, spawnEnemy(w, 'bulim', { x, z }));
  w.enemies.length = 0;
  return w.drops;
}

/** Makes the next rolls of the match the given ones. */
function fixRolls(w: World, ...rolls: number[]): void {
  w.rng = () => rolls.shift() ?? 0.99;
}

describe('itens soltos', () => {
  it('XP só conta ao coletar', () => {
    const w = createWorld(1);
    hitEnemy(w, spawnEnemy(w, 'relojim', { x: 10, z: 0 }), 100, 'forca');
    expect(w.player).toMatchObject({ baseXp: 0, classXp: 0 });
    expect(w.drops.filter((d) => d.kind === 'xp')).toMatchObject([{ value: 8 }]);
    w.player.pos = { ...w.drops[0].pos };
    updateDrops(w, DT);
    expect(w.player).toMatchObject({ baseXp: 8, classXp: 8 });
    expect(w.drops).toEqual([]);
    expect(pickups(w.events)).toContainEqual({ type: 'pickup', kind: 'xp', value: 8 });
  });

  it('cada morte solta XP, mais sucata e poção em sorteios independentes', () => {
    const w = createWorld(1);
    fixRolls(w, 0, 0.99, 0.99);
    expect(deathAt(w, 10).map((d) => d.kind)).toEqual(['xp']);
    fixRolls(w, 0, 0.149, 0.99, 0.0149);
    expect(deathAt(w, 10).map((d) => [d.kind, d.value])).toEqual([
      ['xp', 3],
      ['sucata', 3],
      ['pocao', 0.25],
    ]);
    fixRolls(w, 0, 0.15, 0.015);
    expect(deathAt(w, 10).map((d) => d.kind)).toEqual(['xp']);
  });

  it('sucata perto de 15%, de 1 a 3 por igual, e poção perto de 1,5%', () => {
    const w = createWorld(1);
    const sucata: number[] = [];
    let pocoes = 0;
    for (let i = 0; i < 5000; i++) {
      for (const d of deathAt(w, 10)) {
        if (d.kind === 'sucata') sucata.push(d.value);
        if (d.kind === 'pocao') pocoes++;
      }
    }
    expect(sucata.length / 5000).toBeGreaterThanOrEqual(0.13);
    expect(sucata.length / 5000).toBeLessThanOrEqual(0.17);
    for (const value of [1, 2, 3]) {
      const share = sucata.filter((v) => v === value).length / sucata.length;
      expect(share).toBeGreaterThan(0.28);
      expect(share).toBeLessThan(0.39);
    }
    expect(sucata.every((v) => [1, 2, 3].includes(v))).toBe(true);
    expect(pocoes / 5000).toBeGreaterThan(0.01);
    expect(pocoes / 5000).toBeLessThan(0.02);
  });

  it('espalha os itens sem sobrepor, dentro da arena', () => {
    const w = createWorld(1);
    for (let i = 0; i < 200; i++) {
      const angle = w.rng() * Math.PI * 2;
      const rolls = [i / 200, 0, 0.5, 0]; // direction, then both extra items
      const seeded = w.rng;
      w.rng = () => rolls.shift() ?? 0.99;
      const items = deathAt(w, 60 * Math.cos(angle), 60 * Math.sin(angle));
      w.rng = seeded;
      expect(items).toHaveLength(3);
      for (const a of items) {
        expect(Math.hypot(a.pos.x, a.pos.z)).toBeLessThanOrEqual(60 + 1e-9);
        for (const b of items) {
          if (a !== b) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(0.5);
        }
      }
    }
  });
});

describe('ímã e coleta', () => {
  it('item no raio do ímã chega ao herói em até 1 s; fora do raio, não se move', () => {
    const w = createWorld(1);
    dropItem(w, 'xp', 4, { x: 3, z: 0 });
    dropItem(w, 'xp', 3, { x: 0, z: 3.1 });
    run(w, 1);
    expect(w.player.baseXp).toBe(4);
    expect(w.drops).toMatchObject([{ value: 3, pos: { x: 0, z: 3.1 } }]);
  });

  it('item preso no ímã segue o herói que se afasta, até ser coletado', () => {
    const w = createWorld(1);
    dropItem(w, 'xp', 4, { x: -2, z: 0 });
    for (let i = 0; i < 120; i++) step(w, { ...still, move: { x: 1, z: 0 } }, DT);
    expect(w.player.pos.x).toBeGreaterThan(10);
    expect(w.player.baseXp).toBe(4);
    expect(w.drops).toEqual([]);
  });

  it('voa a 12 un/s e é coletado a 0,6 un', () => {
    const w = createWorld(1);
    dropItem(w, 'xp', 4, { x: 2, z: 0 });
    updateDrops(w, 0.1);
    expect(w.drops[0].pos.x).toBeCloseTo(0.8);
    updateDrops(w, 0.02);
    expect(w.drops).toEqual([]);
  });

  it('não passa do herói num passo grande', () => {
    const w = createWorld(1);
    dropItem(w, 'xp', 4, { x: 2, z: 0 });
    updateDrops(w, 5);
    expect(w.drops).toEqual([]);
    expect(w.player.baseXp).toBe(4);
  });

  it('sucata soma no herói e emite o evento', () => {
    const w = createWorld(1);
    dropItem(w, 'sucata', 3, { x: 0, z: 0 });
    updateDrops(w, DT);
    expect(w.player.sucata).toBe(3);
    expect(w.events).toEqual([{ type: 'pickup', kind: 'sucata', value: 3 }]);
  });

  it('poção não passa do HP máximo, e é coletada mesmo com HP cheio', () => {
    const w = createWorld(1);
    const drink = () => {
      dropItem(w, 'pocao', 0.25, { x: 0, z: 0 });
      updateDrops(w, DT);
    };
    w.player.hp = 10;
    drink();
    expect(w.player.hp).toBeCloseTo(10 + 110 * 0.25);
    w.player.hp = 100;
    drink();
    expect(w.player.hp).toBe(110);
    drink();
    expect(w.player.hp).toBe(110);
    expect(w.drops).toEqual([]);
    expect(pickups(w.events)).toHaveLength(3);
  });

  it('poção não revive herói sem HP', () => {
    const w = createWorld(1);
    w.player.hp = 0;
    dropItem(w, 'pocao', 0.25, { x: 0, z: 0 });
    updateDrops(w, DT);
    expect(w.player.hp).toBe(0);
  });

  it('herói que morre no passo não coleta a poção', () => {
    const w = createWorld(1);
    w.player.hp = 1;
    spawnEnemy(w, 'bulim', { x: 0.5, z: 0 });
    dropItem(w, 'pocao', 0.25, { x: 0, z: 0 });
    step(w, still, DT);
    expect(w.status).toBe('lost');
    expect(w.player.hp).toBe(0);
  });

  it('subir de nível no meio da coleta não perde nem repete itens', () => {
    const w = createWorld(1);
    w.player.baseXp = 24;
    for (let i = 0; i < 3; i++) dropItem(w, 'xp', 4, { x: 0, z: 0 });
    dropItem(w, 'sucata', 2, { x: 0, z: 0 });
    step(w, still, DT);
    expect(w.status).toBe('choosing');
    expect(w.player).toMatchObject({ baseLevel: 2, baseXp: 11, sucata: 2 });
    expect(pickups(w.events)).toHaveLength(4);
    expect(w.drops).toEqual([]);
  });

  it('partida encerrada continua encerrada ao coletar', () => {
    for (const status of ['won', 'lost'] as const) {
      const w = createWorld(1);
      w.status = status;
      dropItem(w, 'xp', 200, { x: 0, z: 0 });
      updateDrops(w, DT);
      expect(w.status).toBe(status);
      expect(w.pending).toEqual([]);
    }
  });
});

describe('limite no chão', () => {
  it('o item mais antigo é coletado na hora, com efeito e evento', () => {
    const w = createWorld(1);
    dropItem(w, 'sucata', 3, { x: 30, z: 0 });
    for (let i = 0; i < 249; i++) dropItem(w, 'xp', 4, { x: 30, z: 0 });
    expect(w.drops).toHaveLength(250);
    expect(w.events).toEqual([]);
    dropItem(w, 'xp', 4, { x: 30, z: 0 });
    expect(w.drops).toHaveLength(250);
    expect(w.drops.every((d) => d.kind === 'xp')).toBe(true);
    expect(w.player.sucata).toBe(3);
    expect(w.events).toEqual([{ type: 'pickup', kind: 'sucata', value: 3 }]);
  });

  it('uma poção não é gasta: sai o item mais antigo que não é poção', () => {
    const w = createWorld(1);
    dropItem(w, 'pocao', 0.25, { x: 30, z: 0 });
    dropItem(w, 'sucata', 3, { x: 30, z: 0 });
    for (let i = 0; i < 248; i++) dropItem(w, 'xp', 4, { x: 30, z: 0 });
    dropItem(w, 'xp', 4, { x: 30, z: 0 });
    expect(w.drops).toHaveLength(250);
    expect(w.drops[0].kind).toBe('pocao');
    expect(w.events).toEqual([{ type: 'pickup', kind: 'sucata', value: 3 }]);
  });

  it('se só houver poções, sai a mais antiga', () => {
    const w = createWorld(1);
    for (let i = 0; i < 250; i++) dropItem(w, 'pocao', 0.25, { x: 30, z: 0 });
    const [oldest, second] = w.drops.map((d) => d.id);
    dropItem(w, 'xp', 4, { x: 30, z: 0 });
    expect(w.drops).toHaveLength(250);
    expect(w.drops[0].id).toBe(second);
    expect(w.drops.some((d) => d.id === oldest)).toBe(false);
    expect(w.events).toEqual([{ type: 'pickup', kind: 'pocao', value: 0.25 }]);
  });

  it('limite de 250 preserva o valor em 400 mortes', () => {
    const w = createWorld(1);
    for (let i = 0; i < 400; i++) {
      spawnDrops(w, spawnEnemy(w, 'bulim', { x: 30, z: 0 }));
      expect(w.drops.length).toBeLessThanOrEqual(250);
    }
    expect(xpReceived(w.events)).toBeGreaterThan(0);
    expect(xpOnGround(w) + xpReceived(w.events)).toBe(400 * 3);
  });
});

describe('desempenho', () => {
  it('300 criaturas e 250 itens ficam abaixo de 4 ms por passo', () => {
    const w = createWorld(1);
    w.player.hp = Infinity;
    w.player.skills = { fagulhas: 5, vagalumes: 5, chuvaDeBrasas: 5, circuloDeVelas: 5 };
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 2 + (i % 10);
      const kind = (['bulim', 'novelo', 'relojim'] as const)[i % 3];
      const e = spawnEnemy(w, kind, { x: r * Math.cos(angle), z: r * Math.sin(angle) });
      e.hp = e.maxHp = 1e9;
    }
    for (let i = 0; i < 250; i++) {
      const angle = (i / 250) * Math.PI * 2;
      dropItem(w, 'xp', 4, { x: 30 * Math.cos(angle), z: 30 * Math.sin(angle) });
    }
    const both: Intent = { ...still, cast: [true, true] };
    for (let i = 0; i < 60; i++) step(w, still, DT); // warm up
    const start = performance.now();
    for (let i = 0; i < 300; i++) step(w, both, DT);
    const average = (performance.now() - start) / 300;
    expect(w.enemies).toHaveLength(300);
    expect(w.drops).toHaveLength(250);
    expect(average, `média de ${average.toFixed(2)} ms por passo`).toBeLessThan(4);
  });
});
