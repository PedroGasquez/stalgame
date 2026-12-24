// Dona Fiapo: the wooden doll of Tripo, taken apart at her joints and strung again. Her head, her
// forearms and her fingers grow, half of her face is a hole with an ember in it, and her jaw comes
// down like that of a talking doll. Nothing of her walks by itself: the strings lift a wrist, a
// knee or her head, and all the rest hangs, comes late and swings.
import * as THREE from 'three';
import { clamp, dye, Figure, grime, joint, lerp, retake, smoothstep, supple, swing, vec } from './figure.mjs';
import { ball, box, cord, fuse, piece, place, ring, strip, tack, TAU, turned, warp } from './kit.mjs';

/** Height in the game, before her head and her legs grow: she looks the Rei in the eye. */
const TALL = 5.6;

const PORCELAIN = [dye(0x7f8ea6), dye(0xf4f8fc)];
const WOOD = [dye(0x25110d), dye(0x9a5a34)];
const WINE = [dye(0x2c0714), dye(0x9c1f40)];
const HAIR = [dye(0x0e0812), dye(0x584a66)];
const LACE = [dye(0x55432f), dye(0xe3d6ba)];
const IRON = [dye(0x16121a), dye(0x7d7686)];
const GILT = [dye(0x3a2410), dye(0xc89a4a)];
const SOOT = dye(0x0d060b);
const EMBER = dye(0xb2540c);
const CRACK = dye(0x2a2230);
const COLD = 0xe6edf4;
const INK = 0x140b13;
const AMBER = 0xffa31a;
const THREAD = 0xeadfc0;

/** The middle of her body in the file, which is brought to 0. */
const MIDDLE = [0.026, 0, -0.06];

// ---------------------------------------------------------------- her joints, in the file

const SHOULDERS = [vec(-0.088, 0.729, -0.002), vec(0.089, 0.729, -0.002)];
const ELBOWS = [vec(-0.202, 0.683, -0.041), vec(0.2046, 0.677, 0.058)];
const WRISTS = [vec(-0.317, 0.6396, -0.046), vec(0.3145, 0.6447, 0.1318)];
const TIPS = [vec(-0.394, 0.601, -0.061), vec(0.366, 0.62, 0.193)];
const HIPS = [vec(-0.05, 0.47, 0), vec(0.052, 0.47, 0)];
const KNEES = [vec(-0.0675, 0.259, -0.0145), vec(0.0705, 0.259, -0.013)];
const ANKLES = [vec(-0.1035, 0.055, -0.038), vec(0.0905, 0.055, -0.037)];
const WAIST = 0.605;
const NECK = 0.752;
const CHIN = 0.7835;

const direction = (from, to) => to.clone().sub(from).normalize();
const along = (p, from, to) => p.clone().sub(from).dot(direction(from, to));

function partOf(x, y, z) {
  const side = x < 0 ? 0 : 1;
  const name = (part) => `${part}${side}`;
  const p = vec(x, y, z);
  if (y > CHIN && Math.abs(x) < 0.13) {
    if (y < 0.8 && Math.hypot(x, z) < 0.022) return 'neck';
    // The broken pipe that hangs out of her mouth, and the lips around it: her jaw is made again.
    if (y < 0.84 && z > 0.05 && Math.abs(x - MOUTH.x) < 0.031) return null;
    return 'head';
  }
  if (z > 0.055 && y > 0.75 && Math.abs(x) < 0.05) return null;
  if (y > NECK && Math.hypot(x, z) < 0.03) return 'neck';
  if (Math.abs(x) > 0.066 && y > 0.5 && Math.abs(x) > 0.066 + (0.68 - y) * 0.9) {
    if (along(p, WRISTS[side], TIPS[side]) > -0.006) return name('hand');
    return along(p, ELBOWS[side], WRISTS[side]) > 0.017 ? name('fore') : name('upper');
  }
  if (y > WAIST) return 'torso';
  if (y < 0.47) {
    const [from, to] = y > KNEES[side].y ? [HIPS[side], KNEES[side]] : [KNEES[side], ANKLES[side]];
    const t = (y - from.y) / (to.y - from.y);
    const away = Math.hypot(x - lerp(from.x, to.x, t), z - lerp(from.z, to.z, t));
    if (y < 0.05) return name('shoe');
    if (away < (y > 0.29 ? 0.026 : 0.06)) return y < KNEES[side].y - 0.022 ? name('shin') : name('thigh');
  }
  // A stick that hangs from the hem.
  if (x > 0.098 && x < 0.118 && y < 0.45 && z < 0.05 && z > -0.05) return null;
  return y > 0.29 ? 'skirt' : null;
}

// ---------------------------------------------------------------- her face

/** Where her mouth and her eyes are on the head of the file. */
const MOUTH = vec(0.004, 0.834, 0.062);
const SEEING = vec(-0.0235, 0.868, 0.0605);
const BURNING = vec(0.0335, 0.868, 0.055);
/** The hole in her face: the edge of the porcelain that is left. */
const HOLE = [[0.01, 0.94], [0.01, 0.914], [0.0255, 0.9], [0.008, 0.888], [0.0215, 0.874], [0.0035, 0.8635], [0.0195, 0.85], [0.011, 0.84], [0.029, 0.83], [0.047, 0.832], [0.09, 0.83], [0.09, 0.94]];
const CRACKS = [
  [[0.008, 0.888], [-0.004, 0.898], [-0.001, 0.916]], [[0.0035, 0.8635], [-0.006, 0.857], [-0.004, 0.848], [-0.011, 0.841]],
  [[0.029, 0.83], [0.028, 0.817], [0.036, 0.805]], [[-0.004, 0.898], [-0.017, 0.902]], [[-0.03, 0.846], [-0.041, 0.836], [-0.04, 0.822]],
];

function inside(x, y, points) {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [[ax, ay], [bx, by]] = [points[i], points[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}
/** How far a place is from a line through these points. */
function offLine(x, y, points) {
  let least = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
    least = Math.min(least, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
  }
  return least;
}

/** How far a place is from a crack of old porcelain: the glaze broke in pieces of about this size. */
function cracked({ x, y, z }, size) {
  const [a, b, c] = [x, y, z].map((value) => value / size);
  let [first, second] = [Infinity, Infinity];
  for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
    for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++) {
      for (let k = Math.floor(c) - 1; k <= Math.floor(c) + 1; k++) {
        const chance = (n) => Math.abs(Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + n * 53.3) * 43758.5453) % 1;
        const away = Math.hypot(i + chance(1) - a, j + chance(2) - b, k + chance(3) - c);
        if (away < first) [first, second] = [away, first];
        else if (away < second) second = away;
      }
    }
  }
  return (second - first) * size;
}

const ramp = (colour, [dark, pale], light) => colour.copy(dark).lerp(pale, clamp(light, 0, 1));

function paint(p, colour) {
  const { x, y, z } = p;
  const { h, s, l } = colour.getHSL({});
  const part = partOf(x, y, z);
  const dirt = grime(p, 0.045);
  const wine = s > 0.18 && (h > 0.76 || h < 0.02) && l < 0.55;
  if (part === 'head') {
    const face = z > 0.02 && y < 0.93 && y > CHIN;
    if (face && inside(x, y, HOLE)) {
      // The light of the ember on what is left inside.
      const near = Math.hypot(x - BURNING.x, y - BURNING.y);
      colour.copy(SOOT).lerp(EMBER, 0.85 * (1 - smoothstep(near, 0.014, 0.036)));
      return;
    }
    const pale = l > 0.42 && s < 0.5 && y < 0.91 && z > (y < 0.86 ? -0.012 : 0.02);
    if (!pale && !(face && Math.abs(x + 0.02) < 0.03 && y < 0.9 && y > 0.8)) {
      ramp(colour, HAIR, l * 1.9 - 0.08 * dirt);
      return;
    }
    ramp(colour, PORCELAIN, 0.35 + 0.75 * smoothstep(l, 0.25, 0.8) - 0.22 * smoothstep(dirt, 0.55, 0.95));
    if (!face) return;
    const lines = Math.min(...CRACKS.map((points) => offLine(x, y, points)));
    colour.lerp(CRACK, 1 - smoothstep(lines, 0.0012, 0.0028));
    colour.lerp(CRACK, 0.85 * (1 - smoothstep(offLine(x, y, HOLE), 0.0015, 0.0035)));
    // She has cried for years, always from the same eye.
    const tear = Math.abs(x + 0.0235 + 0.0025 * Math.sin(y * 260)) - 0.0035 * smoothstep(y, 0.8, 0.86);
    if (y < 0.868) colour.lerp(CRACK, 0.75 * (1 - smoothstep(tear, 0, 0.0016)));
    return;
  }
  if (part?.startsWith('fore') || part?.startsWith('hand') || part?.startsWith('shin')) {
    const grain = smoothstep(l, 0.1, 0.55);
    ramp(colour, PORCELAIN, 0.42 + 0.6 * grain - 0.3 * smoothstep(dirt, 0.6, 1));
    colour.lerp(CRACK, 0.75 * smoothstep(grime(p, 0.09), 0.3, 0.5) * (1 - smoothstep(cracked(p, 0.085), 0.0014, 0.0038)));
    return;
  }
  if (part?.startsWith('upper') || part?.startsWith('thigh') || part === 'neck') {
    ramp(colour, WOOD, 0.2 + l * 1.15 - 0.2 * dirt);
    return;
  }
  if (part?.startsWith('shoe')) {
    ramp(colour, IRON, l * 0.9);
    return;
  }
  if (part === 'torso') {
    const chest = y > 0.688 && !wine && l > 0.55 && s < 0.6;
    if (chest) ramp(colour, PORCELAIN, 0.3 + 0.8 * smoothstep(l, 0.4, 0.95) - 0.25 * smoothstep(dirt, 0.5, 0.95));
    else if (!wine && h > 0.05 && h < 0.2 && s > 0.2 && l > 0.16) ramp(colour, GILT, l * 1.9);
    else ramp(colour, WINE, l * 2.5 - 0.1 * dirt);
    return;
  }
  // Her skirt, the hoop around it and the lace under it.
  const hoop = Math.abs(y - 0.568) < 0.013 && Math.hypot(x, z) > 0.078;
  if (hoop) ramp(colour, WOOD, 0.25 + l * 1.3);
  else if (l > 0.33 && s < 0.5 && !wine) ramp(colour, LACE, smoothstep(l, 0.2, 0.85) - 0.3 * dirt);
  else if (y < 0.462) ramp(colour, LACE, l * 0.8);
  else ramp(colour, WINE, l * 2.7 - 0.12 * dirt);
}

// ---------------------------------------------------------------- what is made for her

/** The eye that still sees: round, of glass, staring from under a lid that leans to her nose. */
const glassEye = () => fuse(place([
  piece(ball(20), INK, { at: [0, 0, -0.001], scale: [0.0222, 0.0225, 0.012] }),
  piece(ball(20), 0xfdfcf4, { at: [0, 0, 0.0045], scale: [0.0172, 0.0172, 0.0105], shine: 0.8 }),
  piece(ball(12), INK, { at: [0.0015, -0.0005, 0.0135], scale: [0.0046, 0.0046, 0.003] }),
  place([
    piece(new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), 0x8d9cb3, { at: [0, 0.0095, -0.001], scale: [0.0172, 0.0095, 0.0112] }),
    piece(ring(0.0165, 0.0026, 24, 6), INK, { at: [0, 0.0095, -0.001], turn: [Math.PI / 2, 0, 0], scale: [1, 0.72, 1] }),
  ], { at: [0, 0, 0.0045], turn: [0, 0, -0.38] }),
  [0, 1, 2].map((i) => piece(cord([[0, 0, 0], [-0.008, 0.003, 0.001], [-0.015, 0.009, 0]], (t) => 0.002 * (1.1 - t), { along: 6, across: 5 }), INK, { at: [-0.015, 0.012 - i * 0.008, 0.004], turn: [0, 0, 0.3 * i - 0.3] })),
  // It looks up, to where the game is seen from.
], { at: SEEING.toArray(), turn: [-0.34, 0, 0] }));

/** The ember in the hole. */
const ember = () => fuse([
  piece(ball(20), AMBER, { scale: [0.0155, 0.0155, 0.011], glow: 1.1 }),
  piece(ball(16), 0xfff2b8, { at: [0, 0, 0.006], scale: [0.0095, 0.0095, 0.007], glow: 1.1 }),
  piece(ball(12), INK, { at: [0, 0, 0.0115], scale: [0.0021, 0.0085, 0.003] }),
]);

/** Her jaw, hinged at 0: a block of porcelain with the lower lip painted on it. */
const jaw = () => fuse(warp(piece(new THREE.BoxGeometry(1, 1, 1, 26, 26, 6), ({ x, y, z }) => {
  if (z < 0.45) return COLD;
  if (Math.hypot(x / 0.36, (y - 0.27 + 0.3 * x * x) / 0.12) < 1) return 0x8c1f38;
  return Math.abs(x - 0.3 - 0.06 * Math.sin(y * 16)) < 0.022 && y < 0.15 ? 0x3a3344 : COLD;
}, { scale: [0.045, 0.042, 0.036], at: [0, -0.0195, 0.006], shine: 0.35 }), (p) => {
  // Narrower at the chin, and round.
  const low = clamp(-p.y / 0.041, 0, 1);
  p.x *= 1.02 - 0.4 * low ** 2;
  p.z -= 0.014 * low ** 2 + 11 * p.x * p.x;
}));
const throat = () => fuse([piece(box(), 0x12060c, { at: [0, -0.5, 0] })]);
/** What is left of her teeth. */
const teeth = () => fuse([-0.0165, -0.0055, 0.0055, 0.0165].map((x, i) => piece(new THREE.ConeGeometry(1, 1, 4), 0xfaf6ea, {
  at: [MOUTH.x + x, MOUTH.y - 0.0065 - 0.001 * (i % 2), MOUTH.z + 0.019 - 14 * x * x], turn: [0, Math.PI / 4, Math.PI], scale: [0.0062, 0.0135 + 0.003 * (i % 2), 0.0045],
})));

/** The pin through her bun, with a bead of amber. */
const pin = () => fuse([
  piece(cord([[-0.085, 0.99, -0.025], [0, 0.968, -0.015], [0.082, 0.944, -0.025]], 0.0032, { along: 10, across: 7 }), 0xdfe7ea, { shine: 0.8 }),
  piece(ball(14), 0xe89a22, { at: [-0.087, 0.9905, -0.025], scale: 0.0125, shine: 0.7, glow: 0.12 }),
]);

/** A torn sleeve around the top of an arm that hangs from 0. */
const sleeve = (side) => {
  const folds = (p) => {
    const angle = Math.atan2(p.x, p.z);
    p.multiply(vec(1, 0, 1).multiplyScalar(1 + 0.11 * Math.sin(angle * 9 + side) + 0.05 * Math.sin(angle * 4)).add(vec(0, 1, 0)));
    if (p.y < -0.05) p.y -= 0.016 * Math.abs(Math.sin(angle * 5 + side * 2)) ** 0.6;
  };
  const puff = turned([[0.012, 0.03], [0.036, 0.034], [0.056, 0.012], [0.057, -0.018], [0.04, -0.047], [0.03, -0.056], [0.036, -0.066]].reverse(), { around: 48, steps: 4 });
  const tone = new THREE.Color();
  return fuse(warp(piece(puff, (p) => tone.set(0x6d1530).multiplyScalar(0.72 + 0.4 * Math.max(0, Math.sin(Math.atan2(p.x, p.z) * 9 + side)) - (p.y < -0.052 ? 0.3 : 0))), folds));
};

/** The dark ball of a wrist, the ring where its string is tied and what is left of a lace cuff. */
const cuff = (side) => fuse([
  piece(ball(16), 0x2c2430, { scale: 0.0205, shine: 0.4 }),
  piece(ring(0.0115, 0.0034, 18, 6), 0xd2a24c, { at: [0, 0.024, 0.006], shine: 0.7 }),
  warp(piece(new THREE.CylinderGeometry(0.0225, 0.043, 0.034, 36, 5, true), ({ y }) => (y > 0.012 ? 0x7a1a35 : y < -0.012 ? 0xb9a988 : 0xe6dabd), { at: [0, 0.018, 0], turn: [Math.PI, 0, 0] }), (p) => {
    const angle = Math.atan2(p.x, p.z);
    const out = smoothstep(p.y, 0.004, 0.035);
    p.y += out * 0.011 * Math.sin(angle * 5 + side * 2) + out * 0.006 * Math.sin(angle * 11);
    p.multiply(vec(1, 0, 1).multiplyScalar(1 + 0.1 * out * Math.sin(angle * 8)).add(vec(0, 1, 0)));
  }),
]);

// ---------------------------------------------------------------- the doll

/** Lengths of her limbs now, and how much her head and her skirt have grown. */
const UPPER = 0.145;
const FORE = 0.225;
const THIGH = 0.215;
const SHIN = 0.235;
const HEAD = 1.8;
const WIDE = 1.32;

/** What hangs around her hem: at what angle, how long, how wide and in which colour. */
const RAGS = Array.from({ length: 24 }, (_, i) => {
  const chance = (k) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
  return {
    angle: ((i + 0.8 * chance(1)) / 24) * TAU, long: 0.07 + 0.17 * chance(2) ** 1.6, wide: lerp(0.026, 0.07, chance(3)), late: chance(4), torn: chance(5) - 0.5,
    colour: [0x641430, 0xb5a582, 0x4a0f22, 0x55182c, 0x9c8c6c, 0x2b1721, 0x701835][Math.floor(chance(6) * 7)],
  };
});
/** Locks of hair that came loose, from the head of the file: where, how long and how thick. */
const LOCKS = [
  [[-0.058, 0.868, 0.03], 0.2, 0.0105], [[-0.064, 0.85, 0.004], 0.26, 0.0115], [[0.066, 0.868, 0.024], 0.25, 0.0115], [[0.07, 0.848, -0.004], 0.19, 0.0105],
  [[-0.045, 0.835, -0.06], 0.23, 0.0125], [[0.045, 0.835, -0.06], 0.27, 0.0125], [[0, 0.83, -0.085], 0.25, 0.0125],
];

/** Loops of string around what sits on the ground: each one goes around at its own height and slant. */
const KNOTS = [[0.27, 0.19, 0.17, 0.5, 0], [0.34, 0.16, 0.15, -0.55, 0.02], [0.2, 0.24, 0.21, -0.25, -0.02], [0.44, 0.13, 0.16, 0.8, 0.03], [0.55, 0.17, 0.2, -0.3, 0.02]].map(([y, wide, deep, slant, z], k) => (
  Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * TAU;
    const uneven = 1 + 0.12 * Math.sin(angle * 3 + k * 2);
    return [Math.cos(angle) * wide * uneven, y + Math.cos(angle) * wide * slant + 0.012 * Math.sin(angle * 4 + k), z + Math.sin(angle) * deep * uneven];
  })
));

const DOWN = vec(0, -1, 0);
const AHEAD = vec(0, 0, 1);
/** Lays a limb from a place along a direction, with its front to another. */
function lay(group, at, way, front = AHEAD) {
  const up = way.clone().normalize().negate();
  const ahead = front.clone().addScaledVector(up, -up.dot(front));
  if (ahead.lengthSq() < 1e-6) ahead.set(0, 1, 0).addScaledVector(up, -up.y);
  ahead.normalize();
  group.position.copy(at);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec().crossVectors(up, ahead), up, ahead));
  group.updateMatrix();
  group.updateWorldMatrix(false, false);
}
/** Where the joint between two limbs is, when they go from one place to another: on the side of hint. */
function between(from, to, first, second, hint) {
  const way = to.clone().sub(from);
  const far = Math.min(way.length(), (first + second) * 0.999);
  way.normalize();
  const t = (first ** 2 - second ** 2 + far ** 2) / (2 * far);
  const out = hint.clone().addScaledVector(way, -hint.dot(way)).normalize();
  return from.clone().addScaledVector(way, t).addScaledVector(out, Math.sqrt(Math.max(0, first ** 2 - t ** 2)));
}

export async function doll(url) {
  const figure = await Figure.load(url);
  figure.geometry.translate(-MIDDLE[0], 0, -MIDDLE[2]);
  figure.repaint(paint);
  const parts = Object.fromEntries(Object.entries(figure.cut(partOf)).map(([name, g]) => [name, figure.mesh(g)]));
  const root = new THREE.Group();
  root.scale.setScalar(TALL);

  /** A limb from one joint to the next, hung on 0 along -y with its front to +z, and made thicker and longer. */
  const limb = (name, from, to, thick, long) => {
    const up = to.clone().sub(from).normalize().negate();
    const front = AHEAD.clone().addScaledVector(up, -up.z).normalize();
    const matrix = new THREE.Matrix4().makeBasis(vec().crossVectors(up, front), up, front).transpose();
    const mesh = parts[name];
    mesh.geometry.translate(-from.x, -from.y, -from.z).applyMatrix4(matrix).scale(thick, long, thick);
    return mesh;
  };
  const from = (mesh, x, y, z) => {
    mesh.geometry.translate(-x, -y, -z);
    return mesh;
  };

  const hips = joint(root);
  const drape = supple(from(parts.skirt, 0, WAIST, 0));
  hips.add(parts.skirt);
  const torso = joint(hips, from(parts.torso, 0, WAIST, 0));
  const neck = joint(torso, from(parts.neck, 0, NECK - 0.01, 0));
  const head = joint(neck, from(parts.head, 0, CHIN, 0), ...[glassEye(), teeth(), pin()].map((mesh) => from(mesh, 0, CHIN, 0)));
  head.scale.setScalar(HEAD);
  const coal = joint(head, ember());
  coal.position.set(BURNING.x, BURNING.y - CHIN, BURNING.z);
  const mouth = joint(head, jaw());
  const gullet = joint(head, throat());
  const arms = [0, 1].map((side) => {
    const hand = limb(`hand${side}`, WRISTS[side], TIPS[side], 1.45, 1.6);
    // The back of both hands to the front, as they hang.
    if (side) hand.geometry.rotateY((-2 * Math.PI) / 3);
    return {
      upper: joint(root, limb(`upper${side}`, SHOULDERS[side], ELBOWS[side], 1.2, UPPER / SHOULDERS[side].distanceTo(ELBOWS[side])), sleeve(side)),
      fore: joint(root, limb(`fore${side}`, ELBOWS[side], WRISTS[side], 1.3, FORE / ELBOWS[side].distanceTo(WRISTS[side]))),
      hand: joint(root, hand, cuff(side)),
      claw: supple(hand),
    };
  });
  const legs = [0, 1].map((side) => ({
    thigh: joint(root, limb(`thigh${side}`, HIPS[side], KNEES[side], 1.15, THIGH / HIPS[side].distanceTo(KNEES[side]))),
    shin: joint(root, limb(`shin${side}`, KNEES[side], ANKLES[side], 1.2, SHIN / KNEES[side].distanceTo(ANKLES[side]))),
    shoe: joint(root, from(parts[`shoe${side}`], ANKLES[side].x, ANKLES[side].y, ANKLES[side].z)),
  }));
  for (const { shoe } of legs) shoe.children[0].geometry.scale(1.2, 1.1, 1.55);

  /** What hangs by itself, laid again in every pose: rags, locks and loose threads. */
  const loose = (from, long, [x, z, rise = 0], n = 5) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const down = long * t * (1 - 0.18 * Math.min(1, Math.hypot(x, z) / long) * t);
    // Blown up by a fall, and never through the ground.
    return [from.x + x * t ** 1.6, Math.max(0.012, from.y - lerp(down, long * (0.3 * Math.sin(Math.PI * t) - 0.8 * t), rise)), from.z + z * t ** 1.6];
  });
  /** Torn on both sides, and at its end from one corner to the other. */
  const rag = ({ long, wide, colour, angle, torn }, from, sway) => {
    const flat = vec(Math.cos(angle), 0, -Math.sin(angle));
    const cloth = strip(loose(from, long, sway), (t) => wide * (1 + 0.14 * Math.sin(t * 19 + angle * 5) + 0.1 * Math.sin(t * 43 + angle)) * (1 - 0.35 * t), 0.004, { flat: flat.toArray(), along: 16, across: 10 });
    const position = cloth.getAttribute('position');
    const p = vec();
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / 11) / 16;
      p.fromBufferAttribute(position, i);
      const side = p.clone().sub(from).dot(flat) / wide;
      position.setY(i, p.y + long * smoothstep(t, 0.4, 1) * (torn * side * 0.9 + 0.09 * Math.sin(side * 21 + angle * 3)));
    }
    // Darker where it comes out of the hem, and stained.
    const tone = new THREE.Color();
    return piece(cloth, (q, u) => tone.set(colour).multiplyScalar((0.6 + 0.4 * smoothstep(u, 0, 0.35)) * (0.82 + 0.3 * grime(q, 0.02))));
  };
  const lock = ([, long, thick], from, sway) => piece(cord(loose(from, long, sway), (t) => thick * (0.55 + 0.9 * t * (1 - t) * 2) * (1 - 0.8 * t ** 3), { along: 14, across: 7 }), (p, u) => (u < 0.4 ? 0x1b121f : 0x2b2032), { shine: 0.25 });
  const fray = (from, long, sway) => piece(cord(loose(from, long, sway, 6), 0.0026, { along: 14, across: 5 }), THREAD);
  const still = vec();
  const trail = tack([RAGS.map((one) => rag(one, still, [0, 0])), LOCKS.map((one) => lock(one, still, [0, 0])), Array.from({ length: 5 }, () => fray(still, 0.1, [0, 0]))]);
  root.add(trail);

  /** The strings around her when they are tangled, over her arms and across her face. */
  const tangle = tack(KNOTS.map((points) => piece(cord(points, 0.0052, { along: 60, across: 6, closed: true }), THREAD)));
  root.add(tangle);

  /** Where her strings are tied and where the ember is, for the game: wrists, knees, head and shoulders. */
  const holds = { strings: [], ember: null };

  /**
   * hips, torso, neck and head: [pitch, yaw, roll] of each one, over the one that holds it; at: where her
   * waist is. jaw: how far it is open. coal: size of the ember. arms: { wrist, elbow (the side it bends to),
   * way (of the hand), front (of its palm), curl }, on the root, or from her shoulder when `hung`.
   * legs: { ankle, knee, tilt, out }. sway: [x, z] of what hangs, and wave: how each piece of it differs.
   */
  function take({ at = [0, 0, 0], hips: hip = [0, 0, 0], torso: chest = [0, 0, 0], neck: nape = [0, 0, 0], head: face = [0, 0, 0], jaw: open = 0, coal: heat = 1, arms: limbs, legs: feet, sway = [0, 0], wave = 0, flare = 0, rolled = null, tangled = null }) {
    tangle.visible = Boolean(tangled);
    if (tangled) {
      tangle.position.set(...tangled.at);
      tangle.rotation.set(...tangled.turn);
    }
    hips.position.set(at[0], WAIST + LEGS + at[1], at[2]);
    hips.rotation.set(...hip);
    torso.rotation.set(...chest);
    neck.position.set(0, NECK - 0.01 - WAIST, 0);
    neck.rotation.set(...nape);
    neck.scale.set(1.15, 1.3, 1.15);
    head.position.set(0, 0.044, 0);
    head.scale.set(HEAD / 1.15, HEAD / 1.3, HEAD / 1.15);
    head.rotation.set(...face);
    coal.scale.setScalar(heat);
    mouth.position.set(MOUTH.x, MOUTH.y - CHIN - 0.012 - 0.034 * open, MOUTH.z + 0.002);
    mouth.rotation.set(0.42 * open, 0, 0.12 * open);
    gullet.position.set(MOUTH.x, MOUTH.y - CHIN + 0.003, MOUTH.z - 0.01);
    gullet.scale.set(0.044, 0.026 + 0.036 * open, 0.026);
    root.updateMatrixWorld(true);
    if (rolled) {
      // Her head came off, and lies somewhere else.
      const there = new THREE.Matrix4().compose(vec(...rolled), head.quaternion.clone(), vec(HEAD, HEAD, HEAD));
      neck.matrixWorld.clone().invert().multiply(root.matrixWorld).multiply(there).decompose(head.position, head.quaternion, head.scale);
      head.updateMatrixWorld(true);
    }
    const on = (group, p) => p.clone().applyMatrix4(group.matrixWorld).divideScalar(TALL);

    limbs.forEach(({ wrist, elbow, way, front, curl = 0.5, hung = false }, side) => {
      const { upper, fore, hand, claw } = arms[side];
      const shoulder = on(torso, SHOULDERS[side].clone().sub(vec(0, WAIST, 0)));
      const goal = vec(...wrist);
      if (hung) goal.add(shoulder);
      const bend = between(shoulder, goal, UPPER, FORE, vec(...elbow));
      const end = bend.clone().addScaledVector(goal.sub(bend).normalize(), FORE);
      lay(upper, shoulder, bend.clone().sub(shoulder), vec(...(front ?? [0, 0, 1])));
      lay(fore, bend, end.clone().sub(bend), vec(...(front ?? [0, 0, 1])));
      lay(hand, end, vec(...way), vec(...(front ?? [0, 0, 1])));
      claw((p, n) => {
        // Beyond the palm the fingers are longer, and bend.
        const past = -p.y - PALM;
        if (past <= 0) return;
        const angle = curl * Math.min(1, past / 0.09);
        const long = past * FINGERS;
        const [sin, cos] = [Math.sin(angle * 0.7), Math.cos(angle * 0.7)];
        const z = p.z;
        p.y = -PALM - long * cos + z * sin;
        p.z = z * cos - long * sin;
        swing(vec(), n, 'x', -angle);
      });
      holds.strings[side] = on(hand, vec(0, 0.032, 0.006));
    });
    feet.forEach(({ ankle, knee = [0, 0, 1], tilt = 0, out = 0, roll = 0 }, side) => {
      const { thigh, shin, shoe } = legs[side];
      const top = on(hips, HIPS[side].clone().sub(vec(0, WAIST, 0)));
      const bend = between(top, vec(...ankle), THIGH, SHIN, vec(...knee));
      const end = bend.clone().addScaledVector(vec(...ankle).sub(bend).normalize(), SHIN);
      lay(thigh, top, bend.clone().sub(top), vec(...knee));
      lay(shin, bend, end.clone().sub(bend), vec(...knee));
      shoe.position.copy(end);
      shoe.rotation.set(tilt, out, roll);
      holds.strings[2 + side] = bend;
    });

    // The skirt: wider than in the file, its lace longer, and pushed by the legs under it.
    const [sx, sz, rise = 0] = sway;
    const lifts = legs.map(({ thigh }) => {
      const d = DOWN.clone().applyQuaternion(thigh.quaternion).applyQuaternion(hips.quaternion.clone().invert());
      return [Math.max(-0.4, d.z), d.x];
    });
    /** Where a point of the skirt of the file goes, on her hips. */
    const hang = (p) => {
      const deep = clamp((-p.y - 0.03) / 0.26, 0, 1) ** 1.3;
      const wide = lerp(1, WIDE + 0.5 * flare, smoothstep(-p.y, 0.005, 0.09));
      p.x *= wide;
      p.z *= wide;
      if (p.y < -0.14) p.y = -0.14 + (p.y + 0.14) * 1.45;
      const side = smoothstep(p.x, -0.05, 0.05);
      const [ahead, aside] = [0, 1].map((k) => lifts[0][k] * (1 - side) + lifts[1][k] * side);
      const facing = smoothstep(p.z * Math.sign(ahead), -0.08, 0.08) * 0.65 + 0.35;
      p.z += (0.17 * ahead * facing + sz * 0.45) * deep;
      p.x += (0.08 * aside + sx * 0.45) * deep;
      p.y += flare * 0.2 * deep + 0.05 * Math.abs(ahead) * facing * deep;
      return p;
    };
    drape(hang);

    const pieces = RAGS.map((one, i) => {
      const { angle, late } = one;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const start = on(hips, hang(vec(sin * 0.121, -0.119, cos * 0.121)));
      // A knee under it pushes it away.
      const lift = Math.max(0, lifts[sin > 0 ? 1 : 0][0] * cos);
      const own = Math.sin(TAU * (wave + late)) * 0.03;
      const out = 0.02 + 0.25 * flare;
      return rag(one, start, [sx + own * cos + out * sin, sz + own * sin + out * cos + 0.1 * lift, rise]);
    });
    const locks = LOCKS.map((one, i) => {
      const [[x, y, z]] = one;
      const own = Math.sin(TAU * (wave + i * 0.37)) * 0.02;
      return lock(one, on(head, vec(x, y - CHIN, z)), [sx * 0.8 + own + x * 0.5, sz * 0.8 + own + z * 0.3, rise]);
    });
    const ends = [arms[0].fore.position, arms[1].fore.position, on(arms[0].hand, vec(-0.02, 0.01, 0)), on(arms[1].hand, vec(0.02, 0.01, 0)), on(head, vec(0.03, 0.21, -0.07))];
    const frays = ends.map((end, i) => fray(end, [0.13, 0.1, 0.16, 0.12, 0.14][i], [sx * 1.3 + 0.03 * Math.sin(TAU * (wave + i * 0.29)), sz * 1.3 + 0.03 * Math.cos(TAU * (wave + i * 0.29)), rise]));
    retake(trail, tack([pieces, locks, frays]).geometry);

    holds.strings[4] = on(head, vec(0.0, 0.235, -0.045));
    holds.strings[5] = on(torso, vec(-0.06, 0.15, -0.03));
    holds.strings[6] = on(torso, vec(0.06, 0.15, -0.03));
    holds.ember = on(coal, vec(0, 0, 0.012));
  }
  return { root, take, holds, parts };
}
/** Her legs grew: this is how much higher her waist is than in the file. */
const LEGS = THIGH + SHIN + 0.055 * 1.1 - 0.47;
/** Where the fingers begin in a hand that hangs from its wrist, and how much longer they are. */
const PALM = 0.075;
const FINGERS = 1.75;


// ---------------------------------------------------------------- how she moves

/** The same share of a cycle, between 0 and 1. */
const cycle = (share) => ((share % 1) + 1) % 1;
/**
 * What hangs from something that moves as told: it starts late, goes too far and swings back. beat is
 * how many times it swings by itself in a cycle, and damp how soon it stops.
 */
function late(told, beat, damp = 0.3) {
  const steps = 240;
  const w = TAU * beat;
  let [x, v] = [told(0), 0];
  const kept = [];
  for (let i = 0; i < steps * 9; i++) {
    v += (w * w * (told(cycle(i / steps)) - x) - 2 * damp * w * v) / steps;
    x += v / steps;
    if (i >= steps * 8) kept.push(x);
  }
  return (share) => kept[Math.floor(cycle(share) * steps)];
}
/** A string that is pulled at a time of the cycle and let go: up at once, down by its weight. */
const pulled = (share, at, up = 0.12, held = 0.12, down = 0.16) => {
  const t = cycle(share - at);
  if (t < up) return Math.sin((t / up) * Math.PI * 0.5);
  if (t < up + held) return 1;
  return t < up + held + down ? 1 - ((t - up - held) / down) ** 2 : 0;
};
const wave = (share) => Math.sin(TAU * share);

/** Units she covers with two steps, for each unit of her height in the file. */
export const STRIDE = 0.68;
const DOWN_SHARE = 0.58;
const REACH = (STRIDE * DOWN_SHARE) / 2;
/** Height of an ankle over the ground when her shoe is flat on it. */
const SOLE = 0.0605;

/** A foot at a time of its step, 0 when it lands: it is set down flat, stays, and is pulled up by the knee with its toes hanging. */
function tread(time) {
  const t = cycle(time);
  if (t < DOWN_SHARE) {
    const leaving = smoothstep(t, DOWN_SHARE - 0.14, DOWN_SHARE);
    return { ahead: REACH - STRIDE * t, up: 0.03 * leaving ** 2, tilt: 0.6 * leaving + 0.12 * Math.max(0, 1 - t / 0.05) };
  }
  const s = (t - DOWN_SHARE) / (1 - DOWN_SHARE);
  // The foot hangs behind while the knee goes up, swings through and beyond, and falls back to where it lands.
  const through = smoothstep(s, 0.12, 0.8) + 0.16 * Math.sin(Math.PI * smoothstep(s, 0.45, 1));
  return { ahead: lerp(-REACH, REACH, through), up: 0.03 * (1 - s) ** 2 + 0.115 * Math.sin(Math.PI * smoothstep(s, 0, 1) ** 0.8), tilt: 0.6 + 0.35 * Math.sin(Math.PI * Math.min(1, s * 1.4)) - 0.6 * smoothstep(s, 0.6, 1) };
}

/** Her strings in a walk: each knee when its foot leaves the ground, and the wrist of the other side with it. */
const KNEE_AT = DOWN_SHARE - 0.06;
const lifts = [0, 1].map((side) => (share) => pulled(share, KNEE_AT + side / 2, 0.1, 0.12, 0.2));
const body = {
  // The whole of her is lifted with each knee and dropped on each foot.
  up: late((t) => 0.03 * (lifts[0](t) + lifts[1](t)), 3.2, 0.28),
  side: late((t) => 0.034 * wave(t + 0.06), 2.2, 0.5),
  roll: late((t) => 0.1 * wave(t + 0.06), 1.7, 0.3),
  turn: late((t) => 0.2 * Math.cos(TAU * t), 2, 0.35),
  chest: late((t) => -0.13 * wave(t - 0.02), 1.6, 0.25),
  nod: late((t) => 0.16 * (lifts[0](t) + lifts[1](t)), 2.6, 0.18),
  loll: late((t) => 0.17 * wave(t + 0.02), 1.4, 0.2),
};
const wrists = [0, 1].map((side) => late((t) => lifts[1 - side](t), 2.4, 0.26));
const hands = [0, 1].map((side) => late((t) => lifts[1 - side](t), 1.8, 0.16));
const jaws = late((t) => 0.35 + 0.35 * (lifts[0](t) + lifts[1](t)), 3, 0.2);
const cloth = { x: late((t) => -0.035 * wave(t + 0.06), 1.9, 0.35), z: late((t) => -0.045 - 0.018 * (lifts[0](t) + lifts[1](t)), 2.6, 0.35) };

export function walk(share) {
  const feet = [tread(share), tread(share + 0.5)];
  const side = body.side(share);
  return {
    at: [side, body.up(share) - 0.045, 0.015],
    hips: [0.06, body.turn(share), body.roll(share)],
    torso: [0.3 - 0.35 * body.up(share), -1.5 * body.turn(share), body.chest(share) - body.roll(share)],
    neck: [-0.08, 0, 0.1],
    head: [-0.4 + body.nod(share) - 0.15, 0.6 * body.turn(share), 0.26 + body.loll(share)],
    jaw: jaws(share),
    arms: [-1, 1].map((way, i) => {
      const [up, swing] = [wrists[i](share), hands[i](share)];
      return {
        wrist: [way * (0.255 + 0.05 * up) + side * 0.4, 0.74 + 0.15 * up, 0.11 + 0.11 * up], elbow: [way * 0.8, -0.75, -0.55],
        way: [way * (0.28 + 0.25 * (swing - up)), -1, 0.1 + 0.55 * (up - swing) + 0.2 * swing], curl: 0.55 + 0.5 * (swing - 0.4),
      };
    }),
    legs: feet.map(({ ahead, up, tilt }, i) => {
      const way = i ? 1 : -1;
      return { ankle: [way * 0.075 + side * 0.25, SOLE + up + 0.05 * Math.max(0, Math.sin(tilt)), ahead], knee: [way * 0.24, 0, 1], tilt, out: way * 0.12 };
    }),
    sway: [cloth.x(share), cloth.z(share)],
    wave: share,
  };
}

/**
 * How far her head turns to who watches the game when her body goes in one of the directions of the
 * sheet: nearly all the way, and when she goes away it looks back over her shoulder.
 */
function watching(direction) {
  const away = Math.atan2(Math.sin((direction * TAU) / 8), Math.cos((direction * TAU) / 8));
  return -away * (Math.abs(away) < 2 ? 0.62 : 0.74);
}

/**
 * Her body is turned a little to who watches the game, but that is not where she goes: from her waist
 * down she is turned by that angle, so that a foot on the ground stays where it is.
 */
function astray({ hips: [pitch, yaw, roll], torso: [lean, twist, tip], legs, ...pose }, angle) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const go = ([x, y, z]) => [x * cos + z * sin, y, z * cos - x * sin];
  return {
    ...pose, hips: [pitch, yaw + 0.6 * angle, roll], torso: [lean, twist - 0.6 * angle, tip],
    legs: legs.map(({ ankle, knee, out, ...leg }) => ({ ...leg, ankle: go(ankle), knee: go(knee), out: out + angle })),
  };
}

/** stage: the headings her pictures are taken at, in the order of the 8 ways she can go. */
const acts = ({ root, take, holds }, poses, { names, stage } = {}) => ({
  root, frames: poses.length, turns: true, ...(names && { about: { names } }),
  strings: () => [...holds.strings, holds.ember].flatMap((p) => p.clone().multiplyScalar(TALL).toArray()),
  pose(frame, direction = 0) {
    const pose = stage ? astray(poses[frame], ((stage.indexOf(direction) - direction) * TAU) / stage.length) : poses[frame];
    const [pitch, yaw, roll] = pose.head;
    take({ ...pose, head: [pitch, yaw + watching(direction), roll] });
  },
});

const both = (make) => [-1, 1].map(make);

// ---------------------------------------------------------------- after a string snapped

const limping = {
  up: late((t) => 0.05 * lifts[1](t) - 0.02 * lifts[0](t), 2.4, 0.3),
  roll: late((t) => 0.12 * wave(t + 0.1), 1.8, 0.28),
  turn: late((t) => 0.26 * Math.cos(TAU * (t + 0.04)), 1.9, 0.35),
  chest: late((t) => -0.14 * wave(t), 1.7, 0.25),
  loll: late((t) => 0.24 * wave(t + 0.04), 1.4, 0.18),
  nod: late((t) => 0.2 * lifts[1](t) + 0.1 * lifts[0](t), 2.4, 0.16),
  claw: late((t) => lifts[1](t), 2.2, 0.2),
  drag: late((t) => 0.06 * Math.cos(TAU * (t - 0.1)), 1.8, 0.35),
};

/** The arm on this side has no string any more: it hangs from her shoulder and is dragged behind, and she leans to it. */
export function limp(share) {
  const [good, bad] = [tread(share), tread(share + 0.5)];
  const { claw, drag } = Object.fromEntries(Object.entries(limping).map(([name, at]) => [name, at(share)]));
  return {
    at: [0.02, limping.up(share) - 0.085, 0.03],
    hips: [0.12, limping.turn(share), limping.roll(share) - 0.1],
    torso: [0.46, -1.2 * limping.turn(share), limping.chest(share) - 0.2],
    neck: [-0.15, 0, 0.1],
    head: [-0.72 + limping.nod(share), 0.5 * limping.turn(share), 0.3 + limping.loll(share)],
    jaw: 0.75 + 0.35 * claw, coal: 1.25,
    arms: [
      { wrist: [-0.25 - 0.04 * claw, 0.69 + 0.15 * claw, 0.17 + 0.07 * claw], elbow: [-0.9, -0.5, -0.5], way: [-0.22, -0.8 + 0.3 * claw, 0.5 + 0.25 * claw], front: [0, 0.6, 1], curl: 0.95 - 0.35 * claw },
      { wrist: [0.215 + 0.3 * drag, 0.285, -0.12 + drag], elbow: [0.4, 0.2, -1], way: [0.12 + drag, -0.75, -0.75], front: [0.3, 0.6, 0.6], curl: -0.25 },
    ],
    legs: [
      { ankle: [-0.085, SOLE + good.up + 0.05 * Math.max(0, Math.sin(good.tilt)), good.ahead], knee: [-0.3, 0, 1], tilt: good.tilt, out: -0.15 },
      // This foot is not lifted, only pulled after her.
      { ankle: [0.1, SOLE + 0.25 * bad.up + 0.05 * Math.max(0, Math.sin(0.8 * bad.tilt)), bad.ahead], knee: [0.45, 0, 1], tilt: 0.8 * bad.tilt, out: 0.4 },
    ],
    sway: [cloth.x(share), cloth.z(share)],
    wave: share,
  };
}

// ---------------------------------------------------------------- her blows, to who watches the game

const standing = (wide = 0.085, more = {}) => both((way) => ({ ankle: [way * wide, SOLE, 0.02 * way], knee: [way * 0.35, 0, 1], out: way * 0.2, ...more }));
/** The arm whose string snapped, wherever she is: it only hangs. */
const dead = (x = 0, z = 0) => ({ wrist: [0.1 + x, -0.345, -0.03 + z], hung: true, elbow: [0.6, 0, -1], way: [0.1 + x, -1, 0.1 + z], curl: 0.35 });

const conducting = (tremble, broken) => ({
  at: [0, -0.02 - 0.012 * tremble, -0.02], hips: [-0.04, 0.05 * tremble, 0], torso: [-0.1 - 0.03 * tremble, 0, broken ? 0.16 : 0], neck: [0, 0, 0.05], head: [-0.42 - 0.05 * tremble, 0, 0.2 - 0.12 * tremble], jaw: 0.25 + 0.2 * tremble,
  coal: broken ? 1.35 : 1.15,
  arms: both((way) => (way > 0 && broken ? dead(0.03 * tremble) : { wrist: [way * (0.27 - 0.015 * tremble), 1.07 + 0.015 * tremble, 0.02], elbow: [way, -0.3, -0.3], way: [way * (0.5 - 0.15 * tremble), 1, 0.05], front: [0, 0.2, -1], curl: 0.6 - 0.3 * tremble })),
  legs: standing(0.1), sway: [0.01 * tremble, -0.01], wave: 0.2 * tremble,
});
const slashing = (after, broken) => ({
  at: [0, -0.085 + 0.02 * after, 0.05], hips: [0.2, 0, 0], torso: [0.5 - 0.1 * after, 0, broken ? 0.2 : 0], neck: [-0.15, 0, 0], head: [-0.8 + 0.25 * after, 0, -0.12 + 0.3 * after], jaw: 1.15 - 0.3 * after, coal: 1.35,
  arms: both((way) => (way > 0 && broken ? dead(0.1 - 0.16 * after, 0.12 - 0.2 * after) : after
    ? { wrist: [way * 0.37, 0.52, 0.02], elbow: [way, 0.2, -0.6], way: [way, -0.55, -0.35], front: [0, 1, 0.3], curl: -0.1 }
    : { wrist: [-way * 0.05, 0.5 + 0.03 * way, 0.31], elbow: [way, 0.1, 0.1], way: [-way * 0.75, -0.8, 0.35], front: [0, 0.5, 1], curl: 0.15 })),
  legs: both((way) => ({ ankle: [way * 0.13, SOLE, 0.03 - 0.07 * way], knee: [way * 0.5, 0, 1], out: way * 0.3 })), sway: [0, after ? 0.05 : -0.09], wave: 0.5 + 0.3 * after, flare: 0.22 * after,
});
/** She ties the others to her fingers: gathered at her chest, thrown, and then her fingers play. */
const binding = (act, broken) => (act === 0 ? {
  at: [0, -0.07, -0.05], hips: [0.05, 0, 0], torso: [0.28, 0.12, 0], neck: [-0.1, 0, 0], head: [-0.4, -0.1, 0.42], jaw: 0.1, coal: 1.1,
  arms: both((way) => (way > 0 && broken ? dead() : { wrist: [way * 0.13, 0.8 + 0.03 * way, 0.2], elbow: [way, -0.5, 0], way: [-way * 0.5, 0.25, 0.9], front: [0, 1, 0], curl: 1.15 })),
  legs: standing(0.075), sway: [0, 0.02], wave: 0.1,
} : {
  at: [0, -0.05, 0.05], hips: [0.1, 0, 0], torso: [0.26, 0, 0], neck: [-0.1, 0, 0], head: [-0.58, 0, act === 1 ? 0.12 : -0.2], jaw: act === 1 ? 0.9 : 0.6, coal: 1.3,
  arms: both((way) => (way > 0 && broken ? dead(0.05, 0.08) : { wrist: [way * 0.31, act === 1 ? 0.76 : 0.82 + 0.05 * way, 0.21], elbow: [way, -0.3, -0.4], way: [way * 0.4, act === 1 ? -0.1 : -0.5, 1], front: [0, 1, 0], curl: act === 1 ? -0.15 : 0.95 - 0.3 * way })),
  legs: both((way) => ({ ankle: [way * 0.1, SOLE, 0.05 * way], knee: [way * 0.4, 0, 1], out: way * 0.2 })), sway: [0, act === 1 ? -0.07 : -0.02], wave: 0.4 * act,
});
const hangingLegs = (x, z, bend) => both((way) => ({ ankle: [way * 0.055 + x, 0.115 + 0.05 * bend * (way > 0 ? 1 : 0.4), z - 0.05 * bend * way], knee: [way * 0.2, 0, 1], tilt: 1.05, out: way * 0.1 }));
/** Up by one wrist and by her head: the rest comes after. */
const yanked = {
  at: [0, 0.05, 0], hips: [0, 0.2, -0.1], torso: [-0.08, 0, -0.12], neck: [0.05, 0, 0], head: [-0.75, 0.1, -0.05], jaw: 0.15,
  arms: [{ wrist: [-0.17, 1.13, 0.06], elbow: [-1, 0, -0.3], way: [-0.1, -0.6, 0.8], front: [0, 1, 0.4], curl: 0.6 }, dead(-0.02, -0.08)],
  legs: hangingLegs(0.03, -0.05, 0), sway: [0.02, -0.02], wave: 0, flare: -0.35,
};
/** Hung up there, as limp as cloth. */
const hung = (side) => ({
  at: [0.03 * side, 0.04, 0], hips: [0.1, -0.25 * side, 0.12 * side], torso: [0.12, 0, -0.1 * side], neck: [0.12, 0, -0.15], head: [-0.22, 0.12 * side, -0.52 + 0.1 * side], jaw: 0.65,
  arms: [{ wrist: [-0.2, 1.08, 0.08], elbow: [-1, -0.2, -0.3], way: [-0.15, -1, 0.25], curl: 0.8 }, dead(0.06 * side, 0.05)],
  legs: hangingLegs(0.05 * side, 0.02 * side, 1), sway: [0.045 * side, 0.01], wave: 0.25 * side, flare: -0.15,
});
const falling = {
  at: [0, 0.03, 0], hips: [0.2, 0, 0], torso: [0.3, 0, 0], neck: [-0.1, 0, 0], head: [-0.72, 0, 0.1], jaw: 1.2, coal: 1.4,
  arms: both((way) => ({ wrist: [way * 0.33, 0.98 + 0.05 * way, 0.02], elbow: [way, 0.2, -0.4], way: [way * 0.5, 0.75, 0.55], front: [0, 0.6, -0.8], curl: 0.55 })),
  legs: both((way) => ({ ankle: [way * 0.15, 0.17 + 0.05 * way, 0.1], knee: [way * 0.6, 0.3, 1], tilt: 0.5, out: way * 0.3 })), sway: [0, -0.02, 1], wave: 0.3, flare: 0.75,
};
const crashed = {
  at: [0, -0.27, 0], hips: [0.25, 0, 0], torso: [0.62, 0, 0], neck: [-0.1, 0, 0], head: [-0.95, 0, -0.18], jaw: 0.9, coal: 1.2,
  arms: both((way) => ({ wrist: [way * 0.33, 0.2 + 0.03 * way, 0.17], elbow: [way * 0.8, 0.8, -0.3], way: [way * 0.55, -0.35, 0.8], front: [0, 1, 0], curl: 0.35 })),
  legs: both((way) => ({ ankle: [way * 0.19, SOLE, 0.02], knee: [way, 0.4, 0.8], out: way * 0.6 })), sway: [0, 0.02, 0.35], wave: 0.7, flare: 0.6,
};
/** Sat on the ground in her own strings, with her head going round. */
const dizzy = (share) => ({
  at: [0.012 * wave(share), -0.485, -0.06], hips: [-0.12, 0, 0.05 * wave(share)], torso: [0.2, 0, 0.1 * wave(share + 0.1)], neck: [0, 0, 0.1 * wave(share + 0.05)],
  head: [-0.45 + 0.2 * Math.cos(TAU * share), 0.1 * wave(share), 0.42 * wave(share)], jaw: 0.75, coal: 0.8,
  arms: [
    { wrist: [-0.23, 0.47, 0.06], elbow: [-1, 0.3, -0.2], way: [0.6, -0.5, 0.75], front: [0, 1, 0.4], curl: 0.9 },
    { wrist: [0.17, 0.33, 0.17], elbow: [1, 0, -0.3], way: [-0.7, -0.2, 0.6], front: [0, 1, 0.4], curl: 0.7 },
  ],
  legs: both((way) => ({ ankle: [way * 0.2, SOLE + 0.012, 0.31 - 0.03 * way], knee: [way * 0.4, 1, 0], tilt: -0.55, out: way * 0.5 })),
  sway: [0.02 * wave(share), 0.02], wave: share, flare: 0.35, tangled: { at: [0, -0.02, 0], turn: [0, 0.05 * wave(share), 0.05 * wave(share + 0.1)] },
});
/** The string of one wrist snaps, and what is left of her screams. */
const snapped = {
  at: [-0.04, 0.02, 0], hips: [0, 0.15, -0.16], torso: [0.05, 0.2, -0.24], neck: [0, 0, -0.1], head: [-0.35, 0.25, -0.5], jaw: 0.5, coal: 1.6,
  arms: [{ wrist: [-0.27, 1.05, 0.05], elbow: [-1, -0.3, -0.3], way: [-0.2, -0.7, 0.6], front: [0, 1, 0.5], curl: 0.3 }, dead(0.14, 0.1)],
  legs: both((way) => ({ ankle: [way * 0.09 - 0.02, SOLE + (way > 0 ? 0.05 : 0), 0.03 * way], knee: [way * 0.3, 0, 1], tilt: way > 0 ? 0.5 : 0, out: way * 0.2 })), sway: [0.07, 0], wave: 0.2, flare: 0.15,
};
const screaming = (side) => ({
  at: [0.012 * side, -0.05, 0.02], hips: [0.05, 0.08 * side, 0], torso: [0.02, 0.1 * side, 0.12], neck: [-0.1, 0, 0], head: [-0.82, 0.22 * side, 0.12 + 0.24 * side], jaw: 1.35, coal: 1.7,
  arms: [{ wrist: [-0.3, 0.86 + 0.02 * side, 0.2], elbow: [-1, -0.4, -0.3], way: [-0.35, 0.45, 0.9], front: [0, 1, -0.5], curl: 0.7 + 0.2 * side }, dead(0.05 * side, 0.02)],
  legs: standing(0.115), sway: [0.03 * side, 0], wave: 0.3 * side, flare: 0.1,
});
/** Beaten: only her head is still held, then nothing is. */
const letGo = {
  at: [0, 0.01, 0], hips: [0.05, -0.2, 0.08], torso: [0.1, 0, -0.1], neck: [0.05, 0, 0], head: [-0.3, 0, 0.35], jaw: 1, coal: 0.75,
  arms: both((way) => ({ wrist: [way * 0.08, -0.35, -0.02], hung: true, elbow: [way * 0.6, 0, -1], way: [way * 0.1, -1, 0.1], curl: 0.35 })),
  legs: hangingLegs(-0.03, 0.02, 1), sway: [0.02, 0], wave: 0.6,
};
const buckling = {
  at: [0.03, -0.27, 0.02], hips: [0.1, 0.4, 0.3], torso: [0.55, 0.2, 0.25], neck: [0.2, 0, 0.1], head: [-0.35, 0.1, 0.5], jaw: 1.1, coal: 0.6,
  arms: [{ wrist: [-0.35, 0.68, 0.02], elbow: [-1, 0.3, -0.3], way: [-0.8, 0.5, 0], front: [0, 0.6, 1], curl: 0.2 }, { wrist: [0.4, 0.42, 0.08], elbow: [1, 0.5, 0], way: [0.8, 0.2, 0.3], front: [0, 1, 0], curl: 0.2 }],
  legs: [{ ankle: [-0.16, SOLE, 0.1], knee: [-0.2, 0.3, 1], out: -0.5 }, { ankle: [0.17, SOLE, -0.12], knee: [0.9, 0, 0.6], tilt: 0.5, out: 0.8 }], sway: [-0.03, 0, 0.55], wave: 0.4, flare: 0.4,
};
const heap = (lit) => ({
  at: [-0.03, -0.515, -0.1], hips: [0.1, 0.5, 0.2], torso: [1.05, 0.35, 0.3], neck: [0.3, 0, 0], head: [-0.95, 0.35, 0.75], rolled: [0.19, 0.105, 0.27], jaw: 1.1, coal: lit,
  arms: [{ wrist: [-0.37, 0.05, 0.12], elbow: [-0.5, 1, 0.2], way: [-0.6, -0.05, 0.7], front: [0, 1, 0], curl: 0.3 }, { wrist: [0.36, 0.045, -0.04], elbow: [0.6, 1, -0.4], way: [0.9, -0.05, 0.25], front: [0, 1, 0], curl: 0.45 }],
  legs: [{ ankle: [-0.29, SOLE, 0.26], knee: [-0.6, 0.6, 0.3], tilt: -0.4, out: -0.9 }, { ankle: [0.02, SOLE, 0.36], knee: [0.8, 0.5, 0.4], tilt: -0.5, out: 0.7 }], sway: [0.02, 0.03], wave: 0.1, flare: 0.55,
});

/** Her scenes by their names, in the order of the sheet. */
const SCENES = {
  rege: conducting(0, false), rege2: conducting(1, false), corta: slashing(0, false), corta2: slashing(1, false),
  regeSo: conducting(0, true), regeSo2: conducting(1, true), cortaSo: slashing(0, true), cortaSo2: slashing(1, true),
  junta: binding(0, false), lanca: binding(1, false), toca: binding(2, false), juntaSo: binding(0, true), lancaSo: binding(1, true), tocaSo: binding(2, true),
  puxada: yanked, pende: hung(-1), pende2: hung(1), cai: falling, bate: crashed,
  tonta: dizzy(0), tonta2: dizzy(0.25), tonta3: dizzy(0.5), tonta4: dizzy(0.75),
  rompe: snapped, grita: screaming(-1), grita2: screaming(1),
  solta: letGo, desaba: buckling, monte: heap(0.8), monte2: heap(0.001),
};

const WALK = 8;
const steps = (move) => Array.from({ length: WALK }, (_, i) => move(i / WALK));
export const fiapoAnda = async (url, stage) => acts(await doll(url), steps(walk), { stage });
export const fiapoManca = async (url, stage) => acts(await doll(url), steps(limp), { stage });
export const fiapoCena = async (url) => acts(await doll(url), Object.values(SCENES), { names: Object.keys(SCENES) });
