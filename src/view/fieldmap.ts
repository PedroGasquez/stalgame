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
function way(bends: Bend[]): Way {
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
  let best = -Infinity;
  for (const p of points) best = Math.max(best, p.half - Math.hypot(x - p.x, z - p.z));
  return best;
}

export const insidePaths = (x: number, z: number) => Math.max(...PATHS.map((path) => inside(path, x, z)));

const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Height of the land. The arena is flat; hills close it all around, open where the stream and
 * the paths go through, and low towards the camera, where they would hide the match.
 */
export function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= ARENA_RADIUS + 1.5) return 0;
  const a = Math.atan2(z, x);
  const round = 5.2 + 1.9 * Math.sin(a * 3 + 0.8) + 1.3 * Math.sin(a * 7 + r * 0.06) + 0.7 * Math.sin(a * 15 - r * 0.1);
  const near = 1 - 0.68 * ramp(0.1, 0.65, z / r);
  const gap = ramp(-1.2, -9, inside(STREAM, x, z)) * (0.2 + 0.8 * ramp(-0.5, -7, insidePaths(x, z)));
  return round * near * gap * ramp(ARENA_RADIUS + 1.5, ARENA_RADIUS + 17, r);
}

/** Writes how far inside a way each texel is into one channel of the map. 128 is the edge. */
export function drawWay(texels: Uint8Array, channel: number, points: Way): void {
  const perTexel = LAND_SIZE / LAND_TEXELS;
  const column = (value: number) => Math.min(LAND_TEXELS - 1, Math.max(0, Math.round((value / LAND_SIZE + 0.5) * LAND_TEXELS - 0.5)));
  for (const { x, z, half } of points) {
    const reach = half + EDGE_REACH;
    for (let row = column(z - reach); row <= column(z + reach); row++) {
      const dz = (row + 0.5) * perTexel - LAND_SIZE / 2 - z;
      for (let col = column(x - reach); col <= column(x + reach); col++) {
        const dx = (col + 0.5) * perTexel - LAND_SIZE / 2 - x;
        const depth = half - Math.sqrt(dx * dx + dz * dz);
        const value = Math.round(128 + (127 * Math.max(-EDGE_REACH, Math.min(EDGE_REACH, depth))) / EDGE_REACH);
        const at = (row * LAND_TEXELS + col) * 4 + channel;
        if (value > texels[at]) texels[at] = value;
      }
    }
  }
}
