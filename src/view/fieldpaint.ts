import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Rng } from '../sim/types';

// Painting by code. The pictures of the field are made when the page opens, so nothing has to be
// downloaded. The camera never turns, so grass is painted as it is seen: blades point up.

export type Rgb = [number, number, number];

const TAU = Math.PI * 2;
export const hex = (color: number): Rgb => [color >> 16, (color >> 8) & 255, color & 255];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
/** Around 0, mostly near it, from -1 to 1. */
export const around = (rng: Rng) => rng() + rng() - 1;

/** A colour of a list that goes from dark to light, for a light from 0 to 1. */
export function shadeOf(ramp: Rgb[], light: number): Rgb {
  const at = clamp01(light) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return mix(ramp[i], ramp[i + 1], at - i);
}

/** Light from -1 to 1 on a ball, at u and v (down) from its middle. It comes from the left and above, as in light.ts. */
export const onBall = (u: number, v: number) => u * -0.5 - v * 0.52 + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * 0.69;

/** Paint on a sheet, in the numbers the screen shows (sRGB, 0 to 255). */
export class Sheet {
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  /** On a sheet that wraps, what leaves by one side comes in by the other. */
  constructor(readonly width: number, readonly height: number, private readonly wraps = false) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  /** The first coat. Where alpha is 0 the colour still counts: it is what the edges fade into. */
  fill([r, g, b]: Rgb, alpha: number, x = 0, y = 0, width = this.width, height = this.height): void {
    for (let row = y; row < y + height; row++) {
      for (let at = (row * this.width + x) * 4, end = at + width * 4; at < end; at += 4) {
        this.data[at] = r;
        this.data[at + 1] = g;
        this.data[at + 2] = b;
        this.data[at + 3] = alpha * 255;
      }
    }
  }

  private touch(x: number, y: number, r: number, g: number, b: number, cover: number): void {
    const { data, width, height } = this;
    if (this.wraps) {
      if (x < 0) x += width;
      else if (x >= width) x -= width;
      if (y < 0) y += height;
      else if (y >= height) y -= height;
    }
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = (y * width + x) * 4;
    if (cover >= 1) {
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
      return;
    }
    if (data[at + 3] === 255) {
      data[at] += (r - data[at]) * cover;
      data[at + 1] += (g - data[at + 1]) * cover;
      data[at + 2] += (b - data[at + 2]) * cover;
      return;
    }
    const old = (data[at + 3] / 255) * (1 - cover);
    const total = cover + old;
    data[at] = (r * cover + data[at] * old) / total;
    data[at + 1] = (g * cover + data[at + 1] * old) / total;
    data[at + 2] = (b * cover + data[at + 2] * old) / total;
    data[at + 3] = total * 255;
  }

  /** An oval of paint. soft goes from 0, a clean edge, to 1, a mist. */
  dab(x: number, y: number, rx: number, ry: number, turn: number, [r, g, b]: Rgb, strength = 1, soft = 0): void {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const reachX = Math.sqrt((rx * cos) ** 2 + (ry * sin) ** 2) + 1;
    const reachY = Math.sqrt((rx * sin) ** 2 + (ry * cos) ** 2) + 1;
    // The paint is whole up to full, and there is none from none on. The middle is 0 and the edge 1.
    const blur = 0.7 / Math.min(rx, ry);
    const none = soft > 0 ? 1 : 1 + blur;
    const full = soft > 0 ? 1 - soft : 1 - blur;
    const [far, near] = [none * none, full > 0 ? full * full : -1];
    const left = Math.ceil(x - reachX);
    for (let row = Math.ceil(y - reachY); row <= y + reachY; row++) {
      let u = ((left - x) * cos + (row - y) * sin) / rx;
      let v = ((row - y) * cos - (left - x) * sin) / ry;
      for (let col = left; col <= x + reachX; col++, u += cos / rx, v -= sin / ry) {
        const away = u * u + v * v;
        if (away < near) this.touch(col, row, r, g, b, strength);
        else if (away < far) this.touch(col, row, r, g, b, ((none - Math.sqrt(away)) / (none - full)) * strength);
      }
    }
  }

  /**
   * A ball in the light, that is itself part of a larger round thing, around cx and cy. light is
   * what each of them adds, from its dark side to its bright one; the first is for both.
   */
  ball(x: number, y: number, r: number, ramp: Rgb[], cx: number, cy: number, rx: number, ry: number, light: [base: number, own: number, whole: number]): void {
    const { data, width } = this;
    const [base, own, whole] = light;
    const tones = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) tones.set(shadeOf(ramp, i / 255), i * 3);
    for (let row = Math.ceil(y - r); row <= y + r; row++) {
      const v = (row - y) / r;
      const v2 = (row - cy) / ry;
      const half = Math.sqrt(Math.max(0, r * r - (row - y) * (row - y)));
      for (let col = Math.ceil(x - half); col <= x + half; col++) {
        const u = (col - x) / r;
        const u2 = (col - cx) / rx;
        const lit = base + own * onBall(u, v) + whole * onBall(u2, v2);
        const tone = lit <= 0 ? 0 : lit >= 1 ? 765 : Math.floor(lit * 255) * 3;
        const at = (row * width + col) * 4;
        data[at] = tones[tone];
        data[at + 1] = tones[tone + 1];
        data[at + 2] = tones[tone + 2];
        data[at + 3] = 255;
      }
    }
  }

  /**
   * An oval whose light is decided point by point. of gets u and v, from -1 to 1, and says the
   * light, from 0 to 1 in ramp, and how far inside the edge the point is, in halves of the oval.
   */
  shape(x: number, y: number, rx: number, ry: number, ramp: Rgb[], of: (u: number, v: number, out: { light: number; inside: number }) => void): void {
    const out = { light: 0, inside: 0 };
    const sharp = Math.min(rx, ry) / 1.4;
    const last = ramp.length - 1;
    for (let row = Math.ceil(y - ry); row <= y + ry; row++) {
      const v = (row - y) / ry;
      for (let col = Math.ceil(x - rx); col <= x + rx; col++) {
        of((col - x) / rx, v, out);
        const cover = clamp01(out.inside * sharp + 0.5);
        if (cover < 0.01) continue;
        const at = clamp01(out.light) * last;
        const i = at >= last ? last - 1 : Math.floor(at);
        const [a, b, t] = [ramp[i], ramp[i + 1], at - i];
        this.touch(col, row, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, cover);
      }
    }
  }

  /**
   * One stroke that grows thinner, from its root to its tip. turn 0 is up and bend leans the tip.
   * It is laid line by line, so it must not lie flat.
   */
  blade(x: number, y: number, turn: number, length: number, width: number, bend: number, root: Rgb, tip: Rgb): void {
    const steps = Math.ceil(length * Math.max(0.3, Math.cos(turn + bend * 0.5)));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const angle = turn + bend * t;
      const middle = x + Math.sin(angle) * length * t;
      const row = Math.round(y - Math.cos(angle) * length * t);
      const half = ((width / 2) * (1 - t * t * 0.85)) / Math.max(0.5, Math.cos(angle));
      const r = root[0] + (tip[0] - root[0]) * t;
      const g = root[1] + (tip[1] - root[1]) * t;
      const b = root[2] + (tip[2] - root[2]) * t;
      for (let col = Math.ceil(middle - half - 0.5); col < middle + half + 0.5; col++) {
        const away = col - middle;
        const cover = half + 0.5 - (away < 0 ? -away : away);
        if (cover > 0) this.touch(col, row, r, g, b, cover < 1 ? cover : 1);
      }
    }
  }

  /** Average colour, for opaque sheets. */
  average(): THREE.Color {
    const sum = [0, 0, 0];
    const color = new THREE.Color();
    const jump = 4 * 101;
    let count = 0;
    for (let at = 0; at < this.data.length; at += jump, count++) {
      color.setRGB(this.data[at] / 255, this.data[at + 1] / 255, this.data[at + 2] / 255, THREE.SRGBColorSpace);
      sum[0] += color.r;
      sum[1] += color.g;
      sum[2] += color.b;
    }
    return color.setRGB(sum[0] / count, sum[1] / count, sum[2] / count);
  }

  texture(): THREE.DataTexture {
    return texture(this.data, this.width, this.height, this.wraps, THREE.SRGBColorSpace);
  }
}

/** space is NoColorSpace for numbers that are not a picture. */
export function texture(
  texels: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>, width: number, height: number, wraps: boolean, space: THREE.ColorSpace,
): THREE.DataTexture {
  const made = new THREE.DataTexture(texels, width, height);
  made.wrapS = made.wrapT = wraps ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  made.magFilter = THREE.LinearFilter;
  // Pictures need smaller copies of themselves. Numbers are always seen larger than they are.
  made.generateMipmaps = space !== THREE.NoColorSpace;
  made.minFilter = made.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  made.colorSpace = space;
  made.needsUpdate = true;
  return made;
}

// ---------------------------------------------------------------- noise

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Hills and hollows from 0 to 1 that repeat, at several sizes at once. */
export function noiseField(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const field = new Float32Array(size * size);
  let weight = 1;
  for (let octave = 0; octave < octaves; octave++, cells *= 2, weight *= 0.5) {
    const slopeX = new Float32Array(cells * cells);
    const slopeY = new Float32Array(cells * cells);
    for (let i = 0; i < slopeX.length; i++) {
      const angle = rng() * TAU;
      slopeX[i] = Math.cos(angle) * weight;
      slopeY[i] = Math.sin(angle) * weight;
    }
    for (let y = 0; y < size; y++) {
      const v = (y / size) * cells;
      const cy = Math.floor(v);
      const fy = v - cy;
      const sy = fade(fy);
      const high = cy * cells;
      const low = ((cy + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells;
        const cx = Math.floor(u);
        const next = (cx + 1) % cells;
        const fx = u - cx;
        const sx = fade(fx);
        const a = slopeX[high + cx] * fx + slopeY[high + cx] * fy;
        const b = slopeX[high + next] * (fx - 1) + slopeY[high + next] * fy;
        const c = slopeX[low + cx] * fx + slopeY[low + cx] * (fy - 1);
        const d = slopeX[low + next] * (fx - 1) + slopeY[low + next] * (fy - 1);
        field[y * size + x] += (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
      }
    }
  }
  let min = Infinity;
  let max = -Infinity;
  for (const value of field) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  for (let i = 0; i < field.length; i++) field[i] = (field[i] - min) / (max - min);
  return field;
}

/** Four noises that repeat, one in each channel: hue, clouds, places and small things. */
export function noiseTexture(): THREE.DataTexture {
  const size = 256;
  const texels = new Uint8Array(size * size * 4);
  const layers = [noiseField(size, 4, 4, 3), noiseField(size, 4, 3, 17), noiseField(size, 5, 2, 29), noiseField(size, 16, 3, 41)];
  layers.forEach((layer, channel) => {
    for (let i = 0; i < layer.length; i++) texels[i * 4 + channel] = layer[i] * 255;
  });
  return texture(texels, size, size, true, THREE.NoColorSpace);
}

// ---------------------------------------------------------------- the ground

export const LAWN = { root: hex(0x5b9648), low: hex(0x76a94e), body: hex(0x86b452), tip: hex(0x9dca60), sun: hex(0xc3dc7b) };

/** Grass seen from above: strokes over a soft wash. units is the side of the sheet. */
export function paintGrass(size: number, units: number) {
  const sheet = new Sheet(size, size, true);
  const rng = createRng(5);
  const px = size / units;
  const drifts = noiseField(64, 4, 2, 71);
  const driftAt = (x: number, y: number) => drifts[Math.floor((y / size) * 64) * 64 + Math.floor((x / size) * 64)];
  sheet.fill(LAWN.body, 1);
  for (let i = 0; i < 60; i++) {
    const color = rng() < 0.5 ? LAWN.low : LAWN.tip;
    sheet.dab(rng() * size, rng() * size, between(rng, 0.5, 1.3) * px, between(rng, 0.3, 0.7) * px, around(rng) * 0.6, color, 0.35, 1);
  }
  // From the far side to the near one, so that each tuft covers the feet of those behind it.
  // Tufts come in drifts, with calm lawn in between.
  const rows = Math.round(units * 4.4);
  const columns = Math.round(units * 3);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = ((column + rng()) / columns) * size;
      const y = ((row + rng()) / rows) * size;
      const drift = driftAt(x, y);
      if (drift < 0.62 && rng() > 0.22 + drift * 0.6) {
        // Short lawn: a stroke or two, almost the colour of the ground.
        const color = mix(LAWN.body, rng() < 0.5 ? LAWN.low : LAWN.tip, 0.6);
        for (let i = 0; i < 2; i++) sheet.blade(x + around(rng) * 0.12 * px, y, around(rng) * 0.5, between(rng, 0.09, 0.17) * px, 0.045 * px, 0.1, LAWN.body, color);
        continue;
      }
      const light = clamp01(0.5 + around(rng) * 0.7);
      const tall = between(rng, 0.2, 0.3 + drift * 0.16) * px;
      const root = mix(LAWN.root, LAWN.low, 0.25 + light * 0.6);
      const tip = mix(LAWN.body, light > 0.72 ? LAWN.sun : LAWN.tip, 0.35 + light * 0.6);
      const blades = 5 + Math.floor(rng() * 5);
      for (let i = 0; i < blades; i++) {
        const side = (i / (blades - 1)) * 2 - 1;
        sheet.blade(
          x + side * 0.1 * px, y + around(rng) * 0.05 * px, side * 0.6 + around(rng) * 0.25 + 0.08,
          tall * between(rng, 0.6, 1.1) * (1 - 0.25 * Math.abs(side)), 0.058 * px, side * 0.35, root, tip,
        );
      }
    }
  }
  return { texture: sheet.texture(), average: sheet.average() };
}

/** The bright net that the sun draws on the bed of shallow water, from 0 to 1. It repeats. */
function lightNet(size: number, cells: number): Float32Array {
  const rng = createRng(14);
  const points = Float32Array.from({ length: cells * cells * 2 }, rng);
  const net = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * cells;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      let first = 9;
      let second = 9;
      for (let row = Math.floor(v) - 1; row <= v + 1; row++) {
        for (let col = Math.floor(u) - 1; col <= u + 1; col++) {
          const at = (((row + cells) % cells) * cells + ((col + cells) % cells)) * 2;
          const dx = col + points[at] - u;
          const dy = row + points[at + 1] - v;
          const away = Math.sqrt(dx * dx + dy * dy);
          if (away < first) {
            second = first;
            first = away;
          } else if (away < second) second = away;
        }
      }
      net[y * size + x] = Math.max(0, 1 - (second - first) * 2.4) ** 2;
    }
  }
  return net;
}

/**
 * Trodden earth with pebbles, for the paths, the banks and the bed of the stream. The net of
 * light of the water is in its alpha.
 */
export function paintEarth(size: number, units: number) {
  const sheet = new Sheet(size, size, true);
  const rng = createRng(8);
  const px = size / units;
  sheet.fill(hex(0xd2ae7b), 1);
  for (let i = 0; i < 130; i++) {
    const color = rng() < 0.55 ? hex(0xe2c696) : hex(0xbf9866);
    sheet.dab(rng() * size, rng() * size, between(rng, 0.25, 0.9) * px, between(rng, 0.12, 0.4) * px, around(rng) * 0.4, color, 0.4, 0.8);
  }
  // Short strokes, where feet and rain moved the earth.
  for (let i = 0; i < units * units * 9; i++) {
    const color = rng() < 0.5 ? hex(0xebd3a6) : hex(0xb38b5b);
    sheet.dab(rng() * size, rng() * size, between(rng, 0.05, 0.2) * px, between(rng, 0.012, 0.03) * px, around(rng) * 0.5, color, 0.42);
  }
  for (let i = 0; i < units * units * 2.4; i++) {
    const [x, y, r] = [rng() * size, rng() * size, between(rng, 0.025, 0.085) * px];
    const stone = mix(hex(0xe9d9b8), hex(0xb49a78), rng());
    sheet.dab(x + r * 0.35, y + r * 0.45, r * 1.1, r * 0.85, 0, hex(0xa07a4d), 0.75);
    sheet.dab(x, y, r, r * 0.75, around(rng), stone);
    sheet.dab(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.32, 0, mix(stone, [255, 250, 232], 0.6), 0.8);
  }
  const small = size / 4;
  const net = lightNet(small, 7);
  for (let y = 0; y < size; y++) {
    const high = (y >> 2) * small;
    const low = (((y >> 2) + 1) % small) * small;
    const down = (y & 3) / 4;
    for (let x = 0; x < size; x++) {
      const here = x >> 2;
      const next = (here + 1) % small;
      const t = (x & 3) / 4;
      const above = net[high + here] + (net[high + next] - net[high + here]) * t;
      const below = net[low + here] + (net[low + next] - net[low + here]) * t;
      sheet.data[(y * size + x) * 4 + 3] = (above + (below - above) * down) * 255;
    }
  }
  return sheet.texture();
}
