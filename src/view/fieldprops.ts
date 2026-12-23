import * as THREE from 'three';
import { ARENA_RADIUS } from '../sim/data';
import { createRng } from '../sim/rng';
import { heightAt, PATHS } from './fieldmap';
import { SKY, SOIL, SUN, SUNLIGHT } from './light';

// What closes the arena and tells whose valley this is: a fence, gates where the paths leave, and
// a few forgotten things, as big as houses. Nothing here moves, so the light is already in the
// colours, and each side of the field is a single mesh.

type Paint = (x: number, y: number, z: number) => THREE.Color;
/** Whatever gathers shapes: the forgotten things below also stand in the village (villagebuild.ts). */
type Gathers = { add(shape: THREE.BufferGeometry, place: THREE.Matrix4, paint: Paint, floor?: number): void };
/** x and z of its three corners. */
type Triangle = number[];

const TAU = Math.PI * 2;
/** Light that comes back from the ground, less green than the grass would send it. */
const BOUNCE = SOIL.clone().lerp(new THREE.Color(0xd9c7a2).multiplyScalar(0.54), 0.65);
const plain = (hex: number): Paint => {
  const one = new THREE.Color(hex);
  return () => one;
};
/** Darker near the ground, where the light does not reach. */
const rooted = (hex: number, height: number, low = 0.55): Paint => {
  const one = new THREE.Color(hex);
  const out = new THREE.Color();
  return (_x, y) => out.copy(one).multiplyScalar(low + (1 - low) * Math.min(1, Math.max(0, y / height)));
};

const turned = new THREE.Matrix3();

/** Shapes gathered in one mesh. */
class Pile {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly index: number[] = [];
  /** Shadows of what is big, on the land. */
  readonly shadow: Triangle[] = [];

  /** paint gets each point as it was in the shape. floor is where its shadow falls. */
  add(shape: THREE.BufferGeometry, place: THREE.Matrix4, paint: Paint, floor?: number): void {
    const at = shape.getAttribute('position').array;
    const normals = shape.getAttribute('normal').array;
    const { positions, colors, index } = this;
    const base = positions.length / 3;
    const m = place.elements;
    const n = turned.getNormalMatrix(place).elements;
    for (let i = 0; i < at.length; i += 3) {
      const [x, y, z, a, b, c] = [at[i], at[i + 1], at[i + 2], normals[i], normals[i + 1], normals[i + 2]];
      const [nx, ny, nz] = [n[0] * a + n[3] * b + n[6] * c, n[1] * a + n[4] * b + n[7] * c, n[2] * a + n[5] * b + n[8] * c];
      const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const own = paint(x, y, z);
      const sun = Math.max(0, (nx * SUN.x + ny * SUN.y + nz * SUN.z) / long);
      const sky = (ny / long) * 0.5 + 0.5;
      colors.push(
        own.r * (BOUNCE.r + (SKY.r - BOUNCE.r) * sky + SUNLIGHT.r * sun),
        own.g * (BOUNCE.g + (SKY.g - BOUNCE.g) * sky + SUNLIGHT.g * sun),
        own.b * (BOUNCE.b + (SKY.b - BOUNCE.b) * sky + SUNLIGHT.b * sun),
      );
      positions.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
    const order = shape.index?.array;
    const count = order?.length ?? at.length / 3;
    for (let i = 0; i < count; i++) index.push(base + (order ? order[i] : i));
    if (floor === undefined) return;
    const fallen = (i: number) => {
      const from = index[i] * 3;
      const high = Math.max(0, positions[from + 1] - floor) / SUN.y;
      return [positions[from] - SUN.x * high, positions[from + 2] - SUN.z * high];
    };
    for (let i = index.length - count; i < index.length; i += 3) this.shadow.push([...fallen(i), ...fallen(i + 1), ...fallen(i + 2)]);
  }

  shape(): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    made.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    made.setIndex(this.index);
    return made;
  }
}

const matrix = (x: number, y: number, z: number, turn = 0, scale = 1, pitch = 0, roll = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, 'YXZ')),
    new THREE.Vector3(scale, scale, scale),
  );
const inside = (outer: THREE.Matrix4, inner: THREE.Matrix4) => new THREE.Matrix4().multiplyMatrices(outer, inner);
const lathe = (profile: [number, number][], sides: number) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);

// ---------------------------------------------------------------- forgotten things

const CORAL = 0xc8434d;
const PAPER = 0xf6ead0;

/** A spool of thread, standing on 0, 2 wide and 2.3 tall. */
export function spool(pile: Gathers, place: THREE.Matrix4, thread: number, floor: number): void {
  const belly = (y: number) => 0.74 + 0.1 * Math.sin(((y - 0.2) / 1.9) * Math.PI);
  const rim = (y: number): [number, number][] => [[0.55, y], [1, y], [1.03, y + 0.1], [1, y + 0.2], [0.5, y + 0.2]];
  const windings = Array.from({ length: 27 }, (_, i): [number, number] => {
    const y = 0.2 + (1.9 * i) / 26;
    return [belly(y) - (i % 2) * 0.05, y];
  });
  const [wood, yarn, dark] = [0xcf9f66, thread, 0x5a3b28].map((hex) => new THREE.Color(hex));
  const out = new THREE.Color();
  pile.add(lathe([...rim(0), ...windings, ...rim(2.1), [0.26, 2.3], [0.22, 2.0]], 26), place, (x, y, z) => {
    const r = Math.hypot(x, z);
    if (y > 0.21 && y < 2.09 && r > 0.6) return out.copy(yarn).multiplyScalar(r < belly(y) - 0.02 ? 0.6 : 1.08);
    if (r < 0.24) return dark;
    return out.copy(wood).multiplyScalar(r < 0.6 ? 0.78 : 1);
  }, floor);
}

/** A button lying on 0, 2 wide, with four holes. */
export function button(pile: Gathers, place: THREE.Matrix4, tint: number, thread?: number, floor?: number): void {
  const face = new THREE.Shape().absarc(0, 0, 0.8, 0, TAU);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * TAU) / 4;
    face.holes.push(new THREE.Path().absarc(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.12, 0, TAU, true));
  }
  const own = new THREE.Color(tint);
  const out = new THREE.Color();
  pile.add(new THREE.ShapeGeometry(face, 9).rotateX(-Math.PI / 2).translate(0, 0.13, 0), place, (x, _y, z) => out.copy(own).multiplyScalar(0.8 + 0.2 * Math.hypot(x, z)));
  pile.add(lathe([[0.98, 0], [1, 0.1], [0.96, 0.2], [0.88, 0.22], [0.82, 0.17], [0.78, 0.13]], 30), place, () => own, floor);
  pile.add(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2).translate(0, 0.03, 0), place, plain(0x3a2c2a));
  if (thread === undefined) return;
  for (const turn of [TAU / 8, -TAU / 8]) {
    pile.add(new THREE.CapsuleGeometry(0.055, 0.56, 2, 6), inside(place, matrix(0, 0.17, 0, turn, 1, 0, Math.PI / 2)), plain(thread));
  }
}

/** An open book lying on 0, 2.9 wide and 2 deep, whose lines are read from +z. */
export function openBook(pile: Gathers, place: THREE.Matrix4, cover: number, floor: number): void {
  const page = (u: number) => 0.13 + 0.17 * Math.sin(Math.PI * u ** 0.55) + 0.03 * (1 - u);
  /** A strip that follows the page, between two distances from the spine. */
  const strip = (side: number, from: number, to: number, front: number, back: number, lift: number, pieces: number) => {
    const made = new THREE.PlaneGeometry(1, 1, pieces, 1).rotateX(-Math.PI / 2);
    const at = made.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const t = at.getX(i) + 0.5;
      const u = side > 0 ? from + (to - from) * t : to + (from - to) * t;
      at.setXYZ(i, side * u * 1.38, page(u) + lift, at.getZ(i) > 0 ? front : back);
    }
    made.computeVertexNormals();
    return made;
  };
  const rng = createRng(4);
  const [paper, shade] = [new THREE.Color(PAPER), new THREE.Color(0xd2bb92)];
  const out = new THREE.Color();
  for (const side of [-1, 1]) {
    pile.add(new THREE.BoxGeometry(1.46, 0.07, 2.08).translate(side * 0.73, 0.035, 0), place, plain(cover), floor);
    pile.add(strip(side, 0, 1, 0.96, -0.96, 0, 12), place, (x) => out.copy(shade).lerp(paper, Math.min(1, Math.abs(x) * 3.2)), floor);
    // The edge of the pages, in layers.
    for (let layer = 0; layer < 4; layer++) {
      const edge = new THREE.PlaneGeometry(1, 1, 12, 1);
      const at = edge.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        const u = side > 0 ? at.getX(i) + 0.5 : 0.5 - at.getX(i);
        at.setXYZ(i, side * u * 1.38, 0.07 + ((page(u) - 0.07) * (layer + (at.getY(i) > 0 ? 1 : 0))) / 4, 0.96);
      }
      edge.computeVertexNormals();
      pile.add(edge, place, plain(layer % 2 ? 0xe9d9b6 : 0xc9b48b));
    }
    for (let line = side < 0 ? 5 : 0; line < 9; line++) {
      const z = -0.74 + line * 0.18;
      pile.add(strip(side, 0.16, line % 4 === 3 ? 0.4 + rng() * 0.3 : 0.86, z + 0.05, z, 0.008, 6), place, plain(0xa3907a));
    }
  }
  // A picture on the left page: a hill with a tree under the sun.
  const draw = (shape: THREE.Shape, lift: number, hex: number) => {
    const made = new THREE.ShapeGeometry(shape, 10).rotateX(-Math.PI / 2);
    const at = made.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setY(i, page(-at.getX(i) / 1.38) + lift);
    made.computeVertexNormals();
    pile.add(made, place, plain(hex));
  };
  const spot = (x: number, y: number, rx: number, ry = rx) => new THREE.Shape().absellipse(x, y, rx, ry, 0, TAU);
  pile.add(strip(-1, 0.18, 0.84, 0.05, -0.78, 0.006, 8), place, plain(0xa5d6dc));
  draw(spot(-0.92, 0.55, 0.12), 0.012, 0xf4bd4c);
  draw(spot(-0.56, 0.56, 0.12, 0.05), 0.012, 0xf4fbf6);
  const hill = new THREE.Shape([[-1.158, -0.05], [-0.25, -0.05], [-0.25, 0.12], [-0.45, 0.24], [-0.7, 0.28], [-0.95, 0.2], [-1.158, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
  draw(hill, 0.02, 0x86b452);
  draw(new THREE.Shape([[-0.5, 0.18], [-0.45, 0.18], [-0.46, 0.36], [-0.49, 0.36]].map(([x, y]) => new THREE.Vector2(x, y))), 0.028, 0x8a6242);
  draw(spot(-0.475, 0.42, 0.13, 0.12), 0.034, 0x4f9a55);
}

/** A closed book lying on 0, 1.5 wide, 0.42 thick and 2 deep, with its spine on the left. */
export function closedBook(pile: Gathers, place: THREE.Matrix4, cover: number, floor: number): void {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, casts = false) =>
    pile.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), place, plain(hex), casts ? floor : undefined);
  for (let layer = 0; layer < 5; layer++) box(1.36, 0.066, 1.88, 0.02, 0.078 + layer * 0.066, 0, layer % 2 ? 0xcbb68c : 0xf0e2c2);
  box(1.5, 0.045, 2, 0, 0.0225, 0, cover);
  box(1.5, 0.045, 2, 0, 0.3975, 0, cover, true);
  const spine = new THREE.CylinderGeometry(0.21, 0.21, 2, 10, 1, false, Math.PI, Math.PI);
  pile.add(spine.rotateX(Math.PI / 2).scale(0.5, 1, 1).translate(-0.74, 0.21, 0), place, plain(cover));
  const gold = 0xe0b45a;
  for (const z of [-0.82, 0.82]) box(1.16, 0.01, 0.045, 0.04, 0.424, z, gold);
  for (const x of [-0.54, 0.62]) box(0.045, 0.01, 1.64, x, 0.424, 0, gold);
  box(0.5, 0.012, 0.3, 0.04, 0.424, -0.32, PAPER);
}

/** A pencil standing on 0, 0.32 wide, with its eraser up. */
export function pencil(pile: Gathers, place: THREE.Matrix4, tall: number, tint: number): void {
  const body = new THREE.CylinderGeometry(0.16, 0.16, tall - 0.36, 6).translate(0, (tall - 0.36) / 2, 0).toNonIndexed();
  body.computeVertexNormals(); // six flat sides
  pile.add(body, place, rooted(tint, tall * 0.4));
  pile.add(new THREE.CylinderGeometry(0.165, 0.165, 0.16, 10, 1, true).translate(0, tall - 0.28, 0), place, plain(0xc3bfa8));
  pile.add(new THREE.CylinderGeometry(0.14, 0.16, 0.2, 10).translate(0, tall - 0.1, 0), place, plain(0xe88f8f));
}

// ---------------------------------------------------------------- where they are

type Giant = {
  what: 'openBook' | 'closedBook' | 'spool' | 'button';
  x: number; z: number; size: number; tint: number;
  turn?: number; pitch?: number; roll?: number; lift?: number;
};

/** Few, and far from each other: each one is a place to remember. */
export const GIANTS: Giant[] = [
  { what: 'openBook', x: -9, z: -67.4, size: 4.2, tint: 0x9c3546, turn: 0.14, pitch: 0.06, lift: 0.35 },
  { what: 'spool', x: -39.7, z: -52.2, size: 2.1, tint: CORAL, turn: 0.4, roll: 0.05 },
  { what: 'button', x: 52.6, z: -39.6, size: 3.2, tint: 0xf4e3bd, turn: -0.35, pitch: 1.02, lift: 1.7 },
  { what: 'closedBook', x: 66.8, z: 1, size: 3.5, tint: 0x2f6f86, turn: 0.5, lift: 0.2 },
  { what: 'closedBook', x: 67, z: 0.8, size: 2.9, tint: 0xb4683a, turn: 0.12, lift: 1.72 },
  { what: 'spool', x: -61.8, z: 24, size: 1.9, tint: 0xe0a63c, turn: 1.2, roll: 1.571, lift: 2 },
  { what: 'button', x: 6, z: 65, size: 2.1, tint: 0x4d87a8, turn: 0.3, pitch: 0.12 },
  { what: 'spool', x: 52.6, z: 40.4, size: 1.6, tint: 0x3f8c94, turn: 0.2 },
];

/** Big buttons lost in the grass of the arena, flat on the ground. */
export const LOST = [
  { x: -5.4, z: -7.4, r: 1.25, tint: 0xfff1d2 }, { x: 20, z: 19.5, r: 1.5, tint: 0xb9604f }, { x: -34, z: -8, r: 1.6, tint: 0x5f93a6 },
  { x: 6, z: -35, r: 1.4, tint: 0xe5c37a }, { x: -8, z: 40, r: 1.55, tint: 0xd9c9b0 }, { x: 45, z: -15, r: 1.45, tint: 0x8a6f9c },
];

/** The thread that ran away from the red spool. It ends in the first button that the hero sees. */
const THREAD: [x: number, z: number][] = [
  [-38.6, -51.4], [-36.4, -48.9], [-31.5, -48.6], [-27, -45], [-29.5, -39], [-24, -34.5], [-17.5, -36.5], [-13.5, -32], [-17, -26.5],
  [-13, -22.5], [-14.6, -17], [-12.4, -12.4], [-15.6, -8.6], [-12, -5], [-8.6, -6.6], [-6.6, -9.3], [-5.0, -7.2],
];

/** Where the fence stands, on the flat land outside the arena. */
export const FENCE = ARENA_RADIUS + 1.4;

/** Where each path leaves the arena, and how wide its gate is, both as angles around the field. */
const GATES = [PATHS[0], [...PATHS[0]].reverse(), PATHS[1], PATHS[2]].map((path) => {
  const { x, z, half } = path.find((point, i) => i > 0 && Math.hypot(point.x, point.z) >= FENCE && Math.hypot(path[i - 1].x, path[i - 1].z) < FENCE)!;
  return { a: Math.atan2(z, x), half: (half + 0.85) / FENCE };
}).sort((one, other) => one.a - other.a);

const WOODS = [0xcfa470, 0xc09060, 0xdab583, 0xb58657];
const SIDES = 16;

/** One mesh for what lies in the arena, one for each side of what is around it, and the shadows of the giants. */
export function buildProps() {
  const sides = Array.from({ length: SIDES }, () => new Pile());
  const flat = new Pile();
  const pileAt = (x: number, z: number) => sides[Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * SIDES)];
  const rng = createRng(73);
  const wood = () => WOODS[Math.floor(rng() * WOODS.length)];

  const post = new THREE.CylinderGeometry(0.15, 0.18, 1.2, 7).translate(0, 0.52, 0);
  const rail = new THREE.BoxGeometry(1, 0.19, 0.1);
  // The fence goes from each gate to the next one.
  const lean = () => (rng() - 0.5) * 0.12;
  GATES.forEach((gate, n) => {
    const from = gate.a + gate.half;
    const next = GATES[(n + 1) % GATES.length];
    const to = next.a - next.half + (n + 1 < GATES.length ? 0 : TAU);
    const count = Math.round(((to - from) * FENCE) / 2.35);
    const spots = Array.from({ length: count + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / count;
      const r = FENCE + (i % count ? (rng() - 0.5) * 0.25 : 0);
      return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
    });
    spots.forEach((spot, i) => {
      const pile = pileAt(spot.x, spot.z);
      if (i % count === 0) {
        // The gate hangs from two pins.
        pile.add(new THREE.CylinderGeometry(0.1, 0.1, 2, 8).translate(0, 0.9, 0), matrix(spot.x, 0, spot.z), rooted(0xc9cdc8, 1));
        pile.add(new THREE.SphereGeometry(0.33, 14, 10), matrix(spot.x, 2.1, spot.z), plain(CORAL));
      } else if (rng() < 0.12) {
        pencil(pile, matrix(spot.x, -0.1, spot.z, rng() * TAU, 1, lean() * 2, lean() * 2), 1.45, [0xe3b23c, 0x3f8c94, CORAL][Math.floor(rng() * 3)]);
      } else {
        pile.add(post, matrix(spot.x, 0, spot.z, rng() * TAU, 1, lean(), lean()), rooted(wood(), 0.8));
      }
      if (i === count) return;
      for (const height of [0.38, 0.8]) {
        const [a, b] = [spot, spots[i + 1]].map((end) => end.clone().setY(height + (rng() - 0.5) * 0.09));
        const way = b.clone().sub(a);
        const place = new THREE.Matrix4().compose(
          a.clone().add(b).multiplyScalar(0.5),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), way.clone().normalize()),
          new THREE.Vector3(way.length() + 0.24, 1, 1),
        );
        pile.add(rail, place, plain(wood()));
      }
    });
    const place = matrix(Math.cos(gate.a) * FENCE, 0, Math.sin(gate.a) * FENCE, Math.PI / 2 - gate.a);
    const pile = pileAt(Math.cos(gate.a), Math.sin(gate.a));
    const wide = gate.half * FENCE;
    for (const y of [0.3, 0.7, 1.1]) pile.add(new THREE.BoxGeometry(wide * 2 - 0.2, 0.2, 0.1), inside(place, matrix(0, y, 0)), plain(0xe6c793));
    for (const x of [-1, 1]) pile.add(new THREE.BoxGeometry(0.2, 1.1, 0.12), inside(place, matrix(x * (wide - 0.32), 0.72, 0)), plain(0xe6c793));
    pile.add(new THREE.BoxGeometry(wide * 1.7, 0.17, 0.08), inside(place, matrix(0, 0.7, 0.07, 0, 1, 0, Math.atan2(0.7, wide * 1.6))), plain(0xcfa470));
  });

  for (const { what, x, z, size, tint, turn = 0, pitch = 0, roll = 0, lift = 0 } of GIANTS) {
    const floor = heightAt(x, z);
    const place = matrix(x, floor - 0.25 + lift, z, turn, size, pitch, roll);
    const pile = pileAt(x, z);
    if (what === 'openBook') openBook(pile, place, tint, floor);
    else if (what === 'closedBook') closedBook(pile, place, tint, floor);
    else if (what === 'spool') spool(pile, place, tint, floor);
    else button(pile, place, tint, CORAL, floor);
  }

  for (const { x, z, r, tint } of LOST) button(flat, matrix(x, -0.02, z, x, r, 0.03, 0.02), tint, undefined, -0.3);
  const points = THREAD.map(([x, z], i) => new THREE.Vector3(x, i ? 0.04 : 0.9, z));
  points.at(-1)!.y = 0.3;
  const [light, dark] = [new THREE.Color(0xd8525a), new THREE.Color(0xa93541)];
  const rings = 420;
  const yarn = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), rings, 0.085, 4);
  // Twisted: a light turn, a dark turn.
  let count = 0;
  flat.add(yarn, new THREE.Matrix4(), () => (Math.floor(count++ / 5) % 2 ? light : dark), -0.12);

  return { flat: flat.shape(), sides: sides.map((pile) => pile.shape()), shadow: [flat, ...sides].flatMap((pile) => pile.shadow) };
}
