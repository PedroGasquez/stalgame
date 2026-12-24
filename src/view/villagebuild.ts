import * as THREE from 'three';
import { type Weave, WEAVES } from './villagepaint';

// Gathers everything that is built in Vila Retalho in one mesh, so that a whole house costs nothing
// more to draw than its points. Light is not in the colours, unlike in the field: the shaders give
// it, with the shadows that fall from one house on another.

export type Paint = (x: number, y: number, z: number) => THREE.Color;

/** What a thing is covered with. */
export type Cover = {
  color: number | Paint;
  weave?: Weave;
  /** Colour of what is printed on the weave. */
  print?: number;
  /** Units that the picture of the weave covers, laid flat on each side of the thing. */
  size?: number;
  /** Or the picture follows the shape, this many times around it and along it. */
  times?: [number, number];
  /** Light of its own, from 0 to 1. */
  glow?: number;
  /** How much it shines in the sun, like metal and glass, from 0 to 1. */
  shine?: number;
  /** Units that the wind moves each point, up to a half. */
  sway?: (x: number, y: number, z: number) => number;
};

/** A light that reaches what is around it: a lamp, a window, the fire. */
export type Lamp = { x: number; y: number; z: number; reach: number; strength: number };

export const WARM = 85; // 1 of warm light, in the byte that keeps it
const SWAY = 510;

const toScreen = (value: number) => Math.round(255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * Math.min(1, value) ** (1 / 2.4) - 0.055));
const bytes = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255];

export const matrix = (x: number, y: number, z: number, turn = 0, scale: number | [number, number, number] = 1, pitch = 0, roll = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, 'YXZ')),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale),
  );
export const inside = (outer: THREE.Matrix4, inner: THREE.Matrix4) => new THREE.Matrix4().multiplyMatrices(outer, inner);

/** Warm light on a point that faces n, from every lamp that reaches it. */
export function warmth(lamps: Lamp[], x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let sum = 0;
  for (const lamp of lamps) {
    const [dx, dy, dz] = [lamp.x - x, lamp.y - y, lamp.z - z];
    const away = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (away >= lamp.reach) continue;
    const facing = (dx * nx + dy * ny + dz * nz) / (away || 1);
    sum += lamp.strength * Math.max(0, 0.18 + 0.82 * facing) * (1 - away / lamp.reach) ** 2;
  }
  return sum;
}

const turned = new THREE.Matrix3();

export class Build {
  readonly positions: number[] = [];
  readonly index: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly dyes: number[] = [];
  private readonly prints: number[] = [];
  private readonly kinds: number[] = [];

  /** The way the things of the field are added (fieldprops.ts), so that they can stand here too. */
  add(shape: THREE.BufferGeometry, place: THREE.Matrix4, paint: Paint): void {
    this.put(shape, place, { color: paint, times: [2, 1] });
  }

  put(shape: THREE.BufferGeometry, place: THREE.Matrix4, cover: Cover): void {
    const { color, weave = 'brush', print = 0, size, times, glow = 0, shine = 0, sway } = cover;
    const flat = !times && (size !== undefined || !shape.getAttribute('uv') || /Box|Extrude|Shape/.test(shape.type));
    const from = flat && shape.index ? shape.toNonIndexed() : shape;
    const at = from.getAttribute('position').array;
    const normals = from.getAttribute('normal').array;
    const uv = from.getAttribute('uv')?.array;
    const base = this.positions.length / 3;
    const m = place.elements;
    const n = turned.getNormalMatrix(place).elements;
    const [r, g, b] = typeof color === 'number' ? bytes(color) : [0, 0, 0];
    const ink = bytes(print);
    const kind = WEAVES.indexOf(weave);
    const unit = place.getMaxScaleOnAxis() / (size ?? 2);
    for (let i = 0; i < at.length; i += 3) {
      const [x, y, z] = [at[i], at[i + 1], at[i + 2]];
      const [a, b2, c] = [normals[i], normals[i + 1], normals[i + 2]];
      const [nx, ny, nz] = [n[0] * a + n[3] * b2 + n[6] * c, n[1] * a + n[4] * b2 + n[7] * c, n[2] * a + n[5] * b2 + n[8] * c];
      const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      this.normals.push((nx / long) * 127, (ny / long) * 127, (nz / long) * 127, 0);
      this.positions.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      if (typeof color === 'number') this.dyes.push(r, g, b, glow * 255);
      else {
        const own = color(x, y, z);
        this.dyes.push(toScreen(own.r), toScreen(own.g), toScreen(own.b), glow * 255);
      }
      this.prints.push(...ink, shine * 255);
      this.kinds.push(kind, sway ? Math.min(255, sway(x, y, z) * SWAY) : 0, 0, sway ? 255 : 0);
      if (!flat) this.uvs.push(uv![(i / 3) * 2] * (times?.[0] ?? 1), uv![(i / 3) * 2 + 1] * (times?.[1] ?? 1));
    }
    if (flat) this.lay(at, unit);
    const order = from.index?.array;
    const count = order?.length ?? at.length / 3;
    for (let i = 0; i < count; i++) this.index.push(base + (order ? order[i] : i));
  }

  /** The picture laid on each triangle from the side that it faces most. */
  private lay(at: ArrayLike<number>, unit: number): void {
    for (let i = 0; i < at.length; i += 9) {
      const [ax, ay, az] = [at[i + 3] - at[i], at[i + 4] - at[i + 1], at[i + 5] - at[i + 2]];
      const [bx, by, bz] = [at[i + 6] - at[i], at[i + 7] - at[i + 1], at[i + 8] - at[i + 2]];
      const [nx, ny, nz] = [Math.abs(ay * bz - az * by), Math.abs(az * bx - ax * bz), Math.abs(ax * by - ay * bx)];
      const [u, v] = ny >= nx && ny >= nz ? [0, 2] : nx >= nz ? [2, 1] : [0, 1];
      for (let corner = i; corner < i + 9; corner += 3) this.uvs.push(at[corner + u] * unit, at[corner + v] * unit);
    }
  }

  /** The light of the lamps stays where it falls. Asked for when everything is in its place. */
  light(lamps: Lamp[]): void {
    for (let i = 0; i < this.kinds.length / 4; i++) {
      const [x, y, z] = [this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]];
      const warm = warmth(lamps, x, y, z, this.normals[i * 4] / 127, this.normals[i * 4 + 1] / 127, this.normals[i * 4 + 2] / 127);
      this.kinds[i * 4 + 2] = Math.min(255, warm * WARM);
    }
  }

  shape(): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    made.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.normals), 4, true));
    made.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    made.setAttribute('dye', new THREE.BufferAttribute(Uint8Array.from(this.dyes), 4, true));
    made.setAttribute('print', new THREE.BufferAttribute(Uint8Array.from(this.prints), 4, true));
    made.setAttribute('kind', new THREE.BufferAttribute(Uint8Array.from(this.kinds), 4));
    made.setIndex(this.index);
    return made;
  }
}
