import * as THREE from 'three';
import type { ClassId, Drop, EnemyKind, HordeKind } from '../sim/types';

export const TAU = Math.PI * 2;
export const KINDS: HordeKind[] = ['bulim', 'novelo', 'relojim', 'valete', 'lebre', 'sopeira'];

/** Dusk in the attic valley: ambers, petrol blues and faded cloth. */
export const COLORS = {
  dusk: 0x1d3640,
  petrol: 0x1f6f7c,
  petrolDark: 0x123f4b,
  cream: 0xf4e2bd,
  wine: 0x9c2f45,
  rose: 0xd8647a,
  brass: 0xd9a441,
  bark: 0x4a2c22,
  moss: 0x47583a,
  ember: 0xff8a2b,
  flame: 0xffc75a,
  turquoise: 0x3fdccb,
  steam: 0xe8e2d2,
};

/** Cap and scarf of each class, on the sprite and on the shape. */
export const CLASS_COLORS: Record<ClassId, { cap: number; scarf: number }> = {
  aprendiz: { cap: COLORS.petrol, scarf: COLORS.wine },
  espadachim: { cap: 0xa9bac6, scarf: COLORS.cream },
  mago: { cap: 0xf0b354, scarf: 0x5c3078 },
  arqueiro: { cap: 0xb04a28, scarf: 0xe39a2e },
};

export const EMBER = new THREE.Color(COLORS.ember);
export const FLAME = new THREE.Color(COLORS.flame);
export const TURQUOISE = new THREE.Color(COLORS.turquoise);
export const CREAM = new THREE.Color(COLORS.cream);
export const ROSE = new THREE.Color(COLORS.rose);
export const STEAM = new THREE.Color(COLORS.steam);
export const WHITE = new THREE.Color(0xffffff);

/** The shell of the Relojim, the Valete and the painting of the Sopeira. */
const MIDNIGHT = 0x3b3f8f;
const CARDBOARD = 0xdcc48e;
const COBALT = 0x2c5f9e;

/** Cloth and shell bits that fly out of each creature. */
export const DEBRIS: Record<EnemyKind, THREE.Color[]> = {
  bulim: [new THREE.Color(COLORS.petrol), CREAM, STEAM],
  novelo: [new THREE.Color(COLORS.wine), ROSE, CREAM],
  relojim: [new THREE.Color(MIDNIGHT), new THREE.Color(COLORS.brass), CREAM],
  rei: [new THREE.Color(COLORS.bark), new THREE.Color(COLORS.wine), CREAM],
  // The larger bits of these three are in tornfx.ts.
  valete: [new THREE.Color(CARDBOARD), new THREE.Color(COLORS.wine), new THREE.Color(COLORS.bark)],
  lebre: [CREAM, new THREE.Color(COLORS.brass), ROSE],
  sopeira: [STEAM, new THREE.Color(COBALT), CREAM],
  marionete: [new THREE.Color(COLORS.bark), CREAM, STEAM],
  reiDesmontado: [new THREE.Color(COLORS.bark), new THREE.Color(COLORS.wine), CREAM],
  fiapoDesfiada: [new THREE.Color(COLORS.bark), CREAM, STEAM],
};

export const DROP_COLOR: Record<Drop['kind'], THREE.Color> = {
  xp: TURQUOISE,
  sucata: new THREE.Color(COLORS.brass),
  pocao: ROSE,
  carta: CREAM,
  embrulho: new THREE.Color(0xff9632),
  imaDourado: new THREE.Color(0xffc22e),
};

type Triple = [number, number, number];

/** One painted primitive, ready to be merged with others into a single shape. */
export function part(
  geometry: THREE.BufferGeometry,
  color: number,
  at: Triple = [0, 0, 0],
  scale: Triple = [1, 1, 1],
  turn: Triple = [0, 0, 0],
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.scale(...scale);
  g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
  g.translate(...at);
  g.computeVertexNormals(); // flat faces, like folded card
  const { r, g: green, b } = new THREE.Color(color);
  const colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const ball = (detail = 10) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7));
export const box = () => new THREE.BoxGeometry(1, 1, 1);
export const tube = (top: number, bottom: number, height: number, sides = 10) =>
  new THREE.CylinderGeometry(top, bottom, height, sides);
export const hoop = (radius: number, thickness: number, sides = 14) =>
  new THREE.TorusGeometry(radius, thickness, 5, sides);

const eyes = (x: number, y: number, z: number, size: number) =>
  [-x, x].flatMap((side) => [
    part(ball(8), 0xfff8e6, [side, y, z], [size, size * 1.2, size * 0.6]),
    part(ball(6), 0x20151a, [side, y, z + size * 0.45], [size * 0.5, size * 0.65, size * 0.4]),
  ]);

/** Every creature faces +z. The yarn ball is centred on its middle, because it rolls. */
export const CREATURE_SHAPES: Record<HordeKind, () => THREE.BufferGeometry[]> = {
  // A walking teapot: round enamel belly, cream lid, spout ahead and handle behind.
  bulim: () => [
    part(ball(12), COLORS.petrol, [0, 0.55, 0], [0.52, 0.44, 0.52]),
    part(hoop(0.47, 0.045, 16), COLORS.cream, [0, 0.66, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(tube(0.2, 0.36, 0.13, 12), COLORS.cream, [0, 0.98, 0]),
    part(ball(7), COLORS.ember, [0, 1.11, 0], [0.1, 0.1, 0.1]),
    part(tube(0.07, 0.15, 0.55, 8), COLORS.petrol, [0, 0.7, 0.62], [1, 1, 1], [0.85, 0, 0]),
    part(hoop(0.25, 0.06, 12), COLORS.cream, [0, 0.6, -0.55], [1, 1, 1], [0, Math.PI / 2, 0]),
    part(tube(0.09, 0.13, 0.2, 7), COLORS.bark, [-0.22, 0.1, 0.02]),
    part(tube(0.09, 0.13, 0.2, 7), COLORS.bark, [0.22, 0.1, 0.02]),
    ...eyes(0.24, 0.72, 0.4, 0.12),
  ],
  // A ball of yarn: crossed strands and a loose end.
  novelo: () => [
    part(ball(10), COLORS.wine, [0, 0, 0], [0.4, 0.4, 0.4]),
    part(hoop(0.385, 0.05), COLORS.rose, [0, 0, 0], [1, 1, 1], [0.5, 0, 0]),
    part(hoop(0.385, 0.05), COLORS.rose, [0, 0, 0], [1, 1, 1], [1.9, 0.6, 0]),
    part(hoop(0.385, 0.05), COLORS.cream, [0, 0, 0], [1, 1, 1], [0.2, 1.5, 0.5]),
    part(tube(0.03, 0.03, 0.5, 5), COLORS.rose, [0.3, 0.25, -0.3], [1, 1, 1], [0.9, 0, 0.8]),
  ],
  // A wind-up beetle: clock face on its back and a big key at the tail.
  relojim: () => [
    part(ball(12), MIDNIGHT, [0, 0.45, -0.05], [0.66, 0.42, 0.76]),
    part(tube(0.5, 0.54, 0.1, 18), COLORS.brass, [0, 0.83, -0.05], [1, 1, 1], [0.12, 0, 0]),
    part(tube(0.42, 0.42, 0.06, 18), COLORS.cream, [0, 0.89, -0.04], [1, 1, 1], [0.12, 0, 0]),
    part(box(), COLORS.bark, [0, 0.94, 0.1], [0.06, 0.04, 0.32], [0.12, 0, 0]),
    part(box(), COLORS.wine, [0.11, 0.94, -0.06], [0.24, 0.04, 0.06], [0.12, 0, 0]),
    part(ball(8), COLORS.bark, [0, 0.38, 0.72], [0.3, 0.26, 0.24]),
    ...eyes(0.16, 0.5, 0.84, 0.09),
    part(tube(0.05, 0.05, 0.35, 6), COLORS.brass, [0, 0.6, -0.9], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(hoop(0.15, 0.055, 10), COLORS.brass, [-0.16, 0.6, -1.1]),
    part(hoop(0.15, 0.055, 10), COLORS.brass, [0.16, 0.6, -1.1]),
    ...[-0.4, 0, 0.4].flatMap((z) =>
      [-1, 1].map((side) =>
        part(tube(0.05, 0.04, 0.55, 5), COLORS.bark, [side * 0.66, 0.24, z], [1, 1, 1], [
          0,
          0,
          side * 0.9,
        ]),
      ),
    ),
  ],
  // An old playing card on two thin legs, with a needle for a lance.
  valete: () => [
    part(box(), COLORS.wine, [0, 0.98, 0], [0.78, 1.06, 0.06]),
    part(box(), CARDBOARD, [0, 0.98, 0.02], [0.68, 0.96, 0.06]),
    part(ball(6), COLORS.wine, [0, 0.78, 0.05], [0.16, 0.18, 0.03]),
    ...eyes(0.13, 1.18, 0.06, 0.08),
    ...[-1, 1].flatMap((side) => [
      part(tube(0.045, 0.045, 0.46, 5), COLORS.bark, [side * 0.17, 0.24, 0]),
      part(ball(6), COLORS.bark, [side * 0.17, 0.05, 0.05], [0.09, 0.05, 0.13]),
      part(tube(0.04, 0.04, 0.4, 5), CARDBOARD, [side * 0.44, 0.92, 0.14], [1, 1, 1], [1.1, 0, 0]),
    ]),
    part(tube(0.012, 0.035, 1.7, 5), 0xc3cad2, [0.44, 0.84, 0.5], [1, 1, 1], [1.45, 0, 0]),
  ],
  // A rag hare with a hook for each hand. One of its ears is bent.
  lebre: () => [
    part(ball(9), COLORS.cream, [0, 0.52, -0.08], [0.36, 0.42, 0.4]),
    part(ball(7), COLORS.rose, [0.14, 0.6, 0.14], [0.2, 0.2, 0.16]),
    part(ball(7), COLORS.petrol, [-0.2, 0.42, -0.2], [0.2, 0.22, 0.24]),
    part(ball(9), COLORS.cream, [0, 1.06, 0.12], [0.27, 0.25, 0.27]),
    ...eyes(0.12, 1.12, 0.33, 0.07),
    part(ball(7), COLORS.cream, [-0.13, 1.5, 0.02], [0.08, 0.32, 0.05]),
    part(ball(7), COLORS.brass, [0.13, 1.4, 0.02], [0.08, 0.22, 0.05]),
    part(ball(7), COLORS.brass, [0.28, 1.54, 0.04], [0.19, 0.07, 0.05]),
    part(ball(6), COLORS.cream, [0, 0.42, -0.5], [0.13, 0.13, 0.13]),
    ...[-1, 1].flatMap((side) => [
      part(ball(7), COLORS.cream, [side * 0.22, 0.1, 0.12], [0.12, 0.1, 0.34]),
      part(new THREE.TorusGeometry(0.12, 0.03, 4, 8, Math.PI * 1.3), 0xc3cad2, [side * 0.36, 0.6, 0.34], [1, 1, 1], [0, Math.PI / 2, 0]),
    ]),
  ],
  // A cracked tureen on six legs of forks, with a claw on each side.
  sopeira: () => [
    part(ball(12), COLORS.steam, [0, 0.86, 0], [0.66, 0.46, 0.66]),
    part(hoop(0.62, 0.05, 18), COBALT, [0, 0.98, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(tube(0.2, 0.6, 0.24, 14), COLORS.steam, [0, 1.36, -0.05], [1, 1, 1], [-0.24, 0, 0]),
    part(ball(7), COBALT, [0, 1.54, -0.1], [0.11, 0.11, 0.11]),
    part(ball(8), 0x2a1530, [0, 1.12, 0.34], [0.44, 0.12, 0.34]),
    ...[-1, 1].flatMap((side) => [
      part(ball(6), 0xffb347, [side * 0.16, 1.16, 0.6], [0.08, 0.08, 0.06]),
      part(ball(7), COLORS.steam, [side * 0.7, 0.72, 0.6], [0.2, 0.15, 0.26]),
      ...[-0.42, 0, 0.42].map((z) => part(tube(0.05, 0.03, 0.95, 5), 0xc3cad2, [side * 0.78, 0.42, z], [1, 1, 1], [0, 0, side * 0.5])),
    ]),
  ],
};

/** The hand of the hero made of shapes, on his right. */
export const SHAPE_HAND: Triple = [-0.42, 0.72, 0.26];

/** A small figure in a patched coat. The hood and scarf change with the class. */
export const heroParts = (hood: number, scarf: number) => [
  part(tube(0.2, 0.46, 0.85, 9), COLORS.cream, [0, 0.55, 0]),
  part(box(), COLORS.brass, [-0.14, 0.45, 0.35], [0.2, 0.2, 0.08], [-0.3, 0, 0.15]),
  part(box(), COLORS.brass, [0.2, 0.32, -0.36], [0.24, 0.22, 0.08], [0.3, 0, -0.1]),
  part(tube(0.07, 0.1, 0.42, 7), COLORS.cream, [-0.33, 0.78, 0.14], [1, 1, 1], [-0.5, 0, -0.5]),
  part(ball(7), 0xf0c8a0, SHAPE_HAND, [0.09, 0.09, 0.09]),
  part(hoop(0.22, 0.09, 10), scarf, [0, 0.98, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
  part(box(), scarf, [-0.12, 0.85, -0.3], [0.14, 0.42, 0.06], [0.35, 0, 0]),
  part(ball(10), 0xf0c8a0, [0, 1.22, 0.04], [0.27, 0.26, 0.26]),
  part(ball(10), hood, [0, 1.3, -0.07], [0.33, 0.31, 0.31]),
  part(ball(6), hood, [0, 1.58, -0.24], [0.13, 0.13, 0.13]),
  part(ball(6), 0x20151a, [-0.1, 1.2, 0.29], [0.04, 0.055, 0.03]),
  part(ball(6), 0x20151a, [0.1, 1.2, 0.29], [0.04, 0.055, 0.03]),
  part(tube(0.09, 0.11, 0.16, 7), COLORS.bark, [-0.16, 0.08, 0.05]),
  part(tube(0.09, 0.11, 0.16, 7), COLORS.bark, [0.16, 0.08, 0.05]),
];

/** The glass of the lantern, brighter in the middle, where the flame is. */
function glass(): THREE.BufferGeometry {
  const g = part(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 8, 4), 0);
  const [at, paint] = [g.getAttribute('position'), g.getAttribute('color')];
  const [edge, middle, shown] = [new THREE.Color(0xffb23c), new THREE.Color(0xfff3b4), new THREE.Color()];
  for (let i = 0; i < at.count; i++) {
    const { r, g: green, b } = shown.lerpColors(middle, edge, Math.min(1, Math.abs(at.getY(i) + 0.03) / 0.14));
    paint.setXYZ(i, r, green, b);
  }
  return g;
}

/** The lantern of the Aprendiz and of the Mago. Its middle is on 0. */
export const lanternParts = () => [
  part(tube(0.15, 0.17, 0.06, 8), 0xa8702f, [0, -0.17, 0]),
  glass(),
  part(tube(0.05, 0.155, 0.11, 8), COLORS.brass, [0, 0.18, 0]),
  part(hoop(0.07, 0.022, 10), COLORS.brass, [0, 0.28, 0]),
];

const INK = 0x2f1712;

/** A shape turned inside out: only its far side is seen, so a larger one draws the outline of what it holds. */
function outline(geometry: THREE.BufferGeometry, color: number, at?: Triple, scale?: Triple): THREE.BufferGeometry {
  const g = part(geometry, color, at, scale);
  const points = g.getAttribute('position');
  for (let i = 0; i < points.count; i += 3) {
    const [x, y, z] = [points.getX(i + 1), points.getY(i + 1), points.getZ(i + 1)];
    points.setXYZ(i + 1, points.getX(i + 2), points.getY(i + 2), points.getZ(i + 2));
    points.setXYZ(i + 2, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/** A cut bead: light and dark faces take turns, so it glints while it spins. */
function gem(): THREE.BufferGeometry {
  const g = part(new THREE.OctahedronGeometry(0.17), 0, [0, 0, 0], [1, 1.4, 1]);
  const [normal, paint] = [g.getAttribute('normal'), g.getAttribute('color')];
  const [pale, light, deep, dark] = [0xf0fffb, 0x63ecdf, 0x17a7a8, 0x0b6f7c].map((color) => new THREE.Color(color));
  for (let i = 0; i < paint.count; i++) {
    const even = normal.getX(i) > 0 === normal.getZ(i) > 0;
    const { r, g: green, b } = normal.getY(i) > 0 ? (even ? pale : light) : even ? deep : dark;
    paint.setXYZ(i, r, green, b);
  }
  return g;
}

/** The small things that the crowd leaves on the ground, with an outline, because the field is bright. The others are in carddrops.ts. */
export const DROP_SHAPES: Record<Exclude<Drop['kind'], 'carta' | 'embrulho' | 'imaDourado'>, () => THREE.BufferGeometry[]> = {
  // A bead of memory.
  xp: () => [gem(), outline(new THREE.OctahedronGeometry(0.235), 0x07333f, [0, 0, 0], [1, 1.36, 1])],
  // A brass nut.
  sucata: () => [
    part(new THREE.TorusGeometry(0.19, 0.095, 4, 6), 0xf0b63c),
    part(new THREE.TorusGeometry(0.1, 0.03, 4, 6), COLORS.bark),
    outline(new THREE.TorusGeometry(0.19, 0.15, 4, 6), INK),
  ],
  // A little corked flask.
  pocao: () => [
    part(ball(9), 0xe84a68, [0, 0, 0], [0.3, 0.27, 0.3]),
    part(tube(0.1, 0.13, 0.22, 8), 0xffd6da, [0, 0.33, 0]),
    part(tube(0.09, 0.075, 0.14, 7), COLORS.bark, [0, 0.49, 0]),
    part(ball(6), 0xfff4ee, [-0.12, 0.1, 0.22], [0.07, 0.09, 0.04]),
    outline(ball(9), INK, [0, 0, 0], [0.355, 0.325, 0.355]),
    outline(tube(0.15, 0.18, 0.3, 8), INK, [0, 0.33, 0]),
    outline(tube(0.14, 0.125, 0.22, 7), INK, [0, 0.5, 0]),
  ],
};
