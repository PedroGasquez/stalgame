// Dona Alfinete, the seamstress: tall and thin like what she is named after, with the red head of a
// pin for a bun. She has a needle in one hand, a pincushion on the other wrist and the measuring
// tape around her neck, and takes the measure of everything.
import * as THREE from 'three';
import { around, between, boot, clear, CREAM, head, limb, mitten, person, seam, soft, strips, vec, aim } from './folk.mjs';
import { ball, cord, fuse, piece, place, ring, strip, TAU, turned, warp } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const SKIN = 0xc58558;
const DRESS = 0x5b64bd;
const DRESS_DARK = 0x444b9a;
const HAIR = [0x3d2630, 0x4c303b, 0x301c26];
const RED = 0xd92f3f;
const TAPE = 0xffd84f;
const TAPE_INK = 0x5a3a1c;
const BRASS = 0xe8b04a;

const PROFILE = [[0, 0.1], [0.4, 0.1], [0.42, 0.16], [0.34, 0.42], [0.235, 0.78], [0.165, 1.04], [0.2, 1.24], [0.215, 1.38], [0.13, 1.5], [0, 1.53]];
const trunk = around(PROFILE, { deep: 0.86 });

function body() {
  const angle = (p) => Math.atan2(p.x, p.z);
  const skirt = warp([
    piece(turned(PROFILE, { around: 90 }), (p) => {
      if (p.y < 0.2) return CREAM;
      if (p.y < 0.235) return DRESS_DARK;
      return Math.cos(angle(p) * 18) > 0.8 ? 0xe9e2f2 : DRESS;
    }, { scale: [1, 1, 0.86] }),
  ], (p) => {
    // Folds that open towards the hem.
    const open = Math.max(0, 0.95 - p.y) ** 1.2;
    const wave = 1 + 0.09 * open * Math.cos(angle(p) * 9);
    p.set(p.x * wave, p.y, p.z * wave);
  });
  const apron = (x, y) => trunk.at(x, y, 0.03 + 0.03 * Math.max(0, 0.9 - y));
  return fuse([
    skirt,
    piece(new THREE.CylinderGeometry(0.075, 0.09, 0.24, 18), SKIN, { at: [0, 1.58, 0.02] }),
    // A collar with two round leaves, a row of buttons and a belt.
    [1, -1].map((side) => piece(ball(20), CREAM, { at: [side * 0.095, 1.445, 0.115], scale: [0.115, 0.03, 0.1], turn: [0.75, side * 0.35, side * -0.35] })),
    piece(ring(0.135, 0.03, 30, 8).rotateX(Math.PI / 2), CREAM, { at: [0, 1.485, 0], scale: [1, 1, 0.9] }),
    [1.3, 1.21, 1.12].map((y) => piece(ball(12), RED, { at: trunk.at(0, y, 0.012).toArray(), scale: [0.024, 0.024, 0.014], shine: 0.7 })),
    piece(ring(0.17, 0.027, 36, 8).rotateX(Math.PI / 2), 0x8a3350, { at: [0, 1.03, 0], scale: [1, 1.2, 0.88] }),
    // A pocket apron, short, with the scissors in it.
    trunk.wrap(piece(new THREE.PlaneGeometry(0.4, 0.36, 14, 12), (p) => (Math.abs(p.x) > 0.175 || p.y < -0.155 ? 0xe8b7a8 : CREAM), { at: [0, 0.82, 0.045] })),
    seam([[-0.17, 0.98], [-0.175, 0.8], [-0.16, 0.67], [0, 0.655], [0.16, 0.67], [0.175, 0.8], [0.17, 0.98]].map(([x, y]) => apron(x, y).toArray()), 20, { colour: RED, size: 0.008 }),
    place([
      [1, -1].map((side) => piece(ring(0.04, 0.012, 20, 7), RED, { at: [side * 0.042, 0.05, 0], shine: 0.6 })),
      piece(new THREE.CylinderGeometry(0.014, 0.02, 0.1, 8), 0xd6dfe5, { at: [0, -0.03, 0], shine: 0.7 }),
    ], { at: apron(0.09, 0.84).add(vec(0, 0, 0.05)).toArray(), turn: [-0.2, 0.2, 0.15] }),
  ]);
}

/** The tape: a flat band with its marks. u is given in units of length. */
const mark = (length) => (_, u, v) => {
  const at = u * length * 13;
  const near = Math.abs(at - Math.round(at));
  const long = Math.round(at) % 5 === 0;
  const across = Math.abs(Math.cos(v * TAU));
  return near < 0.2 && Math.cos(v * TAU) > (long ? -0.4 : 0.25) && across > 0 ? TAPE_INK : TAPE;
};
const tape = (length, along) => soft((points) => piece(strip(points, 0.085, 0.018, { flat: [0, 1, 0.25], along, across: 10 }), mark(length)));
const hanging = (length, along) => soft((points) => piece(strip(points, 0.085, 0.018, { flat: [1, 0, 0.1], along, across: 10 }), mark(length)));

function hair(on) {
  const cap = piece(warp(ball(34), (p) => {
    const strand = 1 + 0.012 * Math.sin(Math.atan2(p.x, p.y + 0.4) * 34);
    p.multiplyScalar(strand);
  })[0], (p) => HAIR[Math.abs(Math.floor(Math.atan2(p.x, p.y + 0.4) * 11)) % 3], { at: [0, 0.05, -0.055], scale: [0.305, 0.315, 0.285], shine: 0.35 });
  // Two waves that part over the forehead.
  const waves = [1, -1].flatMap((side) => [0, 1, 2].map((i) => piece(cord([
    [side * 0.02, 0.285 - i * 0.012, 0.13 + i * 0.012], [side * 0.13, 0.245 - i * 0.022, 0.21], [side * 0.235, 0.13 - i * 0.03, 0.175], [side * 0.285, -0.01 - i * 0.02, 0.08 - i * 0.02],
  ], (t) => 0.056 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.7))), { along: 26, across: 9 }), HAIR[(i + 1) % 3], { shine: 0.35 })));
  const curls = [1, -1].map((side) => piece(cord([[side * 0.275, -0.02, 0.1], [side * 0.3, -0.12, 0.12], [side * 0.27, -0.19, 0.14], [side * 0.285, -0.235, 0.17]], (t) => 0.026 * (1.1 - t * 0.7), { along: 20 }), HAIR[1], { shine: 0.3 }));
  return [cap, waves, curls];
}

/** The head of the pin, with the neck of steel that holds it, and the pins she always has at hand. */
const bun = () => [
  piece(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14), 0xc9d6de, { at: [0, 0.35, -0.1], turn: [-0.25, 0, 0], shine: 0.9 }),
  piece(ring(0.12, 0.034, 26, 8).rotateX(Math.PI / 2), HAIR[1], { at: [0, 0.345, -0.1], turn: [-0.25, 0, 0], shine: 0.3 }),
  piece(ball(40), RED, { at: [0, 0.565, -0.155], scale: 0.225, shine: 1 }),
  piece(ball(16), 0xffd9d2, { at: [-0.092, 0.707, -0.031], scale: [0.046, 0.033, 0.028], turn: [-0.75, -0.55, 0.3], glow: 0.45 }),
  [[0.24, 0.2, -0.02, 0.9, 0x3fb8ac], [0.29, 0.1, -0.09, 1.25, 0xffd84f], [-0.27, 0.15, -0.05, -1.05, 0xf4efe0]].map(([x, y, z, tilt, colour]) => place([
    piece(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), 0xd3dde3, { shine: 0.8 }),
    piece(ball(14), colour, { at: [0, 0.11, 0], scale: 0.036, shine: 0.8 }),
  ], { at: [x, y, z], turn: [0, 0, -tilt] })),
];

/** Round glasses on the nose, held by their arms. */
const glasses = (on) => [
  [1, -1].map((side) => {
    const { at, turn } = on(side * 0.4, 0.05, 0.03);
    return [
      piece(ring(0.091, 0.012, 34, 8), BRASS, { at, turn, shine: 0.8 }),
      piece(cord([[side * 0.205, 0.02, 0.255], [side * 0.275, 0.03, 0.165], [side * 0.315, 0.02, 0.02]], 0.009, { along: 12, across: 6 }), BRASS, { shine: 0.8 }),
    ];
  }),
  piece(cord([[-0.036, 0.022, 0.318], [0, 0.036, 0.328], [0.036, 0.022, 0.318]], 0.0095, { along: 10, across: 6 }), BRASS, { shine: 0.8 }),
];

/** A needle as long as her arm, with its thread. It is held at 0 and its point goes to +y. */
const needle = () => fuse([
  piece(cord([[0, -0.2, 0], [0, 0.1, 0], [0, 0.42, 0]], (t) => 0.021 * Math.min(1, (1 - t) * 3 + 0.12), { along: 24, across: 10 }), 0xd5e0e7, { shine: 1 }),
  piece(ring(0.03, 0.0115, 18, 8), 0xd5e0e7, { at: [0, -0.225, 0], scale: [0.75, 1.5, 1], shine: 1 }),
]);
const thread = () => soft((points) => piece(cord(points, 0.0115, { along: 44, across: 6 }), RED));

export function alfinete() {
  const top = head({
    size: [0.305, 0.32, 0.29], skin: SKIN, blush: 0xdd6a52, nose: [0.038, 0.044, 0.052], ears: 0.07,
    eye: { aside: 0.4, up: 0.05, big: 1.08 }, brow: { aside: 0.4, up: 0.43, long: 0.13, thick: 0.018, colour: HAIR[2] },
    mouth: { up: -0.35, big: 1.12 }, cheek: { aside: 0.8, up: -0.28, big: 1.05 },
  });
  top.group.add(fuse(place([hair(top.on), bun()], { scale: 1.09 })), clear(fuse(glasses(top.on)), 0.8));
  // Small heads do not read from this high.
  top.group.scale.setScalar(1.15);

  const sleeve = () => limb((u) => (u < 0.36 ? lerp(0.105, 0.12, Math.sin(Math.PI * u / 0.36)) : u < 0.9 ? lerp(0.075, 0.06, (u - 0.36) / 0.54) : 0.075), (u) => (u < 0.4 ? DRESS : u > 0.9 ? CREAM : 0x6d75c9), { along: 34 });
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group();
    hand.add(fuse([
      mitten(SKIN, side, 0.92),
      // The pincushion is a tomato on her left wrist.
      side > 0 && place([
        piece(warp(ball(26), (p) => p.multiplyScalar(1 + 0.05 * Math.cos(Math.atan2(p.x, p.y) * 6)))[0], 0xe0493a, { at: [0, 0, 0.05], scale: [0.092, 0.092, 0.07], shine: 0.2 }),
        Array.from({ length: 5 }, (_, i) => piece(ball(8), 0x4f8a45, { at: [Math.sin((i / 5) * TAU) * 0.03, Math.cos((i / 5) * TAU) * 0.03, 0.118], scale: [0.02, 0.03, 0.01], turn: [0, 0, (-i / 5) * TAU] })),
        [[-0.05, 0.045, 0x3fb8ac], [0.055, 0.03, 0xffd84f], [0.01, -0.06, 0xf4efe0]].map(([x, y, colour]) => piece(ball(10), colour, { at: [x, y, 0.15], scale: 0.022, shine: 0.8 })),
      ], { at: [0, -0.05, 0.03] }),
    ].filter(Boolean)));
    return { side, sleeve: sleeve(), hand };
  });
  const legs = [1, -1].map((side) => {
    const shoe = new THREE.Group();
    shoe.add(fuse(boot(0x7a2f42, 0x3a1c22, { long: 0.17, wide: 0.095, high: 0.09 })));
    return { side, at: [side * 0.12, 0.3, 0], foot: [side * 0.13, 0.085, 0.13], trouser: limb(0.05, 0x3a2a40, { along: 8, across: 8 }), shoe };
  });
  const woman = person({
    body: body(), neck: [0, 1.9, 0.05], head: top, hip: 0.95, shoulders: [[0.185, 1.36, 0], [-0.185, 1.36, 0]], arms, legs, reach: [0.34, 0.33], stride: [0.3, 0.3],
  });
  const root = new THREE.Group();
  root.add(woman.root);
  const [sharp, line] = [needle(), thread()];
  // Around the neck and down both sides, or taut between her hands.
  const collar = soft((points) => piece(strip(points, 0.08, 0.02, { flat: [0, 1, 0.3], along: 40, across: 10 }), mark(0.7)));
  const ends = [hanging(0.75, 34), hanging(0.6, 34)];
  const taut = tape(0.75, 60);
  root.add(sharp, line.mesh, collar.mesh, ...ends.map(({ mesh }) => mesh), taut.mesh);

  /** Over the poses of everybody: where the needle points, and between which points the tape is pulled. */
  const show = ({ point = [-0.35, 1, 0.1], pull = null, sway = 0, ...p }) => {
    woman.pose({ nod: -0.2, ...p });
    root.updateMatrixWorld(true);
    const [body] = woman.root.children;
    const onBody = (x, y, z) => body.localToWorld(vec(x, y - 0.95, z));
    const inHand = (i, y = 0.05, z = 0) => arms[i].hand.localToWorld(vec(0, y, z));
    const spin = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), p.yaw ?? 0);
    sharp.position.copy(inHand(1));
    aim(sharp, vec(...point).applyQuaternion(spin), vec(0, 0, 1).applyQuaternion(spin));
    sharp.updateMatrixWorld();
    const eye = sharp.localToWorld(vec(0, -0.24, 0));
    const fall = (x, y, z) => vec(x, y, z).applyQuaternion(spin).add(eye);
    line.bend([eye, fall(0.02, -0.1, 0.03), fall(-0.03 + sway * 0.5, -0.24, 0.02), fall(0.04 + sway, -0.36, 0.05), fall(0.0 + sway * 1.4, -0.5, 0.03)].map((v) => v.toArray()));
    sharp.visible = line.mesh.visible = !pull;
    const neck = Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI + (i / 8 - 0.5) * 4.6;
      return onBody(Math.sin(angle) * 0.175, 1.455 - 0.035 * Math.cos(angle), Math.cos(angle) * 0.155 + 0.02).toArray();
    });
    collar.bend(neck);
    ends.forEach(({ mesh, bend }, i) => {
      const side = i ? -1 : 1;
      mesh.visible = !pull;
      const long = i ? 0.62 : 0.78;
      bend([
        neck.at(i ? 0 : -1), onBody(side * 0.13, 1.3, 0.2).toArray(), onBody(side * 0.135 + sway * 0.2, 1.36 - long * 0.5, 0.2).toArray(), onBody(side * 0.15 + sway * 0.7, 1.42 - long, 0.27).toArray(),
      ]);
    });
    taut.mesh.visible = Boolean(pull);
    const [a, b] = [inHand(1, 0.06, 0.02), inHand(0, 0.06, 0.02)];
    const middle = a.clone().lerp(b, 0.5).add(vec(0, pull ? -pull : 0, 0));
    // What is left over hangs from her left hand.
    taut.bend([a, a.clone().lerp(middle, 0.6), middle, b.clone().lerp(middle, 0.6), b].map((v) => v.toArray()));
  };
  return { root, show, bust: BUST, moods: MOODS(), ...strips(root, ACTS(), show) };
}

// ---------------------------------------------------------------- what she does

const REST = {
  handR: [-0.46, 1.3, 0.3], elbowR: [-0.8, -1, -0.1], point: [-0.3, 1, 0.12], handL: [0.3, 1.02, 0.34], elbowL: [1, -0.6, -0.3], palmL: [0.2, 0.9, 0.6],
  face: { says: 'smile' }, tip: 0.05,
};
const closed = (pose) => ({ ...pose, face: { ...pose.face, eyes: 'closed' } });
const aside = (pose, side) => ({ ...pose, yaw: side * 0.72, turn: (pose.turn ?? 0) + side * 0.14 });

/** For the portrait: what is in its middle, how much of her it shows, and from how high. */
const BUST = { view: { at: [-0.02, 2.08, 0.05], units: 1.57 }, tilt: (14 * Math.PI) / 180 };
const near = { ...REST, yaw: 0.2, turn: 0.04, nod: 0.02, handR: [-0.42, 1.5, 0.28], point: [-0.12, 1, 0.1] };
const MOODS = () => ({
  fala: { ...near, face: { says: 'grin', brow: [0.04, 0] } },
  alegre: { ...near, nod: -0.06, tip: 0.09, face: { eyes: 'joy', says: 'laugh', brow: [0.08, 0.05] } },
  triste: { ...near, nod: 0.1, tip: -0.06, face: { says: 'sad', brow: [0.05, 0.5] } },
});

const ACTS = () => {
  const talk = { ...REST, handL: [0.42, 1.2, 0.36], elbowL: [1, -0.7, -0.2], palmL: [0.4, 0.6, 1], nod: -0.24 };
  const words = [
    { ...talk, face: { says: 'a', brow: [0.05, 0] }, sway: 0.03 },
    { ...talk, handL: [0.45, 1.14, 0.38], face: { says: 'e', brow: [0.02, 0] }, nod: -0.18, tip: 0.09 },
    { ...talk, handL: [0.4, 1.25, 0.36], face: { says: 'o', brow: [0.09, 0.05] }, nod: -0.27, sway: -0.03 },
  ];
  // She pulls the tape in front of her, reads it with one eye closed and approves.
  const take = { handR: [-0.16, 1.22, 0.36], handL: [0.16, 1.22, 0.36], elbowR: [-1, -0.4, -0.3], elbowL: [1, -0.4, -0.3], palmR: [0, 0.2, 1], palmL: [0, 0.2, 1], pull: 0.12, nod: -0.05, face: { says: 'small' } };
  const wide = { ...take, handR: [-0.5, 1.26, 0.38], handL: [0.5, 1.26, 0.38], pull: 0.001 };
  const read = { ...wide, nod: -0.12, tip: 0.16, turn: 0.1, face: { eyes: ['open', 'closed'], says: 'small', brow: [0.03, 0] } };
  const high = { ...take, handR: [0.02, 1.02, 0.4], handL: [0.52, 1.76, 0.24], pull: 0.001, nod: -0.22, turn: 0.3, tip: -0.1, face: { eyes: ['closed', 'open'], says: 'small', brow: [0.03, 0] } };
  const good = { ...take, nod: -0.02, face: { eyes: 'joy', says: 'smile', brow: [0.05, 0] } };
  return {
    parado: [REST, closed(REST)],
    fala: words,
    ...Object.fromEntries([1, -1].flatMap((side) => [
      [`parado${side > 0 ? 1 : 7}`, [REST, closed(REST)].map((pose) => aside(pose, side))],
      [`fala${side > 0 ? 1 : 7}`, words.slice(0, 2).map((pose) => aside(pose, side))],
    ])),
    gesto: [take, between(take, wide, 0.6), wide, read, read, between(read, high, 0.5), high, high, good, { ...good, nod: -0.2 }],
  };
};
