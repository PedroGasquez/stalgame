// The Rei Guarda-Roupa, the boss: an old wardrobe with a crown of hangers, woken from his nap. The
// doors are his mouth and their pulls his moustache, the sleeves of his pyjamas slip out of the
// sides like arms, and he wears slippers. The game draws his eyes, on the plate they have here, and
// his crown, which is photographed alone because it is always late.
import * as THREE from 'three';
import { Cloth, rehearse } from './cloth.mjs';
import { ball, board, cord, fuse, piece, place, ring, strip, TAU, turned, warp } from './kit.mjs';

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

const FRAME = 0x74311b;
const DEEP = 0x4b1c12;
const DOOR = 0xc06c30;
const PANEL = 0x94491f;
const IVORY = 0xf7e8c6;
const GOLD = 0xf0b440;
const GOLD_DARK = 0xa5651d;
const NIGHT = 0x1d0a10;
const VELVET = 0xb02338;
const CREAM = 0xf6ead0;
const PETROL = 0x23818b;
const INK = 0x2a1512;

/** He is modelled in the units of the game, and photographed this many times smaller. */
export const TIMES = 3;

// He is built as a straight box, and the figure is given at the end: a belly, wide shoulders and a
// forehead that leans back, to look at who sees the game from above.
const HALF = 1.32;
const [BACK, FRONT] = [-0.95, 0.95];
const [FLOOR, BROW, TOP] = [0.52, 2.98, 3.84];
const wide = (y) => 1 + 0.13 * smoothstep(y, FLOOR, BROW);
const ahead = (y) => (y < BROW ? FRONT + 0.17 * Math.sin(Math.PI * clamp((y - 0.4) / (BROW - 0.3), 0, 1)) : FRONT + 0.02 - 0.58 * Math.min(1, (y - BROW) / (TOP - BROW)));
const figure = (p) => {
  p.x *= wide(p.y);
  if (p.z > BACK) p.z = BACK + ((p.z - BACK) * (ahead(p.y) - BACK)) / (FRONT - BACK);
};
const shaped = (...pieces) => fuse(warp(pieces, figure));

/** Where a point of the straight box ends up. */
const at = (x, y, z) => {
  const p = vec(x, y, z);
  figure(p);
  return p;
};

// ---------------------------------------------------------------- the wardrobe

const wall = (side) => shaped(
  board([0.14, TOP - 0.44, 1.88], FRAME, { at: [side * (HALF - 0.07), (TOP + 0.44) / 2, 0] }),
  board([0.07, 2.0, 1.2], DEEP, { at: [side * HALF, 1.76, -0.02] }, { pale: 0xb4703c }),
  board([0.07, 1.7, 0.92], FRAME, { at: [side * (HALF + 0.03), 1.76, -0.02] }),
  board([0.12, 2.4, 0.14], FRAME, { at: [side * (HALF - 0.05), 1.76, 0.92] }),
);

const base = () => shaped(
  board([2.7, 0.2, 1.96], DEEP, { at: [0, FLOOR + 0.02, 0] }),
  board([2.88, 0.2, 2.08], FRAME, { at: [0, FLOOR - 0.02, 0] }),
  board([2.4, 0.3, 0.12], FRAME, { at: [0, 0.36, 0.95] }, { carve: (p) => { if (p.y < 0) p.y -= 0.1 * Math.cos((p.x * TAU) / 0.8) - 0.06; } }),
);

const back = () => shaped(
  board([2.56, TOP - 0.5, 0.1], DEEP, { at: [0, 2.15, BACK + 0.06] }),
  board([2.44, 2.9, 0.04], NIGHT, { at: [0, 2.05, BACK + 0.13] }, { worn: 0, veins: 0.05 }),
);

/** Where the crown sits, and half of its width and of its depth. */
const SEAT = vec(0, TOP + 0.27, -0.3);
const CROWN = [1.12, 0.78];

const PLATE = (BROW + TOP) / 2 - 0.02;
const head = () => shaped(
  piece(ball(18), 0xd8603a, { at: [0, BROW + 0.03, 1.12], scale: [0.2, 0.17, 0.19], shine: 0.5 }),
  board([2.68, TOP - BROW, 0.14], FRAME, { at: [0, (BROW + TOP) / 2, 0.9] }),
  board([2.32, 0.68, 0.06], DEEP, { at: [0, PLATE, 0.98] }, { worn: 0.25 }),
  ...[-1, 1].map((side) => board([0.12, 0.82, 0.12], FRAME, { at: [side * (HALF - 0.1), PLATE, 0.98] })),
  board([2.74, 0.09, 0.16], GOLD, { at: [0, BROW, 0.97] }, { pale: 0xfff0b0, veins: 0.04 }),
  board([2.74, 0.14, 1.9], FRAME, { at: [0, TOP - 0.04, 0] }),
  board([2.98, 0.1, 2.1], FRAME, { at: [0, TOP + 0.05, 0] }),
  board([3.04, 0.06, 2.16], GOLD, { at: [0, TOP + 0.12, 0] }, { pale: 0xfff0b0, veins: 0.04 }),
  board([3.18, 0.13, 2.3], FRAME, { at: [0, TOP + 0.21, 0] }, {
    // The crown is a picture of its own, and this is its shadow.
    stain: (p, colour) => colour.multiplyScalar(p.y > 0 ? lerp(0.45, 1, smoothstep(Math.hypot((p.x - 0.08) / CROWN[0], (p.z - SEAT.z + 0.1) / CROWN[1]), 0.8, 1.35)) : 1),
  }),
);

/** Of the left eye, on the straight box: its middle, and how far its left and its top edges are. */
const EYE = { aside: 0.55, wide: 0.4, tall: 0.37 };

// The teeth of both doors fit into each other.
const TOOTH = 0.46;
const zigzag = (y) => 0.16 * (Math.abs((((y / TOOTH) % 1) + 1) % 1 - 0.5) * 4 - 1);

/** Half of the moustache, from the middle of the face to one side. fallen is when it lost all hope. */
function moustache(side, fallen = false) {
  const curl = fallen
    ? [[0.03, 0.05, 0], [0.24, 0.04, 0.08], [0.5, -0.12, 0.1], [0.72, -0.4, 0.08], [0.8, -0.72, 0.04], [0.92, -0.86, 0.02]]
    : [[0.03, 0.03, 0], [0.22, -0.06, 0.08], [0.48, -0.13, 0.08], [0.78, -0.05, 0.05], [0.98, 0.15, 0.01], [0.95, 0.35, 0], [0.82, 0.34, 0]];
  const [points, end] = [curl.map(([x, y, z]) => [side * x, y, z]), curl.at(-1)];
  return [
    piece(cord(points, (t) => 0.05 + 0.12 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 1.3, { along: 40, across: 12 }), GOLD, { shine: 0.85 }),
    piece(ball(12), GOLD, { at: [side * end[0], end[1], end[2]], scale: 0.078, shine: 0.85 }),
  ];
}

/** A door with half of the moustache, around its own hinge. */
function door(side) {
  const [width, tall, middle] = [HALF - 0.13, BROW - FLOOR - 0.14, (BROW + FLOOR) / 2 + 0.02];
  const inner = (p) => width / 2 + side * p.x;
  const ivory = new THREE.Color(IVORY);
  const centre = side * (HALF - 0.52 - 0.07);
  const pieces = warp([
    board([width, tall, 0.13], DOOR, { at: [side * (0.02 + width / 2), middle, 1] }, {
      fine: 0.07,
      stain: (p, colour) => colour.lerp(ivory, 1 - smoothstep(inner(p), 0.13, 0.17)),
      carve: (p) => (p.x += zigzag(p.y) * (1 - smoothstep(inner(p), 0.1, 0.45))),
    }),
    board([0.8, tall - 0.4, 0.07], PANEL, { at: [centre, middle, 1.07] }, { pale: 0xcf8748 }),
    board([0.58, tall - 0.64, 0.07], DOOR, { at: [centre, middle, 1.11] }),
    // Inside: paler wood, a mirror on one of them and ties on the other.
    board([width - 0.2, tall - 0.24, 0.03], 0xd99a5c, { at: [side * (0.06 + width / 2), middle, 0.925] }),
    side > 0
      ? piece(ball(20), 0xbfe3e2, { at: [centre, middle + 0.1, 0.9], scale: [0.34, 0.62, 0.03], shine: 0.9 })
      : [
        piece(cord([[-1.05, 2.55, 0.86], [-0.25, 2.55, 0.86]], 0.035), GOLD, { shine: 0.6 }),
        [[-0.92, 0x7a4fa0], [-0.68, PETROL], [-0.44, 0xe2a83a]].map(([x, colour]) => piece(strip([[x, 2.57, 0.84], [x, 1.9, 0.83], [x + 0.02, 1.2, 0.84]], 0.17, 0.05), colour)),
      ],
    place(moustache(side), { at: [0, middle + 0.62, 1.2] }),
    [0.95, 2.6].map((y) => piece(ball(10), GOLD, { at: [side * (HALF - 0.08), y, 1.06], scale: [0.07, 0.13, 0.05], shine: 0.7 })),
  ], figure);
  const swing = new THREE.Group();
  swing.position.set(side * (HALF - 0.06) * wide(middle), 0, ahead(middle) + 0.02);
  swing.add(fuse(place(pieces, { at: [-swing.position.x, 0, -swing.position.z] })));
  return { swing, side, hinge: swing.position.clone() };
}

// ---------------------------------------------------------------- the crown

/** Around the crown, seen from above; 0 is ahead. */
const around = (angle, out = 1) => [Math.sin(angle) * CROWN[0] * out, Math.cos(angle) * CROWN[1] * out];

/** A golden hanger that stands on its bar, as wide as a point of the crown. */
const hanger = () => [
  piece(cord([[-0.46, 0.04, 0], [-0.4, 0.13, 0], [-0.12, 0.33, 0], [0, 0.38, 0], [0.12, 0.33, 0], [0.4, 0.13, 0], [0.46, 0.04, 0]], 0.066, { along: 30 }), GOLD, { shine: 0.8 }),
  piece(cord([[0, 0.36, 0], [0, 0.5, 0], [0.1, 0.56, 0], [0.16, 0.68, 0], [0.06, 0.82, 0], [-0.09, 0.8, 0], [-0.14, 0.7, 0]], 0.042, { along: 34 }), 0xffe08a, { shine: 0.9 }),
];

function crown() {
  const tape = (p) => {
    const mark = (Math.atan2(p.x, p.z) / TAU) * 40;
    const [near, long] = [Math.abs(mark - Math.round(mark)), Math.abs(Math.round(mark)) % 4 === 0];
    return near < 0.17 && p.y > (long ? 0.1 : 0.2) ? INK : 0xffdc62;
  };
  const oval = [CROWN[0], 1, CROWN[1]];
  return fuse([
    piece(turned([[0.93, 0.02], [1, 0.02], [1.03, 0.2], [1.06, 0.36], [0.98, 0.36]], { around: 200, steps: 4 }), tape, { scale: oval, shine: 0.25 }),
    [0.03, 0.37].map((y) => piece(ring(1.03 + (y - 0.03) * 0.1, 0.05, 80, 8).rotateX(Math.PI / 2), GOLD, { at: [0, y, 0], scale: oval, shine: 0.8 })),
    piece(warp(turned([[0.98, 0.2], [0.98, 0.46], [0.84, 0.74], [0.5, 0.92], [0, 0.95]], { around: 72 }), (p) => {
      const lobe = 1 + 0.045 * Math.cos(8 * Math.atan2(p.x, p.z));
      p.set(p.x * lobe, p.y * (1 + (lobe - 1) * 1.4), p.z * lobe);
    })[0], VELVET, { scale: [oval[0], 1, oval[2]] }),
    piece(ball(16), GOLD, { at: [0, 0.97, 0], scale: [0.15, 0.1, 0.13], shine: 0.8 }),
    Array.from({ length: 6 }, (_, i) => {
      const angle = (i / 6) * TAU;
      const [x, z] = around(angle, 1.02);
      return place(hanger(), { at: [x, 0.36, z], turn: [0, Math.atan2(x / CROWN[0] ** 2, z / CROWN[1] ** 2), 0], scale: [i % 3 ? 0.92 : 1.08, 1, 1] });
    }),
  ]);
}

// ---------------------------------------------------------------- what is inside

/** A piece of clothing on its hanger, seen in the dark. */
function garment(x, colour, [w, h], { stripes, z = -0.1 } = {}) {
  const dark = new THREE.Color(colour).multiplyScalar(0.7);
  return [
    board([w, h, 0.26], colour, { at: [x, 2.72 - h / 2, z] }, {
      round: 0.12, worn: 0, veins: 0, fine: 0.08,
      stain: (p, c) => (stripes && Math.floor((p.y + 9) / 0.16) % 2 ? c.set(stripes) : Math.sin(p.x * 16) > 0.4 ? c.copy(dark) : c),
      carve: (p) => {
        const down = 0.5 - p.y / h;
        p.x *= 0.5 + 0.6 * Math.min(1, down * 3) + 0.15 * down;
        p.z += 0.04 * Math.sin(p.x * 16) * down;
      },
    }),
    piece(cord([[x, 2.7, z], [x, 2.82, z], [x + 0.05, 2.88, z]], 0.025), GOLD_DARK),
  ];
}

// The camera is high: under his forehead it sees only what hangs low.
const inside = () => fuse([
  board([2.4, 0.03, 1.7], NIGHT, { at: [0, FLOOR + 0.14, 0] }, { worn: 0, veins: 0.05 }),
  garment(-1.0, 0x2f7d95, [0.52, 1.85], { z: 0.3 }),
  garment(-0.62, 0xe2a83a, [0.46, 1.5], { z: -0.1 }),
  garment(-0.16, CREAM, [0.5, 1.2], { stripes: 0xc4455f, z: 0.05 }),
  garment(0.3, 0x8a5bb0, [0.46, 1.4], { z: -0.15 }),
  garment(0.68, 0xe8d9b8, [0.44, 1.6], { z: 0.1 }),
  garment(1.0, 0xc4455f, [0.52, 1.95], { z: 0.3 }),
]);

/** His tongue is a tie. */
function tongue() {
  const mesh = bending();
  const stripe = (_, u, v) => (Math.sin(u * 46 + Math.cos(v * TAU) * 2.2) > 0.72 ? 0xffc9b0 : 0xd8344a);
  return {
    mesh,
    bend: (points) => reshape(mesh, piece(strip(points, (t) => (t < 0.84 ? lerp(0.44, 0.78, t / 0.84) : 0.78 * (1 - ((t - 0.84) / 0.16) ** 1.6) + 0.02), 0.09, { along: 40, across: 10 }), stripe)),
  };
}

/** What is left of him: clothes, with the cloak under everything. */
function heap() {
  const lump = (x, y, z, size, colour, turn = 0) => piece(warp(new THREE.SphereGeometry(1, 30, 20), (p) => {
    p.multiplyScalar(1 + 0.09 * Math.sin(p.x * 7 + p.y * 5 + x * 9) + 0.06 * Math.sin(p.z * 9 - p.y * 6));
  })[0], colour, { at: [x, y, z], scale: size, turn: [0, turn, 0] });
  const around = (p) => Math.atan2(p.x, p.z);
  const carpet = piece(new THREE.RingGeometry(0.01, 1, 90, 16).rotateX(-Math.PI / 2), (p) => {
    if (Math.hypot(p.x, p.z) > 0.87) return Math.sin(around(p) * 24) > 0.82 ? INK : CREAM;
    return Math.sin(around(p) * 13) > 0.5 ? 0x96192d : VELVET;
  });
  warp(carpet, (p) => {
    const [r, angle] = [Math.hypot(p.x, p.z), around(p)];
    const edge = 1 + 0.05 * Math.sin(angle * 9) + 0.05 * Math.sin(angle * 5 + 1);
    p.set(p.x * edge * 2.5, 0.05 + 0.09 * (1 + Math.sin(angle * 11 + r * 3)) * r, p.z * edge * 1.7 - 0.55);
  });
  return fuse([
    carpet,
    lump(0, 0.3, 0, [1.55, 0.6, 1.0], 0x2f7d95), lump(-1.2, 0.26, 0.4, [0.72, 0.42, 0.6], 0xe2a83a, 0.5), lump(1.25, 0.28, 0.25, [0.74, 0.46, 0.62], 0x8a5bb0),
    lump(0.55, 0.34, 0.85, [0.66, 0.4, 0.45], CREAM), lump(-0.45, 0.32, 0.9, [0.6, 0.36, 0.42], 0xc4455f), lump(0, 0.75, -0.2, [1.1, 0.45, 0.8], 0xc4455f),
  ]);
}

// ---------------------------------------------------------------- feet and sleeves

const FOOT = [0.92, 0.68];
const HIP = 0.5;
/** A leg that swings from its hip. In front they wear slippers, which hang from the toes when lifted. */
function leg(side, end) {
  const hip = new THREE.Group();
  hip.position.set(side * FOOT[0], HIP, end * FOOT[1]);
  hip.add(fuse(place([
    piece(turned([[0, 0], [0.2, 0], [0.27, 0.08], [0.2, 0.2], [0.3, 0.32], [0.33, 0.44], [0, 0.44]], { around: 22 }), FRAME),
    piece(ring(0.235, 0.05, 24, 7).rotateX(Math.PI / 2), GOLD, { at: [0, 0.2, 0], shine: 0.7 }),
  ], { at: [0, -HIP, 0] })));
  const home = hip.position.clone();
  if (end < 0) return { hip, home };
  const shoe = fuse([
    piece(warp(new THREE.SphereGeometry(1, 26, 18), (p) => { p.y = Math.max(p.y, -0.45); })[0], PETROL, { at: [0, 0.17, 0.22], scale: [0.36, 0.36, 0.64] }),
    piece(ring(0.27, 0.085, 26, 9).rotateX(Math.PI / 2), CREAM, { at: [0, 0.33, 0], turn: [0.16, 0, 0] }),
    piece(ball(14), CREAM, { at: [0, 0.43, 0.58], scale: 0.16 }),
  ]);
  shoe.position.y = -HIP;
  hip.add(shoe);
  return { hip, home, shoe };
}

/** Gives a mesh made of one piece the shape of another one with as many points. */
function reshape(mesh, g) {
  if (mesh.geometry.getAttribute('position')?.count !== g.getAttribute('position').count) mesh.geometry = g;
  else for (const name of ['position', 'normal']) mesh.geometry.getAttribute(name).copy(g.getAttribute(name)).needsUpdate = true;
}
const bending = () => {
  const mesh = fuse([piece(ball(3), CREAM)]);
  mesh.geometry = new THREE.BufferGeometry();
  return mesh;
};

/** An empty sleeve of striped pyjamas, that bends again for every pose. */
function sleeve() {
  const group = new THREE.Group();
  const cuff = fuse([
    piece(new THREE.CylinderGeometry(0.29, 0.23, 0.2, 20, 1, true), CREAM),
    piece(ring(0.29, 0.045, 22, 7).rotateX(Math.PI / 2), PETROL, { at: [0, 0.1, 0] }),
    piece(new THREE.CircleGeometry(0.27, 20).rotateX(-Math.PI / 2), NIGHT, { at: [0, 0.07, 0] }),
  ]);
  const arm = bending();
  // What he gives up with.
  const flag = fuse([board([0.86, 0.74, 0.05], 0xffffff, { at: [0.36, 0.62, 0], turn: [0, 0, -0.12] }, {
    worn: 0, veins: 0, fine: 0.08, carve: (p) => { p.z += 0.1 * Math.sin(p.x * 7 + p.y * 3); p.y -= 0.12 * (p.x + 0.43); },
  })]);
  cuff.add(flag);
  group.add(arm, cuff);
  const stripe = (_, u) => (Math.floor(u * 11.5) % 2 ? PETROL : CREAM);
  return {
    group, flag,
    bend(points) {
      const g = piece(strip(points, (t) => 0.4 + 0.12 * t + 0.02 * Math.sin(t * 24), (t) => 0.28 + 0.14 * t, { flat: [0, 0, 1], along: 46, across: 14 }), stripe);
      reshape(arm, g);
      const [before, last] = [vec(...points.at(-2)), vec(...points.at(-1))];
      cuff.position.copy(last);
      cuff.quaternion.setFromUnitVectors(vec(0, 1, 0), last.sub(before).normalize());
    },
  };
}

// ---------------------------------------------------------------- the cloak

/** Where the cloak is sewn: from the left side, around the back, to the right side. */
const HEM = [[HALF + 0.1, 0.12], [HALF + 0.12, -0.5], [HALF + 0.02, -1.04], [0.6, -1.1], [0, -1.1]];
const sewn = (() => {
  const points = [...HEM, ...HEM.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => vec(x, 0, z)), false, 'chordal');
  return (u) => curve.getPointAt(clamp(u, 0, 1));
})();
const COLLAR = BROW - 0.02;
const ermine = (u, v, many) => Math.hypot(((u * many) % 1) - 0.5, (v - 0.5) * 1.6) < 0.2;

const collar = () => shaped(piece(cord(Array.from({ length: 21 }, (_, i) => sewn(i / 20).setY(COLLAR).toArray()), 0.21, { along: 110, across: 14 }),
  (_, u, v) => (ermine(u, (v * 3) % 1, 15) ? INK : CREAM)));

/** What hangs from the collar: velvet that the moths have known for years. */
function cloak(body) {
  const spot = (u, v, cu, cv, r) => Math.hypot((u - cu) * 2.1, v - cv) - r;
  const holes = [[0.24, 0.78, 0.05], [0.43, 0.6, 0.045], [0.74, 0.82, 0.06], [0.6, 0.88, 0.035], [0.86, 0.5, 0.04], [0.36, 0.86, 0.03]];
  const patches = [[0.33, 0.42, 0.1, 0xe0a63a], [0.68, 0.56, 0.115, PETROL]];
  return new Cloth(body, {
    across: 19, down: 11, joint: 'body', fine: 5, thick: 0.03, weight: 0.45, air: 1.2,
    place(u, v) {
      const p = sewn(u);
      const out = 1 + 0.75 * v;
      const ragged = 1 - 0.05 * Math.abs(Math.sin(u * 23)) - 0.05 * Math.abs(Math.sin(u * 9 + 1));
      const y = COLLAR - v * (COLLAR - 0.1) * ragged;
      return vec(p.x * out * wide(COLLAR), y, p.z * (1 + 0.2 * v) - 0.3 * v).divideScalar(TIMES);
    },
    hold: (u, v) => (v === 0 ? 1 : 0.02 * (1 - v)),
    paint(u, v, inside) {
      if (inside) return 0xa3263c;
      if (u < 0.055 || u > 0.945 || v > 0.925) return ermine(v > 0.925 ? u : v, v > 0.925 ? (v - 0.925) / 0.075 : (u < 0.5 ? u : 1 - u) / 0.055, v > 0.925 ? 18 : 9) ? INK : CREAM;
      for (const [cu, cv, r] of holes) {
        const d = spot(u, v, cu, cv, r);
        if (d < 0) return NIGHT;
        if (d < 0.014) return 0xe2898e;
      }
      for (const [cu, cv, r, colour] of patches) {
        const d = Math.max(Math.abs((u - cu) * 2.1), Math.abs(v - cv)) - r;
        if (d < 0) return d > -0.022 && Math.sin((u * 2.1 + v) * 110) > 0 ? CREAM : colour;
      }
      return Math.sin(u * 60) > 0.55 ? 0x96192d : VELVET;
    },
    // The box, as the round things that the cloth knows how to stay out of.
    against: [-1, 0, 1].flatMap((x) => [-0.42, 0.3].map((z) => [`low${x}${z}`, `high${x}${z}`, 0.56 / TIMES])),
  });
}

// ---------------------------------------------------------------- poses

/** Of each sleeve: elbow and hand from the shoulder, outwards, up and ahead. */
const LIMP = [[0.36, -0.7, 0.08], [0.44, -1.5, 0.24]];
/**
 * lean is towards where he faces and roll towards his right, in degrees around pivot, a point of
 * the ground; open is for each door, slap for each slipper and legs for each leg, first his left
 * ones. wind blows on the cloak, in the units of the model.
 */
const STILL = {
  lean: 0, roll: 0, twist: 0, high: 0, pivot: [0, 0], open: [0, 0], arms: [LIMP, LIMP], slap: [0, 0], legs: [0, 0, 0, 0],
  tongue: null, wind: [0, 0, -0.7], ruin: false,
};
const turnedRound = ([left, right]) => [right, left];
const step = { roll: 8, twist: -10, pivot: [-1, 0], arms: [[[0.48, -0.6, 0.3], [0.85, -1.2, 0.65]], [[0.26, -0.7, -0.2], [0.36, -1.4, -0.45]]], slap: [24, 0], wind: [-0.3, 0, -0.8] };
const wobble = {
  lean: -3, roll: 7, open: [126, 92], arms: [[[0.6, -0.5, 0.4], [1.2, -0.9, 0.75]], [[0.25, -0.75, 0.2], [0.2, -1.6, 0.35]]], slap: [12, 0],
  tongue: [[0, 0.8, 0.3], [0.05, 0.86, 1.05], [0.25, 0.6, 1.5], [0.5, 0.2, 1.75], [0.95, 0.1, 1.95]], wind: [-0.5, 0, -0.4],
};
const ruin = { ruin: true, arms: [[[0.5, -0.2, 0.4], [1.1, -0.42, 0.9]], [[-0.02, 0.75, 0.1], [0.02, 1.6, 0]]] };
const POSES = {
  parado: {},
  esquerda: step,
  direita: { ...step, roll: -step.roll, twist: -step.twist, pivot: [1, 0], arms: turnedRound(step.arms), slap: [0, 24], wind: [0.3, 0, -0.8] },
  mira: { lean: -17, pivot: [0, -0.8], arms: [[[0.5, -0.45, -0.7], [0.66, -0.55, 0.2]], [[0.5, -0.45, -0.7], [0.66, -0.55, 0.2]]], slap: [34, 34], wind: [0, 0, -0.4] },
  corre: {
    lean: 21, high: 0.12, pivot: [0, 0.7], arms: [[[0.5, -0.2, -0.8], [0.75, -0.5, -1.7]], [[0.5, -0.3, -0.8], [0.8, -0.2, -1.7]]],
    legs: [-38, 34, 34, -38], slap: [0, 20], wind: [0, 0, -6],
  },
  cabides: { lean: -6, pivot: [0, -0.8], open: [46, 46], arms: [[[0.7, 0.2, 0.1], [1.05, 1.15, 0]], [[0.7, 0.2, 0.1], [1.05, 1.15, 0]]] },
  abre: {
    lean: -8, pivot: [0, -0.8], open: [128, 128], arms: [[[0.75, 0.05, 0], [1.55, 0.45, -0.1]], [[0.75, 0.05, 0], [1.55, 0.45, -0.1]]], slap: [16, 16],
    tongue: [[0, 0.8, 0.3], [0, 0.95, 1.0], [0.05, 0.8, 1.6], [0, 0.4, 1.95]],
  },
  tonto: wobble,
  tontinho: {
    ...wobble, roll: -7, open: [92, 126], arms: turnedRound(wobble.arms), slap: [0, 12], tongue: wobble.tongue.map(([x, y, z]) => [-x, y, z]), wind: [0.5, 0, -0.4],
  },
  furia: {
    lean: -12, pivot: [0, -0.8], open: [138, 138], arms: [[[0.8, 0.4, 0.1], [1.0, 1.55, 0]], [[0.8, 0.4, 0.1], [1.0, 1.55, 0]]], slap: [20, 20],
    tongue: [[0, 0.8, 0.3], [0, 1.25, 1.1], [0.12, 0.95, 1.8], [-0.1, 1.3, 2.5]], wind: [0, 1.5, -3],
  },
  cai: { arms: [[[0.6, 0.6, 0], [0.85, 1.6, -0.1]], [[0.6, 0.6, 0], [0.85, 1.6, -0.1]]], legs: [-14, 16, -14, 16], slap: [40, 40], wind: [0, 8, 0] },
  cede: {
    lean: -10, roll: 5, pivot: [0, -0.8], open: [150, 112], arms: [[[0.7, 0.3, 0], [1.2, 0.9, 0]], [[0.6, -0.3, 0.3], [1.1, -0.2, 0.6]]], slap: [30, 10],
    tongue: [[0, 0.8, 0.3], [0, 0.9, 1.05], [-0.2, 0.5, 1.6], [-0.3, 0.1, 1.9]],
  },
  monte: ruin,
  acena: { ...ruin, arms: [ruin.arms[0], [[0.28, 0.7, 0.1], [0.85, 1.4, 0]]] },
};

/** Him in some of the POSES, without his crown. */
export function rei(names = Object.keys(POSES)) {
  const root = new THREE.Group();
  const whole = new THREE.Group();
  whole.scale.setScalar(1 / TIMES);
  const body = new THREE.Group();
  root.add(whole.add(body));

  const parts = { base: base(), left: wall(1), right: wall(-1), back: back(), head: head(), inside: inside(), collar: collar() };
  const doors = [door(1), door(-1)];
  body.add(...Object.values(parts), ...doors.map(({ swing }) => swing));
  const legs = [1, -1].flatMap((side) => [1, -1].map((end) => leg(side, end)));
  body.add(...legs.map(({ hip }) => hip));
  const shoes = legs.map(({ shoe }) => shoe).filter(Boolean);
  const arms = [1, -1].map((side) => {
    const arm = sleeve();
    body.add(arm.group);
    return { ...arm, side };
  });
  const tie = tongue();
  const remains = heap();
  body.add(tie.mesh, remains);

  const sad = fuse(place([1, -1].map((side) => moustache(side, true)), { at: [0, BROW - 0.05, 1.12] }));
  parts.head.add(sad);

  /** Fallen to pieces: his head on a heap of clothes, the doors on the grass and his feet up. */
  const fall = () => {
    for (const part of [parts.base, parts.left, parts.right, parts.back, parts.collar, legs[1].hip, legs[3].hip]) part.visible = false;
    parts.head.position.set(-0.1, 1.1 - BROW, 0.25);
    parts.head.rotation.set(degToRad(-6), 0, degToRad(8));
    doors.forEach(({ swing, side }) => {
      swing.position.set(side * 1.5, 0.2, -0.2);
      swing.rotation.set(degToRad(-84), 0, side * degToRad(-38), 'YXZ');
    });
    [legs[0], legs[2]].forEach(({ hip }, i) => {
      hip.position.set((i ? -1 : 1) * 1.35, 0.35, 1.0);
      hip.rotation.set(degToRad(-62), (i ? -1 : 1) * 0.5, 0, 'YXZ');
    });
  };
  const strike = (pose) => {
    const { lean, roll, twist, high, pivot, open, arms: reach, slap, legs: swings, tongue: licks, ruin: ruined } = { ...STILL, ...pose };
    body.rotation.set(degToRad(lean), degToRad(twist), degToRad(roll), 'YXZ');
    const ground = vec(pivot[0], 0, pivot[1]);
    body.position.copy(ground).sub(ground.clone().applyEuler(body.rotation));
    body.position.y += high;
    for (const part of [...Object.values(parts), ...legs.map(({ hip }) => hip)]) part.visible = true;
    parts.head.position.set(0, 0, 0);
    parts.head.rotation.set(0, 0, 0);
    parts.inside.visible = open.some((angle) => angle > 0);
    remains.visible = sad.visible = ruined;
    doors.forEach(({ swing, side, hinge }, i) => {
      swing.position.copy(hinge);
      swing.rotation.set(0, side * degToRad(open[i]), 0);
    });
    legs.forEach(({ hip, home }, i) => {
      hip.position.copy(home);
      hip.rotation.set(degToRad(-swings[i]), 0, 0);
    });
    shoes.forEach((shoe, i) => (shoe.rotation.x = degToRad(slap[i])));
    arms.forEach(({ bend, side, flag }, i) => {
      const shoulder = ruined ? (side > 0 ? vec(1.1, 0.6, -0.1) : vec(-2.05, 0.3, 0.55)) : at(side * (HALF - 0.02), 2.62, 0.5);
      bend([[side * -0.25, 0.06, 0], [0, 0, 0], ...reach[i].map(([x, y, z]) => [side * x, y, z])].map(([x, y, z]) => [shoulder.x + x, shoulder.y + y, shoulder.z + z]));
      flag.visible = ruined && side < 0;
    });
    tie.mesh.visible = licks !== null;
    tie.bend(licks ?? POSES.abre.tongue);
    if (ruined) fall();
    root.updateMatrixWorld(true);
  };

  // What the cloak hangs from and stays out of.
  const joints = new Map([['body', body]]);
  for (const x of [-1, 0, 1]) for (const z of [-0.42, 0.3]) for (const [name, y] of [['low', 0.5], ['high', 3.3]]) {
    const joint = new THREE.Object3D();
    joint.position.set(x * 0.94 * (name === 'high' ? 1.12 : 1), y, z);
    body.add(joint);
    joints.set(`${name}${x}${z}`, joint);
  }
  const puppet = { root, bone: (name) => joints.get(name), reset: () => strike({}) };
  const cloth = cloak(puppet);

  const shows = names.map((name) => {
    const { wind = STILL.wind, ruin: ruined } = POSES[name];
    const show = rehearse(puppet, [cloth], { pose: () => strike(POSES[name]), frames: 1, seconds: 0.4, repeats: false, blow: () => vec(...wind) });
    const { takes } = cloth;
    return () => {
      cloth.takes = takes;
      show(0);
      cloth.mesh.visible = !ruined;
    };
  });
  // From the middle of each eye to its left and to its top edge.
  const eyes = [1, -1].map((side) => [[0, 0], [EYE.wide, 0], [0, EYE.tall]].map(([x, y]) => at(side * EYE.aside + x, PLATE + y, 1.02)));
  const placed = (point) => point.clone().applyMatrix4(parts.head.matrixWorld);
  return {
    root,
    frames: names.length,
    pose: (frame) => shows[frame](),
    /** What the game must know of each picture: its lean, roll and twist, and the point he tilts around. */
    about: { names, tilts: names.map((name) => { const { lean, roll, twist, pivot } = { ...STILL, ...POSES[name] }; return [lean, roll, twist, ...pivot]; }) },
    /** The plate of each eye: its middle, and the way from it to its left and to its top edge. */
    eyes: () => eyes.flatMap(([middle, ...edges]) => {
      const from = placed(middle);
      return [from, ...edges.map((edge) => placed(edge).sub(from))].flatMap((v) => v.toArray());
    }),
    /** Where the crown sits, and the way up from there. */
    seat: () => {
      const from = placed(SEAT);
      return [from, placed(SEAT.clone().setY(SEAT.y + 1)).sub(from)].flatMap((v) => v.toArray());
    },
  };
}

/** How much his crown nods towards the camera, in degrees, and how far it is turned. */
const NODS = [-22, 0, 22];
const TURNS = 4;
/** The crown alone: for each nod, turned by 45 degrees at a time. After half a turn it is the same. */
export function reiCrown() {
  const root = new THREE.Group();
  const seat = new THREE.Group();
  seat.scale.setScalar(1 / TIMES);
  seat.add(crown());
  root.add(seat);
  return {
    root,
    frames: NODS.length * TURNS,
    pose: (frame) => seat.rotation.set(degToRad(NODS[Math.floor(frame / TURNS)]), ((frame % TURNS) * Math.PI) / 4, 0),
  };
}
