// Seu Retrós, who buys, sells and changes: a spool of green thread with arms, legs and a very good
// moustache. He is all pockets, and in one hand he has a fan of cards.
import * as THREE from 'three';
import { around, between, boot, clear, CREAM, head, INK, limb, mitten, person, seam, strips, vec, aim } from './folk.mjs';
import { ball, board, cord, fuse, piece, place, ring, TAU, turned, warp } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const SKIN = 0xeaae86;
const WOOD = 0xd0934d;
const THREAD = [0x2f8f5f, 0x3aa56f, 0x277a51];
const MUSTARD = 0xe0a437;
const WINE = 0x9c2f45;
const HAIR = 0x5b3420;

/** The wooden ends, and the thread between them. */
const LOW = 0.36;
const HIGH = 1.12;
const CORE = 0.45;
const around_ = around([[0, 0.3], [CORE + 0.03, 0.31], [CORE + 0.03, 0.74], [CORE + 0.03, 1.17], [0, 1.18]], { deep: 0.94 });

const flange = (radius, y, thick) => [
  piece(turned([[0, -thick], [radius * 0.96, -thick], [radius, -thick * 0.4], [radius, thick * 0.4], [radius * 0.96, thick], [0, thick]], { around: 56, steps: 4 }),
    (p) => {
      // Rings of the tree on the faces and a worn edge.
      const r = Math.hypot(p.x, p.z) / radius;
      return r > 0.95 ? 0xe8b975 : Math.sin(r * 34 + Math.sin(Math.atan2(p.x, p.z) * 3)) > 0.55 ? 0xbd8240 : WOOD;
    }, { at: [0, y, 0], scale: [1, 1, 0.94], shine: 0.25 }),
];

/** A patch pocket of the trunk, x to his left around it, with what sticks out of it. */
const pocket = (x, y, [w, h], colour, inside = []) => [
  around_.wrap(inside),
  around_.wrap(board([w, h, 0.05], colour, { at: [x, y, 0.03] }, { round: 0.022, fine: 0.045, veins: 0.02, worn: 0.35, pale: 0xf4cf7e })),
  around_.wrap(board([w * 1.08, h * 0.3, 0.045], new THREE.Color(colour).multiplyScalar(0.8).getHex(), { at: [x, y + h * 0.36, 0.055] }, { round: 0.02, fine: 0.045, veins: 0.02, worn: 0.2, pale: 0xf4cf7e })),
  around_.wrap(seam([[x - w * 0.41, y + h * 0.14, 0.064], [x - w * 0.41, y - h * 0.4, 0.064], [x + w * 0.41, y - h * 0.4, 0.064], [x + w * 0.41, y + h * 0.14, 0.064]], 12, { size: 0.008 })),
  around_.wrap(piece(ball(10), WINE, { at: [x, y + h * 0.33, 0.085], scale: [0.026, 0.026, 0.012], shine: 0.6 })),
];

function body() {
  const turns = Array.from({ length: 17 }, (_, i) => {
    const y = lerp(LOW + 0.05, HIGH - 0.05, i / 16);
    const wobble = 0.012 * Math.sin(i * 2.7);
    return piece(ring(CORE + wobble, 0.031, 60, 8).rotateX(Math.PI / 2 + 0.05), THREAD[i % 3], { at: [0, y, 0], scale: [1, 1, 0.94] });
  });
  const cards = [[-0.045, 0xc4455f, -0.12], [0.04, 0x2f7d95, 0.1]].map(([x, colour, tilt]) => [
    board([0.13, 0.19, 0.012], CREAM, { at: [0.2 + x, 0.98, 0.03 + x * 0.1], turn: [0, 0, tilt] }, { round: 0.006, fine: 0.05, veins: 0, worn: 0 }),
    piece(ball(10), colour, { at: [0.2 + x - tilt * 0.05, 1.0, 0.04 + x * 0.1], scale: [0.036, 0.036, 0.004] }),
  ]);
  return fuse([
    flange(0.57, LOW - 0.035, 0.045), flange(0.55, HIGH + 0.03, 0.042),
    piece(turned([[CORE, LOW], [CORE, HIGH]], { around: 40, sharp: true }), THREAD[2], { scale: [1, 1, 0.94] }),
    turns,
    // The end of the thread that got loose.
    piece(cord([[-0.34, 0.5, 0.3], [-0.43, 0.42, 0.42], [-0.42, 0.24, 0.52], [-0.34, 0.14, 0.5], [-0.38, 0.06, 0.55]], (t) => 0.028 * (1 - t * 0.35), { along: 34 }), THREAD[1]),
    pocket(0.2, 0.82, [0.27, 0.24], MUSTARD, cards),
    pocket(-0.19, 0.86, [0.21, 0.2], 0xc9753a, [
      piece(new THREE.CapsuleGeometry(0.018, 0.16, 4, 8), 0xffd84f, { at: [-0.24, 1.0, 0.03], turn: [0, 0, 0.15] }),
      piece(ring(0.034, 0.011, 18, 6), 0xd3dde3, { at: [-0.13, 1.0, 0.03], shine: 0.7 }),
    ]),
    pocket(-0.17, 0.54, [0.3, 0.23], MUSTARD, [
      piece(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 16), 0x7a4fa0, { at: [-0.22, 0.68, 0.03] }),
      [-0.065, 0.065].map((y) => piece(new THREE.CylinderGeometry(0.064, 0.064, 0.02, 16), WOOD, { at: [-0.22, 0.68 + y, 0.03] })),
      piece(ball(14), 0x3fb8ac, { at: [-0.09, 0.67, 0.03], scale: [0.05, 0.05, 0.02], shine: 0.5 }),
    ]),
    pocket(0.2, 0.5, [0.22, 0.2], 0x8a5bb0, [piece(ball(14), 0xe0607c, { at: [0.2, 0.62, 0.03], scale: [0.055, 0.05, 0.03] })]),
    pocket(0.66, 0.68, [0.24, 0.26], 0xc9753a), pocket(-0.66, 0.68, [0.24, 0.26], MUSTARD),
    // Braces that go over his shoulders and the bow tie.
    [1, -1].map((side) => piece(cord([[side * 0.3, 1.0, 0.36], [side * 0.29, 1.15, 0.3], [side * 0.27, 1.21, 0.1], [side * 0.27, 1.2, -0.2]], 0.026, { along: 20 }), WINE)),
    place([
      [1, -1].map((side) => piece(warp(ball(18), (p) => { p.y *= 0.45 + 0.75 * Math.abs(p.x + side * 0.9) * 0.62; })[0], WINE, { at: [side * 0.092, 0, 0], scale: [0.098, 0.082, 0.045], turn: [0, side * 0.2, 0] })),
      piece(ball(12), 0xb9445c, { scale: [0.036, 0.042, 0.045] }),
    ], { at: [0, 1.19, 0.36], turn: [-0.35, 0, 0], scale: 1.25 }),
  ]);
}

/** Half of the moustache, to his left: thread that he waxes and curls every morning. */
const whisker = (side) => fuse([[0.04, 0], [0.028, 0.024]].map(([size, up]) => piece(cord([
  [side * 0.008, up, 0], [side * 0.075, up - 0.022, 0.024], [side * 0.155, up * 0.6 - 0.016, 0.012], [side * 0.225, 0.045, -0.02], [side * 0.225, 0.115, -0.025], [side * 0.172, 0.12, -0.012], [side * 0.168, 0.078, -0.006],
], (t) => size * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, 0.28 + t * 0.7)) ** 1.2), { along: 40, across: 9 }), up ? 0x7d4a2c : HAIR, { shine: 0.25 })));

/** A smaller spool for a hat: the lower end is the brim. */
const hat = () => [
  piece(turned([[0, -0.03], [0.44, -0.03], [0.465, 0], [0.44, 0.03], [0, 0.03]], { around: 52, steps: 4 }), (p) => (Math.sin(Math.hypot(p.x, p.z) * 60) > 0.6 ? 0xc68e4b : WOOD), { shine: 0.3 }),
  Array.from({ length: 6 }, (_, i) => piece(ring(0.262 + 0.01 * Math.sin(i * 2.3), 0.03, 44, 8).rotateX(Math.PI / 2 + 0.04), i % 2 ? 0xb33a52 : WINE, { at: [0, 0.055 + i * 0.043, 0] })),
  piece(new THREE.CylinderGeometry(0.25, 0.25, 0.3, 28), WINE, { at: [0, 0.16, 0] }),
  piece(turned([[0, 0.28], [0.31, 0.28], [0.335, 0.31], [0.31, 0.345], [0.09, 0.345], [0.085, 0.3], [0, 0.3]], { around: 48, sharp: true }),
    (p) => (Math.hypot(p.x, p.z) < 0.088 ? 0x4a2c1c : Math.sin(Math.hypot(p.x, p.z) * 62) > 0.55 ? 0xc68e4b : 0xe3b06c), { shine: 0.3 }),
  // A ticket in the thread.
  board([0.15, 0.2, 0.012], CREAM, { at: [0.2, 0.19, 0.21], turn: [-0.1, 0.72, -0.22] }, { round: 0.006, fine: 0.05, veins: 0, worn: 0 }),
  piece(ball(10), 0x2f7d95, { at: [0.208, 0.2, 0.22], turn: [-0.1, 0.72, 0], scale: [0.042, 0.042, 0.006] }),
];

/** Cards held at 0, open from side to side: open is how far the outer ones turn. */
function fan() {
  const group = new THREE.Group();
  const cards = [0x2f7d95, 0xc4455f, 0xe0a437, 0x7a4fa0].map((colour, i) => {
    const card = fuse([
      board([0.2, 0.3, 0.012], CREAM, { at: [0, 0.2, 0] }, { round: 0.006, fine: 0.06, veins: 0, worn: 0 }),
      board([0.155, 0.25, 0.012], colour, { at: [0, 0.2, 0.004] }, { round: 0.005, fine: 0.06, veins: 0.03, worn: 0 }),
      piece(new THREE.OctahedronGeometry(1), CREAM, { at: [0, 0.2, 0.01], scale: [0.045, 0.062, 0.006] }),
    ]);
    group.add(card);
    return { card, place: i - 1.5 };
  });
  return {
    group,
    spread(open) {
      for (const { card, place: n } of cards) {
        card.rotation.z = -n * open;
        card.position.set(n * 0.012, 0, n * 0.012);
      }
    },
  };
}

export function retros() {
  const top = head({
    size: [0.33, 0.325, 0.31], skin: SKIN, blush: 0xe77a64, nose: [0.058, 0.05, 0.062], noseColour: 0xe99a78, ears: 0.085,
    eye: { aside: 0.4, up: 0.08, big: 1.12 }, brow: { aside: 0.42, up: 0.42, long: 0.14, thick: 0.027, colour: HAIR },
    mouth: { big: 1.2, where: { at: [0, -0.205, 0.3], turn: [-0.35, 0, 0] } }, cheek: { aside: 0.84, up: -0.22, big: 1.1 },
  });
  const cover = new THREE.Group();
  cover.add(fuse(hat()));
  const hair = fuse([
    [1, -1].map((side) => [0, 1, 2, 3].map((i) => piece(cord([[side * 0.3, 0.16 - i * 0.05, 0.12 - i * 0.09], [side * 0.355, 0.04 - i * 0.05, 0.11 - i * 0.1], [side * 0.325, -0.06 - i * 0.045, 0.13 - i * 0.11]], (t) => 0.046 * (0.6 + 0.5 * Math.sin(Math.PI * t)), { along: 14 }), i % 2 ? HAIR : 0x6d412a))),
    piece(ball(26), HAIR, { at: [0, 0.03, -0.06], scale: [0.325, 0.3, 0.29] }),
  ]);
  top.group.add(cover, hair);
  const whiskers = [1, -1].map((side) => {
    const mesh = clear(whisker(side), 0.65);
    const { at, turn } = top.on(0, -0.32, 0.022);
    mesh.position.set(...at);
    mesh.rotation.order = 'YXZ';
    top.group.add(mesh);
    return { mesh, side, turn };
  });

  const sleeve = () => limb((u) => (u < 0.86 ? 0.092 + 0.016 * Math.sin(u * 7) : 0.105), (u) => (u > 0.86 ? MUSTARD : u > 0.34 && u < 0.42 ? WINE : 0xf1e2c2), { along: 32 });
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group();
    hand.add(fuse(mitten(SKIN, side, 1.12)));
    return { side, sleeve: sleeve(), hand };
  });
  const legs = [1, -1].map((side) => {
    const shoe = new THREE.Group();
    shoe.add(fuse(boot(0x7a4526, 0x3a2015, { long: 0.21, wide: 0.12, high: 0.115 })));
    return { side, at: [side * 0.2, 0.36, 0], foot: [side * 0.21, 0.11, 0.03], trouser: limb(0.085, (u) => (Math.floor(u * 5) % 2 ? CREAM : WINE), { along: 20 }), shoe };
  });
  const man = person({
    body: body(), neck: [0, 1.48, 0.05], head: top, hip: 0.42, shoulders: [[0.45, 1.08, 0.02], [-0.45, 1.08, 0.02]], arms, legs, reach: [0.3, 0.32], stride: [0.17, 0.17],
  });
  const root = new THREE.Group();
  const cards = fan();
  root.add(man.root, cards.group);

  /** Over the poses of everybody: how open his cards are, where they point and face, and his moustache. */
  const show = ({ open = 0.3, point = [0.25, 1, 0.05], front = [-0.1, 0.35, 1], whisk = 0, brim = 0, ...p }) => {
    man.pose({ nod: -0.2, ...p });
    root.updateMatrixWorld(true);
    const spin = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), p.yaw ?? 0);
    arms[0].hand.localToWorld(cards.group.position.set(0, 0.07, 0.02));
    aim(cards.group, vec(...point).applyQuaternion(spin), vec(...front).applyQuaternion(spin));
    cards.spread(open);
    cover.position.set(0, 0.215 + brim, -0.05);
    cover.rotation.set(-0.27, 0, -0.07);
    for (const { mesh, side, turn } of whiskers) mesh.rotation.set(turn[0], turn[1], side * whisk);
  };
  return { root, show, bust: BUST, moods: MOODS(), ...strips(root, ACTS(), show) };
}

// ---------------------------------------------------------------- what he does

const REST = {
  handL: [0.62, 1.1, 0.36], elbowL: [1, -0.9, -0.1], palmL: [0, 0.4, 1], handR: [-0.6, 0.7, 0.18], elbowR: [-1, 0.1, -0.5], palmR: [-0.5, 0.2, -1],
  face: { says: 'smile', brow: [0.02, 0] }, tip: -0.04,
};
const closed = (pose) => ({ ...pose, face: { ...pose.face, eyes: 'closed' } });
const aside = (pose, side) => ({ ...pose, yaw: side * 0.72, turn: (pose.turn ?? 0) + side * 0.14 });

/** For the portrait: what is in its middle, how much of him it shows, and from how high. */
const BUST = { view: { at: [0.03, 1.56, 0.05], units: 1.5 }, tilt: (14 * Math.PI) / 180 };
const near = { ...REST, yaw: 0.2, turn: 0.04, nod: 0.02, handL: [0.5, 1.22, 0.42], point: [0.2, 1, 0], front: [0, 0.1, 1] };
const MOODS = () => ({
  fala: { ...near, face: { says: 'grin', brow: [0.05, 0.03] }, whisk: 0.14 },
  alegre: { ...near, open: 0.42, nod: -0.06, tip: -0.08, face: { eyes: 'joy', says: 'laugh', brow: [0.09, 0.05] }, whisk: 0.32 },
  triste: { ...near, open: 0.08, nod: 0.1, tip: 0.07, face: { says: 'sad', brow: [0.05, 0.5] }, whisk: -0.5 },
});

const ACTS = () => {
  const talk = { ...REST, handR: [-0.68, 1.02, 0.34], elbowR: [-1, -0.6, -0.2], palmR: [-0.2, 0.9, 0.5], nod: -0.24 };
  const words = [
    { ...talk, face: { says: 'a', brow: [0.06, 0.05] }, whisk: 0.14 },
    { ...talk, handR: [-0.72, 0.96, 0.34], face: { says: 'e', brow: [0.03, 0] }, whisk: 0.05, nod: -0.18, tip: -0.09 },
    { ...talk, handR: [-0.64, 1.08, 0.34], face: { says: 'o', brow: [0.1, 0.08] }, whisk: -0.04, nod: -0.27, tip: 0.03 },
  ];
  // He shuts the cards with a snap, opens them all and gets some fresh air from them.
  const shut = { ...REST, open: 0.03, handL: [0.42, 0.98, 0.44], point: [0, 1, 0.1], hips: [0, -0.03, 0], face: { says: 'small', brow: [-0.02, -0.1] }, turn: 0.15 };
  const wide = { ...REST, open: 0.46, handL: [0.7, 1.26, 0.34], point: [0.3, 1, 0], hips: [0, 0.02, 0], roll: -0.05, face: { eyes: ['closed', 'open'], says: 'laugh', brow: [0.08, 0.05] }, whisk: 0.3 };
  const air = (t) => ({
    ...REST, open: 0.4, handL: [0.5, 1.3, 0.42], elbowL: [1, -0.8, 0], point: [-0.35 + 0.3 * t, 1, 0.1 + 0.25 * t], front: [-0.9, 0.2, 0.55 - 0.5 * t],
    nod: -0.34, turn: 0.12, whisk: 0.16 + 0.1 * t, face: { eyes: 'joy', says: 'smile', brow: [0.06, 0.05] },
  });
  return {
    parado: [REST, closed(REST)],
    fala: words,
    ...Object.fromEntries([1, -1].flatMap((side) => [
      [`parado${side > 0 ? 1 : 7}`, [REST, closed(REST)].map((pose) => aside(pose, side))],
      [`fala${side > 0 ? 1 : 7}`, words.slice(0, 2).map((pose) => aside(pose, side))],
    ])),
    gesto: [shut, between(shut, wide, 0.55), wide, wide, air(0), air(1), air(0), air(1), air(0), between(air(1), REST, 0.6)],
  };
};
