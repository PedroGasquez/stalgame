// The Novelo: a ball of wool with a face, two knitting needles stuck in it and a loose end that
// it drags along and winds back.
import * as THREE from 'three';
import { ball, cord, fuse, mouth, piece, place, ring, TAU } from './kit.mjs';

const WINE = 0x9a2742;
const ROSE = 0xd65a74;
const PALE = 0xf2b7b4;
const CREAM = 0xf6e6c4;
const INK = 0x24131a;
const WOOD = 0xe0a24a;
const TEAL = 0x1f8b93;

const { lerp } = THREE.MathUtils;

/** Middle of the ball above the ground, and its size. */
const HIGH = 0.42;
const SIZE = 0.38;
/** Frames of a hop, how much of it is on the ground and which of them exist again with closed eyes. */
const HOP = 8;
const GROUNDED = 0.3;
const BLINK = [3, 4, 5];
/** Half the thickness of the wool. */
const STRAND = 0.034;

/** One turn of wool around the ball, as many strands side by side, over the turns before it. */
function turnOfWool([x, y, z], strands, layer, colour) {
  const around = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, y, z).normalize());
  const out = SIZE + layer * 0.006;
  return Array.from({ length: strands }, (_, i) => {
    const aside = (i - (strands - 1) / 2) * STRAND * 1.75;
    const shade = new THREE.Color(colour).multiplyScalar(i % 2 ? 1 : 0.86).getHex();
    return piece(ring(Math.sqrt(out ** 2 - aside ** 2), STRAND, 44, 7).translate(0, 0, aside).applyQuaternion(around), shade);
  });
}

/** Direction of a point of the face, from its height and its side, in radians. */
const onBall = (aside, up, out = 1) => {
  const r = (SIZE + STRAND) * out;
  return [Math.sin(aside) * Math.cos(up) * r, Math.sin(up) * r, Math.cos(aside) * Math.cos(up) * r];
};

export function novelo() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wool = fuse([
    piece(ball(28), WINE, { scale: SIZE }),
    turnOfWool([0.2, 0.1, 1], 9, 0, WINE),
    turnOfWool([1, 0.25, -0.2], 9, 1, 0xb03350),
    turnOfWool([-0.5, 0.3, 0.8], 7, 2, WINE),
    turnOfWool([0.15, 1, 0.25], 7, 3, 0xb03350),
    turnOfWool([0.75, 0.55, 0.35], 6, 4, 0xc4455f),
    turnOfWool([-0.8, 0.45, 0.1], 6, 5, ROSE),
    turnOfWool([0.3, 0.22, 0.93], 4, 6, PALE),
  ]);
  body.add(wool);

  // The face looks up, to who sees the game from above.
  const EYE = { aside: 0.44, up: 0.5 };
  const eyeTurn = (side) => [-EYE.up, side * EYE.aside, 0];
  const eye = (side) => {
    const [at, turn] = [onBall(side * EYE.aside, EYE.up), eyeTurn(side)];
    return place([
      piece(ball(20), CREAM, { scale: [0.122, 0.138, 0.075] }),
      piece(ball(20), INK, { at: [0, 0, 0.035], scale: [0.09, 0.108, 0.058], shine: 1 }),
      piece(ball(10), 0xffffff, { at: [-0.03, 0.042, 0.082], scale: [0.03, 0.034, 0.016], glow: 0.6 }),
      piece(ball(8), 0xffffff, { at: [0.034, -0.04, 0.08], scale: [0.015, 0.016, 0.01], glow: 0.4 }),
    ], { at, turn });
  };
  const cheek = (side) => piece(ball(14), 0xffa8a0, { at: onBall(side * 0.8, 0.2, 1.01), turn: [-0.2, side * 0.8, 0], scale: [0.075, 0.052, 0.03] });
  const smile = mouth(0.16, 0.017, INK, { at: onBall(0, 0.13, 1.03), turn: [-0.13, 0, 0] });
  body.add(fuse([eye(1), eye(-1), smile, cheek(1), cheek(-1)]));

  const lids = fuse([1, -1].map((side) => place([
    piece(ball(20), 0xc4455f, { scale: [0.128, 0.144, 0.108] }),
    piece(cord([[-0.095, 0.0, 0.05], [-0.05, -0.036, 0.088], [0, -0.048, 0.098], [0.05, -0.036, 0.088], [0.095, 0.0, 0.05]], 0.015, { along: 20, across: 6 }), INK),
  ], { at: onBall(side * EYE.aside, EYE.up), turn: eyeTurn(side) })));
  body.add(lids);

  // The needles, stuck from above, one to each side.
  const needles = [1, -1].map((side) => {
    const needle = fuse([
      piece(cord([[0, -0.35, 0], [0, 0.42, 0]], (t) => 0.024 * Math.min(1, 0.2 + t * 6), { along: 12, across: 8 }), WOOD, { shine: 0.5 }),
      piece(ball(14), side > 0 ? CREAM : TEAL, { at: [0, 0.45, 0], scale: 0.062, shine: 0.6 }),
    ]);
    const hold = new THREE.Group();
    hold.position.set(side * 0.1, 0.24, -0.1);
    hold.add(needle);
    body.add(hold);
    return { hold, side };
  });

  // The loose end. What lies on the ground stays where it is while the ball goes on.
  const thread = new THREE.Mesh(new THREE.BufferGeometry(), wool.material);
  thread.frustumCulled = false;
  root.add(thread);
  const unroll = (phase, high) => {
    const points = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13;
      const back = 0.26 + 0.66 * t;
      const fall = Math.max(0, 1 - t * 2.6) ** 1.6;
      const swing = 0.085 * Math.min(1, t * 3) * Math.sin(TAU * (2 * phase - back / 0.6));
      const whip = 0.05 * Math.max(0, Math.sin(TAU * (phase - t * 0.7))) * Math.min(1, t * 3);
      return [swing, STRAND * 1.1 + fall * (0.24 + high * 0.75) + whip, -back];
    });
    const g = piece(cord(points, (t) => STRAND * 1.15 * Math.sqrt(Math.min(1, (1 - t) * 22 + 0.02)), { along: 48, across: 7 }), ROSE);
    if (!thread.geometry.getAttribute('position')) thread.geometry = g;
    for (const name of ['position', 'normal']) thread.geometry.getAttribute(name).copy(g.getAttribute(name)).needsUpdate = true;
  };
  unroll(0, 0);

  return {
    root,
    frames: HOP + BLINK.length,
    pose(frame) {
      const phase = (frame < HOP ? frame : BLINK[frame - HOP]) / HOP;
      lids.visible = frame >= HOP;
      // On the ground it gives like a spring, and leaves it in a stretch.
      const grounded = phase < GROUNDED;
      const s = grounded ? phase / GROUNDED : (phase - GROUNDED) / (1 - GROUNDED);
      const high = grounded ? 0 : 4 * 0.3 * s * (1 - s);
      const tall = grounded ? 1 - 0.25 * Math.sin(Math.PI * s) : 1 + 0.15 * Math.abs(1 - 2 * s) ** 1.4;
      const wide = 1 / Math.sqrt(tall);
      body.position.set(0, HIGH * tall + high, 0);
      body.scale.set(wide, tall, wide);
      body.rotation.x = grounded ? lerp(0.16, -0.16, s) : lerp(-0.16, 0.16, s);
      // The needles come a little late.
      const flop = Math.sin(TAU * (phase - 0.16));
      for (const { hold, side } of needles) hold.rotation.set(-0.42 + 0.2 * flop, 0, -side * (0.42 + 0.16 * flop));
      unroll(phase, high);
    },
  };
}
