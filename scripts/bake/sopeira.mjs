// The Sopeira de Garfos: the tureen of Tripo, with its lid on a hinge. Six legs of bone that end in
// forks, and two larger ones for claws, are made here. It is heavy: three legs hold it while the other
// three step, and with each step it sinks, its lid claps and its soup jumps.
import * as THREE from 'three';
import { between, cellAt, clamp, cycle, dye, Figure, grime, joint, late, lay, lerp, retake, smoothstep, vec } from './figure.mjs';
import { ball, cord, fuse, piece, ring, tack, TAU, turned } from './kit.mjs';

/** Height in the game, from the tips of its forks to the ring of its lid. */
const TALL = 2.3;

const CHINA = [dye(0x93897a), dye(0xfffcf0)];
const BLUE = [dye(0x1f3266), dye(0x5b7fc4)];
const GILT = [dye(0x55330e), dye(0xe9b64f)];
const IRON = [dye(0x3b3f46), dye(0xd5dbe0)];
const TOOTH = [dye(0x7b6844), dye(0xf7ebc6)];
const BROTH = [dye(0x35124d), dye(0xa65bd6)];
const SOOT = dye(0x120a12);
const CRACK = dye(0x3b2f33);
const STEEL = 0xc9d0d6;
const BONE = 0xe2cfa2;
const AMBER = 0xffa51f;

// The measures of the file are easier to read as they are in it: its ground is at -0.43, and it is 0.86 tall.
const FILE = 0.86;
const LOW = 0.43;
const at = (x, y, z) => vec(x / FILE, (y + LOW) / FILE, z / FILE);

/** The outline of the pot, from its foot to its rim: height and radius, around a middle that is not quite 0. */
const OUTLINE = [[-0.25, 0.221], [-0.225, 0.236], [-0.2, 0.256], [-0.175, 0.278], [-0.15, 0.296], [-0.125, 0.309], [-0.1, 0.32], [-0.075, 0.327], [-0.05, 0.33], [-0.025, 0.329], [0, 0.326], [0.025, 0.319], [0.05, 0.314], [0.075, 0.318], [0.105, 0.316]];
const AXIS = [-0.007, -0.014];
function wide(y) {
  const i = clamp(OUTLINE.findIndex(([high]) => high >= y), 1, OUTLINE.length - 1);
  const [[a, r], [b, s]] = [OUTLINE[i - 1], OUTLINE[i]];
  return lerp(r, s, clamp((y - a) / (b - a), 0, 1));
}

/** The lid turns here, and is this open in the file. */
const HINGE = [0, 0.105, -0.3];
const OPEN = 0.39;
/** The middle of its rim, and the way its top points to. */
const LID = vec(-0.02, 0.2175, -0.04);
const UP = vec(0, Math.cos(OPEN), -Math.sin(OPEN));
/** The spoon that somebody left in it: from where to where its handle goes. */
const SPOON = [vec(0.27, -0.02, -0.19), vec(0.335, 0.25, -0.225)];

function partOf(a, b, c) {
  const p = vec(a * FILE, b * FILE - LOW, c * FILE);
  const { x, y, z } = p;
  const far = Math.hypot(x - AXIS[0], z - AXIS[1]);
  if (x > 0.235 && y > 0.2 && z < -0.17) return 'spoon';
  const way = SPOON[1].clone().sub(SPOON[0]);
  const along = clamp(p.clone().sub(SPOON[0]).dot(way) / way.lengthSq(), 0, 1);
  if (p.distanceTo(SPOON[0].clone().addScaledVector(way, along)) < 0.024 && far > wide(y) + 0.003) return 'spoon';
  if (y > 0.105 + 0.2 * (z + 0.31)) return p.sub(LID).dot(UP) < -0.012 && z < -0.08 ? null : 'lid';
  // Its soup, its legs and its loose forks are made again, and what was in the soup is gone.
  if (y < -0.255 || (y > 0.02 && far < 0.29) || (y > 0.108 && far < 0.312)) return null;
  const handle = Math.abs(z) < 0.075 && y > -0.09 && Math.abs(x) > 0.3;
  return y < 0.035 && far > wide(y) + 0.014 && !handle ? null : 'pot';
}

const ramp = (colour, [dark, pale], light) => colour.copy(dark).lerp(pale, clamp(light, 0, 1));
/** Blue as the oldest china has it, laid with a brush: never quite straight, and gone where hands held it. */
const brushed = (off, width, worn) => (1 - smoothstep(Math.abs(off), width * 0.6, width)) * (1 - 0.75 * smoothstep(worn, 0.55, 0.8));

const petal = (along, across, worn) => (1 - smoothstep(Math.hypot(along, across), 0.7, 1)) * (worn < 0.7 ? 1 : 0.3);

function glaze(q, colour) {
  const { h, s, l } = colour.getHSL({});
  const part = partOf(q.x, q.y, q.z) ?? 'pot';
  const p = vec(q.x * FILE, q.y * FILE - LOW, q.z * FILE);
  const { x, y, z } = p;
  const far = Math.hypot(x - AXIS[0], z - AXIS[1]);
  const angle = Math.atan2(x - AXIS[0], z - AXIS[1]);
  const dirt = grime(p, 0.06);
  if (part === 'spoon') return ramp(colour, IRON, l * 1.9 - 0.1);
  const green = h > 0.13 && h < 0.3 && s > 0.2;
  let blue = 0;
  let gilt = 0;
  if (part === 'lid') {
    const off = p.clone().sub(LID);
    const high = off.dot(UP);
    const out = off.addScaledVector(UP, -high);
    const radius = out.length();
    const turn = Math.atan2(out.x, out.dot(vec(0, Math.sin(OPEN), Math.cos(OPEN))));
    // The dark of the mouth, and its teeth.
    if (high < 0.012 && radius < 0.262) return l > 0.24 ? ramp(colour, TOOTH, l * 1.7) : colour.copy(SOOT);
    if (radius > 0.272) gilt = 1;
    if (high > 0.168 && radius < 0.1) gilt = 1;
    blue = Math.max(brushed(radius - 0.11, 0.0115, dirt), brushed(radius - 0.192 - 0.05 * Math.abs(Math.sin(turn * 3.5)), 0.0135, dirt), petal((radius - 0.165) / 0.028, Math.sin(turn * 3.5) / 0.2, dirt));
  } else {
    if (green) return ramp(colour, BROTH, 0.45 + l * 0.9);
    if (y > 0.072 || (Math.abs(x) > 0.345 && Math.abs(z) < 0.075)) gilt = 1;
    blue = Math.max(brushed(y + 0.2, 0.0125, dirt), brushed(y - 0.03 + 0.07 * Math.abs(Math.sin(angle * 4.5)), 0.0135, dirt), petal((y + 0.105) / 0.036, Math.sin(angle * 4.5) / 0.22, dirt));
  }
  if (gilt) return ramp(colour, dirt > 0.72 ? CHINA : GILT, 0.15 + l * 1.25);
  const light = 0.55 + l * 0.75 - 0.14 * dirt - 0.35 * smoothstep(-y, 0.1, 0.25) * dirt;
  ramp(colour, CHINA, light);
  colour.lerp(ramp(new THREE.Color(), BLUE, light), Math.max(0.92 * blue, h > 0.52 && h < 0.72 && s > 0.16 ? 0.8 : 0));
  // It was broken once and glued.
  const { edge, which } = cellAt(p, 0.31);
  return colour.lerp(CRACK, 0.85 * (1 - smoothstep(edge, 0.002, 0.0065)) * (which > 0.5 ? 1 : 0));
}

// ---------------------------------------------------------------- what is made here

const THIGH = 0.25;
const FORK = 0.47;
/** A bone that hangs from its joint, and a fork that hangs from another. Its flat side looks ahead. */
const bone = (long, thick = 1) => piece(turned([[0, -long - 0.03], [0.034, -long - 0.012], [0.036, -long + 0.012], [0.021, -long + 0.05], [0.0185, -long / 2], [0.024, -0.05], [0.042, -0.012], [0.036, 0.02], [0, 0.036]].map(([r, y]) => [r * thick, y]), { around: 14 }), (p) => (grime(p, 0.03) > 0.6 ? 0xb99a68 : BONE), { shine: 0.2 });
const fork = (long, broad, { bow = 0.014, thick = 1 } = {}) => [
  piece(cord([[0, 0.02, 0], [0, -long * 0.2, 0], [0, -long * 0.45, 0], [0, -long * 0.62, 0]], (t) => 0.0185 * thick * (1 - 0.42 * t), { along: 14, across: 8 }), STEEL, { shine: 0.7 }),
  piece(ball(16), STEEL, { at: [0, -long * 0.66, 0], scale: [broad * 0.5, long * 0.1, 0.016 * thick], shine: 0.7 }),
  [-1, 0, 1].map((side) => piece(cord([[side * broad * 0.3, -long * 0.66, 0], [side * broad * 0.42, -long * 0.78, bow], [side * broad * 0.42, -long * 0.9, bow * 1.2], [side * broad * 0.4, -long, 0]], (t) => 0.0128 * thick * (1 - 0.6 * t ** 2), { along: 12, across: 7 }), STEEL, { shine: 0.7 })),
];
/** The outline again, a little inside of the pot of the file: what is seen where its old legs were cut. */
const lining = () => piece(turned([[0, -0.25], ...OUTLINE.slice(0, -1).map(([y, r]) => [r - 0.006, y])].map(([r, y]) => [r / FILE, (y + LOW) / FILE]), { around: 48, steps: 2 }), 0xd9d0bd, { at: [AXIS[0] / FILE, 0, AXIS[1] / FILE], shine: 0.35 });
const soup = () => [
  piece(turned([[0, 0.004], [0.2, 0.002], [0.335, 0]], { around: 40, steps: 3 }), (p) => (Math.sin(Math.hypot(p.x, p.z) * 46 + Math.atan2(p.x, p.z) * 2) > 0.45 ? 0x9a4fd0 : 0x6d2f96), { shine: 0.8, glow: 0.22 }),
];
/** What looks out of the soup. */
const eyes = () => [-1, 1].map((way) => [
  piece(ball(18), AMBER, { at: [way * 0.105, 0.012, 0.165], scale: [0.062, 0.05, 0.056], glow: 0.9, shine: 0.6 }),
  piece(ball(12), 0xfff2b8, { at: [way * 0.098, 0.05, 0.184], turn: [0.7, 0, 0], scale: [0.034, 0.012, 0.03], glow: 1 }),
  piece(ball(12), 0x1a0d12, { at: [way * 0.094, 0.058, 0.19], turn: [0.7, 0, way * 0.16], scale: [0.0115, 0.01, 0.034] }),
  // The skin of the soup hangs over them, and makes them angry.
  piece(ball(16), 0x4c1f6b, { at: [way * 0.118, 0.052, 0.142], turn: [0.2, 0, way * -0.42], scale: [0.074, 0.02, 0.04], shine: 0.7 }),
]);

/** Where each leg comes out of the pot, and the ways they go to: from the front to the back, first those of its right. */
const WAYS = [-0.72, -1.55, -2.4, 0.72, 1.55, 2.4];
const HIPS = WAYS.map((way) => vec(Math.sin(way) * 0.355, 0.36, Math.cos(way) * 0.355));
const PAWS = WAYS.map((way) => vec(Math.sin(way) * 0.66, 0, Math.cos(way) * 0.62));
const SHOULDERS = [-1, 1].map((way) => vec(way * 0.27, 0.46, 0.3));
/** What the pot turns around. */
const MIDDLE = vec(0, 0.33, 0);

async function tureen(url) {
  const figure = await Figure.load(url);
  figure.repaint(glaze);
  const parts = Object.fromEntries(Object.entries(figure.cut(partOf)).map(([name, g]) => [name, figure.mesh(g)]));
  const root = new THREE.Group();
  root.scale.setScalar(TALL);
  const from = (mesh, p) => {
    mesh.geometry.translate(-p.x, -p.y, -p.z);
    return mesh;
  };
  const pot = joint(root, from(parts.pot, MIDDLE), from(fuse([lining()]), MIDDLE));
  const hinge = at(...HINGE);
  const lid = joint(pot, from(parts.lid, hinge));
  lid.position.copy(hinge).sub(MIDDLE);
  const rest = at(...SPOON[0].toArray());
  const spoon = joint(pot, from(parts.spoon, rest));
  spoon.position.copy(rest).sub(MIDDLE);
  const broth = joint(pot, fuse([soup(), eyes()]));
  broth.position.copy(at(0, 0.088, 0)).sub(MIDDLE);
  const legs = WAYS.map(() => ({ thigh: joint(root, fuse([bone(THIGH, 1.25)])), paw: joint(root, fuse(fork(FORK, 0.15, { thick: 1.25 }))) }));
  const arms = SHOULDERS.map(() => ({ upper: joint(root, fuse([bone(0.17, 1.35)])), claw: joint(root, fuse(fork(0.42, 0.22, { bow: 0.055, thick: 1.6 }))) }));

  /** The bubbles of the soup, and what flies out of it: drops with a tail behind them. */
  const drop = ([x, y, z, size, vx = 0, vy = 0, vz = 0]) => [
    piece(ball(10), 0xa65bd6, { at: [x, y, z], scale: Math.max(size, 1e-4), shine: 0.8, glow: 0.25 }),
    piece(cord([[x, y, z], [x - vx * 0.5, y - vy * 0.5, z - vz * 0.5], [x - vx, y - vy, z - vz]], (t) => Math.max(size, 1e-4) * 0.85 * (1 - t) ** 0.7 + 1e-5, { along: 6, across: 7 }), 0x8a3fc0, { shine: 0.8, glow: 0.2 }),
  ];
  const DROPS = 14;
  const nothing = [0, 0.5, 0, 0, 0, 0.001, 0];
  const spill = tack(Array.from({ length: DROPS }, () => drop(nothing)));
  pot.add(spill);

  /**
   * up and turn: where the pot is, over where it stands, and how it is turned; open: how far its lid is, in
   * radians; stir: [ahead, aside] of the spoon. paws: { ahead, up, aside, tilt } of each leg, from where it stands.
   * arms: { up: the way its bone goes, way: that of its fork, front: of its flat side }. drops: in the pot, each
   * one [x, y, z, size, and the tail behind it].
   */
  function take({ up = 0, ahead = 0, side = 0, turn = [0, 0, 0], open = 0.4, stir = [0, 0], paws, arms: held, drops = [] }) {
    pot.position.set(side, MIDDLE.y + up, ahead);
    pot.rotation.set(...turn);
    lid.rotation.set(OPEN - open, 0, 0);
    spoon.rotation.set(stir[0], 0, stir[1]);
    retake(spill, tack(Array.from({ length: DROPS }, (_, i) => drop(drops[i] ?? nothing))).geometry);
    root.updateMatrixWorld(true);
    const on = (p) => p.clone().sub(MIDDLE).applyMatrix4(pot.matrixWorld).divideScalar(TALL);
    paws.forEach(({ ahead: z = 0, up: y = 0, aside: x = 0 }, i) => {
      const { thigh, paw } = legs[i];
      const out = vec(Math.sin(WAYS[i]), 0, Math.cos(WAYS[i]));
      const hip = on(HIPS[i]);
      const foot = PAWS[i].clone().add(vec(Math.sign(WAYS[i]) * x, y, z));
      const knee = between(hip, foot, THIGH, FORK, out.clone().multiplyScalar(0.55).add(vec(0, 1, 0)));
      lay(thigh, hip, knee.clone().sub(hip), out);
      lay(paw, knee, foot.clone().sub(knee), out);
    });
    held.forEach(({ up: bones, way, front = [0, 1, 0] }, i) => {
      const { upper, claw } = arms[i];
      const shoulder = on(SHOULDERS[i]);
      const turned = (v) => vec(...v).applyQuaternion(pot.quaternion);
      const along = turned(bones).normalize();
      lay(upper, shoulder, along, turned(front));
      lay(claw, shoulder.clone().addScaledVector(along, 0.185), turned(way), turned(front));
    });
  }
  return { root, take, parts };
}

// ---------------------------------------------------------------- how it moves

/** Heights it covers while each leg steps once, and the share of that that a fork is on the ground. */
export const STRIDE = 0.36;
const DOWN = 0.6;
const REACH = (STRIDE * DOWN) / 2;
/** When each leg steps: three of them hold the pot while the others go, and those behind go a little before. */
const TURNS = [0, 0.52, 0.94, 0.5, 0.02, 0.44];

/** A fork at a time of its step, 0 when it is stuck in the ground. */
function stepping(time) {
  const t = cycle(time);
  if (t < DOWN) return { ahead: REACH - STRIDE * t };
  const v = (t - DOWN) / (1 - DOWN);
  // Up at once and slowly ahead, and then it is driven down.
  return { ahead: lerp(-REACH, REACH, smoothstep(v, 0.05, 0.85)), up: 0.15 * Math.sin(Math.PI * v ** 0.75), aside: 0.03 * Math.sin(Math.PI * v) };
}
/** The weight comes down twice in a cycle, when three forks land. */
const thud = (time) => (cycle(2 * time + 0.04) < 0.3 ? 1 : 0);
const loose = {
  up: late((t) => -thud(t), 3.4, 0.3), roll: late((t) => Math.sin(TAU * t), 1.7, 0.4), yaw: late((t) => Math.cos(TAU * t), 1.6, 0.4), pitch: late(thud, 3, 0.25),
  lid: late((t) => 1 - thud(t), 4.2, 0.13), spoon: late((t) => Math.sin(TAU * t + 0.6), 2.2, 0.15), claws: late((t) => Math.sin(TAU * t), 1.5, 0.3),
};

/** The soup boils: each bubble comes up, swells and is gone. Some are thrown out when the pot drops. */
const boil = (share, more = 1) => Array.from({ length: 8 }, (_, i) => {
  const t = cycle(share + i * 0.37);
  const [angle, far] = [i * 2.4 + 0.4, 0.07 + 0.2 * ((i * 0.618) % 1)];
  return [Math.sin(angle) * far * 1.05, 0.272 + 0.03 * t, 0.06 + Math.cos(angle) * far * 0.8, 0.036 * more * Math.sin(Math.PI * t ** 1.6)];
});

export function crawl(share) {
  const claws = loose.claws(share);
  return {
    up: 0.012 + 0.05 * loose.up(share), side: 0.018 * loose.roll(share), turn: [0.05 * loose.pitch(share) - 0.02, 0.07 * loose.yaw(share), -0.06 * loose.roll(share)],
    // The lid is thrown open and claps on the rim.
    open: Math.max(0.3, 0.42 + 0.36 * loose.lid(share)),
    stir: [0.1 * loose.pitch(share), 0.13 * loose.spoon(share)],
    paws: TURNS.map((turn) => stepping(share - turn)),
    arms: [-1, 1].map((way) => ({
      up: [way * 0.9, 0.2 + 0.25 * way * claws, 0.35 + 0.25 * way * claws], way: [way * (-0.32 + 0.16 * way * claws), 0.45 + 0.35 * way * claws, 0.85],
    })),
    drops: [...boil(share), ...[0, 1].map((i) => {
      const t = cycle(2 * share + 0.1 + i * 0.5) * 1.4;
      return t < 1 ? [(i ? 0.2 : -0.16) * (0.7 + t), 0.3 + 0.5 * t * (1 - t), 0.25 + 0.16 * t, 0.024 * (1 - t * 0.5), 0.01, 0.05 * (1 - 2 * t), 0.03] : [0, 0.2, 0, 0];
    })],
  };
}

const CRAWL = 8;
const both = (make) => [-1, 1].map(make);
/** A crown of soup around the rim: how far it goes, how high, and how heavy each drop is. */
const splash = (far, high, size, tail) => Array.from({ length: 13 }, (_, i) => {
  const angle = (i / 13) * TAU + 0.3 * Math.sin(i * 5);
  const own = 0.75 + 0.25 * Math.sin(i * 2.7);
  return [Math.sin(angle) * far * own, 0.3 + high * own, Math.cos(angle) * far * own + 0.03, size * own, Math.sin(angle) * tail * 0.6, tail * (high > 0.2 ? 1 : -0.5), Math.cos(angle) * tail * 0.6];
});

const ACTS = [
  // It boils over: the lid flies open, the soup goes everywhere and the pot leaves the ground, with its forks hanging.
  {
    up: 0.05, ahead: -0.02, turn: [-0.2, 0, 0.03], open: 1.2, stir: [-0.25, 0.2],
    paws: TURNS.map((_, i) => ({ up: 0.09 + 0.02 * (i % 3), aside: 0.05 })), arms: both((way) => ({ up: [way, 0.9, 0.1], way: [way * 0.35, 1, 0.35] })),
    drops: [...splash(0.42, 0.42, 0.055, 0.12), [0, 0.8, 0.12, 0.07, 0, 0.2, 0]],
  },
  // It lands with all it weighs, and the lid claps.
  {
    up: -0.125, turn: [0.09, 0, -0.02], open: 0.24, stir: [0.2, -0.1],
    paws: TURNS.map(() => ({ aside: 0.09 })), arms: both((way) => ({ up: [way, -0.4, 0.5], way: [way * 0.15, -0.35, 1] })), drops: splash(0.5, 0.02, 0.045, 0.07),
  },
  // Played by somebody else's threads, it squats and aims with both claws.
  {
    up: -0.07, ahead: -0.06, turn: [-0.14, 0, 0], open: 0.72, stir: [-0.1, 0.05],
    paws: TURNS.map((_, i) => ({ ahead: -0.02, aside: 0.04 })), arms: both((way) => ({ up: [way * 0.9, 0.75, -0.25], way: [way * -0.2, 0.7, 0.8] })), drops: boil(0.3, 1.25),
  },
];

const inEveryDirection = ({ root, take, parts }, poses) => ({ root, parts, frames: poses.length, turns: true, pose: (frame) => take(poses[frame]) });

/** One picture of it: how it walks, how it boils over, and how it charges when it is played. */
export const sopeira = async (url) => inEveryDirection(await tureen(url), [...Array.from({ length: CRAWL }, (_, i) => crawl(i / CRAWL)), ...ACTS]);
