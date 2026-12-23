import { STEP } from '../src/clock';
import { ARENA_RADIUS, CLASSES, DENSITY_RADIUS } from '../src/sim/data';
import { choose } from '../src/sim/progression';
import { createRng } from '../src/sim/rng';
import type { CardId, ClassId, Intent, Vec, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

/** Seconds between two decisions, about the reaction time of a person. */
const REACTION = 0.2;
/**
 * How far from the nearest creature it likes to be, in units. Closer than flee it runs away; farther than
 * chase it walks up to the creature; in between it is free to collect items.
 * The classes that hit from afar never have to come closer, and 4 units leave time to react even to a Relojim
 * (7 units/s, so half a second). An Espadachim cuts up to 3 units away and is touched at about 1, so it does
 * what a person does with a short sword: steps in until the blade reaches, and steps back while the creature
 * still has more than 1 unit to go, which is what the hero walks in one reaction (5 units/s x 0.2 s).
 */
const DISTANCE: Record<ClassId, { flee: number; chase: number }> = {
  aprendiz: { flee: 4, chase: Infinity },
  espadachim: { flee: 2.4, chase: 3 },
  mago: { flee: 4, chase: Infinity },
  arqueiro: { flee: 4, chase: Infinity },
};
/** It does not go after a creature farther than this, and collects items instead. */
const SIGHT = 7;
/** This close to the edge it also steers back to the centre, so it is not cornered. */
const EDGE = 8;

export type Result = {
  seed: number;
  classId: ClassId;
  time: number;
  baseLevel: number;
  classLevel: number;
  /** Seconds at which class levels 10 and 15 were reached, or null. */
  classTenAt: number | null;
  classFifteenAt: number | null;
  kills: number;
  maxHit: number;
  won: boolean;
  /** Cards picked up, equipped or not. */
  cardsFound: number;
};

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

function nearest<T extends { pos: Vec }>(items: T[], from: Vec): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (!best || distance(item.pos, from) < distance(best.pos, from)) best = item;
  }
  return best;
}

/**
 * Keeps the distance of its class from the angry creatures. With none close it takes a card, else the nearest
 * item, and with nothing on the ground goes after a calm one.
 */
function decideMove({ player, enemies, drops }: World): Vec {
  const { pos } = player;
  const angry = enemies.filter((e) => !e.calm);
  const threat = nearest(angry, pos);
  const gap = threat ? distance(threat.pos, pos) : Infinity;
  const { flee, chase } = DISTANCE[player.classId];
  if (threat && gap > chase && gap < SIGHT) return { x: threat.pos.x - pos.x, z: threat.pos.z - pos.z };
  if (!threat || gap > flee) {
    const cards = drops.filter((d) => d.kind === 'carta');
    let goal = nearest(cards.length ? cards : drops, pos)?.pos;
    if (!goal) {
      const prey = nearest(enemies.filter((e) => e.calm), pos);
      if (prey && distance(prey.pos, pos) > CLASSES[player.classId].attack.range - 1) goal = prey.pos;
    }
    return goal ? { x: goal.x - pos.x, z: goal.z - pos.z } : { x: 0, z: 0 };
  }
  const group = angry.filter((e) => distance(e.pos, threat.pos) <= DENSITY_RADIUS);
  const centre = { x: 0, z: 0 };
  for (const e of group) {
    centre.x += e.pos.x / group.length;
    centre.z += e.pos.z / group.length;
  }
  const away = distance(centre, pos) || 1;
  const move = { x: (pos.x - centre.x) / away, z: (pos.z - centre.z) / away };
  const fromMiddle = Math.hypot(pos.x, pos.z);
  if (fromMiddle > ARENA_RADIUS - EDGE) {
    move.x -= pos.x / fromMiddle;
    move.z -= pos.z / fromMiddle;
  }
  return move;
}

/** The card of the wanted class, or any card when the choice is another. */
function pickCard({ pending }: World, classId: ClassId, rng: () => number): number {
  const wanted = pending[0].findIndex(({ id }) => id === `class:${classId}`);
  return wanted >= 0 ? wanted : Math.floor(rng() * pending[0].length);
}

/** Plays a whole match with the real rules. The same seed and class always give the same result. */
export function playMatch(seed: number, classId: ClassId, cards: CardId[] = []): Result {
  const w = createWorld(seed, cards);
  const rng = createRng(seed + 1_000_000); // its own, so its choices do not disturb the match
  // The skills are held down: they go off as soon as they are ready and have a target.
  const intent: Intent = { move: { x: 0, z: 0 }, cast: [true, true] };
  let classTenAt: number | null = null;
  let classFifteenAt: number | null = null;
  let decideAt = 0;
  let cardsFound = 0;
  while (w.status === 'playing' || w.status === 'choosing') {
    if (w.status === 'choosing') {
      choose(w, pickCard(w, classId, rng));
      continue;
    }
    if (w.time >= decideAt) {
      intent.move = decideMove(w);
      decideAt = w.time + REACTION;
    }
    step(w, intent, STEP);
    cardsFound += w.events.filter((e) => e.type === 'cardFound').length;
    if (w.player.classLevel >= 10) classTenAt ??= w.time;
    if (w.player.classLevel >= 15) classFifteenAt ??= w.time;
  }
  const { baseLevel, classLevel } = w.player;
  const { kills, maxHit } = w.stats;
  const won = w.status === 'won';
  return { seed, classId, time: w.time, baseLevel, classLevel, classTenAt, classFifteenAt, kills, maxHit, won, cardsFound };
}
