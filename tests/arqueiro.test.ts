import { describe, expect, it } from 'vitest';
import { CASTING, BASIC_ATTACK, DAMAGE, ENEMIES, SKILLS } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { updateSkills } from '../src/sim/skills';
import { hitAround, throwProjectile, updateProjectiles } from '../src/sim/skills/shared';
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
const LEVELS = [1, 2, 3, 4, 5];
const KINDS = Object.keys(ENEMIES) as EnemyKind[];

/** An Arqueiro who knows exactly the given skills. Every roll is multiplier 1, without crit. */
function world(skills: Partial<Record<SkillId, number>>): World {
  const w = createWorld(1);
  w.player.classId = 'arqueiro';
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
/** What one hit of a skill does at a level, with every attribute at 1. */
const amountAt = (skill: 'flechaPerfurante' | 'lequeDeFlechas' | 'tempestadeDeFlechas', level: number) =>
  Math.round(DAMAGE.base * (SKILLS[skill].mult + SKILLS[skill].multPerLevel * (level - 1)));
/** Arrows of one fan at a level. */
const arrowsAt = (level: number) => SKILLS.lequeDeFlechas.count + SKILLS.lequeDeFlechas.countPerLevel * (level - 1);
const idsHit = (events: GameEvent[]) => damage(events).map((h) => h.enemyId);

describe('projéteis', () => {
  it('um passo longo não pula uma criatura pequena no meio do caminho', () => {
    const w = world({ flechaPerfurante: 1 });
    const small = sturdy(w, 5, 0.6, 'novelo');
    const beside = sturdy(w, 5, 1, 'novelo');
    throwProjectile(w, 'flechaPerfurante', 0);
    updateProjectiles(w, 0.5); // 12 units at once
    expect(idsHit(w.events)).toEqual([small.id]);
    expect(beside.hp).toBe(beside.maxHp);
  });

  it('no passo do jogo, pega até quem só encosta de raspão, em qualquer ponto da linha', () => {
    for (const [skill, body] of [['flechaPerfurante', 0.9], ['lequeDeFlechas', 0.8]] as const) {
      for (let x = 3; x < 4; x += 0.05) {
        const w = world({ [skill]: 1 });
        const e = sturdy(w, x, body - 0.001, 'novelo');
        const out = sturdy(w, x, -body - 0.001, 'novelo');
        throwProjectile(w, skill, 0);
        for (let i = 0; i < 60; i++) updateProjectiles(w, DT);
        expect(idsHit(w.events)).toEqual([e.id]);
        expect(out.hp).toBe(out.maxHp);
      }
    }
  });

  it('não acerta quem está atrás do herói', () => {
    const w = world({ flechaPerfurante: 1 });
    sturdy(w, -0.95);
    const front = sturdy(w, 1);
    throwProjectile(w, 'flechaPerfurante', 0);
    for (let i = 0; i < 60; i++) updateProjectiles(w, DT);
    expect(idsHit(w.events)).toEqual([front.id]);
  });

  it('acerta cada criatura uma vez só, e a flecha seguinte acerta de novo', () => {
    const w = world({ flechaPerfurante: 1 });
    const e = sturdy(w, 4, 0, 'relojim');
    throwProjectile(w, 'flechaPerfurante', 0);
    throwProjectile(w, 'flechaPerfurante', 0);
    for (let i = 0; i < 60; i++) updateProjectiles(w, DT);
    expect(idsHit(w.events)).toEqual([e.id, e.id]);
  });

  it('não passa do alcance quando ele acaba no meio de um passo', () => {
    const w = world({ corteDeVento: 1 });
    throwProjectile(w, 'corteDeVento', 0);
    const [cut] = w.projectiles;
    // A range that is never a whole number of steps, whatever the numbers in data.ts.
    const range = (cut.left = SKILLS.corteDeVento.speed * DT * 38.5);
    for (let i = 0; i < 60; i++) updateProjectiles(w, DT);
    expect(cut.pos.x).toBeCloseTo(range);
    expect(w.projectiles).toEqual([]);
  });

  it('some no fim do alcance, na velocidade dos dados', () => {
    for (const skill of ['flechaPerfurante', 'lequeDeFlechas'] as const) {
      const { range, speed } = SKILLS[skill];
      const w = world({ [skill]: 1 });
      w.player.pos = { x: 3, z: -2 };
      const beyond = sturdy(w, 3, -2 + range + 1.1);
      throwProjectile(w, skill, Math.PI / 2);
      const [arrow] = w.projectiles;
      let time = 0;
      while (w.projectiles.length && time < 5) {
        updateProjectiles(w, DT);
        time += DT;
      }
      expect(arrow.pos.x).toBeCloseTo(3);
      expect(arrow.pos.z).toBeCloseTo(-2 + range);
      expect(time).toBeCloseTo(range / speed, 1);
      expect(beyond.hp).toBe(beyond.maxHp);
    }
  });
});

describe('golpe em volta', () => {
  it('conta o corpo da criatura e empurra para longe do centro', () => {
    const w = world({});
    const touching = sturdy(w, 0, 3.4);
    const out = sturdy(w, 0, -3.6);
    const dead = sturdy(w, 1);
    dead.hp = 0;
    hitAround(w, { x: 0, z: 0 }, 3, 2, 1.5);
    expect(damage(w.events)).toMatchObject([{ enemyId: touching.id, amount: 24 }]);
    expect(touching.pos.z).toBeCloseTo(4.9);
    expect(out.pos.z).toBe(-3.6);
    expect(dead.pos.x).toBe(1);
  });
});

describe('empurrão', () => {
  it('quem está bem no centro também é empurrado', () => {
    const w = world({});
    const e = sturdy(w, 2, 1);
    hitAround(w, { x: 2, z: 1 }, 3, 1, 1.5);
    expect(Math.hypot(e.pos.x - 2, e.pos.z - 1)).toBeCloseTo(1.5);
  });
});

describe('Flecha Perfurante', () => {
  it('atravessa todo mundo na linha da criatura mais próxima', () => {
    const w = world({ flechaPerfurante: 1 });
    // On the 3-4-5 diagonal, from the nearest to the last in reach.
    const line = [5, 7, 9, 13].map((d) => sturdy(w, d * 0.6, d * 0.8));
    sturdy(w, 0, -6);
    sturdy(w, 9, 0);
    const events = run(w, 1);
    expect(casts(events)).toHaveLength(1);
    expect(casts(events)[0]).toMatchObject({ skill: 'flechaPerfurante', pos: { x: 0, z: 0 } });
    const { dir } = casts(events)[0];
    expect(dir!.x).toBeCloseTo(0.6);
    expect(dir!.z).toBeCloseTo(0.8);
    expect(idsHit(events)).toEqual(line.map((e) => e.id));
  });

  it('nos níveis 1 a 5, uma flecha por recarga, mais forte a cada nível', () => {
    for (const level of LEVELS) {
      const w = world({ flechaPerfurante: level });
      const e = sturdy(w, 6);
      const events = run(w, SKILLS.flechaPerfurante.cooldown * 2 + 1); // the third has time to land
      expect(casts(events)).toHaveLength(3);
      const amount = amountAt('flechaPerfurante', level);
      expect(damage(events).map((h) => h.amount)).toEqual([amount, amount, amount]);
      expect(idsHit(events)).toEqual([e.id, e.id, e.id]);
    }
  });

  it('usa a Agilidade no dano', () => {
    const w = world({ flechaPerfurante: 1 });
    w.player.stats.agilidade = 11;
    w.player.stats.forca = 50;
    sturdy(w, 6);
    const { mult } = SKILLS.flechaPerfurante;
    expect(damage(run(w, 1))[0].amount).toBe(Math.round(DAMAGE.base * mult * (1 + DAMAGE.perStat * 10)));
  });
});

describe('Leque de Flechas', () => {
  it('abre as flechas por igual em volta da criatura mais próxima, com mais flechas a cada nível', () => {
    for (const level of LEVELS) {
      const w = world({ lequeDeFlechas: level });
      sturdy(w, -4); // across the ±180° seam
      sturdy(w, 0, 6);
      const events = run(w, DT);
      expect(casts(events)).toMatchObject([{ skill: 'lequeDeFlechas', pos: { x: 0, z: 0 } }]);
      expect(casts(events)[0].dir!.x).toBeCloseTo(-1);
      const total = arrowsAt(level);
      const turns = w.projectiles.map(({ dir }) => Math.atan2(-dir.z, -dir.x)).sort((a, b) => a - b);
      expect(turns).toHaveLength(total);
      turns.forEach((turn, i) => expect(turn).toBeCloseTo((i / (total - 1) - 0.5) * SKILLS.lequeDeFlechas.arc));
    }
  });

  it('acerta a criatura mirada em todos os níveis, mesmo sem flecha no centro', () => {
    for (const kind of KINDS) {
      for (const level of LEVELS) {
        const w = world({ lequeDeFlechas: level });
        w.player.attackTimer = Infinity;
        const e = sturdy(w, 8.9, 0, kind);
        for (let i = 0; i < 60 && e.hp === e.maxHp; i++) step(w, still, DT);
        expect(e.hp, `${kind} nv. ${level}`).toBeLessThan(e.maxHp);
      }
    }
  });

  it('cada flecha acerta por si: de perto várias pegam a mesma criatura', () => {
    const w = world({ lequeDeFlechas: 1 });
    const close = sturdy(w, 1);
    const side = sturdy(w, 8 * Math.cos(0.5), 8 * Math.sin(0.5));
    const outside = sturdy(w, 0, 8);
    const ids = idsHit(run(w, 0.6));
    expect(ids.filter((id) => id === close.id)).toHaveLength(arrowsAt(1));
    expect(ids.filter((id) => id === side.id)).toHaveLength(1);
    expect(ids).not.toContain(outside.id);
  });

  it('bate mais forte a cada nível, a cada recarga', () => {
    for (const level of LEVELS) {
      const w = world({ lequeDeFlechas: level });
      sturdy(w, 1);
      const events = run(w, SKILLS.lequeDeFlechas.cooldown + 0.5);
      expect(casts(events)).toHaveLength(2);
      const amount = amountAt('lequeDeFlechas', level);
      expect(damage(events).every((h) => h.amount === amount)).toBe(true);
      expect(damage(events)).toHaveLength(2 * arrowsAt(level));
    }
  });
});

describe('Tempestade de Flechas', () => {
  const { radius, duration, interval } = SKILLS.tempestadeDeFlechas;
  const ticks = Math.round(duration / interval);

  it('cai no maior grupo do alcance e acerta até acabar, mais forte a cada nível', () => {
    for (const level of LEVELS) {
      const w = world({ tempestadeDeFlechas: level });
      const alone = sturdy(w, 3);
      const group = [0, 1, 2].map((i) => sturdy(w, -13 + i * 0.3));
      for (let i = 0; i < 6; i++) sturdy(w, 0, 20 + i * 0.1); // bigger, out of range
      const events = run(w, DT, pressQ);
      expect(casts(events)).toMatchObject([{ skill: 'tempestadeDeFlechas', pos: { z: 0 } }]);
      expect(w.zones).toMatchObject([{ skill: 'tempestadeDeFlechas', radius }]);
      expect(w.zones[0].pos.x).toBeLessThan(-12);
      events.push(...run(w, duration + 0.5));
      expect(w.zones).toEqual([]);
      const amount = amountAt('tempestadeDeFlechas', level);
      expect(damage(events)).toHaveLength(group.length * ticks);
      expect(damage(events).every((h) => h.amount === amount)).toBe(true);
      expect(group.every((e) => idsHit(events).filter((id) => id === e.id).length === ticks)).toBe(true);
      expect(alone.hp).toBe(alone.maxHp);
    }
  });
});

describe('mira no maior grupo', () => {
  it('conta quem cabe na zona da própria skill', () => {
    // A tight group on the left; on the right, more creatures on a ring just inside the zone.
    for (const [classId, skill, ring] of [
      ['arqueiro', 'tempestadeDeFlechas', SKILLS.tempestadeDeFlechas.radius - 0.1],
      ['mago', 'chuvaDeBrasas', SKILLS.chuvaDeBrasas.radius - 0.1],
    ] as const) {
      const w = world({ [skill]: 1 });
      w.player.classId = classId;
      for (let i = 0; i < 3; i++) sturdy(w, -8 - i * 0.3);
      const wide = [sturdy(w, 7)];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        wide.push(sturdy(w, 7 + ring * Math.cos(angle), ring * Math.sin(angle)));
      }
      expect(idsHit(run(w, DT, pressQ))).toEqual(wide.map((e) => e.id));
    }
  });

  it('ignora mortos, e a zona não segue a criatura mirada', () => {
    const w = world({ tempestadeDeFlechas: 1 });
    for (let i = 0; i < 5; i++) sturdy(w, -8, i * 0.1).hp = 0;
    const alive = sturdy(w, 3);
    run(w, DT, pressQ);
    alive.pos.x = 20;
    expect(damage(run(w, 1))).toEqual([]);
    expect(w.zones[0].pos).toEqual({ x: 3, z: 0 });
  });
});

describe('Vento a Favor', () => {
  const { cooldown, duration, attackSpeed, attackSpeedPerLevel } = SKILLS.ventoAFavor;

  it('não precisa de alvo, dura e recarrega como nos dados', () => {
    const w = world({ ventoAFavor: 1 });
    w.player.pos = { x: 4, z: 1 };
    expect(run(w, DT, pressE)).toEqual([{ type: 'cast', skill: 'ventoAFavor', pos: { x: 4, z: 1 } }]);
    expect(w.buffs.ventoAFavor).toBe(duration);
    run(w, duration - 0.1, pressE);
    expect(w.buffs.ventoAFavor).toBeGreaterThan(0);
    run(w, 0.1, pressE);
    expect(w.buffs.ventoAFavor).toBe(0);
    expect(casts(run(w, cooldown - duration - 0.1, pressE))).toEqual([]);
    expect(casts(run(w, 0.2, pressE))).toHaveLength(1);
  });

  it('acelera o ataque básico enquanto dura, mais a cada nível', () => {
    /** Basic attacks in the seconds of the wind. */
    const attacks = (level: number, intent: Intent) => {
      const w = world({ ventoAFavor: level });
      w.player.hp = Infinity;
      sturdy(w, 6);
      step(w, intent, DT);
      let count = 0;
      for (let i = 0; i < Math.round(duration / DT); i++) {
        step(w, still, DT);
        count += w.events.filter((e) => e.type === 'attack').length;
      }
      return count;
    };
    const calm = duration / (BASIC_ATTACK.interval * (1 - BASIC_ATTACK.reductionPerAgilidade));
    expect(Math.abs(attacks(1, still) - calm)).toBeLessThanOrEqual(1);
    for (const level of LEVELS) {
      const expected = calm * (attackSpeed + attackSpeedPerLevel * (level - 1));
      expect(Math.abs(attacks(level, pressE) - expected), `nv. ${level}`).toBeLessThanOrEqual(1);
    }
  });
});

describe('Arqueiro na partida', () => {
  it('sem alvo no alcance nada dispara e a recarga fica guardada', () => {
    const w = world({ flechaPerfurante: 1, lequeDeFlechas: 1, tempestadeDeFlechas: 1 });
    const e = sturdy(w, 14.5);
    expect(run(w, 5, pressQ)).toEqual([]);
    expect(w.projectiles).toEqual([]);
    expect(Object.values(w.player.cooldowns).every((left) => left === 0)).toBe(true);
    e.pos.x = 8;
    const skills = casts(run(w, DT, pressQ)).map((c) => c.skill);
    expect(skills.sort()).toEqual(['flechaPerfurante', 'lequeDeFlechas', 'tempestadeDeFlechas']);
  });

  it('sem as skills não dispara nada', () => {
    const w = world({});
    sturdy(w, 3);
    expect(run(w, 5, { ...still, cast: [true, true] })).toEqual([]);
  });

  it('flechas, vento e recargas ficam parados durante uma escolha', () => {
    const w = world({ flechaPerfurante: 2, lequeDeFlechas: 2, tempestadeDeFlechas: 1, ventoAFavor: 1 });
    sturdy(w, 8);
    for (let i = 0; i < 6; i++) step(w, { ...still, cast: [true, true] }, DT);
    expect(w.projectiles).toHaveLength(7);
    const state = () => JSON.stringify([w.projectiles, w.buffs, w.zones, w.player]);
    const paused = state();
    w.status = 'choosing';
    for (let i = 0; i < 600; i++) step(w, { move: { x: 1, z: 0 }, cast: [true, true] }, DT);
    expect(state()).toBe(paused);
    w.status = 'playing';
    step(w, still, DT);
    expect(state()).not.toBe(paused);
  });

  it('o estado das skills sobrevive a JSON', () => {
    const w = world({ flechaPerfurante: 1, lequeDeFlechas: 1, tempestadeDeFlechas: 1, ventoAFavor: 1 });
    sturdy(w, 2);
    run(w, 5 * DT, { ...still, cast: [true, true] });
    const { rng: _, ...state } = w;
    expect(w.projectiles[0].hit).toHaveLength(1);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('desempenho', () => {
  it('300 criaturas com as quatro skills ficam abaixo de 4 ms por passo', () => {
    const w = world({ flechaPerfurante: 5, lequeDeFlechas: 5, tempestadeDeFlechas: 5, ventoAFavor: 5 });
    w.player.hp = Infinity;
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 2 + (i % 10);
      sturdy(w, r * Math.cos(angle), r * Math.sin(angle), KINDS[i % 3]);
    }
    const skills = new Set<SkillId>();
    const start = performance.now();
    for (let i = 0; i < 300; i++) {
      step(w, { ...still, cast: [true, true] }, DT);
      for (const c of casts(w.events)) skills.add(c.skill);
    }
    const average = (performance.now() - start) / 300;
    expect(skills.size).toBe(4);
    expect(w.enemies).toHaveLength(300);
    expect(average).toBeLessThan(4);
  });
});
