// Walking in Vila Retalho. Pure, like src/sim: no DOM, no three.js, no clock.
import { HERO, HERO_RADIUS } from '../sim/data';
import type { Vec } from '../sim/types';
import { OBSTACLES, PLACES, VILLAGE, type PlaceId } from './map';

export type Village = {
  pos: Vec;
  /** Who can be talked to now: the nearest within reach. */
  near: PlaceId | null;
  /** Points still to walk through after walkTo. Empty when the hero is not being led. */
  path: Vec[];
};

/** The pace of the hero at the start of a match. */
const SPEED = HERO.speed * (1 + HERO.speedPerAgilidade * HERO.startingStat);
/** Houses and people, grown by the body of the hero: the hero is then a point. */
const SOLIDS = [...OBSTACLES, ...PLACES.filter((p) => p.radius > 0)].map(({ pos, radius }) => ({
  pos,
  radius: radius + HERO_RADIUS,
}));
const EDGE = { x: VILLAGE.half.x - HERO_RADIUS, z: VILLAGE.half.z - HERO_RADIUS };
/** Side of a square of the grid that paths are found on. */
const CELL = 0.5;
const COLUMNS = Math.floor((EDGE.x * 2) / CELL) + 1;
const ROWS = Math.floor((EDGE.z * 2) / CELL) + 1;
/** Room a path leaves beside what it goes around. */
const CLEAR = 0.05;

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

const inside = (p: Vec) => ({
  x: Math.min(EDGE.x, Math.max(-EDGE.x, p.x)),
  z: Math.min(EDGE.z, Math.max(-EDGE.z, p.z)),
});

/** Room is how much farther than touching it has to be from everything. */
const open = (p: Vec, room = 0) =>
  Math.abs(p.x) <= EDGE.x &&
  Math.abs(p.z) <= EDGE.z &&
  SOLIDS.every((o) => distance(o.pos, p) >= o.radius + room - 1e-7);

/** Pushes a point straight out of what it is in, which is what slides it along. Null when wedged. */
function pushOut(point: Vec): Vec | null {
  let p = inside(point);
  for (let i = 0; i < 16; i++) {
    for (const o of SOLIDS) {
      const d = distance(o.pos, p);
      if (d >= o.radius || d === 0) continue;
      p = { x: o.pos.x + ((p.x - o.pos.x) * o.radius) / d, z: o.pos.z + ((p.z - o.pos.z) * o.radius) / d };
    }
    p = inside(p);
    if (open(p)) return p;
  }
  return null;
}

/** The point itself, or the free one closest to it; among equals, the one closest to `from`. */
function freeNear(point: Vec, from: Vec): Vec {
  const start = inside(point);
  if (open(start, CLEAR)) return start;
  for (let r = 0.1; ; r += 0.1) {
    let best: Vec | null = null;
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const p = { x: start.x + Math.cos(angle) * r, z: start.z + Math.sin(angle) * r };
      if (open(p, CLEAR) && (!best || distance(p, from) < distance(best, from))) best = p;
    }
    if (best) return best;
  }
}

/** Whether the straight line between two points is walkable. */
function clear(a: Vec, b: Vec): boolean {
  const x = b.x - a.x;
  const z = b.z - a.z;
  const length = x * x + z * z;
  return SOLIDS.every((o) => {
    const t = length ? Math.min(1, Math.max(0, ((o.pos.x - a.x) * x + (o.pos.z - a.z) * z) / length)) : 0;
    return Math.hypot(a.x + x * t - o.pos.x, a.z + z * t - o.pos.z) >= o.radius;
  });
}

const cellPos = (i: number) => ({ x: -EDGE.x + (i % COLUMNS) * CELL, z: -EDGE.z + Math.floor(i / COLUMNS) * CELL });

/** A* on the grid, then only the corners that are needed. Empty when there is no way. */
function findPath(from: Vec, to: Vec): Vec[] {
  if (clear(from, to)) return [to];
  const size = COLUMNS * ROWS;
  const cost = new Array<number>(size).fill(Infinity);
  const back = new Array<number>(size).fill(-1);
  const waiting = new Map<number, number>();
  const visit = (cell: number, total: number, parent: number) => {
    if (total >= cost[cell]) return;
    cost[cell] = total;
    back[cell] = parent;
    waiting.set(cell, total + distance(cellPos(cell), to));
  };
  for (let i = 0; i < size; i++) {
    const p = cellPos(i);
    if (distance(p, from) <= CELL * 2 && open(p) && clear(from, p)) visit(i, distance(from, p), -1);
  }
  while (waiting.size) {
    let cell = -1;
    let score = Infinity;
    for (const [candidate, estimate] of waiting) {
      if (estimate < score) [cell, score] = [candidate, estimate];
    }
    waiting.delete(cell);
    const pos = cellPos(cell);
    if (distance(pos, to) <= CELL * 2 && clear(pos, to)) {
      const points = [to];
      for (let c = cell; c >= 0; c = back[c]) points.unshift(cellPos(c));
      return straighten(from, points);
    }
    const column = cell % COLUMNS;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const next = cell + dx + dz * COLUMNS;
        if (next === cell || next < 0 || next >= size || column + dx < 0 || column + dx >= COLUMNS) continue;
        const p = cellPos(next);
        if (open(p, CLEAR) && clear(pos, p)) visit(next, cost[cell] + distance(pos, p), cell);
      }
    }
  }
  return [];
}

/** Skips every point that can be walked past in a straight line. */
function straighten(from: Vec, points: Vec[]): Vec[] {
  const path: Vec[] = [];
  let at = from;
  let i = 0;
  while (i < points.length) {
    let far = i;
    for (let j = points.length - 1; j > i; j--) {
      if (clear(at, points[j])) {
        far = j;
        break;
      }
    }
    at = points[far];
    path.push(at);
    i = far + 1;
  }
  return path;
}

function updateNear(village: Village): void {
  let near: PlaceId | null = null;
  let best = Infinity;
  for (const place of PLACES) {
    const d = distance(place.pos, village.pos);
    if (d <= place.reach && d < best) [near, best] = [place.id, d];
  }
  village.near = near;
}

export function createVillage(pos: Vec = VILLAGE.start): Village {
  const village: Village = { pos: freeNear(pos, VILLAGE.start), near: null, path: [] };
  updateNear(village);
  return village;
}

/**
 * Leads the hero to a point, or as close to it as can be stood on (a resident, say). The next steps
 * walk there; any move of the player gives it up.
 */
export function walkTo(village: Village, pos: Vec): void {
  village.path = findPath(village.pos, freeNear(pos, village.pos));
}

/** Where `length` units of the path end, dropping the points passed. */
function advance(village: Village, length: number): Vec {
  let at = village.pos;
  while (village.path.length) {
    const next = village.path[0];
    const d = distance(at, next);
    if (d > length) return { x: at.x + ((next.x - at.x) * length) / d, z: at.z + ((next.z - at.z) * length) / d };
    length -= d;
    at = next;
    village.path.shift();
  }
  return at;
}

/** move longer than 1 is normalised; shorter vectors (analog stick) keep their magnitude. */
export function stepVillage(village: Village, move: Vec, dt: number): void {
  const length = Math.hypot(move.x, move.z);
  const { pos } = village;
  if (length) {
    village.path = [];
    const step = (SPEED * dt) / Math.max(1, length);
    const next = pushOut({ x: pos.x + move.x * step, z: pos.z + move.z * step });
    // Wedged between two things, or thrown backwards by them, it stays where it was: no trembling.
    if (next && (next.x - pos.x) * move.x + (next.z - pos.z) * move.z > 0) village.pos = next;
  } else if (village.path.length) {
    village.pos = advance(village, SPEED * dt);
  }
  updateNear(village);
}
