// The Lebre Remendada: the rag hare of Tripo, unpicked and sewn again. It has a coat of old plush with
// patches on its back too, one eye that burns, longer ears, legs and arms, and a big hook for each paw.
// It goes on both feet, in short hops, and all of it that hangs comes late: ears, hooks and tail.
import * as THREE from 'three';
import { between, cellAt, clamp, cycle, dye, Figure, grime, joint, late, lay, lerp, smoothstep, supple, swing, vec } from './figure.mjs';
import { ball, box, button, cord, fuse, piece, TAU } from './kit.mjs';

/** Height in the game of what was 1 in the file, before its head and its ears grow. */
const TALL = 1.95;

const PLUSH = [dye(0x6b4527), dye(0xecc38e)];
const TEAL = [dye(0x1c4a50), dye(0x93d0c8)];
const WINE = [dye(0x5a1530), dye(0xd05676)];
const MUSTARD = [dye(0x7a4d14), dye(0xf5c65a)];
const CREAM = [dye(0x8f7350), dye(0xfff4d6)];
const ROSE = [dye(0x7d3436), dye(0xf2b39c)];
const LEATHER = [dye(0x2a1514), dye(0xa85c40)];
const INK = dye(0x1c1118);
const THREAD = dye(0xeedfb8);
const AMBER = 0xffa51f;
const STEEL = 0xc3cad0;

/** The bones of the file: from where to where each piece of it goes, and how thick it is there. */
const SKULL = vec(0.07, 0.66, 0.075);
const BONES = {
  head: [SKULL, SKULL, 0.155],
  ear0: [vec(0, 0.825, 0.095), vec(-0.13, 0.96, 0.125), 0.05],
  ear1: [vec(0.165, 0.825, 0.055), vec(0.26, 0.962, -0.01), 0.05],
  torso: [vec(-0.03, 0.42, -0.04), vec(-0.03, 0.42, -0.04), 0.16],
  tail: [vec(-0.215, 0.42, -0.23), vec(-0.215, 0.42, -0.23), 0.055],
  upper0: [vec(-0.1, 0.557, 0.02), vec(-0.17, 0.549, 0.07), 0.035],
  fore0: [vec(-0.17, 0.549, 0.07), vec(-0.22, 0.545, 0.125), 0.035],
  hand0: [vec(-0.27, 0.543, 0.185), vec(-0.27, 0.543, 0.185), 0.05],
  upper1: [vec(0.13, 0.484, 0.02), vec(0.207, 0.463, 0.012), 0.035],
  fore1: [vec(0.207, 0.463, 0.012), vec(0.285, 0.46, 0.055), 0.035],
  hand1: [vec(0.34, 0.464, 0.075), vec(0.34, 0.464, 0.075), 0.05],
  thigh0: [vec(-0.15, 0.33, -0.04), vec(-0.274, 0.26, 0.06), 0.045],
  shin0: [vec(-0.274, 0.26, 0.06), vec(-0.305, 0.12, 0.01), 0.04],
  boot0: [vec(-0.31, 0.06, 0.01), vec(-0.41, 0.045, 0.06), 0.05],
  thigh1: [vec(0.115, 0.31, -0.07), vec(0.197, 0.252, -0.045), 0.045],
  shin1: [vec(0.197, 0.252, -0.045), vec(0.155, 0.12, -0.11), 0.04],
  boot1: [vec(0.15, 0.06, -0.11), vec(0.27, 0.045, -0.07), 0.05],
};
/** Where the tip of each boot of the file points to. */
const SPLAY = [-0.66, 1.15];

/** The head of the file looks aside and leans: this brings a place of it to a head that looks ahead, with its middle on 0. */
const FACE = new THREE.Matrix4().makeRotationZ(0.155).multiply(new THREE.Matrix4().makeRotationY(-0.33)).multiply(new THREE.Matrix4().makeTranslation(-SKULL.x, -SKULL.y, -SKULL.z));

/** How far a place is from a line from one point to another. */
function away(p, from, to) {
  const way = to.clone().sub(from);
  const t = way.lengthSq() ? clamp(p.clone().sub(from).dot(way) / way.lengthSq(), 0, 1) : 0;
  return p.distanceTo(from.clone().addScaledVector(way, t));
}
function partOf(x, y, z) {
  const p = vec(x, y, z);
  let [least, name] = [Infinity, null];
  for (const [part, [from, to, thick]] of Object.entries(BONES)) {
    const far = away(p, from, to) - thick;
    if (far < least) [least, name] = [far, part];
  }
  // The claws of the file are lost from as far as the game looks: it gets hooks. And new buttons for eyes.
  if (name.startsWith('hand') && least > 0.011) return null;
  if (name === 'head') {
    const q = p.clone().applyMatrix4(FACE);
    if (q.z > 0.05 && q.length() > 0.146 && Math.min(Math.hypot(q.x + 0.079, q.y - 0.016), Math.hypot(q.x - 0.078, q.y - 0.008)) < 0.052) return null;
  }
  // Its ruff stays on the shoulders.
  return name === 'head' && y < 0.57 && least > 0.003 ? 'torso' : name;
}

// ---------------------------------------------------------------- its cloth

/** Its grin is high on its face, or who looks from above would not see it. */
const GRIN = [[-0.128, 0], [-0.1, -0.034], [-0.055, -0.058], [0, -0.067], [0.055, -0.058], [0.1, -0.034], [0.128, 0]];
const STITCHES = [[-0.112, -0.02, 0.9], [-0.072, -0.05, 0.45], [0.072, -0.05, -0.45], [0.112, -0.02, -0.9]].map(([x, y, turn]) => [[x - 0.026 * Math.sin(turn), y - 0.026 * Math.cos(turn)], [x + 0.026 * Math.sin(turn), y + 0.026 * Math.cos(turn)]]);
function offLine(x, y, points) {
  let least = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
    least = Math.min(least, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
  }
  return least;
}

const ramp = (colour, [dark, pale], light) => colour.copy(dark).lerp(pale, clamp(light, 0, 1));
/** What each part is sewn of: the cloth that most of it has, and the others. size: of its patches. */
const CLOTHS = {
  head: { size: 0.17, of: [TEAL, PLUSH, PLUSH, WINE, PLUSH] }, ear: { size: 0.15, of: [PLUSH, PLUSH, PLUSH, WINE] },
  torso: { size: 0.14, of: [PLUSH, PLUSH, WINE, TEAL, MUSTARD] }, upper: { size: 0.3, of: [TEAL] }, fore: { size: 0.3, of: [TEAL] }, thigh: { size: 0.12, of: [WINE, WINE, MUSTARD] },
};
/** How far it is from where the bones of a part begin, along them: 0 to 1. */
function share(p, [from, to]) {
  const way = to.clone().sub(from);
  return p.clone().sub(from).dot(way) / way.lengthSq();
}

function sew(p, colour) {
  const { x, y, z } = p;
  const { h, s, l } = colour.getHSL({});
  const name = partOf(x, y, z) ?? 'hand';
  const part = name.replace(/\d/, '');
  const dirt = grime(p, 0.05);
  if (part === 'boot') return ramp(colour, LEATHER, l * 2.1 - 0.2 * dirt);
  if (part === 'hand' || part === 'tail') return ramp(colour, CREAM, 0.25 + l * 1.15 - 0.35 * dirt);
  const q = p.clone().applyMatrix4(FACE);
  // Its face is another cloth, sewn on the plush all around.
  const rim = q.z - 0.028 - 0.012 * Math.sin(Math.atan2(q.y, q.x) * 5);
  if (part === 'head' && rim > 0) {
    ramp(colour, CREAM, 0.6 + l * 0.75 - 0.28 * dirt * smoothstep(-q.y, -0.06, 0.12));
    const line = Math.min(offLine(q.x, q.y, GRIN) - 0.011, ...STITCHES.map((points) => offLine(q.x, q.y, points) - 0.0068));
    if (q.z > 0.06) colour.lerp(INK, 1 - smoothstep(line, -0.002, 0.002));
    return colour.lerp(INK, 0.75 * (1 - smoothstep(rim, 0.004, 0.012)));
  }
  // The straw it is stuffed with, and what its ears have inside.
  if (part === 'torso' && s > 0.3 && h > 0.08 && h < 0.17 && z > 0.05) return ramp(colour, MUSTARD, l * 2);
  if (part === 'torso' && s < 0.3 && l > 0.42 && (z > 0.03 || y > 0.5)) return ramp(colour, CREAM, 0.1 + l * 1.15 - 0.3 * dirt);
  if (part === 'ear' && l > 0.3 && (h < 0.09 || h > 0.95) && s > 0.12) return ramp(colour, ROSE, l * 1.25);
  // Striped stockings, so that its legs are seen when they pass.
  if (part === 'shin') return ramp(colour, Math.floor(share(p, BONES[name]) * 3.4 + 0.2) % 2 ? WINE : CREAM, 0.4 + l * 1.1 - 0.25 * dirt);
  // The rest is plush and patches, each one with its seam; what the file left grey is sewn too.
  const { size, of } = CLOTHS[part];
  const { edge, which } = cellAt(p, size);
  const other = of[Math.floor(which * of.length * 0.9999)];
  ramp(colour, other, 0.3 + l * 1.45 - 0.3 * dirt);
  if (of.length < 2) return colour;
  // A dark seam, and the stitches that go over it.
  colour.lerp(INK, 0.75 * (1 - smoothstep(edge, 0.003, 0.01)));
  if (edge < 0.017 && cellAt(p, 0.027).which > 0.66) colour.lerp(THREAD, 0.8);
  return colour;
}

// ---------------------------------------------------------------- its joints

/** Lengths of the limbs, longer than in the file. */
const UPPER = 0.145;
const FORE = 0.155;
const THIGH = 0.185;
const SHIN = 0.175;
/** How much its head and its ears grow. */
const HEAD = 1.2;
const EAR = 1.22;
/** The middle of the hips, and from there the neck, the shoulders, the legs and the tail. */
const PELVIS = vec(-0.03, 0.315, -0.045);
const NECK = vec(0, 0.225, 0.035);
const SHOULDERS = [vec(-0.118, 0.19, 0.03), vec(0.118, 0.19, 0.03)];
const HIPS = [vec(-0.082, 0.012, 0.005), vec(0.082, 0.012, 0.005)];
const SCUT = vec(0, 0.055, -0.155);
/** How high the hips are when it stands, and the ankles when the boots are flat on the ground. */
const STANDS = 0.355;
const SOLE = 0.1;

/** A hook for a hand that hangs from its wrist: down, around and up again to its point. */
const hook = () => fuse([
  piece(cord([[0, -0.03, -0.004], [0, -0.1, -0.012], [0, -0.165, 0.002], [0, -0.203, 0.045], [0, -0.19, 0.1], [0, -0.14, 0.127], [0, -0.095, 0.122]], (t) => 0.022 * (1 - 0.7 * smoothstep(t, 0.55, 1)), { along: 40, across: 9 }), STEEL, { shine: 0.75 }),
  piece(new THREE.TorusGeometry(0.026, 0.0085, 7, 18).rotateX(Math.PI / 2), 0x6b3a22, { at: [0, -0.052, -0.004] }),
]);
/** A ball where a limb bends, so that it never opens. */
const pad = (size, colour) => fuse([piece(ball(14), colour, { scale: size })]);

const lit = (mesh, glow) => {
  const finish = mesh.geometry.getAttribute('finish');
  const colour = mesh.geometry.getAttribute('color');
  // The holes and the thread of the button stay dark.
  for (let i = 0; i < finish.count; i++) if (colour.getX(i) > 0.4) finish.setY(i, glow);
  return mesh;
};
/** Its eyes: one button burns, and the other is only a button. Two teeth, that no hare has so long. */
const eyes = () => [
  lit(fuse(button(0.064, AMBER, 0x2a1217, { at: [-0.079, 0.048, 0.143], turn: [-0.28, -0.46, 0] })), 0.75),
  fuse(button(0.054, 0x2a2430, 0xeedfb8, { at: [0.079, 0.042, 0.143], turn: [-0.24, 0.46, 0] })),
  fuse([[-0.02, -0.089, 0.05, -0.06], [0.0185, -0.086, 0.042, 0.06]].map(([x, y, long, roll]) => piece(box(), 0xf1e3bd, { at: [x, y, 0.128], turn: [0.5, 0, roll], scale: [0.034, long, 0.016], shine: 0.35 }))),
];

async function hare(url) {
  const figure = await Figure.load(url);
  figure.repaint(sew);
  const parts = Object.fromEntries(Object.entries(figure.cut(partOf)).map(([name, g]) => [name, figure.mesh(g)]));
  const root = new THREE.Group();
  root.scale.setScalar(TALL);

  /** A limb from one joint of the file to the next, hung on 0 along -y with its front to +z, and as long as told. */
  const limb = (name, long, thick = 1) => {
    const [from, to] = BONES[name];
    const up = to.clone().sub(from).normalize().negate();
    const front = vec(0, 0, 1).addScaledVector(up, -up.z).normalize();
    const matrix = new THREE.Matrix4().makeBasis(vec().crossVectors(up, front), up, front).transpose();
    parts[name].geometry.translate(-from.x, -from.y, -from.z).applyMatrix4(matrix).scale(thick, long / from.distanceTo(to), thick);
    return parts[name];
  };
  const from = (mesh, p) => {
    mesh.geometry.translate(-p.x, -p.y, -p.z);
    return mesh;
  };

  const hips = joint(root);
  const trunk = joint(hips, from(parts.torso, PELVIS));
  const scut = joint(hips, from(parts.tail, BONES.tail[0]));
  const head = joint(hips);
  const skull = joint(head, parts.head, ...eyes());
  parts.head.geometry.applyMatrix4(FACE);
  skull.position.set(-0.012, 0.125, 0.045);
  head.scale.setScalar(HEAD);
  const ears = [0, 1].map((side) => {
    const mesh = parts[`ear${side}`];
    const [low, high] = BONES[`ear${side}`].slice(0, 2).map((p) => p.clone().applyMatrix4(FACE));
    const straight = new THREE.Quaternion().setFromUnitVectors(high.clone().sub(low).normalize(), vec(0, 1, 0));
    mesh.geometry.applyMatrix4(FACE);
    from(mesh, low);
    mesh.geometry.applyQuaternion(straight).translate(0, 0.045, 0).scale(1.12, EAR, 1.12);
    const group = joint(skull, mesh, pad(0.044, 0xc79f70));
    // Its root goes into the head.
    group.position.copy(low).multiplyScalar(0.8);
    return { group, bend: supple(mesh) };
  });
  const arms = [0, 1].map((side) => ({
    upper: joint(root, limb(`upper${side}`, UPPER), pad(0.036, 0x4f8d8c)),
    fore: joint(root, limb(`fore${side}`, FORE), pad(0.033, 0x4f8d8c)),
    hand: joint(root, from(parts[`hand${side}`], BONES[`hand${side}`][0]), hook()),
  }));
  const legs = [0, 1].map((side) => ({
    thigh: joint(root, limb(`thigh${side}`, THIGH, 1.08), pad(0.05, 0x9c3a56)),
    shin: joint(root, limb(`shin${side}`, SHIN, 1.05), pad(0.044, 0x9c3a56)),
    boot: joint(root, from(parts[`boot${side}`], BONES[`boot${side}`][0])),
  }));
  legs.forEach(({ boot }, side) => boot.children[0].geometry.translate(0, 0.06 - SOLE, 0).rotateY(-SPLAY[side]).scale(1.12, 1, 1.16));

  /**
   * at: where its hips are, from where they stand; body and head: [pitch, yaw, roll] of each one, over what holds
   * it; stretch: how long its body is, thinner when longer. ears: { back, side, curl, fold } of each one: how it
   * leans, how it bends all along, and how its upper half falls. arms: { wrist, elbow (the side it bends to), way
   * (where its hook hangs to), front }, from the shoulder. legs: { ankle, knee, tilt, out }, on the root.
   */
  function take({ at = [0, 0, 0], body = [0, 0, 0], stretch = 1, head: face = [0, 0, 0], ears: heard, arms: held, legs: feet, tail = 0 }) {
    hips.position.set(at[0], STANDS + at[1], at[2]);
    hips.rotation.set(...body);
    const thin = 1 / Math.sqrt(stretch);
    trunk.scale.set(thin, stretch, thin);
    const on = (p) => vec(p.x * thin, p.y * stretch, p.z * thin);
    scut.position.copy(on(SCUT));
    scut.rotation.set(tail, 0, 0);
    head.position.copy(on(NECK));
    head.rotation.set(...face);
    heard.forEach(({ back = 0, side = 0, curl = 0, fold = 0 }, i) => {
      const { group, bend } = ears[i];
      const way = i ? 1 : -1;
      group.rotation.set(-back, 0, -way * side);
      // Its spine, laid step by step: it leans more and more, and falls where it is folded.
      const [steps, long] = [24, 0.215 * EAR];
      const spine = [[0, 0, 0]];
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps;
        const angle = -curl * t + fold * smoothstep(t, 0.4, 0.62);
        const [y, z] = spine[k];
        spine.push([y + (Math.cos(angle) * long) / steps, z + (Math.sin(angle) * long) / steps, angle]);
      }
      bend((p, n) => {
        const t = clamp(p.y / long, 0, 0.999) * steps;
        const k = Math.floor(t);
        const [y, z] = [0, 1].map((c) => lerp(spine[k][c], spine[k + 1][c], t - k));
        const angle = spine[k + 1][2];
        const [over, deep] = [p.y - clamp(p.y, 0, long), p.z];
        swing(vec(), n, 'x', angle);
        p.y = y + over * Math.cos(angle) - deep * Math.sin(angle);
        p.z = z + over * Math.sin(angle) + deep * Math.cos(angle);
      });
    });
    root.updateMatrixWorld(true);
    const place = (group, p) => p.clone().applyMatrix4(group.matrixWorld).divideScalar(TALL);
    held.forEach(({ wrist, elbow, way, front = [0, 0, 1] }, side) => {
      const { upper, fore, hand } = arms[side];
      const shoulder = place(hips, on(SHOULDERS[side]));
      const goal = shoulder.clone().add(vec(...wrist));
      const bend = between(shoulder, goal, UPPER, FORE, vec(...elbow));
      const end = bend.clone().addScaledVector(goal.sub(bend).normalize(), FORE);
      lay(upper, shoulder, bend.clone().sub(shoulder), vec(...front));
      lay(fore, bend, end.clone().sub(bend), vec(...front));
      lay(hand, end.clone().addScaledVector(end.clone().sub(bend).normalize(), 0.03), vec(...way), vec(...front));
    });
    feet.forEach(({ ankle, knee = [0, 0, 1], tilt = 0, out = 0, roll = 0 }, side) => {
      const { thigh, shin, boot } = legs[side];
      const top = place(hips, HIPS[side]);
      const bend = between(top, vec(...ankle), THIGH, SHIN, vec(...knee));
      const end = bend.clone().addScaledVector(vec(...ankle).sub(bend).normalize(), SHIN);
      lay(thigh, top, bend.clone().sub(top), vec(...knee));
      lay(shin, bend, end.clone().sub(bend), vec(...knee));
      boot.position.copy(end);
      boot.rotation.set(tilt, out, roll);
    });
  }
  return { root, take, parts };
}

// ---------------------------------------------------------------- how it moves

/** Heights it covers with one hop, and the share of it that its boots are on the ground. */
export const STRIDE = 0.86;
export const DOWN = 0.42;
const REACH = (STRIDE * DOWN) / 2;
/** How far its toes are from its ankle. */
const TOES = 0.12;

/** A boot at a time of the hop, 0 when it lands: it stays, rolls to its toes, is left behind, and is thrown ahead. */
function hopping(time) {
  const t = cycle(time);
  if (t < DOWN) {
    const tilt = 0.85 * smoothstep(t, DOWN * 0.55, DOWN);
    return { ahead: REACH - STRIDE * t + TOES * (1 - Math.cos(tilt)), up: TOES * Math.sin(tilt), tilt };
  }
  const v = (t - DOWN) / (1 - DOWN);
  return {
    ahead: lerp(-REACH, REACH, smoothstep(v, 0.12, 0.9)) - 0.05 * Math.sin(Math.PI * smoothstep(v, 0, 0.45)),
    up: 0.085 * (1 - v) ** 2 + 0.1 * Math.sin(Math.PI * v) ** 0.8,
    tilt: lerp(1.05, -0.38, smoothstep(v, 0.1, 0.75)) + 0.3 * smoothstep(v, 0.85, 1),
  };
}
/** How deep it sinks on its legs, from 0 to 1, a little after it lands. */
const sinks = (time) => (cycle(time) < DOWN ? Math.sin(Math.PI * (cycle(time) / DOWN) ** 0.7) : 0);
/** What presses it down: all of its weight and more when it is on the ground, and nothing in the air. */
const press = (time) => (cycle(time) < DOWN * 0.95 ? 1 : 0);
const loose = {
  ears: late(press, 1.5, 0.3), tips: late(press, 1.2, 0.22), arms: late(press, 1.25, 0.32), hooks: late(press, 1.1, 0.2),
  nod: late(sinks, 1.9, 0.3), tail: late(press, 2.6, 0.2),
};

export function hop(share) {
  // One boot is always a little before the other: nobody sewed it straight.
  const feet = [hopping(share + 0.025), hopping(share - 0.025)];
  const deep = sinks(share);
  const air = cycle(share) < DOWN ? 0 : Math.sin((Math.PI * (cycle(share) - DOWN)) / (1 - DOWN));
  const [ears, tips, arms, hooks] = ['ears', 'tips', 'arms', 'hooks'].map((name) => loose[name](share));
  return {
    at: [0, 0.03 - 0.115 * deep + 0.02 * air, 0.02 * Math.cos(TAU * (share - 0.05))],
    body: [0.34 + 0.34 * deep - 0.1 * air, 0.05 * Math.sin(TAU * share), 0.045 * Math.sin(TAU * (share + 0.1))],
    stretch: 1.04 - 0.16 * deep + 0.05 * air,
    head: [-0.62 - 0.42 * loose.nod(share), 0, 0.13 + 0.07 * Math.sin(TAU * (share + 0.2))],
    ears: [
      { back: 0.05 + 0.5 * ears, side: 0.24 + 0.16 * ears, curl: 0.1 + 1.05 * tips },
      { back: 0.05 + 0.42 * ears, side: 0.3 + 0.2 * ears, curl: 0.1 + 0.2 * tips, fold: 0.95 + 1.35 * tips },
    ],
    arms: [-1, 1].map((way) => ({
      wrist: [way * (0.135 + 0.03 * arms), 0.06 - 0.17 * arms, 0.24 - 0.09 * arms], elbow: [way, -0.35, -0.6],
      way: [way * (0.2 + 0.2 * hooks), -0.45 - 0.5 * hooks, 0.95 - 0.75 * hooks],
    })),
    legs: feet.map(({ ahead, up, tilt }, i) => {
      const way = i ? 1 : -1;
      return { ankle: [way * 0.1, SOLE + up, ahead], knee: [way * 0.3, 0, 1], tilt, out: way * 0.2 };
    }),
    tail: -0.5 + 0.9 * loose.tail(share),
  };
}

const both = (make) => [-1, 1].map(make);
const HOPS = 8;
/** The leap, act by act. The game lifts it from the ground and shakes it while it aims. */
const LEAP = [
  // It gathers itself, with its eye on the place.
  {
    at: [0, -0.1, -0.03], body: [0.72, 0, 0.03], stretch: 0.92, head: [-0.95, 0, 0.12],
    ears: [{ back: 0.8, side: 0.3, curl: 0.5 }, { back: 0.7, side: 0.32, curl: 0.4, fold: 1.1 }],
    arms: both((way) => ({ wrist: [way * 0.17, -0.09, 0.02], elbow: [way, 0.1, -0.7], way: [way * 0.4, -0.8, 0.2] })),
    legs: both((way) => ({ ankle: [way * 0.115, SOLE, 0.01], knee: [way * 0.5, 0, 1], out: way * 0.3 })), tail: -0.4,
  },
  // As low as it goes, ears flat, hooks drawn back.
  {
    at: [0, -0.165, -0.06], body: [1.0, 0, 0.04], stretch: 0.84, head: [-1.22, 0, 0.18],
    ears: [{ back: 1.35, side: 0.22, curl: 0.35 }, { back: 1.25, side: 0.24, curl: 0.3, fold: 0.3 }],
    arms: both((way) => ({ wrist: [way * 0.19, 0.02, -0.14], elbow: [way, 0.5, -0.3], way: [way * 0.55, -0.25, -0.8] })),
    legs: both((way) => ({ ankle: [way * 0.125, SOLE, 0.02], knee: [way * 0.6, 0, 1], out: way * 0.35 })), tail: -0.9,
  },
  // Let go: as long as it can be, hooks first.
  {
    at: [0, 0.04, 0.02], body: [0.85, 0, 0], stretch: 1.24, head: [-0.8, 0, 0.05],
    ears: [{ back: 1.15, side: 0.16, curl: 0.55 }, { back: 1.05, side: 0.2, curl: 0.55, fold: 0 }],
    arms: both((way) => ({ wrist: [way * 0.09, 0.05, 0.28], elbow: [way, 0.1, -0.2], way: [way * 0.1, 0.15, 1] })),
    legs: both((way) => ({ ankle: [way * 0.08, 0.19 + 0.03 * way, -0.27], knee: [way * 0.3, -0.4, 0.8], tilt: 1.35, out: way * 0.1 })), tail: 0.5,
  },
  // Over the place: boots down, hooks up, ears left behind in the air.
  {
    at: [0, 0.03, -0.02], body: [0.1, 0, -0.03], stretch: 1.08, head: [-0.15, 0, 0.1],
    ears: [{ back: -0.05, side: 0.3, curl: -0.25 }, { back: 0, side: 0.36, curl: -0.3, fold: 0 }],
    arms: both((way) => ({ wrist: [way * 0.15, 0.22, 0.09], elbow: [way, 0.1, -0.5], way: [way * 0.35, 0.75, 0.6] })),
    legs: both((way) => ({ ankle: [way * 0.125, 0.13 + 0.02 * way, 0.13], knee: [way * 0.5, 0.3, 1], tilt: -0.45, out: way * 0.25 })), tail: 0.7,
  },
  // Flat on the ground for a moment, both hooks in it, and its ears come down last.
  {
    at: [0, -0.18, 0], body: [1.02, 0, 0], stretch: 0.74, head: [-0.98, 0, 0.05],
    ears: [{ back: -0.55, side: 0.75, curl: -1.1 }, { back: -0.45, side: 0.8, curl: -1.2, fold: 0 }],
    arms: both((way) => ({ wrist: [way * 0.13, -0.16, 0.19], elbow: [way, 0.7, -0.2], way: [way * 0.15, -1, 0.15] })),
    legs: both((way) => ({ ankle: [way * 0.175, SOLE, 0], knee: [way, 0, 0.9], out: way * 0.6 })), tail: 0.9,
  },
  // Out of breath: it hangs from its own shoulders, and one ear covers half of its face.
  ...[0, 1].map((breath) => ({
    at: [0, -0.085 + 0.03 * breath, -0.02], body: [0.78 - 0.14 * breath, 0, -0.04], stretch: 0.92 + 0.1 * breath, head: [-0.72 + 0.1 * breath, 0.1, 0.24 - 0.05 * breath],
    ears: [{ back: 0.15, side: 0.6, curl: 0.9 - 0.15 * breath, fold: 0 }, { back: -0.1, side: 0.42, curl: 0.1, fold: 2.45 - 0.2 * breath }],
    arms: both((way) => ({ wrist: [way * 0.08, -0.255 + 0.015 * breath, 0.08], elbow: [way, -0.2, -0.5], way: [way * 0.08, -1, 0.12 + 0.1 * breath] })),
    legs: both((way) => ({ ankle: [way * 0.12, SOLE, 0.01 * way], knee: [way * 0.4, 0, 1], out: way * 0.35 })), tail: 0.6 - 0.3 * breath,
  })),
];

const inEveryDirection = ({ root, take, parts }, poses) => ({ root, parts, frames: poses.length, turns: true, pose: (frame) => take(poses[frame]) });

/** Two pictures of it: how it goes about, and the leap, which takes more room. */
export const lebre = async (url) => inEveryDirection(await hare(url), Array.from({ length: HOPS }, (_, i) => hop(i / HOPS)));
export const lebreSalto = async (url) => inEveryDirection(await hare(url), LEAP);
