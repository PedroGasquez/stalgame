import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Vec } from '../sim/types';
import { PLACES, type PlaceId } from '../village/map';
import { way } from './fieldmap';
import { type Lamp, WARM, warmth } from './villagebuild';
import { type Weave, WEAVES } from './villagepaint';
import { LOW_SUN } from './villageshaders';

// The ground of Vila Retalho is a blanket of scraps, spread over the grass. A round flower is sewn
// in its middle, around the well, and a ribbon leaves it for each place, in the colour of the place.

export type Cloth = {
  color: number;
  weave?: Weave;
  print?: number;
  /** Units that the picture of the weave covers, and how much it is turned. */
  size?: number;
  turn?: number;
  /** How round it is between its seams, and how much its stitches are seen, from 0 to 1. */
  puff?: number;
  stitch?: number;
};

/** The colour of each place: of its ribbon, its rug, its lamp and its sign. */
export const COLOR_OF: Record<PlaceId, number> = {
  dedal: 0xc4573a, alfinete: 0xc25a78, retros: 0x4f8f5c, mural: 0x4a78a8, portao: 0xdfa23a, botao: 0x3f9a96, fita: 0x8a68ad, bulim: 0xd9824a,
};
const PLACE = Object.fromEntries(PLACES.map(({ id, pos }) => [id, pos])) as Record<PlaceId, Vec>;

const TAU = Math.PI * 2;
/** The well, and the rings of the flower around it. */
export const MIDDLE: Vec = { x: 0, z: -0.5 };
const FLOWER = { heart: 1.45, petals: 2.2, tips: 4.2, edge: 4.75 };
/** Largest side of a square of the mesh: the light of the lamps is measured at its corners. */
const CELL = 0.72;

const away = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.z - a.z);
const middle = (a: Vec, b: Vec, t = 0.5): Vec => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const along = (a: Vec, b: Vec): Vec[] => {
  const steps = Math.max(1, Math.ceil(away(a, b) / CELL));
  return Array.from({ length: steps + 1 }, (_, i) => middle(a, b, i / steps));
};
const onCircle = (centre: Vec, r: number, a: number): Vec => ({ x: centre.x + Math.sin(a) * r, z: centre.z + Math.cos(a) * r });

/** Pieces of cloth sewn on the ground, in one mesh (quiltMaterial). */
export class Quilt {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly dyes: number[] = [];
  private readonly prints: number[] = [];
  private readonly kinds: number[] = [];
  private readonly pieces: number[] = [];
  private readonly rises: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly lamps: Lamp[]) {}

  /**
   * A piece between two lines that run side by side, with as many points each. What is sewn over
   * another needs a higher layer. A loop has no seam where it closes.
   */
  sew(left: Vec[], right: Vec[], cloth: Cloth, layer = 0, loop = false): void {
    const { color, weave = 'linen', print = 0, size = 1.6, turn = 0, puff = 1, stitch = 1 } = cloth;
    const rows = left.length;
    const wide = Math.max(...left.map((point, i) => away(point, right[i])));
    const cells = Math.max(1, Math.ceil(wide / CELL));
    const line = left.map((point, i) => middle(point, right[i]));
    const run = [loop ? 9 : 0];
    for (let i = 1; i < rows; i++) run.push(run[i - 1] + away(line[i - 1], line[i]));
    const total = run[rows - 1] + (loop ? 9 : 0);
    const base = this.positions.length / 3;
    const [cos, sin] = [Math.cos(turn) / size, Math.sin(turn) / size];
    for (let row = 0; row < rows; row++) {
      const [a, b] = [left[row], right[row]];
      const width = away(a, b);
      const [from, to] = [line[Math.max(0, row - 1)], line[Math.min(rows - 1, row + 1)]];
      const long = away(from, to) || 1;
      const rise = [-((to.x - from.x) * LOW_SUN.x + (to.z - from.z) * LOW_SUN.z) / long, width ? -((b.x - a.x) * LOW_SUN.x + (b.z - a.z) * LOW_SUN.z) / width : 0];
      for (let cell = 0; cell <= cells; cell++) {
        const t = cell / cells;
        const { x, z } = middle(a, b, t);
        this.positions.push(x, layer * 0.006, z);
        this.uvs.push(x * cos + z * sin, z * cos - x * sin);
        this.dyes.push(color >> 16, (color >> 8) & 255, color & 255, puff * 255);
        this.prints.push(print >> 16, (print >> 8) & 255, print & 255, stitch * 255);
        this.kinds.push(WEAVES.indexOf(weave), Math.min(255, warmth(this.lamps, x, 0, z, 0, 1, 0) * WARM), 0, 0);
        this.pieces.push(run[row], width * t, total, width);
        this.rises.push(...rise);
        if (!row || !cell) continue;
        const here = base + row * (cells + 1) + cell;
        const before = here - cells - 1;
        this.index.push(before - 1, here - 1, before, before, here - 1, here);
      }
    }
  }

  /** Four corners, in turn. */
  patch(corners: Vec[], cloth: Cloth, layer = 0): void {
    const [a, b, c, d] = corners;
    const steps = Math.max(1, Math.ceil(Math.max(away(a, b), away(d, c)) / CELL));
    const line = (from: Vec, to: Vec) => Array.from({ length: steps + 1 }, (_, i) => middle(from, to, i / steps));
    this.sew(line(a, b), line(d, c), cloth, layer);
  }

  /** A flat ring, whole or a part of it. */
  ring(centre: Vec, inner: number, outer: number, cloth: Cloth, layer = 0, from = 0, to = TAU): void {
    const steps = Math.max(2, Math.ceil(((to - from) * outer) / (outer < 2 ? 0.3 : 0.5)));
    const arc = (r: number) => Array.from({ length: steps + 1 }, (_, i) => onCircle(centre, r, from + ((to - from) * i) / steps));
    this.sew(arc(inner), arc(outer), cloth, layer, to - from > TAU - 0.01);
  }

  shape(): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    made.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    made.setAttribute('dye', new THREE.BufferAttribute(Uint8Array.from(this.dyes), 4, true));
    made.setAttribute('print', new THREE.BufferAttribute(Uint8Array.from(this.prints), 4, true));
    made.setAttribute('kind', new THREE.BufferAttribute(Uint8Array.from(this.kinds), 4));
    made.setAttribute('piece', new THREE.Float32BufferAttribute(this.pieces, 4));
    made.setAttribute('rise', new THREE.Float32BufferAttribute(this.rises, 2));
    made.setIndex(this.index);
    return made;
  }
}

// ---------------------------------------------------------------- the blanket

const SIDE = 2.15;
const [COLUMNS, ROWS] = [14, 11];
const [LEFT, TOP] = [-15.05, -12.4];
const CREAM = 0xe9d8b0;

/** Whether there is a scrap in this square. The blanket is still growing, and lets the road to the valley out. */
export function hasScrap(column: number, row: number): boolean {
  if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) return false;
  if (!row && column >= 8 && column <= 10) return false;
  if (row === ROWS - 1 && (column < 2 || column > 11 || column === 5)) return false;
  return !((column === 0 && row > 7) || (column === COLUMNS - 1 && (row > 7 || row < 1)));
}

/** Units inside the blanket, less than 0 outside of it. */
export function insideBlanket(x: number, z: number): number {
  const [column, row] = [Math.floor((x - LEFT) / SIDE), Math.floor((z - TOP) / SIDE)];
  const here = hasScrap(column, row);
  let nearest = Infinity;
  // To the closest square of the other kind.
  for (let i = -1; i <= COLUMNS; i++) {
    for (let j = -1; j <= ROWS; j++) {
      if (hasScrap(i, j) === here) continue;
      const dx = Math.max(LEFT + i * SIDE - x, 0, x - LEFT - (i + 1) * SIDE);
      const dz = Math.max(TOP + j * SIDE - z, 0, z - TOP - (j + 1) * SIDE);
      nearest = Math.min(nearest, dx * dx + dz * dz);
    }
  }
  return here ? Math.sqrt(nearest) : -Math.sqrt(nearest);
}

/** Calm cloths, so that whoever walks on them is always seen, leaning to the colour of the place next to them. */
const CALM = [0xdcc79c, 0xd2b78a, 0xcbbd92, 0xe0cda6, 0xc9b58f];
const LEAN: { at: Vec; colors: number[] }[] = [
  { at: { x: -8.5, z: -4 }, colors: [0xd6a684, 0xcf9a7c, 0xdcb48c, 0xc99a86] },
  { at: { x: -2, z: -8 }, colors: [0xdcaea0, 0xd8a5a4, 0xe2c0a8, 0xcfa3a8] },
  { at: { x: 9.5, z: -4 }, colors: [0xb4bd8a, 0xc2c696, 0xa9b688, 0xd0c793] },
  { at: { x: 4, z: -8.5 }, colors: [0xaebcb4, 0xc3c7ae, 0xd9c48a, 0xa8b7b8] },
  { at: { x: -9, z: 5 }, colors: [0xa9c0b0, 0xb9c8ac, 0xd4c698, 0x9fb9b2] },
  { at: { x: 9, z: 5 }, colors: [0xc4aeb8, 0xcdb9b4, 0xd9c3a4, 0xb8a6ba] },
];
const PRINTED: Weave[] = ['dots', 'plaid', 'flowers', 'stripes', 'linen', 'linen', 'linen'];

const shade = (color: number, by: number) => {
  const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255].map((value) => Math.max(0, Math.min(255, Math.round(value * by))));
  return (r << 16) | (g << 8) | b;
};
const blend = (a: number, b: number, t: number) => {
  const at = (shift: number) => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t);
  return (at(16) << 16) | (at(8) << 8) | at(0);
};

/** The ribbons from the flower to each place, and how wide they are to each side. */
const RIBBONS: { to: PlaceId; bends: [number, number][]; half: number }[] = [
  { to: 'portao', bends: [[2.4, -3.6], [4.4, -5.5], [5.7, -7.6], [5.9, -10.6]], half: 0.86 },
  { to: 'mural', bends: [[1.0, -4.3], [1.9, -5.7], [2.35, -7.2]], half: 0.62 },
  { to: 'dedal', bends: [[-3.9, -1.1], [-5.2, -1.5], [-6.3, -2.4]], half: 0.62 },
  { to: 'retros', bends: [[4.1, -0.9], [6.3, -0.9], [8.5, -1.7]], half: 0.62 },
  { to: 'botao', bends: [[-3.2, 2.2], [-4.7, 3.7], [-6.2, 4.6]], half: 0.55 },
  { to: 'fita', bends: [[3.5, 1.9], [5.1, 3.4], [6.7, 4.2]], half: 0.55 },
];

/** Numbers of the hopscotch, as lines on a board 2 wide and 3 tall. */
const DIGITS: Record<string, [number, number][][]> = {
  1: [[[0.4, 0.7], [1, 0], [1, 3]]],
  2: [[[0, 0.7], [0.5, 0], [1.6, 0.1], [1.8, 0.9], [0, 3], [2, 3]]],
  3: [[[0, 0.2], [1.5, 0], [1.8, 0.8], [0.8, 1.4], [1.9, 2], [1.5, 3], [0, 2.8]]],
  4: [[[1.4, 3], [1.4, 0], [0, 2], [2, 2]]],
  5: [[[1.8, 0], [0.2, 0], [0.1, 1.3], [1.5, 1.2], [1.9, 2.1], [1.3, 3], [0, 2.8]]],
  6: [[[1.6, 0], [0.4, 1], [0.1, 2.3], [1, 3], [1.9, 2.2], [1.2, 1.4], [0.2, 2]]],
  7: [[[0, 0], [2, 0], [0.8, 3]]],
  8: [[[1, 1.4], [0.2, 0.7], [1, 0], [1.8, 0.7], [1, 1.4], [0, 2.2], [1, 3], [2, 2.2], [1, 1.4]]],
};

/** Grandmothers' game: squares in a row, one foot in some and two in the others, and the sky at the end. */
function hopscotch(quilt: Quilt): void {
  const [origin, turn, unit] = [{ x: -9.4, z: 8.4 }, 0.16, 0.86];
  const at = (u: number, v: number): Vec => ({ x: origin.x + (u * Math.cos(turn) + v * Math.sin(turn)) * unit, z: origin.z + (v * Math.cos(turn) - u * Math.sin(turn)) * unit });
  const tints = [0xd98a5a, 0x5f9f9c, 0xd9b04a, 0xb9718a];
  const square = (u: number, v: number, name: string, tint: number) => {
    quilt.patch([at(u + 0.03, v + 0.03), at(u + 0.03, v + 0.97), at(u + 0.97, v + 0.97), at(u + 0.97, v + 0.03)], { color: 0xf0e2bd, puff: 0.6, stitch: 0 }, 3);
    quilt.patch([at(u + 0.13, v + 0.13), at(u + 0.13, v + 0.87), at(u + 0.87, v + 0.87), at(u + 0.87, v + 0.13)], { color: tint, weave: 'linen', puff: 0.7, stitch: 0 }, 4);
    for (const stroke of DIGITS[name]) {
      const points = stroke.map(([x, y]) => [u + 0.33 + x * 0.17, v + 0.24 + y * 0.175]);
      for (let i = 1; i < points.length; i++) {
        const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
        const long = Math.hypot(bx - ax, by - ay);
        const [nx, ny] = [(-(by - ay) / long) * 0.045, ((bx - ax) / long) * 0.045];
        const [ex, ey] = [((bx - ax) / long) * 0.03, ((by - ay) / long) * 0.03];
        quilt.patch([at(ax - nx - ex, ay - ny - ey), at(bx - nx + ex, by - ny + ey), at(bx + nx + ex, by + ny + ey), at(ax + nx - ex, ay + ny - ey)], { color: 0xfff3d6, puff: 0, stitch: 0 }, 5);
      }
    }
  };
  square(0, 0, '1', tints[0]);
  square(1, -0.5, '2', tints[1]);
  square(1, 0.5, '3', tints[2]);
  square(2, 0, '4', tints[3]);
  square(3, -0.5, '5', tints[0]);
  square(3, 0.5, '6', tints[1]);
  square(4, 0, '7', tints[2]);
  square(5, 0, '8', tints[3]);
  const sky = at(6.05, 0.5);
  const start = Math.PI / 2 + turn - Math.PI / 2;
  quilt.ring(sky, 0, unit * 1.02, { color: 0xf0e2bd, puff: 0.6, stitch: 0 }, 3, start, start + Math.PI);
  quilt.ring(sky, 0, unit * 0.88, { color: 0x8fb9c4, weave: 'dots', print: 0xf0f0dc, size: 0.9, puff: 0.7, stitch: 0 }, 4, start, start + Math.PI);
}

/** Everything that is sewn on the ground. */
export function sewGround(lamps: Lamp[]): THREE.BufferGeometry {
  const quilt = new Quilt(lamps);
  const rng = createRng(51);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];

  // ---- the scraps, one next to the other
  const corner: Vec[][] = Array.from({ length: COLUMNS + 1 }, (_, column) =>
    Array.from({ length: ROWS + 1 }, (_, row) => ({ x: LEFT + column * SIDE + (rng() - 0.5) * 0.3, z: TOP + row * SIDE + (rng() - 0.5) * 0.3 })));
  const cloth = (x: number, z: number): Cloth => {
    const near = LEAN.map(({ at, colors }) => ({ colors, far: Math.hypot(at.x - x, at.z - z) })).sort((a, b) => a.far - b.far)[0];
    const color = shade(rng() < 0.72 - near.far * 0.06 ? pick(near.colors) : pick(CALM), 0.95 + rng() * 0.1);
    const print = blend(color, rng() < 0.5 ? 0xfff0d0 : shade(color, 0.6), 0.42);
    return { color, weave: pick(PRINTED), print, size: 1.3 + rng() * 0.7, turn: (Math.floor(rng() * 4) * Math.PI) / 2 + (rng() - 0.5) * 0.3 };
  };
  for (let column = 0; column < COLUMNS; column++) {
    for (let row = 0; row < ROWS; row++) {
      if (!hasScrap(column, row)) continue;
      const [a, b, c, d] = [corner[column][row], corner[column][row + 1], corner[column + 1][row + 1], corner[column + 1][row]];
      const [x, z] = [(a.x + c.x) / 2, (a.z + c.z) / 2];
      const luck = rng();
      if (luck < 0.66) quilt.patch([a, b, c, d], cloth(x, z));
      else if (luck < 0.84) {
        // Four small ones in the place of one, two by two.
        const [ab, bc, cd, da, o] = [middle(a, b), middle(b, c), middle(c, d), middle(d, a), middle(a, c)];
        const [one, two] = [cloth(x, z), cloth(x, z)];
        quilt.patch([a, ab, o, da], one);
        quilt.patch([ab, b, bc, o], two);
        quilt.patch([o, bc, c, cd], one);
        quilt.patch([da, o, cd, d], two);
      } else {
        // Two halves, cut from corner to corner.
        const [one, two] = [cloth(x, z), cloth(x, z)];
        quilt.sew(along(a, b), along(a, b).map((_, i, all) => middle(a, c, i / (all.length - 1))), one);
        quilt.sew(along(a, d), along(a, d).map((_, i, all) => middle(a, c, i / (all.length - 1))), two);
      }
    }
  }

  // ---- its hem, with a lace of half moons over the grass
  const hem = (from: Vec, to: Vec, inside: Vec) => {
    const long = away(from, to);
    const [ux, uz] = [(to.x - from.x) / long, (to.z - from.z) / long];
    // Out of the blanket.
    const side = (inside.x - from.x) * -uz + (inside.z - from.z) * ux > 0 ? -1 : 1;
    const [nx, nz] = [-uz * side, ux * side];
    const at = (u: number, v: number): Vec => ({ x: from.x + ux * u + nx * v, z: from.z + uz * u + nz * v });
    const moons = Math.round(long / 0.72);
    for (let i = 0; i < moons; i++) {
      const [centre, r] = [at(((i + 0.5) * long) / moons, 0.12), (long / moons) * 0.5];
      const start = Math.atan2(-ux, -uz);
      const turn = Math.sin(start + Math.PI / 2) * nx + Math.cos(start + Math.PI / 2) * nz > 0 ? 1 : -1;
      const arc = (radius: number) => Array.from({ length: 7 }, (_, k) => onCircle(centre, radius, start + (turn * Math.PI * k) / 6));
      quilt.sew(arc(0.02), arc(r), { color: 0xf3e6c4, weave: 'knit', size: 0.7, puff: 0.7, stitch: 0 }, 1);
    }
    quilt.patch([at(-0.16, -0.2), at(long + 0.16, -0.2), at(long + 0.16, 0.2), at(-0.16, 0.2)], { color: 0xb9674c, weave: 'stripes', print: 0xe6c79a, size: 0.55, turn: Math.atan2(uz, ux), puff: 1, stitch: 0 }, 2);
  };
  for (let column = 0; column < COLUMNS; column++) {
    for (let row = 0; row < ROWS; row++) {
      if (!hasScrap(column, row)) continue;
      const [a, b, c, d] = [corner[column][row], corner[column][row + 1], corner[column + 1][row + 1], corner[column + 1][row]];
      const o = middle(a, c);
      if (!hasScrap(column - 1, row)) hem(a, b, o);
      if (!hasScrap(column, row + 1)) hem(b, c, o);
      if (!hasScrap(column + 1, row)) hem(c, d, o);
      if (!hasScrap(column, row - 1)) hem(d, a, o);
    }
  }

  // ---- ribbons, in pieces that lead the feet
  for (const { to, bends, half } of RIBBONS) {
    const own = COLOR_OF[to];
    const line = way(bends.map(([x, z]): [number, number, number] => [x, z, half]));
    const beside = (i: number, out: number): Vec => {
      const [from, next] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const long = away(from, next);
      return { x: line[i].x - ((next.z - from.z) / long) * out, z: line[i].z + ((next.x - from.x) / long) * out };
    };
    const edge = (out: number, from = 0, until = line.length) => line.slice(from, until).map((_, i) => beside(from + i, out));
    quilt.sew(edge(-half), edge(half), { color: own, weave: 'linen', puff: 0.8, stitch: 0 }, 3);
    for (let i = 0; i + 2 < line.length; i += 2) {
      const color = (i / 2) % 2 ? 0xecdcb2 : blend(0xe6d2a2, own, 0.16);
      quilt.sew(edge(-half + 0.17, i, i + 3), edge(half - 0.17, i, i + 3), { color, weave: (i / 2) % 2 ? 'linen' : 'dots', print: blend(color, own, 0.6), size: 1.1, puff: 0.9, stitch: 0.8 }, 4);
    }
  }

  // ---- the flower around the well
  quilt.ring(MIDDLE, FLOWER.petals - 0.5, FLOWER.edge, { color: 0xb9674c, weave: 'stripes', print: 0xe2bd8a, size: 0.8, puff: 0.6, stitch: 0 }, 5);
  quilt.ring(MIDDLE, FLOWER.petals - 0.5, FLOWER.edge - 0.24, { color: CREAM, weave: 'linen', puff: 0.8, stitch: 1 }, 6);
  const petals: Cloth[] = [
    { color: 0xd0745a, weave: 'dots', print: 0xf3dcae }, { color: 0xe3b65a, weave: 'plaid', print: 0xfff0c8 },
    { color: 0x7fa58c, weave: 'flowers', print: 0xf6ead0 }, { color: 0x6f94a6, weave: 'stripes', print: 0xdfe3d0 }, { color: 0xc98a98, weave: 'linen' },
    { color: 0xe6cf9a, weave: 'flowers', print: 0xc4604a }, { color: 0x9a86a8, weave: 'dots', print: 0xe9dcd0 }, { color: 0xb7bb78, weave: 'plaid', print: 0xf0ecc4 },
  ];
  for (let i = 0; i < 16; i++) {
    const [a, half] = [(i * TAU) / 16, Math.PI / 16];
    const lines = [-1, 1].map((side) => Array.from({ length: 13 }, (_, k) => {
      const t = k / 12;
      const r = FLOWER.petals + (FLOWER.tips - FLOWER.petals) * t;
      // Straight sides, and a round end.
      const round = t < 0.72 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2));
      return onCircle(MIDDLE, r, a + side * half * round * 0.985);
    }));
    quilt.sew(lines[0], lines[1], { size: 1.1, turn: -a, ...petals[i % 8] }, 7);
  }
  quilt.ring(MIDDLE, FLOWER.heart, FLOWER.petals + 0.1, { color: 0xc4573a, weave: 'yarn', size: 0.8, puff: 0.8, stitch: 0 }, 8);
  quilt.ring(MIDDLE, FLOWER.heart, FLOWER.petals - 0.12, { color: 0xf0dfb4, weave: 'linen', puff: 0.9, stitch: 1 }, 9);

  // ---- a crochet rug under each one who lives here, or in front of what is there
  const rug = ({ x, z }: Vec, r: number, own: number, layer = 5) => {
    const rings = [[1, 0xf1e3bf], [0.86, own], [0.7, 0xf1e3bf], [0.56, blend(own, 0xffe6b0, 0.4)], [0.38, 0xf1e3bf], [0.2, own]];
    const moons = Math.round(r * 13);
    for (let i = 0; i < moons; i++) quilt.ring(onCircle({ x, z }, r, (i * TAU) / moons), 0, 0.16 * Math.sqrt(r), { color: 0xf1e3bf, puff: 0.6, stitch: 0, weave: 'linen' }, layer);
    rings.forEach(([share, color], i) => quilt.ring({ x, z }, 0, r * share, { color, weave: 'yarn', size: 0.55, puff: 0.35, stitch: 0 }, layer + 1 + i * 0.5));
  };
  rug({ x: PLACE.dedal.x - 0.35, z: PLACE.dedal.z + 0.3 }, 1.45, COLOR_OF.dedal, 10);
  rug({ x: PLACE.alfinete.x, z: PLACE.alfinete.z + 0.25 }, 1.15, COLOR_OF.alfinete, 10);
  rug({ x: PLACE.retros.x - 0.1, z: PLACE.retros.z + 0.3 }, 1.15, COLOR_OF.retros, 10);
  rug({ x: PLACE.mural.x, z: PLACE.mural.z + 1.15 }, 0.9, COLOR_OF.mural, 10);
  rug({ x: PLACE.botao.x, z: PLACE.botao.z + 0.1 }, 0.9, COLOR_OF.botao, 10);
  rug({ x: PLACE.fita.x + 0.1, z: PLACE.fita.z + 0.1 }, 1.3, COLOR_OF.fita, 10);
  rug({ x: PLACE.bulim.x, z: PLACE.bulim.z + 0.05 }, 0.85, COLOR_OF.bulim, 10);
  hopscotch(quilt);
  return quilt.shape();
}
