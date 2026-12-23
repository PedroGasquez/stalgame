import { STEP } from '../src/clock';
import { ARENA_RADIUS, DENSITY_RADIUS } from '../src/sim/data';
import { choose } from '../src/sim/progression';
import { createRng } from '../src/sim/rng';
import type { Intent, Vec, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

/** Seconds between two decisions, about the reaction time of a person. */
const REACTION = 0.2;
/** It runs away while a creature is this close, and collects items otherwise. */
const DANGER_DISTANCE = 4;
/** This close to the edge it also steers back to the centre, so it is not cornered. */
const EDGE = 8;

export type Result = {
  seed: number;
  time: number;
  baseLevel: number;
  /** Second at which base level 5 was reached, or null. */
  levelFiveAt: number | null;
  kills: number;
  maxHit: number;
  won: boolean;
};

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

function nearest<T extends { pos: Vec }>(items: T[], from: Vec): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (!best || distance(item.pos, from) < distance(best.pos, from)) best = item;
  }
  return best;
}

/** Runs from the centre of the nearest group; with nobody close, walks to the nearest item. */
function decideMove({ player, enemies, drops }: World): Vec {
  const { pos } = player;
  const threat = nearest(enemies, pos);
  if (!threat || distance(threat.pos, pos) > DANGER_DISTANCE) {
    const drop = nearest(drops, pos);
    return drop ? { x: drop.pos.x - pos.x, z: drop.pos.z - pos.z } : { x: 0, z: 0 };
  }
  const group = enemies.filter((e) => distance(e.pos, threat.pos) <= DENSITY_RADIUS);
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

/** Plays a whole match with the real rules. The same seed always gives the same result. */
export function playMatch(seed: number): Result {
  const w = createWorld(seed);
  const rng = createRng(seed + 1_000_000); // its own, so its choices do not disturb the match
  // The skills are held down: they go off as soon as they are ready and have a target.
  const intent: Intent = { move: { x: 0, z: 0 }, cast: [true, true] };
  let levelFiveAt: number | null = null;
  let decideAt = 0;
  while (w.status === 'playing' || w.status === 'choosing') {
    if (w.status === 'choosing') {
      choose(w, Math.floor(rng() * w.pending[0].length));
      continue;
    }
    if (w.time >= decideAt) {
      intent.move = decideMove(w);
      decideAt = w.time + REACTION;
    }
    step(w, intent, STEP);
    if (levelFiveAt === null && w.player.baseLevel >= 5) levelFiveAt = w.time;
  }
  const { kills, maxHit } = w.stats;
  return { seed, time: w.time, baseLevel: w.player.baseLevel, levelFiveAt, kills, maxHit, won: w.status === 'won' };
}
