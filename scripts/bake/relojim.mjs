// The Relojim: a wind-up beetle whose back is a clock. The key at its tail turns, the hands run.
import * as THREE from 'three';
import { ball, bend, box, cord, fuse, mouth, piece, place, ring, TAU, turned } from './kit.mjs';

const { lerp } = THREE.MathUtils;
const NIGHT = 0x3b3f8f;
const DEEP = 0x26285f;
const BRASS = 0xe3a83c;
const GOLD_DARK = 0x9a6420;
const DIAL = 0xfaeccb;
const INK = 0x2a1a20;
const WINE = 0xb8324a;
const SKIN = 0x6b4a86;

/** Half the width, the height and half the length of the shell. */
const SHELL = [0.5, 0.45, 0.55];
const FLOOR = 0.17;
const HEAD_AT = [0, 0.1, 0.52];
const SCALE = 1.12;
/** Frames while it rests and winds itself up, the last two of them shaking, and while it runs. */
const REST = 8;
const DASH = 6;

export function relojim() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // The shell: two halves with a groove between them, over a brass rim.
  const dome = bend(new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, Math.PI * 0.52), (p) => {
    const groove = Math.exp(-((p.x / 0.05) ** 2)) * 0.04 * (p.z < 0.3 ? 1 : 0.4);
    p.multiplyScalar(1 - groove);
    p.set(p.x * SHELL[0], p.y * SHELL[1], p.z * SHELL[2]);
  });
  const shell = [
    piece(dome, (p) => (Math.abs(p.x) < 0.018 ? DEEP : NIGHT), { shine: 0.75 }),
    piece(ball(28), DEEP, { scale: [SHELL[0] * 0.93, 0.13, SHELL[2] * 0.93] }),
    piece(ring(1, 0.055, 56, 8).rotateX(Math.PI / 2), BRASS, { scale: [SHELL[0] * 1.01, 0.75, SHELL[2] * 1.01], shine: 0.8 }),
  ];

  // The clock on its back leans to who looks from the front.
  const face = new THREE.Group();
  face.position.set(0, 0.4, -0.03);
  const mark = (i) => {
    const angle = (i * TAU) / 12;
    const large = i % 3 === 0;
    return piece(box(), INK, {
      at: [Math.sin(angle) * 0.262, 0.07, Math.cos(angle) * 0.262], turn: [0, angle, 0], scale: large ? [0.036, 0.014, 0.075] : [0.02, 0.012, 0.038],
    });
  };
  face.add(fuse([
    piece(turned([[0, 0], [0.36, 0], [0.4, 0.045], [0.375, 0.1], [0.33, 0.085], [0.325, 0.05], [0, 0.05]], { around: 48, sharp: true }), BRASS, { shine: 0.8 }),
    piece(ring(0.365, 0.034, 48, 10).rotateX(Math.PI / 2), BRASS, { at: [0, 0.075, 0], shine: 0.85 }),
    piece(turned([[0.335, 0.05], [0.32, 0.06], [0.29, 0.066], [0.2, 0.066], [0.1, 0.066], [0, 0.066]], { around: 48, sharp: true }), DIAL, { glow: 0.08 }),
    Array.from({ length: 12 }, (_, i) => mark(i)),
  ]));
  const hand = (length, width, colour, high) => {
    const group = new THREE.Group();
    group.position.y = high;
    group.add(fuse([piece(box(), colour, { at: [0, 0, length / 2 - 0.03], scale: [width, 0.016, length] }), piece(ball(10), colour, { at: [0, 0, length - 0.03], scale: [width * 0.9, 0.01, width * 1.4] })]));
    face.add(group);
    return group;
  };
  const hours = hand(0.18, 0.05, INK, 0.084);
  const minutes = hand(0.27, 0.036, INK, 0.096);
  const seconds = hand(0.28, 0.022, WINE, 0.108);
  face.add(fuse([piece(ball(12), BRASS, { at: [0, 0.112, 0], scale: [0.036, 0.024, 0.036], shine: 0.8 })]));

  // The head.
  const head = new THREE.Group();
  head.position.set(...HEAD_AT);
  const eye = (side) => place([
    piece(ball(20), 0xfdf3dc, { scale: [0.135, 0.152, 0.09] }),
    piece(ball(20), INK, { at: [-side * 0.014, -0.004, 0.04], scale: [0.094, 0.113, 0.068], shine: 1 }),
    piece(ball(10), 0xffffff, { at: [-side * 0.014 - 0.03, 0.046, 0.096], scale: [0.031, 0.035, 0.016], glow: 0.6 }),
    piece(ball(8), 0xffffff, { at: [-side * 0.014 + 0.036, -0.042, 0.092], scale: [0.015, 0.016, 0.01], glow: 0.4 }),
  ], { at: [side * 0.142, 0.13, 0.17], turn: [-0.62, side * 0.3, 0] });
  head.add(fuse([
    piece(ball(28), SKIN, { scale: [0.315, 0.26, 0.26] }),
    eye(1), eye(-1),
    mouth(0.17, 0.018, INK, { at: [0, 0.005, 0.25], turn: [-0.3, 0, 0] }, { arc: 0.7 }),
    ...[1, -1].map((side) => piece(ball(12), 0xe06a86, { at: [side * 0.225, 0.01, 0.165], turn: [-0.3, side * 0.9, 0], scale: [0.056, 0.04, 0.022] })),
  ]));
  const lids = fuse([1, -1].map((side) => place([
    piece(ball(20), SKIN, { scale: [0.142, 0.16, 0.118] }),
    piece(cord([[-0.105, 0.0, 0.056], [-0.054, -0.04, 0.097], [0, -0.052, 0.108], [0.054, -0.04, 0.097], [0.105, 0.0, 0.056]], 0.017, { along: 20, across: 6 }), INK),
  ], { at: [side * 0.142, 0.13, 0.17], turn: [-0.62, side * 0.3, 0] })));
  head.add(lids);
  const feelers = [1, -1].map((side) => {
    const hold = new THREE.Group();
    hold.position.set(side * 0.1, 0.22, 0.0);
    hold.add(fuse([
      piece(cord([[0, 0, 0], [side * 0.05, 0.13, 0.05], [side * 0.15, 0.2, 0.13]], 0.018, { along: 14, across: 7 }), GOLD_DARK),
      piece(turned([[0, -0.022], [0.07, -0.022], [0.078, 0], [0.07, 0.022], [0, 0.022]], { around: 22, sharp: true }), BRASS, { at: [side * 0.17, 0.215, 0.15], turn: [Math.PI / 2 - 0.6, side * 0.3, 0], shine: 0.8 }),
    ]));
    head.add(hold);
    return { hold, side };
  });

  // The key.
  const key = new THREE.Group();
  key.position.set(0, 0.16, -SHELL[2] * 0.96);
  key.add(fuse([
    piece(new THREE.CylinderGeometry(0.038, 0.038, 0.2, 12).rotateX(Math.PI / 2), GOLD_DARK, { at: [0, 0, -0.08], shine: 0.6 }),
    piece(ball(14), BRASS, { at: [0, 0, -0.19], scale: [0.06, 0.06, 0.05], shine: 0.8 }),
    ...[1, -1].map((side) => piece(ring(0.12, 0.042, 26, 9), BRASS, { at: [side * 0.148, 0, -0.2], scale: [1, 1.12, 0.8], shine: 0.8 })),
  ]));

  body.add(fuse(shell), face, head, key);

  // Six legs, in two groups of three that take turns.
  const legs = [[-0.34, 0.37], [0.02, 0.43], [0.36, 0.37]].flatMap(([z, x], i) => [1, -1].map((side) => {
    const leg = new THREE.Group();
    leg.add(fuse([
      piece(cord([[0, 0.02, 0], [side * 0.11, 0.03, 0], [side * 0.15, -0.09, 0]], 0.05, { along: 14, across: 9 }), DEEP),
      piece(ball(16), GOLD_DARK, { at: [side * 0.155, -0.11, 0.02], scale: [0.085, 0.062, 0.105] }),
    ]));
    root.add(leg);
    return { leg, side, x, z, late: (i + (side > 0 ? 0 : 1)) % 2 ? 0.5 : 0 };
  }));
  root.scale.setScalar(SCALE);

  /** press lowers the body, tilt lowers its head, lean lays it on a side. */
  const crouch = ({ press = 0, tilt = 0, lean = 0, shift = 0 }) => {
    body.position.set(shift, FLOOR + 0.03 - 0.07 * press, 0);
    body.rotation.set(tilt, 0, lean);
    body.scale.set(1 + 0.06 * press, 1 - 0.13 * press, 1 + 0.04 * press);
  };
  /** step 0 stands still; otherwise the legs run through phase. */
  const walk = (step, phase) => {
    for (const { leg, side, x, z, late } of legs) {
      const turn = TAU * (phase + late);
      const lift = step * Math.max(0, Math.sin(turn + Math.PI / 2));
      leg.position.set(side * x, FLOOR + 0.1 * lift, z + step * 0.13 * Math.sin(turn));
      leg.rotation.set(0, side * step * -0.4 * Math.sin(turn), side * 0.25 * lift);
    }
  };
  const clock = (hour, minute, second) => {
    hours.rotation.y = Math.PI - TAU * hour;
    minutes.rotation.y = Math.PI - TAU * minute;
    seconds.rotation.y = Math.PI - TAU * second;
  };

  return {
    root,
    frames: REST + DASH,
    pose(frame) {
      lids.visible = frame === 1;
      if (frame < REST) {
        // It winds itself up: lower and lower, until it shakes.
        const wound = frame / (REST - 1);
        const shake = frame < REST - 2 ? 0 : frame % 2 ? 1 : -1;
        const settle = frame === 0 ? 1 : 0;
        crouch({ press: settle ? 0.5 : wound, tilt: 0.1 * settle - 0.07 * wound, lean: 0.05 * shake, shift: 0.02 * shake });
        walk(0, 0);
        key.rotation.z = (-frame * Math.PI) / 4;
        clock(10 / 12, 2 / 12, (frame * 2) / 60);
        head.position.z = HEAD_AT[2] - 0.05 * wound;
        head.rotation.set(0.18 * settle - 0.14 * wound, 0, 0);
        for (const { hold, side } of feelers) hold.rotation.set(0.5 * settle - 0.25 * wound, 0, side * (0.1 * wound + 0.12 * shake));
        return;
      }
      const phase = (frame - REST) / DASH;
      crouch({ press: -0.25 + 0.25 * Math.sin(TAU * 2 * phase), tilt: 0.1, lean: 0.06 * Math.sin(TAU * phase) });
      walk(1, phase);
      key.rotation.z = phase * Math.PI;
      clock(10 / 12 + phase / 12, 2 / 12 + phase, 0.5 - phase);
      head.position.z = HEAD_AT[2] + 0.04;
      head.rotation.set(-0.12 + 0.05 * Math.sin(TAU * 2 * phase + 1), 0.07 * Math.sin(TAU * phase), 0);
      for (const { hold, side } of feelers) hold.rotation.set(-0.75 + 0.14 * Math.sin(TAU * 2 * phase), 0, side * 0.15);
    },
  };
}
