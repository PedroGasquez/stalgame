// Botão, the child of the square: more curiosity than size. A red button for a hat, boots of
// somebody larger and a magnifying glass that makes one of his eyes enormous.
import * as THREE from 'three';
import { around, between, boot, clear, CREAM, head, INK, limb, mitten, person, seam, strips, vec, aim } from './folk.mjs';
import { ball, board, cord, fuse, piece, place, ring, TAU, turned, warp } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const SKIN = 0xb9764e;
const TEAL = 0x2fa39c;
const TEAL_DARK = 0x238680;
const RED = 0xe0402f;
const RED_DARK = 0xb32c22;
const HAIR = [0x3a2219, 0x4a2c1f];
const MUSTARD = 0xe3a838;
const DENIM = 0x47608f;
const BRASS = 0xecb54a;

const PROFILE = [[0, 0.27], [0.25, 0.28], [0.3, 0.36], [0.285, 0.52], [0.225, 0.68], [0.13, 0.76], [0, 0.78]];
const trunk = around(PROFILE, { deep: 0.92 });
const stripe = (y) => (Math.floor((y + 0.02) / 0.075) % 2 ? CREAM : TEAL);

const body = () => fuse([
  piece(turned(PROFILE, { around: 44, steps: 9 }), (p) => stripe(p.y), { scale: [1, 1, 0.92] }),
  // The wool folds over at the waist and at the neck.
  piece(ring(0.285, 0.036, 40, 9).rotateX(Math.PI / 2), TEAL_DARK, { at: [0, 0.33, 0], scale: [1, 1.1, 0.92] }),
  piece(ring(0.135, 0.044, 30, 9).rotateX(Math.PI / 2), TEAL_DARK, { at: [0, 0.755, 0.01], scale: [1, 1.05, 0.95] }),
  // A patch over the heart and a satchel for what he finds.
  trunk.wrap(board([0.13, 0.12, 0.03], MUSTARD, { at: [0.11, 0.56, 0.012], turn: [0, 0, 0.12] }, { round: 0.012, fine: 0.04, veins: 0.02, worn: 0.2 })),
  trunk.wrap(seam([[0.05, 0.51, 0.034], [0.17, 0.52, 0.034], [0.165, 0.61, 0.034], [0.05, 0.6, 0.034]], 11, { size: 0.0075, closed: true, colour: RED_DARK })),
  piece(cord([[0.16, 0.74, 0.05], [0.1, 0.64, 0.25], [-0.08, 0.5, 0.29], [-0.27, 0.38, 0.15]], 0.023, { along: 26 }), 0x7b4a2c),
  board([0.19, 0.2, 0.1], 0x96592f, { at: [-0.31, 0.32, 0.1], turn: [0, -1.05, 0] }, { round: 0.035, fine: 0.05, veins: 0.03, pale: 0xd09258 }),
  piece(ball(10), BRASS, { at: [-0.365, 0.34, 0.135], scale: [0.022, 0.026, 0.022], shine: 0.7 }),
  // Shorts.
  piece(turned([[0, 0.17], [0.26, 0.19], [0.285, 0.27], [0.27, 0.34], [0, 0.35]], { around: 36 }), DENIM, { scale: [1, 1, 0.9] }),
]);

const curl = (points, size, tone) => piece(cord(points, (t) => size * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.6))), { along: 18, across: 8 }), HAIR[tone % 2], { shine: 0.2 });

/** The button, lying on his head, with the thread that goes through it and under his chin. */
const hat = () => [
  piece(turned([[0, -0.055], [0.43, -0.055], [0.475, -0.02], [0.485, 0.025], [0.455, 0.062], [0.4, 0.066], [0.35, 0.03], [0.3, 0.018], [0, 0.016]], { around: 64, steps: 5 }), (p) => (Math.hypot(p.x, p.z) < 0.36 ? 0xe44c38 : RED), { shine: 0.75 }),
  [1, -1].flatMap((x) => [1, -1].map((z) => piece(turned([[0, 0], [0.056, 0], [0.066, 0.012], [0.056, 0.02], [0, 0.021]], { around: 22 }), (p) => (Math.hypot(p.x, p.z) < 0.052 ? 0x4a1512 : RED_DARK), { at: [x * 0.135, 0.012, z * 0.135] }))),
  [1, -1].map((side) => piece(cord([
    [-0.135, 0.0, -0.135 * side], [-0.09, 0.055, -0.09 * side], [0, 0.062 + (side > 0 ? 0.02 : 0), 0], [0.09, 0.055, 0.09 * side], [0.135, 0.0, 0.135 * side],
  ], 0.022, { along: 22 }), (_, u, v) => (Math.sin(u * 50 + v * TAU) > 0.4 ? 0xe3cfa2 : CREAM))),
];

/** To who sees the game. */
const TO_CAMERA = vec(0, Math.sin((50 * Math.PI) / 180), Math.cos((50 * Math.PI) / 180));

/** Glass, brass and a handle; held at 0, with the glass on +y, seen from both sides. */
function lens() {
  const group = new THREE.Group();
  const [HIGH, R] = [0.31, 0.155];
  group.add(fuse([
    piece(cord([[0, -0.13, 0], [0, 0, 0], [0, 0.13, 0]], (t) => 0.026 + 0.007 * Math.sin(t * 8), { along: 14 }), 0x7a3b52, { shine: 0.4 }),
    piece(new THREE.CylinderGeometry(0.017, 0.017, 0.07, 10), BRASS, { at: [0, 0.14, 0], shine: 0.8 }),
    piece(ring(R, 0.024, 44, 10), BRASS, { at: [0, HIGH, 0], shine: 0.8 }),
  ]));
  const glass = fuse([
    piece(ball(28), 0xcdebe6, { at: [0, HIGH, -0.004], scale: [R * 0.95, R * 0.95, 0.016], shine: 0.7 }),
    piece(ball(12), 0xffffff, { at: [-0.062, HIGH + 0.07, 0.014], scale: [0.034, 0.017, 0.006], turn: [0, 0, 0.8], glow: 0.6 }),
  ]);
  /** What is behind it when he looks through: skin and an eye as large as the glass. */
  const eye = (closed) => clear(fuse([
    piece(ball(28), 0xc98a62, { at: [0, HIGH, -0.002], scale: [R * 0.95, R * 0.95, 0.018] }),
    closed
      ? piece(cord([[-0.105, HIGH + 0.012, 0.012], [-0.055, HIGH - 0.03, 0.02], [0, HIGH - 0.043, 0.022], [0.055, HIGH - 0.03, 0.02], [0.105, HIGH + 0.012, 0.012]], 0.018, { along: 20 }), INK)
      : [
        piece(ball(26), INK, { at: [0, HIGH - 0.005, 0.012], scale: [0.092, 0.115, 0.016], shine: 1 }),
        piece(ball(14), 0xffffff, { at: [-0.032, HIGH + 0.045, 0.026], scale: [0.032, 0.036, 0.006], glow: 0.7 }),
        piece(ball(10), 0xffffff, { at: [0.034, HIGH - 0.055, 0.026], scale: [0.014, 0.016, 0.005], glow: 0.4 }),
      ],
  ]), 0.9);
  const [open, shut] = [eye(false), eye(true)];
  group.add(glass, open, shut);
  return {
    group,
    see(what) {
      glass.visible = !what;
      open.visible = what === 'open';
      shut.visible = what === 'closed';
    },
  };
}

export function botao() {
  const top = head({
    size: [0.335, 0.32, 0.315], skin: SKIN, blush: 0xd8593f, nose: [0.04, 0.034, 0.042], ears: 0.085,
    eye: { aside: 0.42, up: 0.0, big: 1.24 }, brow: { aside: 0.43, up: 0.36, long: 0.1, thick: 0.019, colour: HAIR[0] },
    mouth: { up: -0.46, big: 1.1 }, cheek: { aside: 0.82, up: -0.3, big: 1.15 },
  });
  const cover = new THREE.Group();
  cover.add(fuse(hat()));
  const hair = fuse([
    piece(ball(30), HAIR[0], { at: [0, 0.07, -0.055], scale: [0.335, 0.285, 0.305] }),
    // Curls that nobody combs, all around under the button.
    Array.from({ length: 15 }, (_, i) => {
      const angle = (i / 15) * TAU + 0.2;
      const front = Math.cos(angle) > 0.45;
      const [x, z] = [Math.sin(angle), Math.cos(angle)];
      const y = front ? 0.2 : 0.08;
      return curl([[x * 0.28, y + 0.05, z * 0.26 - 0.02], [x * 0.35, y + (front ? 0.02 : 0), z * 0.32 - 0.02], [x * 0.37 + 0.03 * z, y - 0.08, z * 0.34 - 0.02 - 0.03 * x], [x * 0.33 + 0.07 * z, y - 0.1, z * 0.315 - 0.02 - 0.07 * x]], 0.056, i);
    }),
    [1, -1].map((side) => piece(cord([[side * 0.31, 0.16, -0.02], [side * 0.345, -0.02, 0.06], [side * 0.26, -0.24, 0.13], [side * 0.07, -0.325, 0.12], [0, -0.33, 0.12]], 0.0125, { along: 26, across: 6 }), CREAM)),
  ]);
  top.group.add(cover, hair);

  // The sweater was his cousin's: the sleeves come to his fingers.
  const sleeve = () => limb((u) => lerp(0.088, 0.105, u) + (u > 0.93 ? -0.02 : 0), (u) => (Math.floor(u * 7.5) % 2 ? CREAM : TEAL), { along: 34 });
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group();
    hand.add(fuse([mitten(SKIN, side, 0.86), piece(ring(0.082, 0.03, 24, 8).rotateX(Math.PI / 2), TEAL_DARK, { at: [0, -0.015, 0] })]));
    return { side, sleeve: sleeve(), hand };
  });
  const legs = [1, -1].map((side) => {
    const shoe = new THREE.Group();
    shoe.add(fuse(boot(0xd98a2b, 0x5a3218, { long: 0.2, wide: 0.135, high: 0.14, cuff: 0xf0c56a })));
    return { side, at: [side * 0.13, 0.27, 0], foot: [side * 0.16, 0.13, 0.02], trouser: limb((u) => (u < 0.5 ? 0.115 : 0.075), (u) => (u < 0.5 ? DENIM : SKIN), { along: 14 }), shoe };
  });
  const child = person({
    body: body(), neck: [0, 1.0, 0.03], head: top, hip: 0.32, shoulders: [[0.2, 0.67, 0.01], [-0.2, 0.67, 0.01]], arms, legs, reach: [0.21, 0.21], stride: [0.13, 0.13],
  });
  const root = new THREE.Group();
  const glass = lens();
  root.add(child.root, glass.group);

  /** Over the poses of everybody: where the glass points and faces, what is seen in it, and how far the button slips. */
  const show = ({ point = [-0.3, 1, 0.1], front = [0, 0.5, 1], see = null, brim = [0, 0], ...p }) => {
    const pose = { nod: -0.24, ...p };
    child.pose(pose);
    root.updateMatrixWorld(true);
    const spin = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), p.yaw ?? 0);
    if (see) {
      // Between his right eye and who looks at him from above, and his hand goes with it.
      const middle = top.group.localToWorld(vec(...top.on(-0.42, 0.02, 0.02).at)).addScaledVector(TO_CAMERA, 0.17);
      const up = vec(0.42, 1, -0.75).normalize();
      aim(glass.group, up, TO_CAMERA);
      glass.group.position.copy(middle).addScaledVector(up, -0.31);
      child.pose({ ...pose, handR: glass.group.position.clone().addScaledVector(up, -0.03).toArray() });
    } else {
      arms[1].hand.localToWorld(glass.group.position.set(0, 0.05, 0.01));
      aim(glass.group, vec(...point).applyQuaternion(spin), vec(...front).applyQuaternion(spin));
    }
    glass.see(see);
    cover.position.set(0, 0.29 + brim[0], -0.075);
    cover.rotation.set(-0.36 + brim[1], 0.3, -0.09);
  };
  return { root, show, bust: BUST, moods: MOODS(), ...strips(root, ACTS(), show) };
}

// ---------------------------------------------------------------- what he does

const REST = {
  handR: [-0.38, 0.62, 0.24], elbowR: [-1, -0.6, -0.2], handL: [0.36, 0.42, 0.14], elbowL: [1, -0.2, -0.4],
  face: { says: 'smile', brow: [0.03, 0.05] }, tip: 0.07, right: [0, 0, 0, 0], left: [0.01, 0, 0.03, 0],
};
const closed = (pose) => ({ ...pose, face: { ...pose.face, eyes: 'closed' } });
const aside = (pose, side) => ({ ...pose, yaw: side * 0.72, turn: (pose.turn ?? 0) + side * 0.14 });

/** For the portrait: what is in its middle, how much of him it shows, and from how high. */
const BUST = { view: { at: [-0.02, 0.98, 0.05], units: 1.22 }, tilt: (14 * Math.PI) / 180 };
const near = { ...REST, yaw: 0.2, turn: 0.04, nod: -0.02, handR: [-0.4, 0.68, 0.26], point: [-0.2, 1, 0], front: [0, 0.1, 1] };
const MOODS = () => ({
  fala: { ...near, face: { says: 'grin', brow: [0.07, 0.05] } },
  alegre: { ...near, nod: -0.1, tip: 0.12, face: { eyes: 'joy', says: 'laugh', brow: [0.1, 0.05] }, brim: [0.02, -0.05] },
});

const ACTS = () => {
  const talk = { ...REST, handL: [0.42, 0.72, 0.2], elbowL: [1, -0.8, -0.2], palmL: [0.3, 0.6, 1], nod: -0.28 };
  const words = [
    { ...talk, face: { says: 'laugh', brow: [0.08, 0.05] }, hips: [0, 0.015, 0] },
    { ...talk, handL: [0.43, 0.65, 0.22], face: { says: 'e', brow: [0.04, 0.05] }, nod: -0.22, tip: -0.03 },
    { ...talk, handL: [0.4, 0.78, 0.18], face: { says: 'o', brow: [0.11, 0.1] }, nod: -0.32, tip: 0.09 },
  ];
  // The glass comes up to his eye, and he looks at whoever is there, very close.
  const raise = { ...REST, handR: [-0.36, 0.86, 0.3], elbowR: [-1, -0.7, -0.1], point: [-0.1, 1, 0.1], nod: -0.2, face: { says: 'small', brow: [0.06, 0.1] } };
  const look = {
    ...REST, see: 'open', handR: [-0.235, 0.78, 0.4], elbowR: [-1, -0.7, -0.1], lean: 0.16, hips: [0, -0.02, 0.02], nod: -0.36, tip: 0.1, face: { says: 'o', brow: [0.08, 0.1] },
  };
  const other = { ...look, tip: -0.12, turn: 0.16, handR: [-0.2, 0.78, 0.42] };
  const joy = { ...REST, handR: [-0.42, 0.9, 0.2], point: [-0.4, 1, 0], handL: [0.42, 0.88, 0.16], elbowL: [1, -0.4, -0.3], palmL: [0, 0, 1], hips: [0, 0.03, 0], nod: -0.34, face: { eyes: 'joy', says: 'laugh', brow: [0.1, 0.05] }, brim: [0.03, -0.06] };
  return {
    parado: [REST, closed(REST)],
    fala: words,
    ...Object.fromEntries([1, -1].flatMap((side) => [
      [`parado${side > 0 ? 1 : 7}`, [REST, closed(REST)].map((pose) => aside(pose, side))],
      [`fala${side > 0 ? 1 : 7}`, words.slice(0, 2).map((pose) => aside(pose, side))],
    ])),
    gesto: [raise, look, look, { ...look, see: 'closed' }, other, other, { ...other, see: 'closed' }, other, joy, joy, between(joy, REST, 0.6)],
  };
};
