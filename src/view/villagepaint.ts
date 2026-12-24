import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Rng } from '../sim/types';
import { around, between, type Rgb, Sheet } from './fieldpaint';

// The stuff that Vila Retalho is made of, painted by code when the village opens. A picture has no
// colours of its own, only two numbers for each point: how much of it is printed with the second
// colour of the thing, and how light the brush was there. So one linen is worth a hundred.

/** What there is, in the order of the layers of the texture. */
export const WEAVES = [
  'brush', 'wood', 'linen', 'stripes', 'dots', 'plaid', 'flowers', 'knit', 'yarn', 'paper', 'cork', 'scroll', 'speckles', 'brick',
] as const;
export type Weave = (typeof WEAVES)[number];

const SIZE = 256;
const TAU = Math.PI * 2;
/** Brightness that changes nothing: the shaders add a half to it. */
const EVEN = 128;

const grey = (value: number): Rgb => [value, value, value];
const INK = grey(255);

/** Threads that cross: under every cloth. */
function threads(tone: Sheet, rng: Rng, strength: number): void {
  for (let i = 0; i < SIZE; i += 4) {
    const [across, down] = [EVEN + around(rng) * strength, EVEN + around(rng) * strength];
    tone.dab(SIZE / 2, i + 1, SIZE, 1.2, 0, grey(across), 0.5);
    tone.dab(i + 1, SIZE / 2, 1.2, SIZE, 0, grey(down), 0.5);
  }
  for (let i = 0; i < 40; i++) tone.dab(rng() * SIZE, rng() * SIZE, between(rng, 6, 22), 1.4, rng() < 0.5 ? 0 : TAU / 4, grey(EVEN + around(rng) * strength * 2.2), 0.6);
}

/** Wide strokes of a soft brush, that mostly go to one side. */
function strokes(tone: Sheet, rng: Rng, count: number, strength: number, long = 34, wide = 6, turn = 0): void {
  for (let i = 0; i < count; i++) {
    tone.dab(rng() * SIZE, rng() * SIZE, long * between(rng, 0.5, 1.3), wide * between(rng, 0.5, 1.4), turn + around(rng) * 0.35, grey(EVEN + around(rng) * strength), 0.5, 0.6);
  }
}

type Painter = (print: Sheet, tone: Sheet, rng: Rng) => void;

const PAINTERS: Record<Weave, Painter> = {
  brush: (_print, tone, rng) => {
    strokes(tone, rng, 260, 46);
    strokes(tone, rng, 220, 60, 20, 1.6);
  },
  // Along the picture. The print is the dark grain.
  wood: (print, tone, rng) => {
    strokes(tone, rng, 120, 44, 70, 5);
    for (let i = 0; i < 150; i++) {
      const [x, y, long] = [rng() * SIZE, rng() * SIZE, between(rng, 20, 90)];
      print.dab(x, y, long, between(rng, 0.6, 1.7), around(rng) * 0.05, INK, between(rng, 0.2, 0.7), 0.4);
      tone.dab(x, y + 2, long, 1, around(rng) * 0.05, grey(EVEN + 40), 0.4, 0.4);
    }
    for (const [x, y] of [[60, 70], [190, 180]]) {
      for (let ring = 5; ring > 0; ring--) print.dab(x, y, ring * 6, ring * 2.6, 0, ring % 2 ? INK : grey(0), 0.5, 0.2);
    }
  },
  linen: (_print, tone, rng) => {
    threads(tone, rng, 34);
    strokes(tone, rng, 60, 26, 40, 14);
  },
  // Up and down, four in a picture.
  stripes: (print, tone, rng) => {
    threads(tone, rng, 24);
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * (SIZE / 4);
      for (let y = 0; y < SIZE; y += 6) print.dab(x + around(rng) * 0.8, y, 17, 7, 0, INK, 1);
      print.dab(x + 25, SIZE / 2, 1.7, SIZE, 0, INK, 0.8);
    }
  },
  dots: (print, tone, rng) => {
    threads(tone, rng, 24);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 4; col++) {
        const [x, y] = [(col + (row % 2 ? 0.75 : 0.25)) * (SIZE / 4), (row + 0.5) * (SIZE / 8)];
        print.dab(x + around(rng) * 1.5, y + around(rng) * 1.5, 10, 10, 0, INK);
      }
    }
  },
  plaid: (print, tone, rng) => {
    threads(tone, rng, 24);
    for (let i = 0; i < 4; i++) {
      const at = (i + 0.5) * (SIZE / 4);
      print.dab(at, SIZE / 2, 16, SIZE, 0, INK, 0.5);
      print.dab(SIZE / 2, at, SIZE, 16, 0, INK, 0.5);
      print.dab(at + 32, SIZE / 2, 1.5, SIZE, 0, INK, 0.45);
      print.dab(SIZE / 2, at + 32, SIZE, 1.5, 0, INK, 0.45);
    }
  },
  flowers: (print, tone, rng) => {
    threads(tone, rng, 22);
    const spots = [[34, 40, 17], [120, 22, 12], [206, 52, 18], [76, 112, 13], [160, 122, 17], [238, 138, 12], [28, 180, 14], [108, 200, 18], [194, 212, 14]];
    for (const [x, y, r] of spots) {
      const turn = rng() * TAU;
      for (const side of [-1, 1]) {
        const a = turn + side * 1.1;
        tone.dab(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, r * 0.75, r * 0.32, a, grey(74), 0.9);
      }
      for (let petal = 0; petal < 5; petal++) {
        const a = turn + (petal / 5) * TAU;
        print.dab(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.52, r * 0.42, a, INK);
      }
      print.dab(x, y, r * 0.3, r * 0.3, 0, grey(0));
      tone.dab(x, y, r * 0.3, r * 0.3, 0, grey(180));
    }
  },
  // Rows of little hearts, as knitting is seen from its right side.
  knit: (_print, tone) => {
    tone.fill(grey(76), 1);
    const [columns, rows] = [10, 13];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const [x, y] = [(col + 0.5) * (SIZE / columns), (row + 0.5) * (SIZE / rows)];
        for (const side of [-1, 1]) {
          tone.dab(x + side * 6, y, 5.4, 13, side * -0.5, grey(128), 1, 0.25);
          tone.dab(x + side * 6 - 1.4, y - 2, 2.4, 9, side * -0.5, grey(176), 0.8, 0.6);
        }
      }
    }
  },
  // Turns of thread around a spool.
  yarn: (_print, tone, rng) => {
    tone.fill(grey(78), 1);
    for (let i = 0; i < 16; i++) {
      const y = (i + 0.5) * (SIZE / 16);
      tone.dab(SIZE / 2, y, SIZE * 2, 6.6, 0, grey(132), 1, 0.3);
      tone.dab(SIZE / 2, y - 2, SIZE * 2, 2, 0, grey(172), 0.7, 0.5);
      for (let x = rng() * 12; x < SIZE; x += 13) tone.dab(x, y, 5.5, 0.9, 0.7, grey(92), 0.5);
    }
  },
  // The print is what is written.
  paper: (print, tone, rng) => {
    strokes(tone, rng, 130, 22, 24, 10);
    for (let line = 0; line < 9; line++) {
      const y = 22 + line * 26;
      for (let x = 16; x < (line % 4 === 3 ? 150 : 236);) {
        const word = between(rng, 9, 26);
        print.dab(x + word / 2, y + around(rng), word / 2, 2.2, 0, INK, 0.85);
        x += word + 9;
      }
    }
  },
  cork: (print, tone, rng) => {
    strokes(tone, rng, 160, 50, 10, 7);
    for (let i = 0; i < 420; i++) print.dab(rng() * SIZE, rng() * SIZE, between(rng, 1, 3.6), between(rng, 0.8, 2.4), rng() * TAU, INK, between(rng, 0.3, 0.9));
  },
  // A branch that curls, in gold on black iron. It repeats to the sides, and fills the middle.
  scroll: (print, tone, rng) => {
    strokes(tone, rng, 90, 14, 50, 12);
    const line = (points: [number, number][], width: number) => {
      for (const [x, y] of points) print.dab(x, y, width, width, 0, INK);
    };
    for (let half = 0; half < 2; half++) {
      const flip = half ? -1 : 1;
      const at = half * 128;
      line(Array.from({ length: 90 }, (_, i): [number, number] => [at + (i / 90) * 128, 128 + flip * 26 * Math.sin((i / 90) * Math.PI)]), 2.6);
      line(Array.from({ length: 120 }, (_, i): [number, number] => {
        const [a, r] = [(i / 120) * TAU * 1.6 + 1.2, 40 * (1 - i / 135)];
        return [at + 66 + Math.cos(a) * r, 128 - flip * 36 + Math.sin(a) * r * 0.9 * flip];
      }), 2.8);
      for (const [x, y, turn, long] of [[24, 62, -0.7, 17], [104, 66, 0.8, 17], [46, -24, 0.3, 13], [90, -24, -0.4, 13], [66, -36, 0, 9]]) {
        print.dab(at + x, 128 - flip * y, long, long * 0.36, turn * flip, INK);
      }
    }
    for (const y of [22, 30, 226, 234]) print.dab(SIZE / 2, y, SIZE, y === 22 || y === 234 ? 2.6 : 1, 0, INK);
  },
  // Enamel: white freckles, and a few places where it broke.
  speckles: (print, tone, rng) => {
    strokes(tone, rng, 90, 16, 40, 16);
    for (let i = 0; i < 260; i++) {
      const r = between(rng, 0.8, 2.7);
      print.dab(rng() * SIZE, rng() * SIZE, r, r * 0.85, rng() * TAU, INK, 0.9);
    }
  },
  // The print is what holds them together.
  brick: (print, tone, rng) => {
    const rows = 6;
    const tall = SIZE / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < 4; col++) {
        const [x, y] = [(col + (row % 2 ? 0.5 : 0)) * 64 + 32, (row + 0.5) * tall];
        tone.dab(x, y, 34, tall * 0.55, 0, grey(EVEN + around(rng) * 60), 1);
        tone.dab(x - 4, y - tall * 0.26, 26, 4, 0, grey(EVEN + 46), 0.5, 0.6);
        print.dab(x + 32, y, 2.6, tall / 2 + 1, 0, INK);
      }
      print.dab(SIZE / 2, row * tall, SIZE, 2.6, 0, INK);
    }
  },
};

/** Two numbers for each point, in one layer for each weave. */
export function paintWeaves(only: readonly Weave[] = WEAVES, texels = new Uint8Array(SIZE * SIZE * 2 * WEAVES.length)): Uint8Array<ArrayBuffer> {
  for (const weave of only) {
    const layer = WEAVES.indexOf(weave);
    const [print, tone] = [new Sheet(SIZE, SIZE, true), new Sheet(SIZE, SIZE, true)];
    print.fill(grey(0), 1);
    tone.fill(grey(EVEN), 1);
    PAINTERS[weave](print, tone, createRng(300 + layer));
    const start = layer * SIZE * SIZE * 2;
    for (let i = 0; i < SIZE * SIZE; i++) {
      texels[start + i * 2] = print.data[i * 4];
      texels[start + i * 2 + 1] = tone.data[i * 4];
    }
  }
  return texels as Uint8Array<ArrayBuffer>;
}

export function weaveTexture(texels: Uint8Array<ArrayBuffer>): THREE.DataArrayTexture {
  const made = new THREE.DataArrayTexture(texels, SIZE, SIZE, WEAVES.length);
  made.format = THREE.RGFormat;
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.needsUpdate = true;
  return made;
}
