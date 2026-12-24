// Vó Fita, who has seen everything: an old lady made of ribbons, in a rocking chair. She sleeps
// with one eye. Her chair stays where it is; only she turns her head.
import * as THREE from 'three';
import { around, between, clear, CREAM, head, INK, limb, mitten, person, soft, strips, vec, aim } from './folk.mjs';
import { ball, board, cord, fuse, piece, place, ring, strip, TAU, turned, warp } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const SKIN = 0xf0bf9c;
const HAIR = [0xcfc3e2, 0xe2daee, 0xb9aad3];
const ROSE = 0xe05f7e;
const ROSE_DARK = 0xb83f61;
const RIBBONS = [0xc4405f, 0xf0a93b, 0x2f9aa0, 0x8a5bb0, 0xf3e3c0, 0xe0708c, 0x5f8f4a];
const WOOD = 0x9a5a30;
const WOOD_PALE = 0xd99a5c;

/** The seat of the chair, and how the whole of it is turned: from the side a rocking chair is seen better. */
const SEAT = 0.5;
const TURN = 0.5;

/** A bow of two loops and two ends, that faces +z. */
const bow = (size, colour, dark) => place([
  [1, -1].map((side) => [
    piece(warp(ball(22), (p) => {
      const out = side * p.x;
      p.y *= 0.42 + 0.62 * Math.max(0, out + 0.55) ** 0.8;
      p.z *= 0.75 + 0.2 * Math.cos(p.y * 5);
    })[0], (p) => (Math.abs(p.y) > 0.62 ? 0xf2a3b4 : colour), { at: [side * 0.5, 0.06, 0], scale: [0.5, 0.42, 0.2], turn: [0, side * 0.25, side * 0.22] }),
    piece(ball(12), dark, { at: [side * 0.34, 0.03, 0.1], scale: [0.17, 0.1, 0.1] }),
    piece(strip([[side * 0.06, -0.05, 0], [side * 0.28, -0.34, 0.06], [side * 0.36, -0.72, 0.02]], (t) => 0.24 + 0.12 * t, 0.05, { along: 16 }), colour),
  ]),
  piece(ball(16), dark, { at: [0, 0.02, 0.08], scale: [0.16, 0.19, 0.16] }),
], { scale: size });

/** Rockers, legs, arms and a back with bars, from the ground. */
function chair() {
  const rail = (points, size, colour = WOOD) => piece(cord(points, size, { along: points.length * 8, across: 9 }), colour, { shine: 0.25 });
  return fuse([
    [1, -1].map((side) => [
      rail([[side * 0.37, 0.2, 0.68], [side * 0.37, 0.075, 0.42], [side * 0.37, 0.035, 0], [side * 0.37, 0.075, -0.42], [side * 0.37, 0.22, -0.72]], 0.042, WOOD_PALE),
      rail([[side * 0.36, 0.06, 0.32], [side * 0.36, 0.45, 0.35], [side * 0.36, 0.78, 0.37]], 0.036),
      rail([[side * 0.36, 0.06, -0.3], [side * 0.36, 0.55, -0.32], [side * 0.34, 1.1, -0.43], [side * 0.32, 1.46, -0.54]], 0.038),
      rail([[side * 0.36, 0.8, 0.44], [side * 0.38, 0.81, 0.1], [side * 0.35, 0.79, -0.36]], 0.045, WOOD_PALE),
      piece(ball(14), 0xe8b04a, { at: [side * 0.315, 1.51, -0.555], scale: 0.055, shine: 0.7 }),
    ]),
    board([0.78, 0.07, 0.74], WOOD, { at: [0, SEAT - 0.07, 0] }, { round: 0.03, pale: WOOD_PALE }),
    [-0.16, 0, 0.16].map((x) => rail([[x, 0.5, -0.33], [x, 1.0, -0.43], [x, 1.36, -0.53]], 0.026)),
    rail([[-0.33, 1.38, -0.52], [0, 1.49, -0.565], [0.33, 1.38, -0.52]], 0.062, WOOD_PALE),
    // A cushion behind her.
    piece(warp(ball(26), (p) => { p.x = Math.sign(p.x) * Math.abs(p.x) ** 0.7; p.y = Math.sign(p.y) * Math.abs(p.y) ** 0.7; })[0], 0xf0a93b, { at: [0, 0.98, -0.33], scale: [0.3, 0.32, 0.1], turn: [-0.2, 0, 0] }),
  ]);
}

/** A mound of ribbons, from the shoulders to the floor: each goes around her over the one below. */
const GOWN = [[0, 0.1], [0.5, 0.12], [0.52, 0.2], [0.47, 0.42], [0.42, 0.62], [0.32, 0.84], [0.25, 1.0], [0.12, 1.1], [0, 1.12]];
function gown() {
  const lap = (p) => {
    // Her knees are ahead, so everything under the chest comes to the front.
    const low = THREE.MathUtils.clamp((0.86 - p.y) / 0.3, 0, 1);
    p.z = p.z * (1 + 0.14 * low) + 0.13 * low;
    p.x *= 1 - 0.1 * low;
  };
  // From the hem up: height, distance from the middle and colour.
  const rows = [[0.17, 0.515, 0], [0.31, 0.49, 1], [0.45, 0.455, 2], [0.59, 0.415, 4], [0.72, 0.36, 3]];
  return warp([
    piece(turned(GOWN, { around: 50 }), 0xa93a5c),
    rows.map(([y, r, tone], i) => {
      // Each is broad and waves a little around her, with an edge that takes the light.
      const line = Array.from({ length: 90 }, (_, k) => {
        const angle = (k / 90) * TAU;
        const out = r + 0.02 * Math.cos(angle * 9 + i * 2);
        return [Math.sin(angle) * out, y + 0.014 * Math.sin(angle * 9 + i * 2), Math.cos(angle) * out];
      });
      return piece(strip([...line, line[0]], 0.175, 0.045, { flat: [0, 1, 0], along: 180, across: 12 }), (_, u, v) => {
        const colour = new THREE.Color(RIBBONS[tone]);
        const up = Math.cos(v * TAU);
        return up < -0.78 ? colour.lerp(new THREE.Color(0xfff2d8), 0.55) : up > 0.6 ? colour.multiplyScalar(0.8) : colour;
      });
    }),
  ], lap);
}

/** Ends of ribbon that hang over her knees to the floor. */
const tails = () => [[-0.27, 3, 0.52], [-0.05, 1, 0.62], [0.17, 2, 0.56], [0.37, 0, 0.6]].map(([x, tone, long]) => piece(strip([
  [x * 0.75, 0.72, 0.45], [x * 0.95, 0.63, 0.61], [x * 1.05, 0.63 - long * 0.5, 0.71], [x * 1.12, 0.65 - long, 0.7], [x * 1.2, 0.6 - long, 0.78],
], 0.135, 0.03, { along: 30 }), (_, u, v) => (Math.abs(Math.cos(v * TAU)) > 0.86 ? new THREE.Color(RIBBONS[tone]).lerp(new THREE.Color(0xffffff), 0.35) : RIBBONS[tone])));

/** The shawl: broad ribbons that cross on her chest, with a button for a brooch. */
const shawl = () => [
  [1, -1].map((side) => [
    piece(strip([[side * 0.1, 1.1, -0.2], [side * 0.27, 1.08, -0.03], [side * 0.25, 1.0, 0.18], [side * 0.05, 0.86, 0.31], [side * -0.14, 0.75, 0.36]], (t) => 0.2 - 0.04 * t, 0.055, { flat: [side * 0.55, 0.75, 0.35], along: 36 }), side > 0 ? 0x8a5bb0 : 0x7a4d9e),
    piece(strip([[side * 0.13, 1.0, -0.24], [side * 0.345, 0.98, -0.03], [side * 0.325, 0.88, 0.2], [side * 0.14, 0.74, 0.35]], 0.12, 0.05, { flat: [side * 0.45, 0.85, 0.25], along: 32 }), 0xe8d3ee),
  ]),
  piece(turned([[0, 0], [0.058, 0], [0.062, 0.02], [0.05, 0.03], [0, 0.022]], { around: 24 }).rotateX(Math.PI / 2), 0xf0a93b, { at: [0, 0.875, 0.355], turn: [-0.35, 0, 0], shine: 0.7 }),
];

const wave = (points, size, tone) => piece(cord(points, (t) => size * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.7))), { along: 26, across: 9 }), HAIR[tone % 3], { shine: 0.25 });
/** Hair as white as it gets here, combed to a knot with the bow of when she was a girl. */
const hair = () => [
  piece(ball(34), (p) => HAIR[Math.abs(Math.floor(Math.atan2(p.x, p.y + 0.3) * 12)) % 3], { at: [0, 0.055, -0.05], scale: [0.335, 0.315, 0.31], shine: 0.25 }),
  [1, -1].flatMap((side) => [0, 1, 2, 3].map((i) => wave([[side * 0.015, 0.31 - i * 0.012, 0.13 + i * 0.015], [side * 0.15, 0.25 - i * 0.025, 0.225], [side * 0.27, 0.13 - i * 0.035, 0.19 - i * 0.015], [side * 0.325, -0.03 - i * 0.035, 0.09 - i * 0.035]], 0.058, i + (side > 0 ? 1 : 0)))),
  piece(ball(26), (p) => HAIR[Math.abs(Math.floor(Math.atan2(p.x, p.z) * 5 + p.y * 5)) % 3], { at: [0, 0.32, -0.21], scale: [0.21, 0.17, 0.19], shine: 0.25 }),
];

export function fita() {
  const top = head({
    size: [0.315, 0.305, 0.3], skin: SKIN, blush: 0xe88a7a, nose: [0.05, 0.044, 0.056], noseColour: 0xeda88a, ears: 0.08,
    eye: { aside: 0.42, up: 0.0, big: 1.08 }, brow: { aside: 0.42, up: 0.34, long: 0.12, thick: 0.022, colour: 0xb9aad3 },
    mouth: { up: -0.42, big: 0.95 }, cheek: { aside: 0.8, up: -0.26, big: 1.25 },
  });
  // Lines that laughing left by her eyes and mouth.
  const fold = (points, size = 0.006) => piece(cord(points.map(([a, u]) => top.on(a, u, 0.001).at), size, { along: 14, across: 6 }), 0xcf8a68);
  const lines = clear(fuse([1, -1].map((side) => [
    fold([[side * 0.68, 0.06], [side * 0.78, 0.1]]), fold([[side * 0.69, 0.0], [side * 0.8, 0.0]]), fold([[side * 0.68, -0.06], [side * 0.78, -0.1]]),
    fold([[side * 0.2, -0.22], [side * 0.33, -0.34], [side * 0.36, -0.5]], 0.0075),
  ])), 0.8);
  const ribbon = new THREE.Group();
  ribbon.add(fuse(bow(0.34, ROSE, ROSE_DARK)));
  ribbon.position.set(0, 0.42, -0.06);
  ribbon.rotation.set(-0.62, 0, 0.06);
  top.group.add(fuse(hair()), lines, ribbon);

  const sleeve = () => limb((u) => (u > 0.9 ? 0.105 : 0.098), (u) => (u > 0.9 ? CREAM : Math.sin(u * 30) > 0.75 ? 0x9a3553 : 0xc4405f), { along: 30 });
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group();
    hand.add(fuse(mitten(SKIN, side, 0.94)));
    return { side, sleeve: sleeve(), hand };
  });
  const root = new THREE.Group();
  const seat = chair();
  root.add(seat);
  const lady = person({
    body: fuse([gown(), tails(), shawl()]), neck: [0, 1.3, 0.1], head: top, hip: SEAT, shoulders: [[0.24, 0.99, 0.02], [-0.24, 0.99, 0.02]], arms, reach: [0.25, 0.25],
  });
  root.add(lady.root);
  // The ribbon she is always hemming, from hand to hand.
  const work = soft((points) => piece(strip(points, 0.1, 0.02, { flat: [0, 0.6, 1], along: 50, across: 10 }), (_, u) => (Math.sin(u * 44) > 0.3 ? 0xf0a93b : 0xf7cf7a)));
  root.add(work.mesh);

  /** Over the poses of everybody: her chair and her are always turned the same, and sway takes the ribbon. */
  const show = ({ sway = 0, facing = 0, ...p }) => {
    lady.pose({ ...p, nod: -0.24 + (p.nod ?? 0), turn: -TURN * 0.82 + (p.turn ?? 0) + facing });
    root.rotation.y = TURN;
    root.updateMatrixWorld(true);
    const [a, b] = [1, 0].map((i) => arms[i].hand.localToWorld(vec(0, 0.05, 0.03)));
    for (const point of [a, b]) root.worldToLocal(point);
    const low = a.clone().lerp(b, 0.5).add(vec(0, -0.1, 0.06));
    work.bend([
      [a.x - 0.16 + sway, a.y - 0.34, a.z + 0.2], [a.x - 0.06, a.y - 0.08, a.z + 0.1], a.toArray(), low.toArray(), b.toArray(), [b.x + 0.07, b.y - 0.08, b.z + 0.1], [b.x + 0.15 - sway, b.y - 0.38, b.z + 0.18],
    ]);
  };
  return { root, show, bust: BUST, moods: MOODS(), ...strips(root, ACTS(), show) };
}

// ---------------------------------------------------------------- what she does

const NAP = {
  handR: [-0.15, 0.82, 0.47], elbowR: [-1, -0.5, -0.1], palmR: [0, 1, 0.4], handL: [0.15, 0.8, 0.47], elbowL: [1, -0.5, -0.1], palmL: [0, 1, 0.4],
  face: { eyes: 'closed', says: 'small' }, tip: 0.1, nod: 0.06,
};

/** For the portrait: what is in its middle, how much of her it shows, and from how high. */
const BUST = { view: { at: [0.05, 1.27, 0.05], units: 1.3 }, tilt: (14 * Math.PI) / 180 };
const near = { ...NAP, facing: 0.18, nod: 0.22, tip: 0.04 };
const MOODS = () => ({
  fala: { ...near, face: { says: 'smile', brow: [0.04, 0.12] } },
  alegre: { ...near, nod: 0.18, tip: 0.1, face: { eyes: 'joy', says: 'laugh', brow: [0.07, 0.12] } },
});

const ACTS = () => {
  const awake = { ...NAP, face: { says: 'smile', brow: [0.03, 0.1] }, tip: 0.04, nod: -0.04 };
  const talk = { ...awake, handL: [0.36, 0.98, 0.4], elbowL: [1, -0.6, -0.1], palmL: [0.2, 0.9, 0.6] };
  const words = [
    { ...talk, face: { says: 'a', brow: [0.06, 0.12] } },
    { ...talk, handL: [0.38, 0.93, 0.41], face: { eyes: 'joy', says: 'e', brow: [0.03, 0.1] }, nod: 0.02, tip: 0.09 },
    { ...talk, handL: [0.35, 1.03, 0.38], face: { says: 'o', brow: [0.09, 0.15] }, nod: -0.08, tip: 0.0 },
  ];
  // Her head falls little by little, one eye opens, sees who is there, and closes again. She smiles.
  const deep = { ...NAP, nod: 0.24, tip: 0.16, face: { eyes: 'closed', says: 'o' } };
  const peek = { ...NAP, nod: 0.0, tip: 0.02, face: { eyes: ['closed', 'open'], says: 'small', brow: [0.08, 0.1] } };
  const sly = { ...peek, face: { eyes: ['closed', 'open'], says: 'smile', brow: [0.08, 0.1] }, tip: -0.05 };
  const happy = { ...NAP, face: { eyes: 'joy', says: 'smile', brow: [0.05, 0.1] }, nod: -0.02 };
  return {
    parado: [NAP, NAP],
    fala: words,
    // Whoever comes close finds her awake.
    ...Object.fromEntries([1, -1].flatMap((side) => [
      [`parado${side > 0 ? 1 : 7}`, [awake, { ...awake, face: { ...awake.face, eyes: 'closed' } }].map((pose) => ({ ...pose, facing: side * 0.55 }))],
      [`fala${side > 0 ? 1 : 7}`, words.slice(0, 2).map((pose) => ({ ...pose, facing: side * 0.55 }))],
    ])),
    gesto: [between(NAP, deep, 0.5), deep, deep, between(deep, peek, 0.6), peek, peek, sly, sly, happy, between(happy, NAP, 0.6)],
  };
};
