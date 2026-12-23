import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Build, type Cover, inside, type Lamp, matrix } from './villagebuild';

// What the houses of Vila Retalho are made of: simple shapes standing on 0, a place to build in,
// and the windows, lamps and cords that all of them share.

type Spot3 = [x: number, y: number, z: number];

export const TAU = Math.PI * 2;
export const tube = (top: number, bottom: number, tall: number, sides = 14, open = false) =>
  new THREE.CylinderGeometry(top, bottom, tall, sides, 1, open).translate(0, tall / 2, 0);
/** Turned on a lathe, from the lowest point to the highest one. */
export const lathe = (profile: [r: number, y: number][], sides = 24, from = 0, sweep = TAU) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides, from, sweep);
/** A box with round edges, as soft or carved things have. */
export const block = (wide: number, tall: number, deep: number, round = 0.06, detail = 2) =>
  new RoundedBoxGeometry(wide, tall, deep, detail, Math.min(round, wide / 2, tall / 2, deep / 2)).translate(0, tall / 2, 0);
export const plank = (wide: number, tall: number, deep: number) => new THREE.BoxGeometry(wide, tall, deep).translate(0, tall / 2, 0);
export const ball = (rx: number, ry = rx, rz = rx, detail = 12) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz);
export const hoop = (r: number, thick: number, sides = 18, around = 6, arc = TAU) => new THREE.TorusGeometry(r, thick, around, sides, arc);
export const cord = (points: Spot3[], thick: number, steps = points.length * 5, sides = 5) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), steps, thick, sides);
/** Cut out of a sheet, with its middle at z 0. */
export function cut(shape: THREE.Shape, deep: number, bevel = 0.03, curve = 8): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: curve }).translate(0, 0, -deep / 2);
}
export const outline = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
/** A door or a window with a round top, standing on 0. */
export function arch(wide: number, tall: number): THREE.Shape {
  const half = wide / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0).lineTo(half, 0).lineTo(half, tall - half).absarc(0, tall - half, half, 0, Math.PI, false);
  return shape;
}

// ---------------------------------------------------------------- what things are covered with

export const IRON: Cover = { color: 0x3a3644, shine: 0.3 };
export const BRASS: Cover = { color: 0xd29a3e, shine: 0.6 };
export const STEEL: Cover = { color: 0xb9bec8, shine: 0.75 };
export const PINE: Cover = { color: 0xc99258, weave: 'wood', print: 0x93602f, size: 1.5 };
export const OAK: Cover = { color: 0x9a6238, weave: 'wood', print: 0x5f3820, size: 1.7 };
export const LINEN: Cover = { color: 0xf0dfb8, weave: 'linen', size: 0.9 };
export const LIT: Cover = { color: 0xffcf73, weave: 'brush', size: 1.4, glow: 1 };
const HEADS = [0xd9483f, 0xf0b93a, 0x3f9a96, 0xf3ead2, 0x7a5fa8, 0xe07a3a];

// ---------------------------------------------------------------- the place

/** Light that is seen in the air: how large, its colour, and whether it is of the fire of the forge. */
export type Halo = { x: number; y: number; z: number; size: number; color: number; strength: number; fire?: boolean };
/** Where smoke comes from. */
export type Chimney = { x: number; y: number; z: number; size: number; color: number; strength: number; count: number };

/** Everything that the houses leave in the village. */
export type Site = { build: Build; lamps: Lamp[]; halos: Halo[]; chimneys: Chimney[]; /** Where embers jump from. */ embers: { x: number; y: number; z: number }[] };

const spot = new THREE.Vector3();

/** Hands to build with, at one place of the village: everything they are given is measured from there. */
export class Hands {
  constructor(readonly site: Site, private readonly base: THREE.Matrix4) {}

  /** Other hands, at a place measured from these. */
  at(x: number, y: number, z: number, turn = 0, scale: number | Spot3 = 1, pitch = 0, roll = 0): Hands {
    return new Hands(this.site, inside(this.base, matrix(x, y, z, turn, scale, pitch, roll)));
  }

  put(shape: THREE.BufferGeometry, cover: Cover, x = 0, y = 0, z = 0, turn = 0, pitch = 0, roll = 0, scale: number | Spot3 = 1): void {
    this.site.build.put(shape, inside(this.base, matrix(x, y, z, turn, scale, pitch, roll)), cover);
  }

  /** The same in the world. */
  world(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const { x: wx, y: wy, z: wz } = spot.set(x, y, z).applyMatrix4(this.base);
    return { x: wx, y: wy, z: wz };
  }

  /** Light on what is around, and seen in the air. */
  shine(x: number, y: number, z: number, reach: number, strength: number, halo = 0.6, color = 0xffb14e): void {
    const place = this.world(x, y, z);
    this.site.lamps.push({ ...place, reach, strength });
    if (halo) this.site.halos.push({ ...place, size: halo, color, strength: 0.5 });
  }

  /** A pane with someone at home, facing +z, in its frame. */
  window(x: number, y: number, z: number, wide: number, tall: number, frame: Cover = PINE, turn = 0): void {
    const here = this.at(x, y, z, turn);
    here.put(new THREE.PlaneGeometry(wide, tall), LIT, 0, 0, 0.02);
    for (const side of [-1, 1]) {
      here.put(new THREE.BoxGeometry(0.1, tall + 0.18, 0.12), frame, (side * wide) / 2, 0, 0.04);
      here.put(new THREE.BoxGeometry(wide + 0.1, 0.1, 0.12), frame, 0, (side * tall) / 2, 0.04);
    }
    here.put(new THREE.BoxGeometry(0.05, tall, 0.06), frame, 0, 0, 0.05);
    here.put(new THREE.BoxGeometry(wide, 0.05, 0.06), frame, 0, tall * 0.08, 0.05);
    here.put(new THREE.BoxGeometry(wide + 0.34, 0.09, 0.26), frame, 0, -tall / 2 - 0.09, 0.1);
    here.shine(0, 0, 0.5, 2.6, 0.55, Math.max(wide, tall) * 0.95);
  }

  /** The same, round. */
  porthole(x: number, y: number, z: number, r: number, frame: Cover = BRASS, turn = 0): void {
    const here = this.at(x, y, z, turn);
    here.put(new THREE.CircleGeometry(r, 18), LIT, 0, 0, 0.02);
    here.put(hoop(r, 0.075, 20, 6), frame, 0, 0, 0.03);
    here.put(new THREE.BoxGeometry(0.045, r * 2, 0.05), frame, 0, 0, 0.04);
    here.put(new THREE.BoxGeometry(r * 2, 0.045, 0.05), frame, 0, 0, 0.04);
    here.shine(0, 0, 0.45, 2.2, 0.45, r * 1.9);
  }

  /** A small lamp: a thimble as its roof, a warm glass and a ring to hang it. Its foot is on y 0. */
  lantern(x: number, y: number, z: number, scale = 1, reach = 3.6, strength = 0.95): void {
    const here = this.at(x, y, z, 0, scale);
    here.put(tube(0.17, 0.19, 0.06, 10), BRASS);
    here.put(lathe([[0.12, 0.06], [0.18, 0.16], [0.18, 0.3], [0.12, 0.4]], 10), { ...LIT, color: 0xffd98a });
    here.put(lathe([[0.21, 0.38], [0.18, 0.44], [0.13, 0.62], [0.05, 0.68], [0, 0.68]], 10), { ...BRASS, weave: 'dots', print: 0x8a5a24, times: [2, 0.4] });
    here.put(hoop(0.06, 0.018, 10, 4), BRASS, 0, 0.73, 0);
    here.shine(0, 0.24, 0, reach, strength, 0.95 * scale, 0xffa63c);
  }

  /** A pin as it stands in cloth, with a round head of glass. */
  pin(x: number, y: number, z: number, tall: number, head: number | undefined, thick = 0.035, size = 0.13, pitch = 0, roll = 0): void {
    const here = this.at(x, y, z, 0, 1, pitch, roll);
    here.put(tube(thick, thick * 0.6, tall, 6), STEEL);
    here.put(ball(size, size, size, 10), { color: head ?? HEADS[Math.floor(Math.abs(x * 7 + z * 13 + y * 3)) % HEADS.length], shine: 0.8 }, 0, tall + size * 0.6, 0);
  }

  /** A bow of ribbon, flat against +z, wide units from tip to tip. */
  bow(x: number, y: number, z: number, wide: number, cover: Cover, turn = 0, pitch = 0, roll = 0): void {
    const here = this.at(x, y, z, turn, wide / 2, pitch, roll);
    const loop = new THREE.Shape();
    loop.moveTo(0, 0).bezierCurveTo(0.3, 0.42, 0.95, 0.62, 1, 0.12).bezierCurveTo(1.02, -0.3, 0.4, -0.34, 0, 0);
    const tail = outline([[0, 0], [0.16, -0.06], [0.62, -0.72], [0.42, -0.68], [0.28, -0.86]]);
    for (const side of [1, -1]) {
      here.put(cut(tail, 0.03, 0.015), cover, 0, -0.02, -0.03, side > 0 ? 0 : Math.PI);
      here.put(cut(loop, 0.2, 0.07), cover, 0, 0, 0, side > 0 ? 0 : Math.PI);
    }
    here.put(ball(0.2, 0.2, 0.2, 10), cover, 0, 0.02, 0.07);
  }

  /** A closed door that stands on y, with a round top. */
  door(x: number, y: number, z: number, wide: number, tall: number, cover: Cover, frame: Cover = OAK, turn = 0): void {
    const here = this.at(x, y, z, turn);
    here.put(cut(arch(wide + 0.22, tall + 0.11), 0.1, 0.02), frame);
    here.put(cut(arch(wide, tall), 0.12, 0.02), cover, 0, 0, 0.05);
    for (const side of [-1, 1]) here.put(new THREE.BoxGeometry(0.03, tall * 0.72, 0.02), frame, side * wide * 0.17, tall * 0.4, 0.14);
    here.put(ball(0.06, 0.06, 0.06, 8), BRASS, wide * 0.32, tall * 0.42, 0.18);
    here.put(new THREE.CircleGeometry(wide * 0.17, 12), LIT, 0, tall * 0.74, 0.14);
    here.put(hoop(wide * 0.17, 0.03, 14, 5), BRASS, 0, tall * 0.74, 0.14);
  }

  /** A spool of thread standing on y. The same thing serves as a stool, a barrel or a tower. */
  spool(x: number, y: number, z: number, r: number, tall: number, thread: number, wood: Cover = PINE, tilt = 0): void {
    const here = this.at(x, y, z, 0.4, 1, 0, tilt);
    const rim = Math.min(0.2, tall * 0.13);
    const disc = (from: number): [number, number][] => [[r * 0.3, from], [r * 0.96, from], [r, from + rim * 0.3], [r, from + rim * 0.75], [r * 0.95, from + rim], [r * 0.24, from + rim]];
    here.put(lathe(disc(0), 20), { ...wood, times: [3, 0.3], size: undefined });
    here.put(lathe(disc(tall - rim), 20), { ...wood, times: [3, 0.3], size: undefined });
    here.put(lathe([[r * 0.76, rim], [r * 0.83, tall * 0.5], [r * 0.76, tall - rim]], 20), { color: thread, weave: 'yarn', times: [2, Math.max(0.5, tall * 0.62)] });
  }
}
