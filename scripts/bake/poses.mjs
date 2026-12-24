// What the hero does, as poses of the puppet in body.mjs. phase goes from 0 to 1 in each turn.
import * as THREE from 'three';
import { vec, X, Y, Z } from './body.mjs';

const TAU = Math.PI * 2;
const wave = (phase, late = 0) => Math.sin((phase - late) * TAU);
const { lerp, clamp, degToRad } = THREE.MathUtils;

/** The ankle, seen from the ball of the foot, when the foot is flat. */
export const ANKLE = { back: 0.14, up: 0.18 };

/**
 * The run. A foot is on the ground during this share of the turn, and moves back exactly as far
 * as the ground does: STRIDE is what a whole turn covers.
 */
export const STRIDE = 2.14;
const GROUNDED = 0.28;
const LANDS_AT = 0.3;

/** Where the ball of a grounded foot takes the ankle, with the heel this high. */
const overBall = (z, pitch) => {
  const a = degToRad(pitch);
  return [z - ANKLE.back * Math.cos(a) + ANKLE.up * Math.sin(a), ANKLE.up * Math.cos(a) + ANKLE.back * Math.sin(a)];
};
/** Ankle ahead of the hips, its height and the pitch of the foot, while the foot is in the air. */
const SWING = [
  [0.14, -0.36, 0.4, 80],
  [0.34, -0.1, 0.42, 62],
  [0.55, 0.2, 0.38, 14],
  [0.8, 0.3, 0.25, -12],
];

/** One foot in the run: [ahead, up, pitch] for its own phase, 0 when it lands. */
export function runningFoot(phase) {
  const heel = (share) => lerp(-6, 0, clamp(share * 5, 0, 1)) + 56 * clamp((share - 0.35) / 0.65, 0, 1) ** 1.6;
  if (phase < GROUNDED) {
    const pitch = heel(phase / GROUNDED);
    return [...overBall(LANDS_AT - phase * STRIDE, pitch), pitch];
  }
  const ends = [heel(1), heel(0)].map((pitch, i) => [i, ...overBall(LANDS_AT - (1 - i) * GROUNDED * STRIDE, pitch), pitch]);
  const keys = [ends[0], ...SWING, ends[1]];
  // It leaves the ground and comes back to it at the speed of the ground.
  const ground = -STRIDE * (1 - GROUNDED);
  const slope = (i, c) => {
    if (i === 0) return [ground * 0.9, 0.9, 140][c - 1];
    if (i === keys.length - 1) return [ground * 0.8, -0.5, 40][c - 1];
    return (keys[i + 1][c] - keys[i - 1][c]) / (keys[i + 1][0] - keys[i - 1][0]);
  };
  const t = (phase - GROUNDED) / (1 - GROUNDED);
  const at = Math.min(keys.length - 2, Math.max(0, keys.findLastIndex(([start]) => start <= t)));
  const [a, b] = [keys[at], keys[at + 1]];
  const width = b[0] - a[0];
  const s = (t - a[0]) / width;
  return [1, 2, 3].map((c) => {
    const [from, to] = [slope(at, c) * width, slope(at + 1, c) * width];
    return (
      (2 * s ** 3 - 3 * s ** 2 + 1) * a[c] + (s ** 3 - 2 * s ** 2 + s) * from + (3 * s ** 2 - 2 * s ** 3) * b[c] + (s ** 3 - s ** 2) * to
    );
  });
}

/** The left foot lands at phase 0 and the right one half a turn later. */
export function run(body, phase, { armed = false } = {}) {
  body.reset();
  const middle = GROUNDED / 2;
  const bounce = -Math.cos((phase - middle) * 2 * TAU); // lowest in the middle of each step
  const twist = Math.cos((phase - 0.02) * TAU); // 1 with the left leg ahead
  body.move('Hip', 0, 0.045 * bounce - 0.03, 0);
  body.turn('Hip', X, 8);
  body.turn('Hip', Y, -9 * twist);
  body.turn('Hip', Z, 3.5 * Math.cos((phase - middle) * TAU));
  for (const [side, late] of [[1, 0], [-1, 0.5]]) {
    const [ahead, up, pitch] = runningFoot((phase + late) % 1);
    body.leg(side, vec(side * 0.1, up, ahead), pitch, 4);
  }
  body.turn('Waist', X, 3 - 2 * bounce);
  body.turn('Waist', Y, 14 * twist);
  body.turn('Spine02', Y, 8 * Math.cos((phase - 0.05) * TAU));
  body.turn('Spine02', Z, -3 * Math.cos((phase - middle) * TAU));
  // The head keeps looking ahead, a little late in the bounce.
  body.turn('NeckTwist01', Y, -12 * twist);
  body.turn('Head', X, -13 + 3 * Math.cos((phase - middle - 0.07) * 2 * TAU));
  // Bent arms, each with the leg of the other side.
  for (const side of [1, -1]) {
    const swing = -side * Math.cos((phase - 0.04) * TAU) * (armed && side < 0 ? 0.45 : 1);
    const late = -side * Math.cos((phase - 0.1) * TAU) * (armed && side < 0 ? 0.45 : 1);
    body.arm(side, [0.55, -0.75, 0.75 * swing - 0.12], [0.12 - 0.1 * late, -0.12 + 0.42 * late, 0.8 + 0.25 * late]);
  }
  hands(body, 0.8);
}

/** The right hand always holds something. */
function hands(body, left) {
  body.grip(-1, 1);
  body.grip(1, left);
}

/** Standing, breathing. */
export function stand(body, phase) {
  body.reset();
  const breath = wave(phase);
  const late = wave(phase, 0.12);
  body.move('Hip', 0.012 * wave(phase, 0.25), -0.022 + 0.008 * breath, 0);
  body.turn('Hip', Y, -6);
  for (const side of [1, -1]) body.leg(side, vec(side * 0.17, ANKLE.up, side > 0 ? 0.03 : -0.03), 0, 16);
  body.turn('Waist', X, -1 - 1.2 * breath);
  body.turn('Waist', Y, 6);
  body.turn('Spine02', X, -1.5 * breath);
  body.move('L_Clavicle', 0, 0.012 * breath, 0);
  body.move('R_Clavicle', 0, 0.012 * breath, 0);
  body.turn('Head', X, -9 + 2 * late);
  body.turn('Head', Z, 2.5 * wave(phase, 0.25));
  body.arm(1, [0.62, -0.8, 0.02], [0.3 + 0.03 * late, -0.9, 0.28]);
  body.arm(-1, [0.6, -0.75, 0.15], [0.24 + 0.03 * late, -0.35 + 0.05 * late, 0.85]);
  hands(body, 0.8);
}

/**
 * The basic attacks, as moments of a movement that is played once. turn is the yaw of the hips and
 * of the chest over them, lean bends the chest, go takes the hips ahead and down, right and left are
 * the arms and feet how far ahead each ankle is, the left one first.
 */
const BLOWS = {
  // The lantern goes from behind to high ahead, as who throws its light.
  aprendiz: [
    { at: 0, turn: [-10, -16], lean: -3, go: [-0.03, -0.02], right: [[0.5, -0.7, -0.55], [0.35, -0.75, 0.1]], left: [[0.55, -0.6, 0.35], [0.1, -0.1, 0.9]], feet: [0.16, -0.12] },
    { at: 0.17, turn: [0, 0], lean: 3, go: [0.03, -0.035], right: [[0.4, -0.4, 0.55], [0.15, -0.1, 0.95]], left: [[0.65, -0.6, 0], [0.35, -0.3, 0.7]], feet: [0.18, -0.13] },
    { at: 0.33, turn: [9, 14], lean: 8, go: [0.075, -0.03], right: [[0.2, 0.2, 0.95], [0, 0.5, 0.85]], left: [[0.7, -0.55, -0.4], [0.5, -0.5, 0.3]], feet: [0.18, -0.15] },
    { at: 0.5, turn: [10, 16], lean: 7, go: [0.08, -0.025], right: [[0.15, 0.25, 0.95], [-0.05, 0.6, 0.8]], left: [[0.7, -0.55, -0.45], [0.5, -0.5, 0.2]], feet: [0.18, -0.15] },
    { at: 0.83, turn: [2, 5], lean: 3, go: [0.03, -0.02], right: [[0.4, -0.35, 0.65], [0.15, 0.05, 0.95]], left: [[0.62, -0.7, -0.15], [0.35, -0.75, 0.35]], feet: [0.16, -0.12] },
  ],
  // A blow from his right to his left. The next one is the same, backwards.
  espadachim: [
    { at: 0, turn: [-24, -30], lean: 3, go: [-0.02, -0.05], right: [[0.85, 0, -0.3], [0.85, 0.2, 0.05]], left: [[0.45, -0.35, 0.6], [-0.2, 0.05, 0.9]], feet: [0.22, -0.2] },
    { at: 0.17, turn: [-10, -10], lean: 7, go: [0.03, -0.07], right: [[0.8, -0.05, 0.35], [0.5, 0.05, 0.85]], left: [[0.6, -0.45, 0.35], [0.1, 0, 0.9]], feet: [0.23, -0.2] },
    { at: 0.33, turn: [12, 16], lean: 9, go: [0.08, -0.08], right: [[0.5, -0.1, 0.85], [-0.1, 0, 1]], left: [[0.75, -0.45, -0.15], [0.6, -0.2, 0.4]], feet: [0.24, -0.2] },
    { at: 0.5, turn: [20, 28], lean: 9, go: [0.1, -0.08], right: [[0.15, -0.1, 1], [-0.65, 0, 0.75]], left: [[0.8, -0.4, -0.5], [0.8, -0.25, -0.05]], feet: [0.24, -0.21] },
    { at: 0.67, turn: [21, 31], lean: 8, go: [0.1, -0.07], right: [[0.1, -0.12, 1], [-0.75, -0.05, 0.65]], left: [[0.8, -0.4, -0.55], [0.8, -0.3, -0.1]], feet: [0.24, -0.21] },
    { at: 0.83, turn: [18, 26], lean: 6, go: [0.08, -0.06], right: [[0.12, -0.2, 0.95], [-0.65, -0.05, 0.7]], left: [[0.8, -0.45, -0.45], [0.75, -0.35, 0]], feet: [0.24, -0.21] },
  ],
  // The staff goes up and then towards whoever the ember flies to.
  mago: [
    { at: 0, turn: [-8, -12], lean: -7, go: [-0.05, 0], right: [[0.55, -0.1, 0.25], [0.2, 0.75, 0.6]], left: [[0.55, -0.55, 0.45], [0, 0.1, 0.95]], feet: [-0.06, 0.12] },
    { at: 0.17, turn: [-14, -14], lean: 3, go: [0.03, -0.03], right: [[0.4, 0.1, 0.9], [0.1, 0.35, 0.95]], left: [[0.85, -0.2, 0.2], [0.7, 0.35, 0.6]], feet: [-0.1, 0.16] },
    { at: 0.33, turn: [-18, -18], lean: 8, go: [0.08, -0.04], right: [[0.35, 0.15, 1], [0.1, 0.2, 1]], left: [[0.9, 0.05, -0.2], [0.9, 0.45, 0.2]], feet: [-0.12, 0.18] },
    { at: 0.5, turn: [-18, -18], lean: 8, go: [0.08, -0.04], right: [[0.35, 0.18, 1], [0.1, 0.24, 1]], left: [[0.9, 0.1, -0.25], [0.9, 0.55, 0.1]], feet: [-0.12, 0.18] },
    { at: 0.83, turn: [-10, -9], lean: 1, go: [0.02, -0.02], right: [[0.5, -0.35, 0.6], [0.2, 0, 0.95]], left: [[0.75, -0.45, 0.05], [0.5, -0.1, 0.6]], feet: [-0.08, 0.13] },
  ],
  // The arrow has just left: he sways back with the hand flung behind, takes another one over the
  // shoulder, crouching, and rises pulling the string to the cheek.
  arqueiro: [
    { at: 0, turn: [28, 34], lean: -13, go: [-0.07, 0.01], right: [[0.8, 0.3, 0.55], [0.75, 0.35, 0.55]], left: [[0.95, 0.15, -0.45], [0.55, 0.45, -0.7]], feet: [-0.2, 0.22] },
    { at: 0.17, turn: [26, 28], lean: -6, go: [-0.04, -0.02], right: [[0.8, 0.12, 0.6], [0.8, 0.1, 0.6]], left: [[0.8, 0.65, -0.3], [0.1, 0.75, -0.65]], feet: [-0.2, 0.22] },
    { at: 0.33, turn: [18, 16], lean: 8, go: [0.03, -0.1], right: [[0.8, -0.35, 0.5], [0.65, -0.3, 0.7]], left: [[0.55, 0.85, 0.1], [-0.25, 0.1, -0.95]], feet: [-0.2, 0.22] },
    { at: 0.55, turn: [20, 20], lean: 6, go: [0.03, -0.09], right: [[0.8, -0.15, 0.6], [0.75, -0.05, 0.65]], left: [[0.45, -0.1, 0.85], [-0.75, 0.15, 0.65]], feet: [-0.2, 0.22] },
    { at: 0.83, turn: [28, 32], lean: -5, go: [-0.04, -0.03], right: [[0.82, 0.12, 0.58], [0.82, 0.12, 0.56]], left: [[0.95, 0.3, 0], [-0.85, 0.12, 0.42]], feet: [-0.2, 0.22] },
  ],
};

/** Every number of a movement at a moment, between the poses before and after it. */
function between(poses, share) {
  const next = Math.max(1, poses.findIndex(({ at }) => at >= share));
  const last = poses.at(-1);
  if (share >= last.at) return last;
  const [from, to] = [poses[next - 1], poses[next]];
  const t = THREE.MathUtils.smoothstep(share, from.at, to.at);
  const mix = (x, y) => (Array.isArray(x) ? x.map((value, i) => mix(value, y[i])) : lerp(x, y, t));
  return Object.fromEntries(Object.keys(from).map((key) => [key, mix(from[key], to[key])]));
}

export function attack(body, share, { who = 'aprendiz' } = {}) {
  body.reset();
  const { turn, lean, go, right, left, feet } = between(BLOWS[who], share);
  body.move('Hip', 0, go[1], go[0]);
  body.turn('Hip', Y, turn[0]);
  [1, -1].forEach((side, i) => body.leg(side, vec(side * 0.18, ANKLE.up, feet[i]), 0, 18));
  body.turn('Waist', Y, turn[1]);
  const chest = degToRad(turn[0] + turn[1]);
  body.turn('Waist', vec(Math.cos(chest), 0, -Math.sin(chest)), lean);
  // The face stays on whom he attacks.
  body.turn('Head', Y, -0.85 * (turn[0] + turn[1]));
  body.turn('Head', X, -7 - lean);
  body.arm(-1, ...right);
  body.arm(1, ...left);
  hands(body, who === 'mago' ? 0.1 : 0.7);
}
