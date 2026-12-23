import { ARENA_RADIUS } from '../sim/data';
import type { Vec } from '../sim/types';

// The lay of the land: where the stream and the paths go and how high the hills are. Only
// numbers, for the painting and the shapes to follow. Up on the screen is -z.

/** Side of the square that the map covers, centred on the field, and its texels. */
export const LAND_SIZE = 208;
export const LAND_TEXELS = 512;
/** The map tells how far the edge of a path or of the stream is, up to this many units. */
export const EDGE_REACH = 3;

/** Points along a path or a stream. half is half of its width there, along how far it has come. */
export type Way = { x: number; z: number; half: number; along: number }[];

type Bend = [x: number, z: number, half: number];

/** Units between two points of a way. */
const PACE = 0.5;

/** A smooth curve through every bend. */
export function way(bends: Bend[]): Way {
  const points: Way = [];
  let along = 0;
  for (let i = 0; i + 1 < bends.length; i++) {
    const [a, b, c, d] = [bends[Math.max(0, i - 1)], bends[i], bends[i + 1], bends[Math.min(bends.length - 1, i + 2)]];
    const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / PACE);
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      const at = (n: 0 | 1 | 2) =>
        0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t
          + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      const [x, z, half] = [at(0), at(1), at(2)];
      const last = points.at(-1);
      if (last) along += Math.hypot(x - last.x, z - last.z);
      points.push({ x, z, half, along });
    }
  }
  return points;
}

/** Comes in from the west, passes above where the hero starts and widens into a pool. */
export const STREAM: Way = way([
  [-112, -62, 2], [-84, -49, 2], [-62, -35, 1.9], [-45, -31, 2.2], [-29, -22, 2.1], [-13, -16.5, 1.7], [0, -14.4, 1.6],
  [10.5, -11, 1.8], [19, -3.5, 1.7], [28, 5, 2.5], [38, 10.5, 4.4], [48, 15, 3], [60, 22, 1.9], [80, 31, 2], [112, 42, 2],
]);

/** The first one runs beside the hero's start and crosses the stream at the ford. */
export const PATHS: Way[] = [
  way([
    [-62, 92, 1.7], [-46, 62, 1.6], [-37, 45, 1.5], [-27, 29, 1.5], [-17, 15.5, 1.6], [-7.5, 5.6, 1.35], [1.5, -2.6, 1.25],
    [9.6, -11.5, 1.6], [16, -23, 1.4], [21.5, -36, 1.45], [30, -50, 1.5], [38, -66, 1.6], [50, -92, 1.7],
  ]),
  way([
    [-14.5, 12.6, 0.9], [-2, 12, 1], [12, 17, 1.1], [23, 28, 1.15], [31, 42, 1.2], [41, 58, 1.3], [58, 86, 1.4],
  ]),
  way([[-24, 25, 0.9], [-36, 15.5, 1.1], [-49, 8.5, 1.1], [-64, 3, 1.2], [-96, -8, 1.3]]),
];

/** Where the first path crosses the stream. */
export const FORD: Vec = { x: 9.3, z: -11.2 };

/** How far inside a way a point is, in units. Below 0 it is outside. */
export function inside(points: Way, x: number, z: number): number {
  const depthAt = (i: number) => points[i].half - Math.sqrt((x - points[i].x) ** 2 + (z - points[i].z) ** 2);
  let best = -Infinity;
  for (let i = 0; i < points.length; i += 24) best = Math.max(best, depthAt(i));
  // From one point to the next the depth changes by little more than a pace: far ones are jumped.
  for (let i = 0; i < points.length;) {
    const depth = depthAt(i);
    best = Math.max(best, depth);
    i += Math.max(1, Math.floor((best - depth) / (PACE * 1.5)));
  }
  return best;
}

export function insidePaths(x: number, z: number): number {
  let best = -Infinity;
  for (const path of PATHS) best = Math.max(best, inside(path, x, z));
  return best;
}

const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Places outside the arena where the land is level, for what lies there. */
export const CLEARINGS = [
  { x: -9, z: -67.4, r: 6.4 }, { x: -39.7, z: -52.2, r: 3 }, { x: 66.6, z: 1, r: 5.4 }, { x: -61.8, z: 24, r: 3.6 },
];

/** From 0 near the middle of a clearing to 1, border units past its edge. */
function clear(x: number, z: number, border: number): number {
  let least = 1;
  for (const place of CLEARINGS) least = Math.min(least, ramp(place.r, place.r + border, Math.hypot(x - place.x, z - place.z)));
  return least;
}

type Ledge = { away: number; high: number };

function measureLedge(a: number): Ledge {
  const away = 67.2 + 1.7 * Math.sin(a * 3 + 1) + Math.sin(a * 7 + 2) + 0.5 * Math.sin(a * 17);
  const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
  // Only where its face can be seen from the camera.
  const seen = ramp(-0.2, -0.5, z / away);
  if (!seen) return { away, high: 0 };
  const comes = Math.min(1, Math.max(0, 0.72 + 0.7 * Math.sin(a * 4 - 0.4) + 0.35 * Math.sin(a * 9)));
  return { away, high: 2.3 * comes * seen * clear(x, z, 3) * ramp(-1, -4.5, insidePaths(x, z)) * ramp(-1, -5, inside(STREAM, x, z)) };
}

const LEDGES = 1024;
const ledges: Ledge[] = [];

/** Around the arena the land goes up by a step, that comes and goes: how far it is and how high. */
export function ledgeAt(a: number): Ledge {
  const at = ((Math.round((a / (Math.PI * 2)) * LEDGES) % LEDGES) + LEDGES) % LEDGES;
  return (ledges[at] ??= measureLedge((at / LEDGES) * Math.PI * 2));
}

/**
 * Height of the land. The arena is flat; steps and hills close it all around, open where the
 * stream and the paths go through, and low towards the camera, where they would hide the match.
 */
export function heightAt(x: number, z: number, ledge = ledgeAt(Math.atan2(z, x))): number {
  const r = Math.hypot(x, z);
  if (r <= ARENA_RADIUS + 1.5) return 0;
  const a = Math.atan2(z, x);
  const round = 4.4 + 1.6 * Math.sin(a * 3 + 0.8) + 1.2 * Math.sin(a * 7 + r * 0.06) + 0.7 * Math.sin(a * 15 - r * 0.1);
  const near = 1 - 0.68 * ramp(0.1, 0.65, z / r);
  const gap = ramp(-1.2, -9, inside(STREAM, x, z)) * (0.2 + 0.8 * ramp(-0.5, -7, insidePaths(x, z)));
  return ledge.high * ramp(ledge.away - 0.1, ledge.away + 0.45, r) + round * near * gap * clear(x, z, 7) * ramp(ledge.away - 2, ledge.away + 16, r);
}

/** Writes how far inside a way each texel is into one channel of the map. 128 is the edge. */
export function drawWay(texels: Uint8Array, channel: number, points: Way): void {
  const perTexel = LAND_SIZE / LAND_TEXELS;
  const column = (value: number) => Math.min(LAND_TEXELS - 1, Math.max(0, Math.round((value / LAND_SIZE + 0.5) * LAND_TEXELS - 0.5)));
  for (const { x, z, half } of points) {
    const reach = half + EDGE_REACH;
    const [left, right] = [column(x - reach), column(x + reach)];
    for (let row = column(z - reach); row <= column(z + reach); row++) {
      const dz = (row + 0.5) * perTexel - LAND_SIZE / 2 - z;
      for (let col = left; col <= right; col++) {
        const dx = (col + 0.5) * perTexel - LAND_SIZE / 2 - x;
        const away = dx * dx + dz * dz;
        if (away > reach * reach) continue;
        const depth = half - Math.sqrt(away);
        const value = 128 + Math.round((127 * Math.min(EDGE_REACH, depth)) / EDGE_REACH);
        const at = (row * LAND_TEXELS + col) * 4 + channel;
        if (value > texels[at]) texels[at] = value;
      }
    }
  }
}
