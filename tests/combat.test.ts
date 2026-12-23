import { describe, expect, it } from 'vitest';
import { damageRoll, hitEnemy, nearestEnemy } from '../src/sim/combat';
import { enemyHp, spawnEnemy, spawnRate } from '../src/sim/enemies';
import { Grid } from '../src/sim/grid';
import { choose } from '../src/sim/progression';
import { createRng } from '../src/sim/rng';
import type { EnemyKind, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still = { move: { x: 0, z: 0 }, cast: [false, false] } as Intent;
const DT = 1 / 60;

function run(w: World, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(w, still, DT);
    each?.();
  }
}

/** A creature that will not die during the test. */
function sturdy(w: World, kind: EnemyKind, x: number, z = 0) {
  const e = spawnEnemy(w, kind, { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

describe('dano', () => {
  it('dano cresce de dezenas a milhares', () => {
    const w = createWorld(1);
    for (const spread of [0, 0.5, 0.999999]) {
      const rolls = [spread, 0.99]; // spread, then no crit
      w.rng = () => rolls.shift()!;
      const { amount, crit } = damageRoll(w, 1, 'forca');
      expect(crit).toBe(false);
      expect(amount).toBeGreaterThanOrEqual(11);
      expect(amount).toBeLessThanOrEqual(13);
    }
    w.rng = createRng(1);
    w.player.baseLevel = 30;
    w.player.stats.mente = 20;
    expect(damageRoll(w, 4, 'mente').amount).toBeGreaterThan(2000);
  });

  it('crítico dobra o dano, com 5% + 1% por Sorte', () => {
    const w = createWorld(1);
    w.player.stats.sorte = 5;
    const roll = (chance: number) => {
      const rolls = [0.5, chance];
      w.rng = () => rolls.shift()!;
      return damageRoll(w, 1, 'forca');
    };
    expect(roll(0.099)).toEqual({ amount: 24, crit: true });
    expect(roll(0.101)).toEqual({ amount: 12, crit: false });
  });

  it('hitEnemy emite o dano, soma o total do combo e guarda o maior golpe', () => {
    const w = createWorld(1);
    const e = sturdy(w, 'bulim', 3);
    const amount = hitEnemy(w, e, 1, 'forca', 100);
    expect(amount).toBeGreaterThan(0);
    expect(e.hp).toBe(1e9 - amount);
    expect(w.events).toMatchObject([{ type: 'damage', enemyId: e.id, amount, total: 100 + amount }]);
    expect(w.stats.maxHit).toBe(amount);
    hitEnemy(w, e, 0.1, 'forca');
    expect(w.events[1]).not.toHaveProperty('total');
    expect(w.stats.maxHit).toBe(amount);
  });

  it('morte emite kill uma vez e remove a criatura', () => {
    const w = createWorld(1);
    const e = spawnEnemy(w, 'novelo', { x: 3, z: 0 });
    hitEnemy(w, e, 5, 'forca');
    expect(hitEnemy(w, e, 5, 'forca')).toBe(0);
    expect(w.events.filter((ev) => ev.type === 'damage')).toHaveLength(1);
    expect(w.events.filter((ev) => ev.type === 'kill')).toHaveLength(1);
    expect(w.stats.kills).toBe(1);
    step(w, still, DT);
    expect(w.enemies).not.toContain(e);
  });
});

describe('ataque básico', () => {
  it('nearestEnemy ignora mortos e quem está fora do alcance', () => {
    const w = createWorld(1);
    const dead = sturdy(w, 'bulim', 1);
    dead.hp = 0;
    const near = sturdy(w, 'bulim', 4);
    sturdy(w, 'bulim', 6);
    expect(nearestEnemy(w, w.player.pos, 7)).toBe(near);
    expect(nearestEnemy(w, w.player.pos, 3)).toBeNull();
  });

  it('ataca o mais próximo no ritmo da Agilidade, com o atributo da classe', () => {
    const count = (agilidade: number) => {
      const w = createWorld(1);
      w.player.hp = Infinity;
      w.player.stats.agilidade = agilidade;
      const e = sturdy(w, 'relojim', 5);
      let hits = 0;
      run(w, 7.9, () => {
        hits += w.events.filter((ev) => ev.type === 'damage' && ev.enemyId === e.id).length;
      });
      return hits;
    };
    expect(count(1)).toBe(11); // every 0.784 s
    expect(count(100)).toBe(27); // floor of 0.3 s

    const w = createWorld(1);
    w.player.classId = 'acendedora';
    w.player.stats.mente = 100;
    sturdy(w, 'bulim', 5);
    step(w, still, DT);
    expect(w.stats.maxHit).toBeGreaterThan(100);
  });
});

describe('criaturas', () => {
  it('ritmo de nascimento e HP sobem com o tempo', () => {
    expect(spawnRate(0)).toBe(0.4);
    expect(spawnRate(600)).toBe(12.4);
    expect(enemyHp('bulim', 0)).toBe(10);
    expect(enemyHp('relojim', 60)).toBe(62);
  });

  it('nascem num anel de 16 a 20 e dentro da arena, mesmo na borda', () => {
    for (const x of [0, 60]) {
      const w = createWorld(3);
      w.player.pos.x = x;
      w.player.attackTimer = Infinity; // a level-up would pause the match and the checks
      w.player.hp = Infinity;
      let born = 0;
      let seen = w.nextId;
      run(w, 40, () => {
        for (const e of w.enemies.filter((e) => e.id >= seen)) {
          born++;
          const d = Math.hypot(e.pos.x - x, e.pos.z);
          // It may already have walked and been pushed when observed.
          expect(d).toBeGreaterThanOrEqual(16 - 1);
          expect(d).toBeLessThanOrEqual(20 + 1);
          expect(Math.hypot(e.pos.x, e.pos.z)).toBeLessThanOrEqual(60 + 1e-9);
        }
        seen = w.nextId;
      });
      expect(born).toBeGreaterThan(20);
    }
  });

  it('nunca passa de 300 vivos', () => {
    const w = createWorld(1);
    w.player.hp = Infinity;
    w.time = 590;
    let max = 0;
    run(w, 60, () => {
      w.time = 590; // keep the late-game rate without winning the match
      max = Math.max(max, w.enemies.length);
    });
    expect(max).toBe(300);
  });

  it('Novelo não aparece antes de 60 s', () => {
    const w = createWorld(1);
    w.player.hp = Infinity;
    w.player.attackTimer = Infinity; // no kills, so no level-up pauses the match
    const kinds = new Set<EnemyKind>();
    const collect = () => w.enemies.forEach((e) => kinds.add(e.kind));
    run(w, 59.9, collect);
    expect([...kinds]).toEqual(['bulim']);
    run(w, 30, collect);
    expect(kinds.has('novelo')).toBe(true);
    expect(kinds.has('relojim')).toBe(false);
    w.time = 180;
    run(w, 10, collect);
    expect(kinds.has('relojim')).toBe(true);
  });

  it('Relojim fica parado 1 s e avança a 7 por 0,6 s', () => {
    const w = createWorld(1);
    const e = sturdy(w, 'relojim', 12);
    run(w, 0.98);
    expect(e.pos.x).toBe(12);
    run(w, 0.62);
    expect(12 - e.pos.x).toBeCloseTo(7 * 0.6, 0);
    const x = e.pos.x;
    run(w, 0.9);
    expect(e.pos.x).toBe(x);
  });

  it('vizinhas se afastam em vez de empilhar', () => {
    const w = createWorld(1);
    const a = sturdy(w, 'bulim', 10);
    const b = sturdy(w, 'bulim', 10);
    run(w, 0.5);
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(0.9);
  });

  it('Grid devolve só quem está no raio, inclusive entre células', () => {
    const w = createWorld(1);
    const items = [-2.1, -0.1, 0.1, 3.9, 9].map((x) => sturdy(w, 'bulim', x));
    const grid = new Grid();
    grid.rebuild(items);
    const found = grid.query({ x: 0, z: 0 }, 4).map((e) => e.pos.x);
    expect(found.sort((a, b) => a - b)).toEqual([-2.1, -0.1, 0.1, 3.9]);
    grid.rebuild([]);
    expect(grid.query({ x: 0, z: 0 }, 4)).toEqual([]);
  });
});

describe('vida e fim de partida', () => {
  it('quem só anda em círculos pequenos passa do primeiro minuto e sobe de nível', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = createWorld(seed);
      while (w.time < 65 && w.status !== 'lost') {
        if (w.status === 'choosing') choose(w, w.pending[0].length - 1); // Sorte: no help to survive
        const angle = w.time * 2.5; // a circle of about 2 units
        step(w, { ...still, move: { x: Math.cos(angle), z: Math.sin(angle) } }, DT);
      }
      expect(w.status, `seed ${seed}`).toBe('playing');
      expect(w.player.baseLevel).toBeGreaterThanOrEqual(2);
    }
  });

  it('contato repetido respeita 0,5 s', () => {
    const w = createWorld(1);
    sturdy(w, 'bulim', 0.5);
    let hits = 0;
    run(w, 1, () => {
      hits += w.events.filter((ev) => ev.type === 'playerHit').length;
    });
    const lost = w.player.maxHp - w.player.hp;
    expect(lost).toBeGreaterThanOrEqual(8);
    expect(lost).toBeLessThanOrEqual(12);
    expect(hits * 4).toBe(lost);
  });

  it('HP em zero vira "lost" e não fica negativo', () => {
    const w = createWorld(1);
    w.player.hp = 3;
    sturdy(w, 'bulim', 0.5);
    step(w, still, DT);
    expect(w.status).toBe('lost');
    expect(w.player.hp).toBe(0);
  });

  it('600 s vivo vira "won"', () => {
    const w = createWorld(1);
    w.time = 599.9;
    run(w, 0.05);
    expect(w.status).toBe('playing');
    run(w, 0.1);
    expect(w.status).toBe('won');
  });
});

describe('desempenho', () => {
  it('step com 300 criaturas fica abaixo de 4 ms em média', () => {
    const w = createWorld(1);
    w.player.hp = Infinity;
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 3 + (i % 10);
      sturdy(w, (['bulim', 'novelo', 'relojim'] as const)[i % 3], r * Math.cos(angle), r * Math.sin(angle));
    }
    run(w, 1); // warm up
    const start = performance.now();
    for (let i = 0; i < 300; i++) step(w, still, DT);
    const average = (performance.now() - start) / 300;
    expect(w.enemies).toHaveLength(300);
    expect(average).toBeLessThan(4);
  });
});
