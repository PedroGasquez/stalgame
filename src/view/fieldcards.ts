import { createRng } from '../sim/rng';
import type { Rng } from '../sim/types';
import { around, between, clamp01, hex, LAWN, mix, type Rgb, shadeOf, Sheet } from './fieldpaint';

// What stands on the ground, painted on one sheet of cards and shown facing the camera, like the
// hero and the creatures. Light comes from the left and from above, as in light.ts.

export const CARDS_SIZE = 1024;

/** Where a card is on the sheet, in pixels, and how many of them make one unit. */
export type Card = {
  x: number; y: number; width: number; height: number; scale: number;
  /** Pixels between the ground point, in the middle, and the bottom of the card. */
  foot: number;
};

const card = (x: number, y: number, width: number, height: number, scale: number, foot: number): Card =>
  ({ x, y, width, height, scale, foot });
const row = (y: number, count: number, width: number, height: number, scale: number, foot: number): Card[] =>
  Array.from({ length: count }, (_, i) => card(i * width, y, width, height, scale, foot));

/** Tufts and flowers are chosen by the shader, so their rows must stay this regular. */
export const SMALL = { width: 128, height: 96, scale: 116, foot: 10, tufts: 672, flowers: 768 };

export const CARDS = {
  roundTree: card(0, 0, 400, 400, 64, 16),
  tallTree: card(400, 0, 368, 400, 60, 16),
  blossomTree: card(768, 0, 256, 304, 60, 14),
  reeds: row(304, 2, 128, 96, 80, 8).map((cell) => ({ ...cell, x: cell.x + 768 })),
  bushes: row(400, 4, 256, 160, 64, 14),
  clumps: row(560, 8, 128, 112, 90, 10),
  stones: row(864, 6, 128, 80, 96, 14),
  boulders: row(944, 4, 192, 80, 40, 12),
  // Both lie on the water, seen from above.
  lilies: row(864, 2, 128, 80, 72, 36).map((cell) => ({ ...cell, x: cell.x + 768 })),
  slabs: row(944, 2, 128, 80, 84, 30).map((cell) => ({ ...cell, x: cell.x + 768 })),
};

type Light = { x: number; y: number; z: number };
const FROM: Light = { x: -0.5, y: 0.52, z: 0.69 };
/** Light from -1 to 1 on a ball, at u and v (down) from its middle. */
const onBall = (u: number, v: number) => u * FROM.x - v * FROM.y + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * FROM.z;

const LEAVES = {
  round: ['#2f6b4c', '#41834c', '#62a24c', '#89bd52', '#b2d565', '#d6e78a'],
  tall: ['#265a4a', '#357349', '#4f9049', '#76ae50', '#9dc85e', '#c4dc7c'],
  blossom: ['#8f5a74', '#bb7590', '#dc97a8', '#f2bcbf', '#fcdcd6', '#fff5ea'],
  bush: ['#30694a', '#468649', '#69a74c', '#92c156', '#b9d86b', '#d8e88e'],
};
const greens = (list: string[]): Rgb[] => list.map((color) => hex(parseInt(color.slice(1), 16)));

type Puff = { x: number; y: number; r: number };

/**
 * Leaves in round masses, from the ones behind to the ones in front. Each mass is painted first
 * as a ball in the light, and then broken by bunches of leaves, most of them on its border.
 */
function foliage(sheet: Sheet, rng: Rng, puffs: Puff[], ramp: Rgb[], leaf: number): void {
  const left = Math.min(...puffs.map(({ x, r }) => x - r));
  const right = Math.max(...puffs.map(({ x, r }) => x + r));
  const top = Math.min(...puffs.map(({ y, r }) => y - r));
  const low = Math.max(...puffs.map(({ y, r }) => y + r));
  const [cx, cy, rx, ry] = [(left + right) / 2, (top + low) / 2, (right - left) / 2, (low - top) / 2];
  for (const { x, y, r } of puffs) {
    const lightAt = (u: number, v: number) =>
      0.2 + 0.42 * onBall(u * 0.97, v * 0.97) + 0.34 * onBall(((x + u * r - cx) / rx) * 0.95, ((y + v * r - cy) / ry) * 0.95);
    sheet.shape(x, y, r, r, ramp, (u, v, out) => {
      out.inside = 1 - Math.sqrt(u * u + v * v);
      out.light = lightAt(u, v) - 0.06;
    });
    const bunch = (u: number, v: number, count: number, spread: number) => {
      const light = lightAt(u, v) + around(rng) * 0.16;
      const turn = Math.atan2(v, u);
      for (let i = 0; i < count; i++) {
        const [du, dv] = [around(rng) * spread, around(rng) * spread];
        const size = leaf * between(rng, 0.7, 1.1);
        sheet.dab(x + (u + du) * r, y + (v + dv) * r, size, size * 0.56, turn + around(rng) * 1.2, shadeOf(ramp, light - dv * 0.5 - du * 0.3));
      }
    };
    const rim = Math.round((r / leaf) * 3.4);
    for (let i = 0; i < rim; i++) {
      const turn = ((i + rng()) / rim) * Math.PI * 2;
      bunch(Math.cos(turn) * 0.97, Math.sin(turn) * 0.97, 2, 0.07);
    }
    for (let i = 0; i < ((r * r) / (leaf * leaf)) * 0.42; i++) {
      const [out, turn] = [Math.sqrt(rng()) * 0.9, rng() * Math.PI * 2];
      bunch(Math.cos(turn) * out, Math.sin(turn) * out, 4, (1.3 * leaf) / r);
    }
  }
}

/** Puffs around an oval, and some in its middle, the high ones first. */
function crown(rng: Rng, cx: number, cy: number, rx: number, ry: number, count: number): Puff[] {
  const small = Math.min(rx, ry);
  const ring = Array.from({ length: count }, (_, i) => {
    const turn = (i / count) * Math.PI * 2 + around(rng) * 0.25;
    const r = small * between(rng, 0.32, 0.46);
    return { x: cx + Math.cos(turn) * (rx - r * 0.95), y: cy + Math.sin(turn) * (ry - r * 0.95), r };
  });
  const middle = [[-0.24, -0.2], [0.3, -0.05], [-0.05, 0.3]].map(([x, y]) => ({ x: cx + x * rx, y: cy + y * ry, r: small * 0.48 }));
  return [...ring, ...middle].sort((a, b) => a.y - b.y);
}

/** Strokes that open at the foot, as roots do, lit from the left. */
function trunk(sheet: Sheet, rng: Rng, x: number, y: number, tall: number, wide: number): void {
  const bark = [hex(0x4d3531), hex(0x6d4a38), hex(0x926a46), hex(0xb98f5e), hex(0xd6b27c)];
  for (let i = -9; i <= 9; i++) {
    const at = i / 9;
    const color = shadeOf(bark, 0.52 - at * 0.5 + around(rng) * 0.16);
    sheet.blade(x + at * wide * 1.05, y + (1 - at * at) * 5 + around(rng) * 1.5, -at * 0.62, tall * between(rng, 0.94, 1), wide * 0.34, at * 0.62, mix(color, bark[0], 0.25), color);
  }
  for (let i = 0; i < 7; i++) {
    const at = around(rng) * 0.6;
    sheet.blade(x + at * wide * 0.8, y - rng() * tall * 0.4, -at * 0.1, tall * between(rng, 0.15, 0.4), 2.2, 0, bark[0], bark[1]);
  }
}

function paintTrees(sheet: Sheet): void {
  const rng = createRng(21);
  const { roundTree, tallTree, blossomTree } = CARDS;
  const place = ({ x, y, width, height, foot }: Card) => ({ x: x + width / 2, y: y + height - foot, top: y });
  for (const [cell, ramp] of [[roundTree, LEAVES.round], [tallTree, LEAVES.tall], [blossomTree, LEAVES.blossom]] as const) {
    sheet.fill(greens(ramp)[2], 0, cell.x, cell.y, cell.width, cell.height);
  }

  let at = place(roundTree);
  trunk(sheet, rng, at.x + 4, at.y, 110, 21);
  foliage(sheet, rng, crown(rng, at.x, at.top + 178, 182, 158, 11), greens(LEAVES.round), 6.6);
  skirt(sheet, rng, at.x + 4, at.y + 3, 32, 20);

  at = place(tallTree);
  trunk(sheet, rng, at.x, at.y, 120, 19);
  foliage(sheet, rng, [
    ...crown(rng, at.x + 6, at.top + 118, 116, 104, 8),
    ...crown(rng, at.x - 6, at.top + 230, 156, 108, 10),
  ].sort((a, b) => a.y - b.y), greens(LEAVES.tall), 6.4);
  skirt(sheet, rng, at.x, at.y + 3, 30, 20);

  at = place(blossomTree);
  trunk(sheet, rng, at.x, at.y, 84, 13);
  const branches = crown(rng, at.x, at.top + 134, 116, 112, 9);
  foliage(sheet, rng, branches, greens(LEAVES.blossom), 5.6);
  // Some leaves between the flowers.
  for (const { x, y, r } of branches) {
    for (let i = 0; i < 4; i++) {
      const [u, v] = [around(rng) * 0.9, around(rng) * 0.4 + 0.6];
      sheet.dab(x + u * r, y + v * r, 4.6, 2.5, around(rng) * 1.4, shadeOf(greens(LEAVES.bush), 0.4 - u * 0.25));
    }
  }
  skirt(sheet, rng, at.x, at.y + 3, 24, 17);
}

function paintBushes(sheet: Sheet): void {
  const rng = createRng(33);
  const flowers: (Rgb[] | undefined)[] = [
    undefined,
    [hex(0x9c7cc4), hex(0xc4aae6), hex(0xefe4fb)],
    undefined,
    [hex(0xdfcfae), hex(0xfdf3dc), hex(0xffffff)],
  ];
  CARDS.bushes.forEach((cell, i) => {
    sheet.fill(greens(LEAVES.bush)[2], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, base] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const [rx, ry] = [[106, 58], [100, 62], [80, 52], [94, 56]][i];
    const puffs = crown(rng, cx, base - ry + 6, rx, ry, 9);
    foliage(sheet, rng, puffs, greens(LEAVES.bush), 6);
    const petals = flowers[i];
    if (petals) {
      for (let head = 0; head < 26; head++) {
        const [u, v] = [around(rng) * 0.95, around(rng) * 0.8 - 0.1];
        if (Math.hypot(u, v) > 0.9) continue;
        const size = between(rng, 6, 10);
        for (let petal = 0; petal < 9; petal++) {
          const [du, dv] = [around(rng), around(rng)];
          sheet.dab(cx + u * rx + du * size, base - ry + 6 + v * ry + dv * size * 0.8, 3.1, 2.6, 0, shadeOf(petals, 0.6 - (du + dv) * 0.4 - (u + v) * 0.2));
        }
      }
    }
    skirt(sheet, rng, cx, base, rx * 0.9, 24);
  });
}

/** Grass in front of the foot of something, so that it grows out of the ground. */
function skirt(sheet: Sheet, rng: Rng, x: number, y: number, half: number, tall: number): void {
  for (let i = 0; i < half * 0.55; i++) {
    const at = around(rng) * 1.1;
    sheet.blade(x + at * half, y + around(rng) * 4 + 3, around(rng) * 0.5, tall * between(rng, 0.45, 1), 4.2, around(rng) * 0.4, LAWN.root, mix(LAWN.body, LAWN.tip, rng()));
  }
}

/** A fan of blades. Its greens are around the average of the lawn: the shader gives them its tone. */
function fan(sheet: Sheet, rng: Rng, x: number, y: number, blades: number, tall: number, wide: number, width: number): void {
  const list = Array.from({ length: blades }, () => around(rng) * 0.85).sort((a, b) => Math.abs(b) - Math.abs(a));
  for (const side of list) {
    const light = clamp01(0.5 - side * 0.35 + around(rng) * 0.35);
    sheet.blade(
      x + side * wide * 0.45, y + (1 - side * side) * wide * 0.09 + around(rng) * 2, side * 0.62 + around(rng) * 0.12,
      tall * between(rng, 0.62, 1.05) * (1 - 0.35 * Math.abs(side)), width * between(rng, 0.8, 1.2), side * 0.5 + 0.12,
      mix(LAWN.root, LAWN.low, light * 0.8), mix(LAWN.body, LAWN.sun, light),
    );
  }
}

type Bloom = (sheet: Sheet, rng: Rng, x: number, y: number, size: number) => void;

const daisy: Bloom = (sheet, rng, x, y, size) => {
  const turn = rng() * 6;
  for (let i = 0; i < 9; i++) {
    const a = turn + (i / 9) * Math.PI * 2;
    const lit = Math.cos(a) * -0.5 - Math.sin(a) * 0.5;
    sheet.dab(x + Math.cos(a) * size * 0.62, y + Math.sin(a) * size * 0.5, size * 0.42, size * 0.25, a, mix(hex(0xd9dcee), hex(0xffffff), 0.6 + lit * 0.5));
  }
  sheet.dab(x, y, size * 0.36, size * 0.3, 0, hex(0xe9a92c));
  sheet.dab(x - size * 0.1, y - size * 0.1, size * 0.18, size * 0.14, 0, hex(0xffd866));
};
const cup = (dark: number, body: number, light: number): Bloom => (sheet, rng, x, y, size) => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng() * 0.4;
    sheet.dab(x + Math.cos(a) * size * 0.42, y + Math.sin(a) * size * 0.34, size * 0.48, size * 0.4, a, mix(hex(body), hex(Math.cos(a) + Math.sin(a) < 0 ? light : dark), 0.6));
  }
  sheet.dab(x + size * 0.05, y + size * 0.05, size * 0.24, size * 0.18, 0, hex(dark));
};
const spike = (dark: number, light: number): Bloom => (sheet, rng, x, y, size) => {
  for (let i = 7; i >= 0; i--) {
    const wide = size * (0.34 + 0.07 * i);
    sheet.dab(x + around(rng) * wide, y - size * 1.4 + i * size * 0.36, size * 0.36, size * 0.3, 0, mix(hex(light), hex(dark), clamp01(rng() * 0.7 + i * 0.05)));
  }
};

/** In pairs: the shader takes one or the other. */
const BLOOMS: { bloom: Bloom; count: number; size: number }[] = [
  { bloom: daisy, count: 6, size: 10.5 }, { bloom: daisy, count: 4, size: 11.5 },
  { bloom: cup(0xd9921f, 0xf6c62f, 0xffe678), count: 7, size: 7.5 }, { bloom: cup(0xd9921f, 0xf6c62f, 0xffe678), count: 4, size: 8.5 },
  { bloom: spike(0x7d63b8, 0xc9b2ee), count: 5, size: 7 }, { bloom: spike(0x8a6cc2, 0xd8c6f5), count: 3, size: 8 },
  { bloom: cup(0xb23a34, 0xe2574a, 0xff9478), count: 3, size: 10 }, { bloom: cup(0xb23a34, 0xe2574a, 0xff9478), count: 2, size: 11 },
];

/** Broad leaves open on the ground, the far ones first. */
function rosette(sheet: Sheet, rng: Rng, x: number, y: number): void {
  const leaves = Array.from({ length: 9 }, (_, i) => (i / 9) * Math.PI * 2 + around(rng) * 0.25).sort((a, b) => Math.sin(a) - Math.sin(b));
  for (const a of leaves) {
    const [u, v] = [Math.cos(a), Math.sin(a) * 0.55];
    const light = clamp01(0.5 - Math.cos(a) * 0.25 - Math.sin(a) * 0.2 + around(rng) * 0.15);
    const [cx, cy, turn] = [x + u * 19, y - 13 + v * 17, Math.atan2(v, u)];
    sheet.dab(cx + 1, cy + 2.5, 17, 6.8, turn, mix(LAWN.root, LAWN.low, 0.2));
    sheet.dab(cx, cy, 16.5, 6.2, turn, mix(LAWN.low, LAWN.tip, light));
    sheet.dab(cx, cy, 13, 1.1, turn, LAWN.sun, 0.7);
  }
}

/** Clover: three round leaves on each stalk. */
function clover(sheet: Sheet, rng: Rng, x: number, y: number): void {
  const stalks = Array.from({ length: 11 }, () => ({ u: around(rng), v: rng() })).sort((a, b) => a.v - b.v);
  for (const { u, v } of stalks) {
    const [cx, cy, light] = [x + u * 40, y - 22 + v * 18, clamp01(0.55 - u * 0.3 + around(rng) * 0.3)];
    const turn = rng() * 2;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      const [px, py] = [cx + Math.cos(a) * 5.4, cy + Math.sin(a) * 3.8];
      sheet.dab(px + 0.6, py + 1.6, 5.4, 4.2, 0, LAWN.root);
      sheet.dab(px, py, 5.2, 3.9, 0, mix(LAWN.low, LAWN.sun, light * 0.8));
    }
  }
}

function paintSmall(sheet: Sheet): void {
  const rng = createRng(47);
  const { width, height, foot } = SMALL;
  for (const top of [SMALL.tufts, SMALL.flowers]) sheet.fill(LAWN.body, 0, 0, top, CARDS_SIZE, height);
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * width;
    const y = SMALL.tufts + height - foot;
    if (i === 5) rosette(sheet, rng, x, y);
    else if (i === 2) clover(sheet, rng, x, y);
    else fan(sheet, rng, x, y, 9 + i, between(rng, 40, 56) + i, 34 + i * 3, 6.4);
  }
  BLOOMS.forEach(({ bloom, count, size }, i) => {
    const x = (i + 0.5) * width;
    const y = SMALL.flowers + height - foot;
    fan(sheet, rng, x, y, 8, 34, 40, 5.4);
    const heads = Array.from({ length: count }, (_, n) => ({
      x: x + ((n + 0.5) / count - 0.5) * 78 + around(rng) * 8, y: y - between(rng, 26, 62),
    })).sort((a, b) => a.y - b.y);
    for (const head of heads) sheet.blade(x + (head.x - x) * 0.6, y, Math.atan2((head.x - x) * 0.4, y - head.y), y - head.y, 3, 0, LAWN.root, LAWN.low);
    for (const head of heads) bloom(sheet, rng, head.x, head.y, size);
  });
}

function paintClumps(sheet: Sheet): void {
  const rng = createRng(58);
  for (const cell of [...CARDS.clumps, ...CARDS.reeds]) sheet.fill(LAWN.body, 0, cell.x, cell.y, cell.width, cell.height);
  CARDS.clumps.forEach((cell, i) => {
    fan(sheet, rng, cell.x + cell.width / 2, cell.y + cell.height - cell.foot, 16 + i, 68 + (i % 4) * 6, 56, 7);
  });
  CARDS.reeds.forEach((cell) => {
    const [x, y] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    fan(sheet, rng, x, y, 14, 74, 44, 5);
    for (const side of [-22, 4, 24]) {
      const tall = between(rng, 52, 72);
      sheet.blade(x + side * 0.6, y, side * 0.006, tall, 3, side * 0.002, LAWN.root, LAWN.low);
      sheet.dab(x + side * 0.95, y - tall, 3.6, 9, side * 0.01, hex(0x7a4b30));
      sheet.dab(x + side * 0.95 - 1.2, y - tall - 1, 1.3, 6.5, side * 0.01, hex(0xae7648));
    }
  });
}

const ROCK = ['#4f5c62', '#717d7c', '#99a094', '#c2c3b0', '#e4e0ca', '#f7f2de'].map((color) => hex(parseInt(color.slice(1), 16)));

/** A stone cut by flat faces, each with one light. flat is how much of it is its top. */
function rock(sheet: Sheet, rng: Rng, x: number, y: number, rx: number, ry: number, flat: number): void {
  const sides = Array.from({ length: 9 }, (_, i) => {
    const turn = ((i + rng() * 0.7) / 9) * Math.PI * 2;
    return { u: Math.cos(turn), v: Math.sin(turn), away: between(rng, 0.8, 0.97) };
  });
  const faces = Array.from({ length: 11 }, () => {
    const [out, turn] = [Math.sqrt(rng()) * 0.95, rng() * Math.PI * 2];
    const [u, v] = [Math.cos(turn) * out, Math.sin(turn) * out];
    // Faces high on the stone look at the sky.
    return { u, v, light: v < flat - 0.55 ? between(rng, 0.74, 0.9) : 0.34 + 0.42 * onBall(u * 0.95, v * 0.95) + around(rng) * 0.08 };
  });
  sheet.shape(x, y, rx, ry, ROCK, (u, v, out) => {
    out.inside = 1;
    for (const side of sides) out.inside = Math.min(out.inside, side.away - u * side.u - v * side.v);
    let first = 9;
    let second = 9;
    let light = 0;
    for (const face of faces) {
      const away = (u - face.u) * (u - face.u) + (v - face.v) * (v - face.v) * 1.4;
      if (away < first) {
        second = first;
        first = away;
        light = face.light;
      } else if (away < second) second = away;
    }
    // The edge between two faces catches some light.
    out.light = light + (second - first < 0.035 ? 0.07 : 0) - Math.max(0, v - 0.45) * 0.3;
  });
  for (let i = 0; i < rx * 0.3; i++) {
    const [u, v] = [around(rng) * 0.7, around(rng) * 0.6];
    sheet.dab(x + u * rx, y + v * ry, between(rng, 1.5, 4), 1.2, around(rng) * 0.5, rng() < 0.5 ? ROCK[4] : ROCK[1], 0.35);
  }
}

function moss(sheet: Sheet, rng: Rng, x: number, y: number, rx: number, ry: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const [u, v] = [around(rng), around(rng)];
    sheet.dab(x + u * rx, y + v * ry, between(rng, 2, 4.5), between(rng, 1.5, 2.8), 0, mix(hex(0x5f9148), hex(0xa9c95e), clamp01(0.5 - u * 0.3 - v * 0.5)), 0.9);
  }
}

function paintStones(sheet: Sheet): void {
  const rng = createRng(65);
  for (const cell of [...CARDS.stones, ...CARDS.boulders]) {
    sheet.fill(ROCK[2], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, base] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const big = cell.width > 128;
    if (big) {
      const lean = rng() < 0.5 ? -1 : 1;
      rock(sheet, rng, cx + lean * 38, base - 20, 46, 26, 0.35);
      rock(sheet, rng, cx - lean * 16, base - 26, 56, 36, 0.3);
      rock(sheet, rng, cx + lean * 52, base - 6, 24, 14, 0.4);
      moss(sheet, rng, cx - lean * 24, base - 44, 26, 7, 34);
    } else {
      const rx = between(rng, 30, 42);
      rock(sheet, rng, cx - 6, base - rx * 0.4, rx, rx * 0.62, 0.35);
      if (rng() < 0.6) rock(sheet, rng, cx + rx * 0.8, base - 5, rx * 0.44, rx * 0.3, 0.4);
      if (rng() < 0.6) moss(sheet, rng, cx - 12, base - rx * 0.62, rx * 0.5, 4, 14);
    }
    skirt(sheet, rng, cx, base + 2, cell.width * 0.32, big ? 14 : 16);
  }
}

/** Leaves on the water, with a notch, and stones to step on. */
function paintWater(sheet: Sheet): void {
  const rng = createRng(77);
  const leaf = [hex(0x3f8a56), hex(0x5fa556), hex(0x8cc262), hex(0xb7da7c)];
  CARDS.lilies.forEach((cell, i) => {
    sheet.fill(leaf[1], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, cy] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const pads = i ? [[-24, 8, 26], [22, -8, 30], [28, 20, 15]] : [[-6, 2, 34], [36, 14, 17]];
    for (const [x, y, r] of pads) {
      const notch = between(rng, 0.2, 1.4);
      sheet.shape(cx + x, cy + y, r, r * 0.68, leaf, (u, v, out) => {
        const [away, turn] = [Math.sqrt(u * u + v * v), Math.atan2(v, u)];
        out.inside = Math.min(1 - away, Math.max(-1, (Math.abs(turn - notch) - 0.2) * away));
        out.light = 0.6 - u * 0.2 - v * 0.25 - (away > 0.86 ? 0.25 : 0) + (Math.abs(((turn * 7) / Math.PI) % 1) < 0.12 ? 0.12 : 0);
      });
    }
    const [x, y] = [cx + pads[0][0], cy + pads[0][1]];
    if (i) return;
    for (let petal = 0; petal < 14; petal++) {
      const a = (petal / 14) * Math.PI * 2 + (petal % 2) * 0.2;
      const far = petal % 2 ? 6 : 10;
      sheet.dab(x + Math.cos(a) * far, y - 6 + Math.sin(a) * far * 0.6, 6.5, 3.4, a, mix(hex(0xe59ab4), hex(0xffffff), clamp01(0.5 - Math.sin(a) * 0.3 - Math.cos(a) * 0.3)));
    }
    sheet.dab(x, y - 7, 4.5, 3.4, 0, hex(0xf6cf52));
  });
  CARDS.slabs.forEach((cell) => {
    sheet.fill(ROCK[2], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, cy] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const corners = Array.from({ length: 8 }, (_, i) => ({ turn: ((i + rng() * 0.6) / 8) * Math.PI * 2, away: between(rng, 0.8, 0.96) }));
    const cut = (u: number, v: number) => Math.min(...corners.map(({ turn, away }) => away - u * Math.cos(turn) - v * Math.sin(turn)));
    // The side of the stone, wet, and then its top.
    sheet.shape(cx, cy + 9, 52, 27, [hex(0x4b5a5e), hex(0x8a8f84)], (u, v, out) => { out.inside = cut(u, v); out.light = 0.5 - u * 0.5; });
    sheet.shape(cx, cy, 52, 27, ROCK, (u, v, out) => {
      out.inside = cut(u, v);
      out.light = 0.7 - u * 0.08 - v * 0.1 + (out.inside < 0.09 && u + v < 0 ? 0.18 : 0);
    });
    for (let i = 0; i < 16; i++) sheet.dab(cx + around(rng) * 34, cy + around(rng) * 15, between(rng, 2, 7), 1.3, around(rng) * 0.4, rng() < 0.5 ? ROCK[2] : ROCK[5], 0.4);
    moss(sheet, rng, cx - 22, cy - 9, 14, 5, 12);
  });
}

export function paintCards(): Sheet {
  const sheet = new Sheet(CARDS_SIZE, CARDS_SIZE);
  sheet.fill(LAWN.body, 0);
  paintTrees(sheet);
  paintBushes(sheet);
  paintClumps(sheet);
  paintSmall(sheet);
  paintStones(sheet);
  paintWater(sheet);
  return sheet;
}
