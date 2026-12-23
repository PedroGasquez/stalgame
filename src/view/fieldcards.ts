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
};

type Light = { x: number; y: number; z: number };
const FROM: Light = { x: -0.5, y: 0.52, z: 0.69 };
/** Light from -1 to 1 on a ball, at u and v (down) from its middle. */
const onBall = (u: number, v: number) => u * FROM.x - v * FROM.y + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * FROM.z;

const LEAVES = {
  round: ['#28594a', '#37754a', '#55974a', '#7fb64f', '#abd062', '#d0e385'],
  tall: ['#21504a', '#2d6a4c', '#458a4d', '#69a850', '#93c45c', '#bcd877'],
  blossom: ['#33684a', '#4c8a4c', '#74ab50', '#9cc75c', '#c0dc74', '#dbe995'],
  bush: ['#2b604a', '#3f804a', '#62a24b', '#8bbd53', '#b4d567', '#d2e488'],
};
const greens = (list: string[]): Rgb[] => list.map((color) => hex(parseInt(color.slice(1), 16)));

type Puff = { x: number; y: number; r: number };

/** Leaves in round masses, each with its own light, from the ones behind to the ones in front. */
function foliage(sheet: Sheet, rng: Rng, puffs: Puff[], ramp: Rgb[], leaf: number): void {
  const left = Math.min(...puffs.map(({ x, r }) => x - r));
  const right = Math.max(...puffs.map(({ x, r }) => x + r));
  const top = Math.min(...puffs.map(({ y, r }) => y - r));
  const low = Math.max(...puffs.map(({ y, r }) => y + r));
  const [cx, cy, rx, ry] = [(left + right) / 2, (top + low) / 2, (right - left) / 2, (low - top) / 2];
  for (const { x, y, r } of puffs) {
    sheet.dab(x, y, r * 0.94, r * 0.94, 0, mix(ramp[0], ramp[1], 0.6));
    const leaves = Array.from({ length: Math.round(((r * r) / (leaf * leaf)) * 4.4) }, () => {
      const out = Math.sqrt(rng()) * 1.03;
      const turn = rng() * Math.PI * 2;
      const [u, v] = [Math.cos(turn) * out, Math.sin(turn) * out];
      const whole = onBall(((x + u * r - cx) / rx) * 0.95, ((y + v * r - cy) / ry) * 0.95);
      return { u, v, light: 0.2 + 0.4 * onBall(u * 0.97, v * 0.97) + 0.36 * whole + around(rng) * 0.13 };
    }).sort((a, b) => a.light - b.light);
    for (const { u, v, light } of leaves) {
      const size = leaf * between(rng, 0.75, 1.15);
      sheet.dab(x + u * r, y + v * r, size, size * 0.58, Math.atan2(v, u) + around(rng) * 1.1, shadeOf(ramp, light));
    }
  }
}

/** Puffs around an oval, and some in its middle, the high ones first. */
function crown(rng: Rng, cx: number, cy: number, rx: number, ry: number, count: number): Puff[] {
  const small = Math.min(rx, ry);
  const ring = Array.from({ length: count }, (_, i) => {
    const turn = (i / count) * Math.PI * 2 + around(rng) * 0.2;
    const r = small * between(rng, 0.36, 0.47);
    return { x: cx + Math.cos(turn) * (rx - r * 0.95), y: cy + Math.sin(turn) * (ry - r * 0.95), r };
  });
  const middle = [[-0.22, -0.2], [0.3, -0.05], [-0.05, 0.28]].map(([x, y]) => ({ x: cx + x * rx, y: cy + y * ry, r: small * 0.5 }));
  return [...ring, ...middle].sort((a, b) => a.y - b.y);
}

function trunk(sheet: Sheet, rng: Rng, x: number, y: number, tall: number, wide: number): void {
  const [dark, body, light] = [hex(0x5a3d33), hex(0x85603f), hex(0xb78c5b)];
  for (let i = -4; i <= 4; i++) {
    const at = i / 4;
    const color = at < -0.3 ? light : at < 0.35 ? body : dark;
    sheet.blade(x + at * wide * 0.72, y + around(rng) * 2 - Math.abs(at) * 3, -at * 0.16, tall, wide * 0.42, at * 0.1, mix(color, dark, 0.35), mix(color, dark, 0.15));
  }
}

function paintTrees(sheet: Sheet): void {
  const rng = createRng(21);
  const { roundTree, tallTree, blossomTree } = CARDS;
  const place = ({ x, y, width, height, foot }: Card) => ({ x: x + width / 2, y: y + height - foot, top: y });
  for (const [cell, ramp] of [[roundTree, LEAVES.round], [tallTree, LEAVES.tall], [blossomTree, LEAVES.blossom]] as const) {
    sheet.fill(greens(ramp)[1], 0, cell.x, cell.y, cell.width, cell.height);
  }

  let at = place(roundTree);
  trunk(sheet, rng, at.x + 4, at.y, 120, 22);
  foliage(sheet, rng, crown(rng, at.x, at.top + 184, 178, 160, 11), greens(LEAVES.round), 7.6);

  at = place(tallTree);
  trunk(sheet, rng, at.x, at.y, 130, 20);
  foliage(sheet, rng, [
    ...crown(rng, at.x + 6, at.top + 120, 118, 104, 8),
    ...crown(rng, at.x - 6, at.top + 232, 158, 108, 10),
  ].sort((a, b) => a.y - b.y), greens(LEAVES.tall), 7.2);

  at = place(blossomTree);
  trunk(sheet, rng, at.x, at.y, 90, 14);
  const branches = crown(rng, at.x, at.top + 134, 114, 112, 9);
  foliage(sheet, rng, branches, greens(LEAVES.blossom), 6.8);
  for (const { x, y, r } of branches) {
    for (let i = 0; i < 13; i++) {
      const [u, v] = [around(rng) * 0.8, around(rng) * 0.8];
      const light = clamp01(0.55 + 0.5 * onBall(u, v));
      const color = shadeOf([hex(0xd98f9c), hex(0xf6bfc0), hex(0xffe3da), hex(0xfffaf0)], light);
      for (let petal = 0; petal < 4; petal++) {
        sheet.dab(x + u * r + around(rng) * 6, y + v * r + around(rng) * 6, 3.6, 3.1, 0, color);
      }
    }
  }
}

function paintBushes(sheet: Sheet): void {
  const rng = createRng(33);
  const flowers: (Rgb[] | undefined)[] = [
    undefined,
    [hex(0xb99ad8), hex(0xd6c2ee), hex(0xf0e6fb)],
    undefined,
    [hex(0xe9dcc0), hex(0xfff7e4), hex(0xffffff)],
  ];
  CARDS.bushes.forEach((cell, i) => {
    sheet.fill(greens(LEAVES.bush)[1], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, base] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const [rx, ry] = [[104, 58], [98, 62], [78, 52], [92, 56]][i];
    const puffs = crown(rng, cx, base - ry + 4, rx, ry, 8);
    foliage(sheet, rng, puffs, greens(LEAVES.bush), 7);
    const petals = flowers[i];
    if (petals) {
      for (const { x, y, r } of puffs) {
        const [u, v] = [around(rng) * 0.45 - 0.1, around(rng) * 0.4 - 0.15];
        for (let petal = 0; petal < 26; petal++) {
          const [du, dv] = [around(rng), around(rng)];
          sheet.dab(x + (u + du * 0.42) * r, y + (v + dv * 0.36) * r, 3.3, 2.8, 0, shadeOf(petals, 0.55 - du * 0.3 - dv * 0.35));
        }
      }
    }
    skirt(sheet, rng, cx, base, rx * 0.9, 26);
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
  const list = Array.from({ length: blades }, () => around(rng)).sort((a, b) => Math.abs(b) - Math.abs(a));
  for (const side of list) {
    const light = clamp01(0.5 - side * 0.35 + around(rng) * 0.35);
    sheet.blade(
      x + side * wide * 0.45, y + around(rng) * 3, side * 0.62 + around(rng) * 0.12,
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

function paintSmall(sheet: Sheet): void {
  const rng = createRng(47);
  const { width, height, foot } = SMALL;
  for (const top of [SMALL.tufts, SMALL.flowers]) sheet.fill(LAWN.body, 0, 0, top, CARDS_SIZE, height);
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * width;
    const y = SMALL.tufts + height - foot;
    fan(sheet, rng, x, y, 9 + i, between(rng, 40, 56) + i, 34 + i * 3, 6.4);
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

/** Low, round stones with some moss, painted as wide as the card allows. */
function paintStones(sheet: Sheet): void {
  const rng = createRng(63);
  const ramp = ['#5f6b6d', '#7f8a86', '#a5aa9d', '#c7c7b4', '#e6e2cd'].map((color) => hex(parseInt(color.slice(1), 16)));
  for (const cell of [...CARDS.stones, ...CARDS.boulders]) {
    sheet.fill(ramp[1], 0, cell.x, cell.y, cell.width, cell.height);
    const [cx, base] = [cell.x + cell.width / 2, cell.y + cell.height - cell.foot];
    const big = cell.width > 128;
    const lumps = big ? 3 : 1 + Math.floor(rng() * 2);
    for (let lump = 0; lump < lumps; lump++) {
      const rx = (cell.width * between(rng, 0.24, 0.34)) / (lump ? 1.5 : 1);
      const ry = rx * between(rng, 0.52, 0.62);
      const x = cx + (lump ? (lump % 2 ? 1 : -1) * cell.width * 0.24 : -cell.width * 0.04);
      const y = base - ry * 0.72 + (lump ? 3 : 0);
      // A dark side, a flat top in the light, and a few strokes over both.
      sheet.dab(x, y, rx, ry, 0, ramp[1]);
      sheet.dab(x - rx * 0.05, y - ry * 0.2, rx * 0.93, ry * 0.76, 0, ramp[2]);
      sheet.dab(x - rx * 0.12, y - ry * 0.32, rx * 0.74, ry * 0.52, 0, ramp[3], 0.9, 0.35);
      sheet.dab(x - rx * 0.28, y - ry * 0.46, rx * 0.4, ry * 0.26, 0, ramp[4], 0.8, 0.6);
      for (let i = 0; i < 14; i++) {
        const [u, v] = [around(rng) * 0.7, around(rng) * 0.6];
        sheet.dab(x + u * rx, y + v * ry, rx * 0.16, ry * 0.07, around(rng) * 0.5, shadeOf(ramp, 0.62 - u * 0.3 - v * 0.45), 0.4);
      }
      for (let i = 0; i < 12; i++) {
        const u = -0.7 + around(rng) * 0.3;
        sheet.dab(x + u * rx, y + (0.1 + around(rng) * 0.5) * ry, 3.5, 2.4, 0, mix(hex(0x6f9a48), hex(0xa4c45c), rng()), 0.85);
      }
    }
    skirt(sheet, rng, cx, base + 2, cell.width * 0.32, big ? 14 : 18);
  }
}

export function paintCards(): Sheet {
  const sheet = new Sheet(CARDS_SIZE, CARDS_SIZE);
  sheet.fill(LAWN.body, 0);
  paintTrees(sheet);
  paintBushes(sheet);
  paintClumps(sheet);
  paintSmall(sheet);
  paintStones(sheet);
  return sheet;
}
