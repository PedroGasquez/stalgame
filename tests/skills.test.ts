import { describe, expect, it } from 'vitest';
import { CASTING, DAMAGE, SKILLS } from '../src/sim/data';
import { dropItem } from '../src/sim/drops';
import { spawnEnemy } from '../src/sim/enemies';
import { choose } from '../src/sim/progression';
import { densestTarget, updateSkills, vagalumePositions } from '../src/sim/skills';
import type { EnemyKind, GameEvent, Intent, SkillId, World } from '../src/sim/types';
import { createWorld as newMatch, step } from '../src/sim/world';

// What each skill does, without the preparation: that is casting.test.ts.
Object.assign(CASTING.time, { pancada: 0, chuvaDeBrasas: 0, circuloDeVelas: 0, tempestadeDeFlechas: 0 });

/** A match on an empty field: the tests put their own creatures. */
function createWorld(seed: number): World {
  const w = newMatch(seed);
  w.enemies.length = 0;
  return w;
}

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
const pressQ: Intent = { move: { x: 0, z: 0 }, cast: [true, false] };
const pressE: Intent = { move: { x: 0, z: 0 }, cast: [false, true] };

/** A Mago who knows exactly the given skills. */
function world(skills: Partial<Record<SkillId, number>>): World {
  const w = createWorld(1);
  w.player.classId = 'mago';
  w.player.skills = skills;
  return w;
}

/** A creature that will not die during the test. */
function sturdy(w: World, x: number, z = 0, kind: EnemyKind = 'bulim') {
  const e = spawnEnemy(w, kind, { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

/** Runs only the skills, so nothing moves or attacks. Returns every event emitted. */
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

/** Fixes the roll at multiplier 1 and no crit, so amounts reveal the skill's mult. */
const flatRolls = (w: World) => {
  w.rng = () => 0.5;
};

describe('Fagulhas', () => {
  it('Fagulhas soma o total', () => {
    const w = world({ fagulhas: 1 });
    sturdy(w, 3);
    const hits = damage(run(w, 1));
    expect(hits).toHaveLength(3);
    const amounts = hits.map((h) => h.amount);
    expect(hits.map((h) => h.total)).toEqual([
      amounts[0],
      amounts[0] + amounts[1],
      amounts[0] + amounts[1] + amounts[2],
    ]);
  });

  it('golpeia a cada 0,1 s, com mais um golpe por nível e recarga de 2,5 s', () => {
    const w = world({ fagulhas: 3 });
    flatRolls(w);
    sturdy(w, 3);
    const times: number[] = [];
    for (let i = 0; i < 180; i++) {
      w.events.length = 0;
      updateSkills(w, still, DT);
      for (const hit of damage(w.events)) {
        expect(hit.amount).toBe(Math.round(DAMAGE.base * SKILLS.fagulhas.mult));
        times.push(i);
      }
    }
    expect(times).toEqual([0, 6, 12, 18, 24, 150, 156, 162, 168, 174]);
  });

  it('Fagulhas troca de alvo se ele morrer', () => {
    const w = world({ fagulhas: 1 });
    const first = sturdy(w, 2);
    const second = sturdy(w, 0, 5);
    first.hp = 1;
    const hits = damage(run(w, 1));
    expect(hits.map((h) => h.enemyId)).toEqual([first.id, second.id, second.id]);
    expect(hits[2].total).toBe(hits.reduce((sum, h) => sum + h.amount, 0));
  });

  it('a rajada acaba se ninguém sobrar no alcance', () => {
    const w = world({ fagulhas: 1 });
    sturdy(w, 2).hp = 1;
    sturdy(w, 8);
    expect(damage(run(w, 1))).toHaveLength(1);
    expect(w.fagulhas).toBeNull();
  });

  it('sem ninguém no alcance, fica pronta', () => {
    const w = world({ fagulhas: 1 });
    const e = sturdy(w, 8);
    expect(run(w, 5)).toEqual([]);
    e.pos.x = 6;
    expect(damage(run(w, DT))).toHaveLength(1);
  });
});

describe('Vagalumes', () => {
  it('2 orbitam a 2,5 un, igualmente espaçados, e cada nível soma 1', () => {
    const w = world({ vagalumes: 1 });
    w.player.pos = { x: 10, z: 5 };
    const [a, b] = vagalumePositions(w);
    expect(vagalumePositions(w)).toHaveLength(2);
    for (const p of [a, b]) expect(Math.hypot(p.x - 10, p.z - 5)).toBeCloseTo(2.5);
    expect((a.x + b.x) / 2).toBeCloseTo(10);
    expect((a.z + b.z) / 2).toBeCloseTo(5);
    run(w, 0.5);
    expect(vagalumePositions(w)[0]).not.toEqual(a);
    w.player.skills.vagalumes = 3;
    expect(vagalumePositions(w)).toHaveLength(4);
    w.player.skills = {};
    expect(vagalumePositions(w)).toEqual([]);
  });

  it('acerta quem tocam, no máximo uma vez a cada 0,5 s por criatura', () => {
    const w = world({ vagalumes: 5 }); // six, so one is always close
    flatRolls(w);
    const a = sturdy(w, 2.5);
    const b = sturdy(w, -2.5);
    const far = sturdy(w, 5);
    const hitSteps = new Map<number, number[]>();
    for (let i = 0; i < 180; i++) {
      w.events.length = 0;
      updateSkills(w, still, DT);
      for (const hit of damage(w.events)) {
        expect(hit).toMatchObject({ amount: Math.round(DAMAGE.base * SKILLS.vagalumes.mult) });
        hitSteps.set(hit.enemyId, [...(hitSteps.get(hit.enemyId) ?? []), i]);
      }
    }
    expect(hitSteps.has(far.id)).toBe(false);
    for (const e of [a, b]) {
      const steps = hitSteps.get(e.id)!;
      expect(steps.length).toBeGreaterThanOrEqual(5);
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i] - steps[i - 1]).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('alcança também quem está encostado no herói', () => {
    for (const [kind, x] of [['bulim', 1], ['novelo', 0.9], ['relojim', 1.2]] as const) {
      const w = world({ vagalumes: 1 });
      sturdy(w, x, 0, kind);
      expect(damage(run(w, 5)).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('esquece a criatura que morre, por qualquer golpe', () => {
    const w = world({ vagalumes: 1 });
    const e = sturdy(w, 2.5);
    run(w, DT);
    expect(Object.keys(w.vagalumes.hitTimers)).toEqual([String(e.id)]);
    e.hp = 0;
    run(w, DT);
    expect(w.vagalumes.hitTimers).toEqual({});
  });
});

describe('Chuva de Brasas', () => {
  it('densestTarget escolhe a criatura com mais vizinhas, só entre as do alcance', () => {
    const w = world({});
    sturdy(w, 3);
    for (let i = 0; i < 3; i++) sturdy(w, -9, i);
    for (let i = 0; i < 8; i++) sturdy(w, 30, i * 0.1);
    expect(densestTarget(w, 12, 3)!.x).toBe(-9);
    expect(densestTarget(w, 2, 3)).toBeNull();
  });

  it('Chuva mira o grupo', () => {
    const w = world({ chuvaDeBrasas: 1 });
    const alone = sturdy(w, 2);
    const group = [0, 1, 2, 3, 4].map((i) => sturdy(w, -10 + i * 0.3));
    const events = run(w, DT, pressQ);
    expect(casts(events)).toMatchObject([{ skill: 'chuvaDeBrasas' }]);
    const hit = damage(events).map((h) => h.enemyId);
    expect(hit).toEqual(group.map((e) => e.id));
    expect(hit).not.toContain(alone.id);
  });

  it('cai no lugar e acerta 10 vezes em 3 s, +0,3 de mult por nível', () => {
    for (const [level, amount] of [[1, 14], [3, 22]]) {
      const w = world({ chuvaDeBrasas: level });
      flatRolls(w);
      const e = sturdy(w, 8);
      const events = run(w, DT, pressQ);
      const centre = { ...w.zones[0].pos };
      expect(w.zones[0]).toMatchObject({ skill: 'chuvaDeBrasas', radius: 4 });
      w.player.pos.x = -20;
      events.push(...run(w, 2.9));
      expect(w.zones[0].pos).toEqual(centre);
      events.push(...run(w, 2));
      expect(w.zones).toEqual([]);
      const hits = damage(events);
      expect(hits).toHaveLength(10);
      expect(hits.every((h) => h.enemyId === e.id && h.amount === amount)).toBe(true);
    }
  });
});

describe('Círculo de Velas', () => {
  it('fica onde o herói estava e acerta 10 vezes em 5 s, +0,2 de mult por nível', () => {
    for (const [level, amount] of [[1, 10], [3, 14]]) {
      const w = world({ circuloDeVelas: level });
      flatRolls(w);
      const e = sturdy(w, 1);
      const events = run(w, DT, pressE);
      expect(casts(events)).toEqual([
        { type: 'cast', skill: 'circuloDeVelas', pos: { x: 0, z: 0 } },
      ]);
      expect(w.zones[0]).toMatchObject({ skill: 'circuloDeVelas', radius: 3.5 });
      w.player.pos.x = 20;
      for (let i = 0; i < 6 / DT; i++) {
        e.pos.x = 1; // stays inside despite the push
        events.push(...run(w, DT));
      }
      expect(w.zones).toEqual([]);
      const hits = damage(events);
      expect(hits).toHaveLength(10);
      expect(hits.every((h) => h.amount === amount)).toBe(true);
    }
  });

  it('empurra 0,4 un a cada golpe, sem sair da arena', () => {
    const w = world({ circuloDeVelas: 1 });
    const e = sturdy(w, 0, 2);
    run(w, DT, pressE);
    expect(e.pos).toEqual({ x: 0, z: 2.4 });
    run(w, 0.5);
    expect(e.pos.z).toBeCloseTo(2.8);

    const edge = world({ circuloDeVelas: 1 });
    edge.player.pos.x = 58;
    const pinned = sturdy(edge, 59.8);
    run(edge, DT, pressE);
    expect(pinned.pos.x).toBeCloseTo(60);
  });

  it('quem persegue o herói volta a tempo e leva quase todos os golpes', () => {
    for (const kind of ['bulim', 'novelo'] as const) {
      const w = world({ circuloDeVelas: 1 });
      w.player.hp = Infinity;
      w.player.attackTimer = Infinity;
      const group = Array.from({ length: 24 }, (_, i) =>
        sturdy(w, (2 + (i % 4)) * Math.cos(i), (2 + (i % 4)) * Math.sin(i), kind),
      );
      const ids = new Set(group.map((e) => e.id));
      let hits = 0;
      for (let i = 0; i < 5 / DT; i++) {
        step(w, pressE, DT);
        hits += damage(w.events).filter((h) => ids.has(h.enemyId)).length;
      }
      expect(hits / group.length).toBeGreaterThanOrEqual(7.5); // of 10
    }
  });

  it('só conta como alvo quem está a até 7 un do herói', () => {
    const w = world({ circuloDeVelas: 1 });
    const e = sturdy(w, 7.5);
    expect(run(w, 1, pressE)).toEqual([]);
    expect(w.player.cooldowns.circuloDeVelas ?? 0).toBe(0);
    e.pos.x = 6.5;
    expect(casts(run(w, DT, pressE))).toHaveLength(1);
  });
});

describe('botões e recarga', () => {
  it('sem alvo não gasta recarga', () => {
    const w = world({ chuvaDeBrasas: 1 });
    sturdy(w, 13); // beyond the reach of 12
    const events = run(w, 1, pressQ);
    expect(casts(events)).toEqual([]);
    expect(w.player.cooldowns.chuvaDeBrasas ?? 0).toBe(0);
    expect(w.zones).toEqual([]);
  });

  it('segurar o botão não dispara antes da recarga', () => {
    const w = world({ chuvaDeBrasas: 1, circuloDeVelas: 1 });
    sturdy(w, 5);
    expect(casts(run(w, 13, pressQ))).toHaveLength(2);
    const other = world({ circuloDeVelas: 1 });
    sturdy(other, 5);
    expect(casts(run(other, 15.9, pressE))).toHaveLength(1);
    expect(casts(run(other, 0.2, pressE))).toHaveLength(1);
  });

  it('Aprendiz sem skill ignora Q e E', () => {
    const w = world({});
    sturdy(w, 3);
    expect(run(w, 1, { ...still, cast: [true, true] })).toEqual([]);
    expect(w.zones).toEqual([]);
    expect(w.player.cooldowns).toEqual({});
  });
});

describe('skills na partida', () => {
  it('step roda as skills, com dano de Mente', () => {
    const w = world({ chuvaDeBrasas: 1 });
    w.player.attackTimer = Infinity;
    w.player.stats.mente = 100;
    sturdy(w, 8);
    step(w, pressQ, DT);
    expect(w.zones).toHaveLength(1);
    expect(w.stats.maxHit).toBeGreaterThan(100);
  });

  it('subir de nível no meio do passo pausa recargas e zonas, sem perder nada', () => {
    const w = world({ chuvaDeBrasas: 1 });
    w.player.attackTimer = Infinity;
    w.player.baseXp = 24;
    spawnEnemy(w, 'novelo', { x: 8, z: 0 }).hp = 1;
    sturdy(w, 8.5);
    dropItem(w, 'xp', 3, { x: 0, z: 0 }); // the level comes from this pickup, after the skills
    step(w, pressQ, DT);
    expect(w.status).toBe('choosing');
    expect(w.stats.kills).toBe(1);
    expect(w.events.filter((e) => e.type === 'damage')).toHaveLength(2);
    const paused = JSON.stringify([w.zones, w.player.cooldowns]);
    for (let i = 0; i < 600; i++) step(w, pressQ, DT);
    expect(JSON.stringify([w.zones, w.player.cooldowns])).toBe(paused);
    choose(w, 0);
    let hits = 0;
    for (let i = 0; i < 4 / DT; i++) {
      step(w, still, DT);
      hits += damage(w.events).length;
    }
    expect(hits).toBe(9); // the other ticks of the rain
  });

  it('o estado das skills sobrevive a JSON', () => {
    const w = world({ fagulhas: 1, vagalumes: 1, chuvaDeBrasas: 1, circuloDeVelas: 1 });
    sturdy(w, 2.5);
    run(w, DT, { ...still, cast: [true, true] });
    const { rng: _, ...state } = w;
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('desempenho', () => {
  it('300 criaturas com as quatro skills ficam abaixo de 4 ms por passo', () => {
    const w = world({ fagulhas: 5, vagalumes: 5, chuvaDeBrasas: 5, circuloDeVelas: 5 });
    w.player.hp = Infinity;
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 2 + (i % 10);
      const kind = (['bulim', 'novelo', 'relojim'] as const)[i % 3];
      sturdy(w, r * Math.cos(angle), r * Math.sin(angle), kind);
    }
    for (let i = 0; i < 60; i++) step(w, still, DT); // warm up
    const both: Intent = { ...still, cast: [true, true] };
    let cast = 0;
    const start = performance.now();
    for (let i = 0; i < 300; i++) {
      step(w, both, DT);
      cast += casts(w.events).length;
    }
    const average = (performance.now() - start) / 300;
    expect(cast).toBe(2);
    expect(w.enemies).toHaveLength(300);
    expect(average).toBeLessThan(4);
  });
});
