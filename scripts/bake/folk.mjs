// What the people of Vila Retalho share: a head with a live face, arms and legs that bend, clothes
// wrapped around a round body and the seams of the attic. They are modelled in the units of the
// game, with their feet on 0, facing +z and with their right hand to -x, like the hero.
import * as THREE from 'three';
import { ball, cord, fuse, piece, place, TAU, warp } from './kit.mjs';

const { clamp, lerp } = THREE.MathUtils;
export const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export const INK = 0x2a1814;
export const CREAM = 0xf3e3c0;
const MOUTH = 0x5a1822;
const TONGUE = 0xdc6470;

/** Says the least light that a mesh gets: a face is never lost under a hat. */
export function clear(mesh, least = 0.8) {
  const { count } = mesh.geometry.getAttribute('position');
  mesh.geometry.setAttribute('least', new THREE.BufferAttribute(new Float32Array(count).fill(least), 1));
  return mesh;
}

/** Gives a mesh made of one piece the shape of another one with as many points. */
function reshape(mesh, g) {
  if (mesh.geometry.getAttribute('position')?.count !== g.getAttribute('position').count) mesh.geometry = g;
  else for (const name of ['position', 'normal']) mesh.geometry.getAttribute(name).copy(g.getAttribute(name)).needsUpdate = true;
}

/** Something soft that takes a new shape in every pose: shape makes it again, always with as many points. */
export function soft(shape) {
  const mesh = fuse([piece(ball(3), CREAM)]);
  mesh.geometry = new THREE.BufferGeometry();
  return { mesh, bend: (...where) => reshape(mesh, shape(...where)) };
}

/** Dashes of thread along some points. */
export function seam(points, many, { colour = CREAM, size = 0.012, long = 0.55, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : vec(...p))), closed);
  const length = curve.getLength() / many;
  const [up, turn] = [vec(0, 1, 0), new THREE.Quaternion()];
  return Array.from({ length: many }, (_, i) => {
    const t = (i + 0.5) / many;
    turn.setFromUnitVectors(up, curve.getTangentAt(t));
    const dash = piece(new THREE.CapsuleGeometry(size, length * long, 2, 6), colour);
    return dash.applyQuaternion(turn).translate(...curve.getPointAt(t).toArray());
  });
}

/**
 * The surface of a turned body. profile is what turned() takes, wide and deep how much it is
 * stretched. Gives a move for warp(): x goes around it from the middle of the chest, y is the
 * height and z how far out of it.
 */
export function around(profile, { wide = 1, deep = 1 } = {}) {
  const line = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(profile.length * 12);
  const radius = (y) => {
    let best = 0.01;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      if ((y - a.y) * (y - b.y) > 0) continue;
      best = Math.max(best, lerp(a.x, b.x, a.y === b.y ? 0 : (y - a.y) / (b.y - a.y)));
    }
    return best;
  };
  const move = (p) => {
    const r = radius(p.y);
    const angle = p.x / r;
    return p.set(Math.sin(angle) * (r + p.z) * wide, p.y, Math.cos(angle) * (r + p.z) * deep);
  };
  return { move, radius, at: (x, y, out = 0) => move(vec(x, y, out)), wrap: (...pieces) => warp(pieces, move) };
}

// ---------------------------------------------------------------- the face

/** Of each eye, around its middle and facing +z, for a hero-sized head. */
const EYES = {
  open: () => [
    piece(ball(18), INK, { scale: [0.046, 0.066, 0.03], shine: 1 }),
    piece(ball(8), 0xffffff, { at: [-0.014, 0.024, 0.0245], scale: [0.0155, 0.018, 0.009], glow: 0.7 }),
    piece(ball(6), 0xffffff, { at: [0.015, -0.028, 0.0235], scale: [0.007, 0.008, 0.006], glow: 0.35 }),
  ],
  closed: () => [piece(cord([[-0.052, 0.012, 0.004], [-0.027, -0.01, 0.017], [0, -0.017, 0.021], [0.027, -0.01, 0.017], [0.052, 0.012, 0.004]], 0.0115, { along: 18, across: 6 }), INK)],
  joy: () => [piece(cord([[-0.056, -0.022, 0.003], [-0.032, 0.022, 0.016], [0, 0.036, 0.02], [0.032, 0.022, 0.016], [0.056, -0.022, 0.003]], 0.0135, { along: 20, across: 6 }), INK)],
  wide: () => [
    piece(ball(20), 0xfff6e2, { scale: [0.072, 0.088, 0.03] }),
    piece(ball(12), INK, { at: [0, -0.004, 0.018], scale: [0.026, 0.032, 0.02], shine: 1 }),
    piece(ball(6), 0xffffff, { at: [-0.008, 0.01, 0.036], scale: [0.009, 0.01, 0.006], glow: 0.6 }),
  ],
};

/** The mouths, around their middle. */
const MOUTHS = {
  smile: () => [piece(cord([[-0.075, 0.016, 0], [-0.042, -0.014, 0.012], [0, -0.024, 0.016], [0.042, -0.014, 0.012], [0.075, 0.016, 0]], 0.0115, { along: 20, across: 6 }), INK)],
  small: () => [piece(cord([[-0.036, 0.006, 0], [0, -0.008, 0.01], [0.036, 0.006, 0]], 0.011, { along: 12, across: 6 }), INK)],
  sad: () => [piece(cord([[-0.06, -0.022, 0], [-0.03, 0.006, 0.012], [0, 0.014, 0.014], [0.03, 0.006, 0.012], [0.06, -0.022, 0]], 0.0115, { along: 20, across: 6 }), INK)],
  a: () => [
    piece(ball(18), INK, { scale: [0.07, 0.056, 0.016] }),
    piece(ball(18), MOUTH, { at: [0, 0, 0.005], scale: [0.058, 0.045, 0.016] }),
    piece(ball(12), TONGUE, { at: [0, -0.022, 0.011], scale: [0.037, 0.02, 0.013] }),
  ],
  e: () => [
    piece(ball(18), INK, { scale: [0.076, 0.036, 0.016] }),
    piece(ball(18), MOUTH, { at: [0, 0, 0.005], scale: [0.064, 0.026, 0.016] }),
    piece(ball(12), TONGUE, { at: [0, -0.013, 0.01], scale: [0.036, 0.011, 0.013] }),
  ],
  o: () => [
    piece(ball(16), INK, { scale: [0.039, 0.046, 0.016] }),
    piece(ball(16), MOUTH, { at: [0, 0, 0.005], scale: [0.028, 0.034, 0.016] }),
  ],
  grin: () => place(MOUTHS.laugh(), { scale: [0.7, 0.62, 1] }),
  laugh: () => [
    piece(warp(ball(22), (p) => { p.y = p.y > 0 ? p.y * 0.22 : p.y; })[0], INK, { at: [0, 0.018, 0], scale: [0.098, 0.105, 0.018] }),
    piece(warp(ball(22), (p) => { p.y = p.y > 0 ? p.y * 0.16 : p.y; })[0], MOUTH, { at: [0, 0.013, 0.006], scale: [0.083, 0.088, 0.018] }),
    piece(ball(14), TONGUE, { at: [0, -0.046, 0.013], scale: [0.05, 0.03, 0.014] }),
  ],
};

/**
 * A head around its middle, with half sizes size, that looks up a little: who sees it is above.
 * Points of the face are angles, aside to his left and up. Returns its group, on(aside, up) for
 * whoever adds hair or glasses, and show(), which takes one of EYES for each eye (or both), one of
 * MOUTHS and how much the brows go up and turn: over 0 they worry and under it they frown.
 */
export function head({
  size = [0.33, 0.335, 0.32], skin, blush = 0xe9806c, nose = [0.05, 0.045, 0.05], noseColour = skin, ears = 0.085,
  eye = {}, brow = {}, mouth = {}, cheek = {}, thick = {},
}) {
  const group = new THREE.Group();
  const EYE = { aside: 0.42, up: 0.06, big: 1, ...eye };
  const BROW = { aside: 0.44, up: 0.36, long: 0.1, thick: 0.02, colour: INK, ...brow };
  const MOUTH_AT = { up: -0.42, big: 1, where: null, ...mouth };
  const CHEEK = { aside: 0.78, up: -0.26, big: 1, ...cheek };
  const on = (aside, up, out = 0) => {
    const at = vec(Math.sin(aside) * Math.cos(up) * size[0], Math.sin(up) * size[1], Math.cos(aside) * Math.cos(up) * size[2]);
    const normal = vec(at.x / size[0] ** 2, at.y / size[1] ** 2, at.z / size[2] ** 2).normalize();
    return { at: at.addScaledVector(normal, out).toArray(), turn: [-Math.asin(normal.y), Math.atan2(normal.x, normal.z), 0] };
  };
  const sized = (pieces, big) => (big === 1 ? pieces : place(pieces, { scale: big }));
  group.add(clear(fuse([
    piece(warp(ball(36), (p) => {
      // Fuller below, where the cheeks are.
      const low = clamp(0.35 - p.y, 0, 1);
      p.x *= 1 + 0.07 * low * (1 - low);
      p.z *= 1 + 0.05 * low * (1 - low);
    })[0], skin, { scale: size }),
    [1, -1].map((side) => ears && [
      piece(ball(16), skin, { at: [side * size[0] * 0.98, -0.02, -0.01], scale: [ears * 0.62, ears, ears * 0.78] }),
      piece(ball(10), blush, { at: [side * (size[0] * 0.98 + ears * 0.34), -0.02, 0.02], scale: [ears * 0.3, ears * 0.55, ears * 0.42] }),
    ]).filter(Boolean),
    nose && piece(ball(16), noseColour, { ...on(0, -0.13, 0.012), scale: nose }),
    [1, -1].map((side) => piece(ball(16), blush, { ...on(side * CHEEK.aside, CHEEK.up, -0.004), scale: [0.062 * CHEEK.big, 0.043 * CHEEK.big, 0.014] })),
  ].filter(Boolean)), 0.72));

  const looks = [1, -1].map((side) => Object.fromEntries(Object.entries(EYES).map(([name, make]) => {
    const mesh = clear(fuse(place(sized(make(), EYE.big), on(side * EYE.aside, EYE.up))), 0.9);
    group.add(mesh);
    return [name, mesh];
  })));
  const says = Object.fromEntries(Object.entries(MOUTHS).map(([name, make]) => {
    const mesh = clear(fuse(place(sized(make(), MOUTH_AT.big), MOUTH_AT.where ?? on(0, MOUTH_AT.up, 0.002))), 0.9);
    group.add(mesh);
    return [name, mesh];
  }));
  const half = BROW.long / 2;
  const brows = [1, -1].map((side) => {
    const line = [[-half, -0.012, 0], [-half * 0.4, 0.01, 0.006], [half * 0.3, 0.012, 0.006], [half, -0.01, 0]];
    const mesh = clear(fuse([piece(cord(line, (t) => BROW.thick * (0.6 + 0.4 * Math.sin(Math.PI * t)), { along: 16, across: 7 }), BROW.colour, thick)]), 0.8);
    group.add(mesh);
    return { mesh, side };
  });

  return {
    group, on, size,
    show({ eyes = 'open', says: word = 'smile', brow: [raise, tilt] = [0, 0] } = {}) {
      const both = Array.isArray(eyes) ? eyes : [eyes, eyes];
      looks.forEach((look, i) => { for (const [name, mesh] of Object.entries(look)) mesh.visible = name === both[i]; });
      for (const [name, mesh] of Object.entries(says)) mesh.visible = name === word;
      brows.forEach(({ mesh, side }, i) => {
        // One that winks brings its brow down.
        const { at, turn } = on(side * BROW.aside, BROW.up + raise - (both[0] !== both[1] && both[i] === 'closed' ? 0.07 : 0), 0.012);
        mesh.position.set(...at);
        mesh.rotation.set(turn[0], turn[1], -side * tilt, 'YXZ');
      });
    },
  };
}

// ---------------------------------------------------------------- limbs

/** The elbow or the knee between two points: each half has its length, and it goes to where hint points. */
export function joint(from, to, hint, upper, lower) {
  const way = to.clone().sub(from);
  const far = clamp(way.length(), Math.abs(upper - lower) + 0.01, upper + lower - 0.005);
  way.normalize();
  const along = (upper ** 2 - lower ** 2 + far ** 2) / (2 * far);
  const out = hint.clone().addScaledVector(way, -hint.dot(way)).normalize();
  return from.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
}

/** An arm or a leg: a soft tube through three points. thick and colour are functions of its length. */
export const limb = (thick, colour, { along = 26, across = 12, ...finish } = {}) =>
  soft((a, b, c) => {
    const near = b.clone().lerp(a, 0.35);
    const past = b.clone().lerp(c, 0.35);
    return piece(cord([a, near, past, c], thick, { along, across }), typeof colour === 'function' ? (_, u) => colour(u) : colour, finish);
  });

/** A closed hand, with its fingers to +y, its back to +z and its thumb to the side. */
export const mitten = (colour, side, big = 1) => place([
  piece(ball(18), colour, { at: [0, 0.03, 0], scale: [0.082, 0.09, 0.07] }),
  [-0.045, 0, 0.045].map((x) => piece(ball(12), colour, { at: [x, 0.092, -0.012], scale: [0.034, 0.045, 0.045] })),
  piece(ball(12), colour, { at: [side * 0.082, 0.045, -0.02], scale: [0.032, 0.056, 0.035], turn: [0, 0, side * -0.5] }),
], { scale: big });

/** Turns a group so that its +y goes along a direction and its +z as close as it can to front. */
export function aim(group, along, front) {
  const y = along.clone().normalize();
  const x = y.clone().cross(front).normalize();
  if (x.lengthSq() < 0.5) x.set(1, 0, 0);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}

// ---------------------------------------------------------------- the whole person

const mixed = (a, b, t) => {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, t);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((value, i) => mixed(value, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    return Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => [key, mixed(a[key] ?? b[key], b[key] ?? a[key], t)]));
  }
  return t < 0.5 ? a : b;
};
/** A pose between two others. What cannot be mixed is of the closest one. */
export const between = (a, b, t) => mixed(a, b, t);

/** How everybody stands when a pose says nothing. Lengths are in units and turns in radians. */
export const STILL = {
  /** The whole person: yaw, and how far he is from his place. */
  yaw: 0, at: [0, 0, 0],
  /** The hips, from where they rest, and the body over them: leaning ahead, turned to his left, rolled to his right. */
  hips: [0, 0, 0], lean: 0, twist: 0, roll: 0,
  /** The head over the body: nods down, turns to his left, rolls to his right. */
  nod: 0, turn: 0, tip: 0,
  /** Feet: x, y and z from where they stand, and toes up. */
  left: [0, 0, 0, 0], right: [0, 0, 0, 0],
  face: {},
};

/**
 * Joins the parts of a person. body is modelled in its place, on its feet. Shoulders, hips and the
 * neck are points of it; hands are given by each pose in the space of the person, and the elbows
 * and the feet follow. Returns what moves: pose(p) with the fields of STILL plus handL, handR,
 * elbowL and elbowR.
 */
export function person({ body, neck, head: top, hip, shoulders, arms, legs = null, reach = [0.3, 0.3], stride = [0.2, 0.2] }) {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  const holder = new THREE.Group();
  root.add(hips);
  hips.add(holder);
  holder.position.y = -hip;
  holder.add(body, top.group);
  top.group.position.set(...neck);
  top.group.rotation.order = 'YXZ';
  root.add(...arms.flatMap(({ sleeve, hand }) => [sleeve.mesh, hand]));
  if (legs) root.add(...legs.flatMap(({ trouser, shoe }) => [trouser.mesh, shoe]));
  const outward = (side) => vec(side, -0.4, -0.35);
  return {
    root, head: top, arms,
    pose(p) {
      const { yaw, at, hips: moved, lean, twist, roll, nod, turn, tip, face, left, right, ...rest } = { ...STILL, ...p };
      root.rotation.y = yaw;
      root.position.set(...at);
      hips.position.set(moved[0], hip + moved[1], moved[2]);
      hips.rotation.set(lean, twist, roll, 'YXZ');
      top.group.rotation.set(nod, turn, tip);
      top.show(face);
      hips.updateMatrix();
      arms.forEach(({ sleeve, hand, side }, i) => {
        const shoulder = vec(...shoulders[i]).setY(shoulders[i][1] - hip).applyMatrix4(hips.matrix);
        const wrist = vec(...rest[side > 0 ? 'handL' : 'handR']);
        const hint = rest[side > 0 ? 'elbowL' : 'elbowR'];
        const elbow = joint(shoulder, wrist, hint ? vec(...hint) : outward(side), ...reach);
        // An arm that does not get there stops where it ends.
        const far = wrist.clone().sub(shoulder);
        if (far.length() > reach[0] + reach[1]) wrist.copy(shoulder).add(far.setLength(reach[0] + reach[1]));
        sleeve.bend(shoulder, elbow, wrist);
        hand.position.copy(wrist);
        aim(hand, wrist.clone().sub(elbow), vec(...(rest[side > 0 ? 'palmL' : 'palmR'] ?? [0, 0.3, 1])));
      });
      legs?.forEach(({ trouser, shoe, side, at: place, foot }) => {
        const [x, y, z, toes] = side > 0 ? left : right;
        const top = vec(place[0], place[1] - hip, place[2]).applyMatrix4(hips.matrix);
        const ankle = vec(foot[0] + x, foot[1] + y, foot[2] + z);
        trouser.bend(top, joint(top, ankle, vec(side * 0.25, 0, 1), ...stride), ankle);
        shoe.position.copy(ankle);
        shoe.rotation.set(-toes, side * 0.24, 0, 'YXZ');
      });
    },
  };
}

/** The same pose, turned to that side (1 to the right of the screen, -1 to the left) so little that both eyes are seen. */
export const aside = (pose, side) => ({ ...pose, yaw: side * 0.52, turn: (pose.turn ?? 0) + side * 0.14 });

/**
 * What the studio photographs: strips of poses, one after the other, for the sheet to say where
 * each act begins. show gets a pose and moves the model.
 */
export function strips(root, acts, show) {
  const names = Object.keys(acts);
  const list = names.flatMap((name) => acts[name]);
  let from = 0;
  const where = Object.fromEntries(names.map((name) => {
    const strip = [from, acts[name].length];
    from += acts[name].length;
    return [name, strip];
  }));
  return { root, frames: list.length, pose: (frame) => show(list[frame]), acts: where, names: names.flatMap((name) => acts[name].map((_, i) => `${name} ${i}`)) };
}

/** A shoe with a round toe, from its ankle. */
export const boot = (colour, sole, { long = 0.2, wide = 0.13, high = 0.13, cuff = null } = {}) => [
  piece(warp(ball(22), (p) => { p.y = Math.max(p.y, -0.55); })[0], colour, { at: [0, -0.02, long * 0.42], scale: [wide, high, long], shine: 0.25 }),
  piece(warp(ball(20), (p) => { p.y = clamp(p.y, -0.3, 0.3); })[0], sole, { at: [0, -0.02 - high * 0.5, long * 0.42], scale: [wide * 1.06, high * 0.42, long * 1.05] }),
  piece(new THREE.CylinderGeometry(wide * 0.82, wide * 0.9, high * 1.5, 18), colour, { at: [0, high * 0.5, 0], shine: 0.2 }),
  cuff !== null && piece(new THREE.TorusGeometry(wide * 0.82, 0.03, 8, 22).rotateX(Math.PI / 2), cuff, { at: [0, high * 1.2, 0] }),
].filter(Boolean);

export { TAU };
