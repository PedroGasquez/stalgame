// Mestre Dedal, the blacksmith of Vila Retalho: a barrel of a man with a brass thimble for a helm,
// a beard of wool and a hammer that he throws in the air when nobody needs him. His anvil is an old
// flat iron upside down over a wooden spool.
import * as THREE from 'three';
import { around, aim, between, boot, clear, CREAM, head, INK, limb, mitten, person, seam, strips, vec } from './folk.mjs';
import { ball, board, cord, fuse, piece, place, ring, TAU, turned, warp } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const SKIN = 0xdd9468;
const SHIRT = 0x23707d;
const LEATHER = 0x6d3c26;
const GLOVE = 0x9a5f35;
const BRASS = 0xe2a23a;
const BRASS_DARK = 0xa86a1e;
const WOOL = [0xc9632a, 0xdb7b38, 0xae4d1f];
const STEEL = 0x93a6b3;
const WOOD = 0xb67a42;

/** Where the hammer lands, from his feet. The same in src/view/residents.ts. */
export const ANVIL = [-0.95, 0.78, 0.45];

const PROFILE = [[0, 0.27], [0.36, 0.28], [0.53, 0.42], [0.6, 0.68], [0.56, 0.93], [0.42, 1.13], [0.2, 1.22], [0, 1.24]];
const trunk = around(PROFILE, { deep: 0.88 });

function body() {
  const width = (y) => (y > 0.84 ? lerp(0.62, 0.42, (y - 0.84) / 0.24) : lerp(1.06, 0.98, (y - 0.3) / 0.5));
  const apron = board([1, 0.8, 0.045], LEATHER, { at: [0, 0.68, 0.028] }, {
    round: 0.022, fine: 0.06, veins: 0.05, worn: 0.5, pale: 0xa3683f,
  });
  const edge = [[-0.47, 0.34], [-0.48, 0.55], [-0.47, 0.8], [-0.3, 0.87], [-0.19, 1.03], [0, 1.045], [0.19, 1.03], [0.3, 0.87], [0.47, 0.8], [0.48, 0.55], [0.47, 0.34]];
  return fuse([
    piece(turned(PROFILE, { around: 52 }), (p) => (Math.sin(Math.atan2(p.x, p.z) * 15 + p.y * 3) > 0.72 ? 0x1c5f6b : SHIRT), { scale: [1, 1, 0.88] }),
    trunk.wrap(warp([apron], (p) => { p.x *= width(p.y); })),
    trunk.wrap(seam(edge.map(([x, y]) => [x, y, 0.055]), 34, { size: 0.0095 })),
    // A pocket with what he always looks for, and the straps.
    trunk.wrap(board([0.36, 0.22, 0.04], 0x7f4a2d, { at: [0.12, 0.6, 0.07] }, { round: 0.018, fine: 0.05, veins: 0.03, pale: 0xb57a4c })),
    trunk.wrap(seam([[-0.04, 0.68, 0.095], [-0.04, 0.51, 0.095], [0.28, 0.51, 0.095], [0.28, 0.68, 0.095]], 13, { size: 0.008 })),
    trunk.wrap(piece(new THREE.CapsuleGeometry(0.02, 0.2, 4, 8), 0xffd45e, { at: [0.2, 0.74, 0.075], turn: [0, 0, 0.12] })),
    trunk.wrap(piece(new THREE.CapsuleGeometry(0.014, 0.2, 4, 8), 0xd3dde3, { at: [0.08, 0.75, 0.075], turn: [0, 0, -0.1], shine: 0.7 })),
    [1, -1].map((side) => piece(cord([trunk.at(side * 0.2, 1.0, 0.03), trunk.at(side * 0.24, 1.1, 0.03), [side * 0.25, 1.2, 0.0], [side * 0.22, 1.12, -0.26]], 0.034, { along: 20 }), LEATHER)),
    piece(cord(Array.from({ length: 24 }, (_, i) => trunk.at(((i / 24) * TAU - Math.PI) * trunk.radius(0.8), 0.8, 0.012)), 0.026, { along: 60, closed: true }), 0x532c1b),
  ]);
}

/** A lock of wool: two strands twisted around each other, as they are seen from outside. */
const lock = (points, size, tone) =>
  piece(cord(points, (t) => size * (0.42 + 0.58 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.72))), { along: 22, across: 9 }),
    (_, u, v) => (Math.sin(u * 26 + v * TAU) > 0.5 ? WOOL[2] : WOOL[tone % 2]));

function beard(on) {
  const pieces = [];
  // From the outside in: the longest ones lie under the others.
  [[13, 1.42, -0.5, 1, 0.074], [11, 1.2, -0.62, 0.78, 0.07], [8, 0.86, -0.74, 0.55, 0.064]].forEach(([many, wide, up, long, size], layer) => {
    for (let i = 0; i < many; i++) {
      const s = (i / (many - 1)) * 2 - 1;
      const aside = s * wide;
      const from = on(aside, up + 0.34 * Math.abs(s) ** 2, -0.02).at;
      const down = long * (0.36 + 0.13 * Math.cos(s * 1.5)) * (1 - 0.1 * (i % 2));
      const [x, z] = [Math.sin(aside * 0.8), Math.cos(aside * 0.8)];
      pieces.push(lock([
        from,
        [from[0] + x * 0.06, from[1] - down * 0.36, from[2] + z * 0.085],
        [x * (0.33 - 0.03 * layer), from[1] - down * 0.76, 0.1 + z * 0.24],
        [x * 0.24, from[1] - down, 0.1 + z * 0.2],
      ], size, i + layer));
    }
  });
  return pieces;
}

/** Half of the moustache, to his left. */
const whisker = (side) => fuse([
  [[0.052, 0], [0.04, 0.03], [0.04, -0.028]].map(([size, up], i) => piece(cord([
    [side * 0.01, up * 0.4, 0.01], [side * 0.09, up - 0.012, 0.03], [side * 0.19, up * 0.9 - 0.02, 0.005], [side * 0.275, 0.028 + up * 0.5, -0.05], [side * 0.3, 0.085, -0.07],
  ], (t) => size * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.7))), { along: 24, across: 9 }), (_, u, v) => (Math.sin(u * 24 + v * TAU) > 0.55 ? 0xc96a2e : [0xf09a4e, 0xe98d42, 0xe98d42][i]))),
]);

/** The thimble, around the middle of its edge. */
function thimble() {
  const wall = [[0.43, 0], [0.424, 0.1], [0.408, 0.2], [0.386, 0.3], [0.35, 0.39], [0.26, 0.455], [0.12, 0.482], [0, 0.486]];
  const line = new THREE.SplineCurve(wall.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(90);
  const radius = (y) => line.reduce((best, p) => (Math.abs(p.y - y) < Math.abs(best.y - y) ? p : best)).x;
  const dimples = [0.175, 0.235, 0.295, 0.35, 0.4].flatMap((y, row) => {
    const many = 24 - row * 3;
    return Array.from({ length: many }, (_, i) => {
      const angle = ((i + (row % 2) / 2) / many) * TAU;
      const r = radius(y) - 0.002;
      return piece(ball(8), BRASS_DARK, { at: [Math.sin(angle) * r, y, Math.cos(angle) * r], turn: [-0.2 - row * 0.2, angle, 0], scale: [0.024, 0.022, 0.007] });
    });
  });
  const top = [0, 6].flatMap((many, row) => Array.from({ length: many || 1 }, (_, i) => {
    const [angle, r] = [(i / (many || 1)) * TAU, row * 0.14];
    return piece(ball(8), BRASS_DARK, { at: [Math.sin(angle) * r, 0.481 - row * 0.006, Math.cos(angle) * r], turn: [-1.45, angle, 0], scale: [0.026, 0.026, 0.007] });
  }));
  const dent = (p) => {
    // Where the hammer once came down on the wrong side.
    const far = Math.hypot(p.x - 0.3, (p.y - 0.33) * 1.2, p.z - 0.24);
    p.multiplyScalar(1 - 0.12 * Math.max(0, 1 - far / 0.2) ** 1.5);
  };
  return warp([
    piece(turned([[0.39, 0.005], ...wall], { around: 60, steps: 8 }), (p) => (p.y > 0.055 && p.y < 0.125 ? 0xc98528 : BRASS), { shine: 0.75 }),
    [[0.432, 0.012, 0.034], [0.424, 0.13, 0.013]].map(([r, y, size]) => piece(ring(r, size, 60, 10).rotateX(Math.PI / 2), 0xf6c05a, { at: [0, y, 0], shine: 0.8 })),
    // The band that every thimble has over its edge: here, a running stitch.
    Array.from({ length: 22 }, (_, i) => {
      const angle = (i / 22) * TAU;
      return piece(ball(8), 0xfff0c4, { at: [Math.sin(angle) * 0.427, 0.083, Math.cos(angle) * 0.427], turn: [0, angle, 0], scale: [0.036, 0.014, 0.01], shine: 0.5 });
    }),
    dimples, top,
  ], dent);
}

/** The hammer, held at 0 with its head up on +y. It hits with both ends, on x. */
const hammer = () => fuse([
  piece(cord([[0, -0.16, 0], [0, 0.2, 0], [0, 0.6, 0]], (t) => 0.034 + 0.008 * Math.sin(t * 9), { along: 20, across: 10 }), WOOD, { shine: 0.2 }),
  piece(ball(12), LEATHER, { at: [0, -0.17, 0], scale: [0.048, 0.04, 0.048] }),
  Array.from({ length: 5 }, (_, i) => piece(ring(0.037, 0.011, 16, 6).rotateX(Math.PI / 2), 0xb23a4c, { at: [0, -0.07 + i * 0.022, 0] })),
  board([0.42, 0.235, 0.235], STEEL, { at: [0, 0.56, 0] }, { round: 0.045, fine: 0.06, veins: 0.03, worn: 0.8, pale: 0xe3edf2 }),
  [1, -1].map((side) => piece(new THREE.CylinderGeometry(0.128, 0.128, 0.05, 20).rotateZ(Math.PI / 2), 0xc3d0d8, { at: [side * 0.205, 0.56, 0], shine: 0.6 })),
  piece(ring(0.05, 0.022, 18, 8).rotateX(Math.PI / 2), BRASS, { at: [0, 0.435, 0], shine: 0.7 }),
  piece(ball(10), BRASS, { at: [0, 0.685, 0], scale: [0.045, 0.03, 0.045], shine: 0.7 }),
]);

/** The flat iron and its spool, with the middle of what is hit over 0. */
function anvil() {
  const plate = new THREE.Shape();
  // Seen from above: a square heel to his left and the point far from him.
  plate.moveTo(0.27, -0.17);
  plate.quadraticCurveTo(0.3, 0, 0.27, 0.17);
  plate.quadraticCurveTo(-0.12, 0.2, -0.46, 0);
  plate.quadraticCurveTo(-0.12, -0.2, 0.27, -0.17);
  const slab = (high, grow, y, colour, finish) => piece(
    new THREE.ExtrudeGeometry(plate, { depth: high, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.018, bevelSegments: 3, curveSegments: 16 }).rotateX(-Math.PI / 2),
    colour, { at: [0, y, 0], scale: [grow, 1, grow], ...finish },
  );
  const [top] = [ANVIL[1]];
  return fuse([
    piece(turned([[0.31, 0], [0.33, 0.03], [0.31, 0.09], [0.2, 0.12], [0.19, 0.24], [0.2, 0.36], [0.3, 0.39], [0.32, 0.43], [0.3, 0.47], [0, 0.47]], { around: 40, steps: 4 }), (p) => (p.y > 0.1 && p.y < 0.38 ? 0x9b6433 : WOOD)),
    Array.from({ length: 9 }, (_, i) => piece(ring(0.225 + 0.014 * Math.sin(i * 2.1), 0.022, 34, 7).rotateX(Math.PI / 2), i % 3 ? 0xa23348 : 0xc04a5c, { at: [0, 0.135 + i * 0.026, 0] })),
    // The handle of the iron is now its foot.
    [-0.14, 0.12].map((x) => piece(new THREE.CylinderGeometry(0.035, 0.04, 0.14, 12), 0x4b3a3a, { at: [x, 0.52, 0] })),
    slab(0.05, 0.8, 0.56, 0x55646f, { shine: 0.3 }),
    slab(0.095, 1, 0.635, 0x7c8f9b, { shine: 0.45 }),
    slab(0.004, 0.86, top - 0.022, 0xb9c8d0, { shine: 0.7 }),
  ]);
}

export function dedal() {
  const root = new THREE.Group();
  const iron = anvil();
  iron.position.set(ANVIL[0], 0, ANVIL[2]);
  root.add(iron);

  const top = head({
    size: [0.335, 0.33, 0.32], skin: SKIN, blush: 0xe0664e, nose: [0.085, 0.074, 0.08], noseColour: 0xe58763, ears: 0.09,
    eye: { aside: 0.43, up: 0.08, big: 1.22 }, brow: { aside: 0.45, up: 0.42, long: 0.17, thick: 0.042, colour: WOOL[0] },
    mouth: { big: 1.3, where: { at: [0, -0.235, 0.435], turn: [-0.45, 0, 0] } }, cheek: { aside: 0.84, up: -0.18, big: 1.15 },
  });
  const hat = new THREE.Group();
  hat.add(fuse(thimble()));
  const hair = fuse([
    beard(top.on),
    [1, -1].flatMap((side) => [0, 1, 2].map((i) => lock([[side * 0.31, 0.12 - i * 0.05, 0.1 - i * 0.12], [side * 0.36, 0.0 - i * 0.05, 0.1 - i * 0.12], [side * 0.345, -0.14 - i * 0.03, 0.12 - i * 0.13]], 0.055, i))),
    Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI + (i / 8 - 0.5) * 2.3;
      return lock([[Math.sin(angle) * 0.3, 0.08, Math.cos(angle) * 0.29], [Math.sin(angle) * 0.35, -0.08, Math.cos(angle) * 0.35], [Math.sin(angle) * 0.33, -0.24 - 0.03 * (i % 2), Math.cos(angle) * 0.34]], 0.07, i);
    }),
  ]);
  const whiskers = [1, -1].map((side) => {
    const mesh = clear(whisker(side), 0.6);
    const { at, turn } = top.on(0, -0.27, 0.05);
    mesh.position.set(...at);
    mesh.rotation.order = 'YXZ';
    top.group.add(mesh);
    return { mesh, side, turn };
  });
  top.group.add(hat, hair);

  const sleeve = () => limb((u) => (u < 0.5 ? lerp(0.15, 0.135, u * 2) : u < 0.56 ? 0.145 : 0.098), (u) => (u < 0.5 ? SHIRT : u < 0.56 ? 0x1a5763 : SKIN));
  const arms = [1, -1].map((side) => {
    const hand = new THREE.Group();
    hand.add(fuse([
      mitten(GLOVE, side, 1.5),
      piece(turned([[0.085, -0.13], [0.135, -0.15], [0.12, -0.05], [0.09, 0.02]], { around: 22 }), GLOVE),
      piece(ring(0.132, 0.014, 24, 6).rotateX(Math.PI / 2), 0xc78a55, { at: [0, -0.145, 0] }),
    ]));
    return { side, sleeve: sleeve(), hand };
  });
  const legs = [1, -1].map((side) => {
    const shoe = new THREE.Group();
    shoe.add(fuse(boot(0x5a3424, 0x35201a, { long: 0.23, wide: 0.155, high: 0.145, cuff: 0x7b4a30 })));
    return { side, at: [side * 0.24, 0.42, 0], foot: [side * 0.27, 0.13, 0.02], trouser: limb((u) => lerp(0.2, 0.15, u), 0x4a4152), shoe };
  });
  const man = person({
    body: body(), neck: [0, 1.43, 0.06], head: top, hip: 0.5, shoulders: [[0.45, 1.04, 0.02], [-0.45, 1.04, 0.02]], arms, legs, reach: [0.34, 0.34], stride: [0.2, 0.2],
  });
  root.add(man.root);
  const tool = hammer();
  root.add(tool);

  /** Over the poses of everybody: where the hammer is held and where its head and its flat go, the moustache and the thimble. Or only the anvil. */
  const show = ({ grip, up = [0, 1, 0], flat = [0, 0, 1], whisk = 0, thimble: [drop, tip] = [0, 0], empty = false, ...p }) => {
    iron.visible = empty;
    man.root.visible = tool.visible = !empty;
    if (empty) return;
    man.pose({ nod: -0.2, ...p });
    root.updateMatrixWorld(true);
    // In the hand, unless it says where. A hammer in the hand turns with him.
    const held = !grip;
    const spin = new THREE.Quaternion().setFromAxisAngle(vec(0, 1, 0), held ? (p.yaw ?? 0) : 0);
    if (held) man.arms[1].hand.localToWorld(tool.position.set(0, 0.05, 0));
    else tool.position.set(...grip);
    aim(tool, vec(...up).applyQuaternion(spin), vec(...flat).applyQuaternion(spin));
    hat.position.set(0, 0.2 - drop, -0.035);
    hat.rotation.set(-0.27 + tip, 0, 0.05);
    for (const { mesh, side, turn } of whiskers) mesh.rotation.set(turn[0], turn[1], side * whisk);
  };

  return { root, show, bust: BUST, moods: MOODS(), ...strips(root, ACTS(), show) };
}

/** For the portrait: what is in its middle, how much of him it shows, and from how high. */
const BUST = { view: { at: [0.02, 1.4, 0.1], units: 1.62 }, tilt: (14 * Math.PI) / 180 };

// ---------------------------------------------------------------- what he does

const REST = {
  handR: [-0.56, 0.98, 0.34], elbowR: [-0.8, -0.8, -0.3], up: [-0.16, 0.72, -0.62], flat: [0.2, 0.6, 0.7],
  handL: [0.6, 0.66, 0.2], elbowL: [1, 0.1, -0.5], palmL: [0.5, 0.2, -1], whisk: 0.05, face: { says: 'smile' },
};
const turned45 = (pose, side) => ({ ...pose, yaw: side * 0.72, turn: (pose.turn ?? 0) + side * 0.16 });
const speaking = (pose, says, extra = {}) => ({ ...pose, ...extra, face: { ...pose.face, says, ...extra.face } });

const near = { ...REST, yaw: 0.2, turn: 0.06, nod: 0.02, handR: [-0.6, 0.9, 0.26], up: [0.12, 0.95, -0.2], flat: [0.2, 0.1, 1] };
const MOODS = () => ({
  fala: { ...near, face: { says: 'grin', brow: [0.04, 0.02] }, whisk: 0.12 },
  alegre: { ...near, nod: -0.08, tip: 0.05, face: { eyes: 'joy', says: 'laugh', brow: [0.09, 0.05] }, whisk: 0.4 },
  triste: { ...near, nod: 0.12, tip: -0.07, handR: [-0.62, 0.8, 0.2], face: { says: 'sad', brow: [0.05, 0.6] }, whisk: -0.55, thimble: [0.03, 0.05] },
});

const [AX, AY, AZ] = ANVIL;
/** The hammer comes to the anvil flat, with its head on the point. */
const HIT = {
  handR: [AX + 0.56, AY + 0.17, AZ + 0.02], up: [-1, -0.03, 0], flat: [0, 0, 1], hips: [-0.06, -0.09, 0.05], lean: 0.24, roll: 0.24, twist: -0.3,
  handL: [0.7, 0.88, -0.1], elbowL: [1, 0.2, -0.6], turn: -0.12, tip: -0.12, face: { eyes: 'closed', says: 'e', brow: [-0.06, -0.35] }, whisk: 0.2,
};
const HIGH = {
  handR: [-0.62, 1.5, 0.1], elbowR: [-1, -0.2, -0.4], up: [0.25, 1, -0.2], flat: [0, 0, 1], hips: [0.05, 0.02, 0], lean: -0.08, roll: -0.1, twist: 0.2,
  handL: [0.62, 0.78, 0.3], elbowL: [1, -0.4, -0.4], turn: -0.4, face: { eyes: 'open', says: 'small', brow: [-0.03, -0.3] }, whisk: 0,
};
const TOP = {
  ...HIGH, handR: [-0.38, 1.72, -0.06], up: [0.86, 0.5, -0.25], hips: [0.09, 0.05, -0.03], lean: -0.17, roll: -0.2, twist: 0.32, right: [0, 0.02, 0, 0.1], face: { eyes: 'wide', says: 'o', brow: [0.06, -0.2] },
};

const ACTS = () => {
  const talk = {
    ...REST, handL: [0.66, 0.96, 0.36], elbowL: [1, -0.5, -0.2], palmL: [0.2, 0.9, 0.5], nod: -0.24,
  };
  const words = [
    speaking(talk, 'a', { face: { brow: [0.05, 0.05] }, whisk: 0.12 }),
    speaking(talk, 'small', { handL: [0.68, 0.9, 0.38], whisk: 0.02, nod: -0.18 }),
    speaking(talk, 'o', { handL: [0.64, 1.0, 0.36], face: { brow: [0.08, 0.1] }, whisk: 0.08, nod: -0.26 }),
  ];
  const low = { ...HIT, handR: [AX + 0.54, AY + 0.42, AZ], up: [-0.95, 0.2, 0], hips: [0, -0.03, 0.02], lean: 0.12, roll: 0.1, twist: -0.12, handL: [0.66, 0.74, 0.16], turn: -0.35, face: { eyes: 'open', says: 'small', brow: [-0.05, -0.35] }, whisk: 0 };
  const stare = {
    handR: [-0.18, 0.86, 0.56], handL: [0.16, 0.76, 0.58], up: [0.12, -1, 0.05], flat: [0, 0, 1], elbowR: [-1, -0.5, 0], elbowL: [1, -0.5, 0], hips: [-0.12, -0.05, 0.04], lean: 0.1, roll: 0.2, twist: -0.3,
    nod: -0.16, turn: -0.3, face: { eyes: 'wide', says: 'small', brow: [0.12, 0.3] }, whisk: -0.1,
  };
  const grin = { face: { eyes: 'joy', says: 'laugh', brow: [0.1, 0.05] }, whisk: 0.42, nod: -0.34 };
  const fly = {
    ...grin, handR: [-0.72, 1.6, 0.05], elbowR: [-1, 0, -0.4], up: [-0.25, 1, -0.1], handL: [0.72, 1.62, 0.05], elbowL: [1, 0, -0.4], palmL: [0, 0, 1], hips: [0, 0.03, 0],
    left: [0.1, 0.02, -0.12, -0.5], right: [-0.1, 0.02, -0.12, -0.5],
  };
  const floor = { grip: [0.42, 0.11, 0.42], up: [0.9, 0.0, -0.3], flat: [0, 1, 0] };
  const hold = {
    ...floor, handR: [-0.4, 1.72, 0.12], elbowR: [-1, 0.1, 0.1], handL: [0.4, 1.72, 0.12], elbowL: [1, 0.1, 0.1], palmL: [0, 0, 1], palmR: [0, 0, 1],
    face: { eyes: 'wide', says: 'sad', brow: [0.1, 0.55] }, whisk: -0.55, lean: 0.06, hips: [0, -0.03, 0],
  };
  // The hammer goes up turning, he waits for it, catches it and is very pleased with himself.
  const ready = { ...REST, handR: [-0.7, 0.82, 0.4], elbowR: [-1, -0.4, -0.4], up: [0, 1, 0.05], hips: [-0.02, -0.04, 0], turn: -0.2 };
  const loose = { ...ready, handR: [-0.72, 1.24, 0.3], hips: [0, 0.03, 0], nod: -0.42, turn: -0.3, face: { eyes: 'open', says: 'o', brow: [0.1, 0.05] } };
  const toss = [0.25, 0.5, 0.75].map((t) => {
    const angle = -t * TAU;
    return { ...loose, grip: [-0.72 - Math.sin(angle) * 0.3, 1.52 + 0.42 * Math.sin(Math.PI * t) - Math.cos(angle) * 0.3, 0.2], up: [Math.sin(angle), Math.cos(angle), 0], handR: [-0.72, 1.16 - 0.1 * Math.sin(Math.PI * t), 0.34], nod: -0.42 - 0.1 * Math.sin(Math.PI * t) };
  });
  const caught = { ...ready, handR: [-0.68, 0.74, 0.42], hips: [-0.03, -0.09, 0], nod: -0.1, whisk: 0.25, face: { eyes: 'closed', says: 'smile', brow: [-0.05, 0] } };
  const proud = { ...REST, handR: [-0.66, 1.06, 0.4], up: [-0.1, 0.98, -0.1], whisk: 0.4, nod: -0.28, face: { eyes: ['open', 'closed'], says: 'laugh', brow: [0.06, 0.05] } };
  return {
    parado: [REST, { ...REST, face: { ...REST.face, eyes: 'closed' } }],
    fala: words,
    ...Object.fromEntries([1, -1].flatMap((side) => [
      [`parado${side > 0 ? 1 : 7}`, [REST, { ...REST, face: { ...REST.face, eyes: 'closed' } }].map((pose) => turned45(pose, side))],
      [`fala${side > 0 ? 1 : 7}`, words.slice(0, 2).map((pose) => turned45(pose, side))],
    ])),
    gesto: [between(REST, ready, 0.6), ready, loose, ...toss, caught, proud, proud, between(proud, REST, 0.6)],
    martela: [low, HIGH, TOP, { ...between(TOP, HIT, 0.62), up: [-0.6, 0.85, 0.1], face: { eyes: 'closed', says: 'e', brow: [-0.05, -0.35] } }, HIT, { ...between(HIT, low, 0.55), face: { eyes: 'closed', says: 'e', brow: [-0.05, -0.35] } }],
    espera: [stare, { ...stare, tip: 0.05, turn: -0.36, face: { ...stare.face, says: 'o' } }],
    sucesso: [
      { ...grin, handR: [-0.62, 0.66, 0.3], up: [-0.5, 0.8, 0.2], handL: [0.62, 0.66, 0.3], hips: [0, -0.16, 0], lean: 0.14, face: { eyes: 'joy', says: 'e', brow: [0, 0] } },
      { ...fly, handR: [-0.78, 1.42, 0.12], handL: [0.78, 1.42, 0.12] },
      fly,
      { ...grin, handR: [-0.7, 1.46, 0.1], elbowR: [-1, 0, -0.4], up: [0.3, 1, -0.1], handL: [0.62, 0.7, 0.24], elbowL: [1, 0.1, -0.4], palmL: [0.5, 0.2, -1], roll: 0.09, hips: [-0.03, 0, 0] },
      { ...grin, handR: [-0.74, 1.3, 0.16], elbowR: [-1, -0.2, -0.4], up: [-0.25, 1, -0.05], handL: [0.62, 0.7, 0.24], elbowL: [1, 0.1, -0.4], palmL: [0.5, 0.2, -1], roll: -0.05, hips: [0.03, -0.03, 0] },
    ],
    falha: [
      { grip: [-0.86, 1.16, 0.62], up: [0.75, 0.6, 0.2], handR: [-0.86, 1.2, 0.2], handL: [0.86, 1.2, 0.2], elbowR: [-1, -0.6, -0.4], elbowL: [1, -0.6, -0.4], palmL: [0, 0, 1], palmR: [0, 0, 1], lean: -0.16, hips: [0.04, 0.03, -0.05], face: { eyes: 'wide', says: 'o', brow: [0.16, 0.2] }, whisk: 0.25, thimble: [-0.06, -0.1] },
      hold,
      { ...hold, turn: 0.3, tip: 0.1, face: { eyes: 'closed', says: 'sad', brow: [0.06, 0.6] } },
      { ...hold, turn: -0.3, tip: -0.1, face: { eyes: 'closed', says: 'sad', brow: [0.06, 0.6] } },
      { ...floor, handR: [-0.58, 0.56, 0.32], handL: [0.58, 0.56, 0.32], elbowR: [-1, 0, -0.4], elbowL: [1, 0, -0.4], hips: [0, -0.1, 0], lean: 0.2, nod: 0.02, face: { eyes: 'closed', says: 'sad', brow: [0, 0.6] }, whisk: -0.7, thimble: [0.17, 0.12] },
    ],
    // On its own, because he breathes and jumps and it does not.
    bigorna: [{ empty: true }],
  };
};
