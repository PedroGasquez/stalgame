import { describe, expect, it } from 'vitest';
import { ENEMIES, SKILLS } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { updateSkills } from '../src/sim/skills';
import type { ClassId, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
const { cooldown, radius, mult, multPerLevel } = SKILLS.lampejo;

function world(level?: number, classId: ClassId = 'aprendiz'): World {
  const w = createWorld(1);
  w.player.classId = classId;
  if (level !== undefined) w.player.skills = { lampejo: level };
  return w;
}

/** A creature that will not die during the test. */
function sturdy(w: World, x: number, z = 0) {
  const e = spawnEnemy(w, 'bulim', { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

/** Runs only the skills, so nothing moves or attacks. Returns every event emitted. */
function run(w: World, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.events.length = 0;
    updateSkills(w, still, DT);
    events.push(...w.events);
  }
  return events;
}

const casts = (events: GameEvent[]) => events.filter((e) => e.type === 'cast');
const damage = (events: GameEvent[]) => events.filter((e) => e.type === 'damage');

describe('Lampejo', () => {
  it('acerta uma vez cada criatura em volta e avisa onde aconteceu', () => {
    const w = world(1);
    w.player.pos = { x: 5, z: -2 };
    const near = [sturdy(w, 6, -2), sturdy(w, 5, 0), sturdy(w, 5 - radius, -2)];
    sturdy(w, 5 + radius + ENEMIES.bulim.radius + 0.1, -2);
    const events = run(w, DT);
    expect(casts(events)).toEqual([{ type: 'cast', skill: 'lampejo', pos: { x: 5, z: -2 } }]);
    expect(damage(events).map((e) => e.enemyId)).toEqual(near.map((e) => e.id));
    expect(near.map((e) => e.pos)).toEqual([{ x: 6, z: -2 }, { x: 5, z: 0 }, { x: 5 - radius, z: -2 }]); // no push
  });

  it('dispara sozinho, uma vez por recarga', () => {
    const w = world(1);
    sturdy(w, 1);
    expect(casts(run(w, cooldown - 0.1))).toHaveLength(1);
    expect(casts(run(w, 0.2))).toHaveLength(1);
  });

  it('sem criatura ao alcance, espera pronto', () => {
    const w = world(1);
    const e = sturdy(w, radius + ENEMIES.bulim.radius + 0.1);
    expect(run(w, 1)).toEqual([]);
    expect(w.player.cooldowns.lampejo ?? 0).toBe(0);
    e.pos.x = radius + ENEMIES.bulim.radius - 0.1; // the body already touches the flash
    expect(casts(run(w, DT))).toHaveLength(1);
  });

  it('criatura já morta não dispara', () => {
    const w = world(1);
    sturdy(w, 1).hp = 0;
    expect(run(w, 1)).toEqual([]);
  });

  it('quem não aprendeu não usa', () => {
    const w = world();
    sturdy(w, 1);
    expect(run(w, 1)).toEqual([]);
  });

  it('cada nível aumenta o dano', () => {
    const amount = (level: number) => {
      const w = world(level);
      w.rng = () => 0.5; // multiplier 1, no crit
      w.player.baseLevel = 20; // large numbers, so rounding does not matter
      sturdy(w, 1);
      return damage(run(w, DT))[0].amount;
    };
    expect(amount(5) / amount(1)).toBeCloseTo((mult + 4 * multPerLevel) / mult, 1);
  });

  it.each(['espadachim', 'mago', 'arqueiro'] as ClassId[])('continua depois de virar %s', (classId) => {
    const w = world(2, classId);
    sturdy(w, 1);
    expect(casts(run(w, DT))).toMatchObject([{ skill: 'lampejo' }]);
  });
});
