import { describe, expect, it } from 'vitest';
import { ENEMIES, SKILLS } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { updateSkills } from '../src/sim/skills';
import type { EnemyKind, GameEvent, Intent, SkillId, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
const pressQ: Intent = { ...still, cast: [true, false] };
const pressE: Intent = { ...still, cast: [false, true] };

/** An Espadachim who knows exactly the given skills. Every roll is 1 and never critical. */
function world(skills: Partial<Record<SkillId, number>>): World {
  const w = createWorld(1);
  w.player.classId = 'espadachim';
  w.player.skills = skills;
  w.rng = () => 0.5;
  return w;
}

/** A creature that will not die during the test. */
function sturdy(w: World, x: number, z = 0, kind: EnemyKind = 'bulim') {
  const e = spawnEnemy(w, kind, { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

/** Runs only the skills, so nothing walks or attacks. Returns every event emitted. */
function run(w: World, seconds: number, intent = still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.events.length = 0;
    updateSkills(w, intent, DT);
    events.push(...w.events);
  }
  return events;
}

const damage = (events: GameEvent[]) => events.filter((e) => e.type === 'damage');
const casts = (events: GameEvent[]) => events.filter((e) => e.type === 'cast');
const hitIds = (events: GameEvent[]) => damage(events).map((h) => h.enemyId);

/** 12 is the base damage; amounts reveal the multiplier of each level. */
const amountAt = (skill: 'redemoinho' | 'corteDeVento' | 'pancada' | 'muralha', level: number) =>
  Math.round(12 * (SKILLS[skill].mult + SKILLS[skill].multPerLevel * (level - 1)));

const LEVELS = [1, 2, 3, 4, 5];

describe('Redemoinho', () => {
  it('acerta uma vez cada criatura em volta, de todos os lados, e empurra um pouco', () => {
    const w = world({ redemoinho: 1 });
    const near = [[2, 0], [-2, 0], [0, 3], [0, -3]].map(([x, z]) => sturdy(w, x, z));
    const far = sturdy(w, 5);
    const events = run(w, DT);
    expect(casts(events)).toEqual([{ type: 'cast', skill: 'redemoinho', pos: { x: 0, z: 0 } }]);
    expect(hitIds(events)).toEqual(near.map((e) => e.id));
    const distances = near.map((e) => Math.hypot(e.pos.x, e.pos.z));
    [2.5, 2.5, 3.5, 3.5].forEach((d, i) => expect(distances[i]).toBeCloseTo(d));
    expect(far.pos).toEqual({ x: 5, z: 0 });
  });

  it('o corpo de quem está na beira conta: 3,2 un mais o raio da criatura', () => {
    const w = world({ redemoinho: 1 });
    const close = sturdy(w, 1);
    const edge = sturdy(w, 0, 3.6);
    const out = sturdy(w, 0, -3.8);
    const hit = hitIds(run(w, DT));
    expect(hit).toEqual([close.id, edge.id]);
    expect(hit).not.toContain(out.id);
  });

  it('dispara assim que o corpo de alguém vivo entra no giro, nem antes', () => {
    for (const kind of ['bulim', 'novelo', 'relojim'] as const) {
      const w = world({ redemoinho: 1 });
      const reach = SKILLS.redemoinho.radius + ENEMIES[kind].radius;
      const e = sturdy(w, reach + 0.01, 0, kind);
      sturdy(w, 1).hp = 0;
      expect(run(w, 1)).toEqual([]);
      expect(w.player.cooldowns.redemoinho ?? 0).toBe(0);
      e.pos.x = reach - 0.01;
      expect(hitIds(run(w, DT))).toEqual([e.id]);
    }
  });

  it('bate mais forte a cada nível, a cada 3 s', () => {
    for (const level of LEVELS) {
      const w = world({ redemoinho: level });
      const e = sturdy(w, 2);
      const times: number[] = [];
      for (let i = 0; i < 6.5 / DT; i++) {
        e.pos.x = 2;
        const hits = damage(run(w, DT));
        hits.forEach((h) => expect(h.amount).toBe(amountAt('redemoinho', level)));
        if (hits.length) times.push(i);
      }
      expect(times).toEqual([0, 180, 360]);
    }
    expect(amountAt('redemoinho', 1)).toBe(11);
    expect(amountAt('redemoinho', 5)).toBe(23);
  });

  it('sem ninguém perto, fica pronto', () => {
    const w = world({ redemoinho: 1 });
    const e = sturdy(w, 6);
    expect(run(w, 5)).toEqual([]);
    expect(w.player.cooldowns.redemoinho ?? 0).toBe(0);
    e.pos.x = 3;
    expect(damage(run(w, DT))).toHaveLength(1);
  });
});

describe('Corte de Vento', () => {
  it('vai na direção da mais próxima e atravessa tudo no caminho, uma vez cada', () => {
    const w = world({ corteDeVento: 1 });
    w.player.pos = { x: 10, z: 5 };
    const line = [3, 5, 8].map((z) => sturdy(w, 10, 5 + z));
    const side = sturdy(w, 14, 5);
    const behind = sturdy(w, 10, 0);
    const events = run(w, 1);
    const [cast] = casts(events);
    expect(casts(events)).toHaveLength(1);
    expect(cast).toMatchObject({ skill: 'corteDeVento', pos: { x: 10, z: 5 } });
    expect(cast.dir!.x).toBeCloseTo(0);
    expect(cast.dir!.z).toBeCloseTo(1);
    const hit = hitIds(events);
    expect(hit).toEqual(line.map((e) => e.id));
    expect(hit).not.toContain(side.id);
    expect(hit).not.toContain(behind.id);
    expect(w.projectiles).toEqual([]);
  });

  it('é largo: pega quem está ao lado da linha', () => {
    const w = world({ corteDeVento: 1 });
    const aimed = sturdy(w, 3);
    const beside = sturdy(w, 5, 1.5);
    const away = sturdy(w, 5, -1.8);
    const hit = hitIds(run(w, 1));
    expect(hit).toEqual([aimed.id, beside.id]);
    expect(hit).not.toContain(away.id);
  });

  it('acerta também quem está encostado no herói', () => {
    for (const [kind, x] of [['bulim', 1], ['novelo', 0.9], ['relojim', 1.2]] as const) {
      const w = world({ corteDeVento: 1 });
      sturdy(w, x, 0, kind);
      expect(damage(run(w, 1))).toHaveLength(1);
    }
  });

  it('bate mais forte a cada nível, a cada 2,5 s', () => {
    for (const level of LEVELS) {
      const w = world({ corteDeVento: level });
      sturdy(w, 4);
      const events = run(w, 6);
      expect(casts(events)).toHaveLength(3); // 0, 2.5 and 5 s
      expect(damage(events).map((h) => h.amount)).toEqual(Array(3).fill(amountAt('corteDeVento', level)));
    }
    expect(amountAt('corteDeVento', 5)).toBe(26);
  });

  it('sem ninguém a 9 un, fica pronto', () => {
    const w = world({ corteDeVento: 1 });
    const e = sturdy(w, 9.5);
    expect(run(w, 5)).toEqual([]);
    expect(w.projectiles).toEqual([]);
    expect(w.player.cooldowns.corteDeVento ?? 0).toBe(0);
    e.pos.x = 8.8;
    expect(damage(run(w, 1))).toHaveLength(1);
  });
});

describe('Pancada no Chão', () => {
  it('um golpe forte em todos em volta, que empurra 2,5 un', () => {
    for (const level of LEVELS) {
      const w = world({ pancada: level });
      const near = [sturdy(w, 1), sturdy(w, -4), sturdy(w, 0, 5.3)];
      const far = sturdy(w, 0, -5.7);
      const events = run(w, 1, pressQ);
      expect(casts(events)).toEqual([{ type: 'cast', skill: 'pancada', pos: { x: 0, z: 0 } }]);
      expect(hitIds(events)).toEqual(near.map((e) => e.id));
      expect(damage(events).every((h) => h.amount === 48 + 12 * (level - 1))).toBe(true);
      expect(near.map((e) => Math.hypot(e.pos.x, e.pos.z))).toEqual([3.5, 6.5, 7.8]);
      expect(far.pos.z).toBe(-5.7);
    }
  });

  it('sem alvo não gasta recarga, e com alvo sempre acerta alguém', () => {
    const w = world({ pancada: 1 });
    const e = sturdy(w, SKILLS.pancada.range + 0.1);
    expect(run(w, 1, pressQ)).toEqual([]);
    expect(w.player.cooldowns.pancada ?? 0).toBe(0);
    e.pos.x = SKILLS.pancada.range;
    expect(damage(run(w, DT, pressQ))).toHaveLength(1);
    expect(w.player.cooldowns.pancada).toBe(SKILLS.pancada.cooldown);
  });

  it('segurar o botão espera a recarga de 11 s', () => {
    const w = world({ pancada: 1 });
    const e = sturdy(w, 2);
    let count = 0;
    for (let i = 0; i < 22.5 / DT; i++) {
      e.pos.x = 2;
      count += casts(run(w, DT, pressQ)).length;
    }
    expect(count).toBe(3); // 0, 11 and 22 s
  });

  it('o empurrão não tira ninguém da arena', () => {
    const w = world({ redemoinho: 1, pancada: 1 });
    w.player.pos.x = 58;
    const pinned = [sturdy(w, 59.8), sturdy(w, 58, 14)];
    pinned[1].pos.z = 3;
    run(w, DT, pressQ);
    for (const e of pinned) expect(Math.hypot(e.pos.x, e.pos.z)).toBeLessThanOrEqual(60 + 1e-9);
    expect(pinned[0].pos.x).toBeCloseTo(60);
  });
});

describe('Muralha de Pano', () => {
  it('não precisa de alvo, dura 6 s e recarrega em 18 s', () => {
    const w = world({ muralha: 1 });
    const events = run(w, DT, pressE);
    expect(events).toEqual([{ type: 'cast', skill: 'muralha', pos: { x: 0, z: 0 } }]);
    expect(w.buffs.muralha).toBe(6);
    run(w, 5.95, pressE);
    expect(w.buffs.muralha).toBeGreaterThan(0);
    run(w, 0.05);
    expect(w.buffs.muralha).toBe(0);
    expect(casts(run(w, 11.95, pressE))).toHaveLength(0);
    expect(casts(run(w, 0.1, pressE))).toHaveLength(1);
  });

  it('machuca quem está perto exatamente a cada 0,5 s, 12 vezes, em todos os níveis', () => {
    for (const level of LEVELS) {
      const w = world({ muralha: level });
      const near = sturdy(w, 1);
      sturdy(w, 2.5);
      const steps: number[] = [];
      for (let i = 0; i < 8 / DT; i++) {
        for (const hit of damage(run(w, DT, i === 0 ? pressE : still))) {
          expect(hit).toMatchObject({ enemyId: near.id, amount: amountAt('muralha', level) });
          steps.push(i);
        }
      }
      expect(steps).toEqual(Array.from({ length: 12 }, (_, i) => i * 30));
      expect(near.pos.x).toBe(1); // it holds them there, without a push
    }
    expect(amountAt('muralha', 1)).toBe(10);
    expect(amountAt('muralha', 5)).toBe(22);
  });

  it('mantém o ritmo com passos de outro tamanho', () => {
    const w = world({ muralha: 1 });
    sturdy(w, 1);
    let hits = 0;
    for (let i = 0; i < 1000; i++) {
      w.events.length = 0;
      updateSkills(w, i === 0 ? pressE : still, 0.007);
      hits += damage(w.events).length;
    }
    expect(hits).toBe(12);
  });

  it('acompanha o herói', () => {
    const w = world({ muralha: 1 });
    const e = sturdy(w, 20);
    expect(damage(run(w, 1, pressE))).toEqual([]);
    w.player.pos.x = 19;
    expect(hitIds(run(w, 0.5))).toEqual([e.id]);
  });

  it('corta o dano recebido na partida, só enquanto dura', () => {
    const lost = (skills: Partial<Record<SkillId, number>>) => {
      const w = world(skills);
      w.player.attackTimer = Infinity;
      sturdy(w, 0.9);
      step(w, pressE, DT); // the contact comes before the cast
      const start = w.player.hp;
      for (let i = 0; i < 5.9 / DT; i++) step(w, still, DT);
      return start - w.player.hp;
    };
    const without = lost({});
    expect(without).toBeGreaterThan(25);
    expect(lost({ muralha: 1 })).toBeCloseTo(without * 0.3);
  });
});

describe('skills do Espadachim juntas', () => {
  it('usam a Força', () => {
    const w = world({ redemoinho: 1 });
    w.player.stats.mente = 100;
    sturdy(w, 2);
    expect(damage(run(w, DT))[0].amount).toBe(11);
    w.player.stats.forca = 11;
    w.player.cooldowns = {};
    expect(damage(run(w, DT))[0].amount).toBe(22);
  });

  it('só disparam as que o herói tem', () => {
    const w = world({});
    sturdy(w, 1);
    expect(run(w, 5, { ...still, cast: [true, true] })).toEqual([]);
    expect(w.player.cooldowns).toEqual({});
    expect(w.buffs).toEqual({});
  });

  it('o estado sobrevive a JSON', () => {
    const w = world({ redemoinho: 1, corteDeVento: 1, pancada: 1, muralha: 1 });
    sturdy(w, 2.5);
    run(w, DT, { ...still, cast: [true, true] });
    expect(w.projectiles).toHaveLength(1);
    const { rng: _, ...state } = w;
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('desempenho', () => {
  it('300 criaturas com as quatro skills ficam abaixo de 4 ms por passo', () => {
    const w = world({ redemoinho: 5, corteDeVento: 5, pancada: 5, muralha: 5 });
    w.player.hp = Infinity;
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 2 + (i % 10);
      const kind = (['bulim', 'novelo', 'relojim'] as const)[i % 3];
      sturdy(w, r * Math.cos(angle), r * Math.sin(angle), kind);
    }
    for (let i = 0; i < 60; i++) step(w, still, DT); // warm up
    const both: Intent = { ...still, cast: [true, true] };
    const cast = new Set<string>();
    const start = performance.now();
    for (let i = 0; i < 300; i++) {
      step(w, both, DT);
      for (const c of casts(w.events)) cast.add(c.skill);
    }
    const average = (performance.now() - start) / 300;
    expect(cast.size).toBe(4);
    expect(w.enemies).toHaveLength(300);
    expect(average).toBeLessThan(4);
  });
});
