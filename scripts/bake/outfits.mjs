// The clothes of each class, made on the body of the Aprendiz in the pose of the file: he faces +z
// with his arms open. Each outfit dresses a body and returns what the poses must move.
import * as THREE from 'three';
import { Cloth } from './cloth.mjs';
import { dye, eyes, hairColour, locks, pressCap } from './head.mjs';
import { ball, button, cord, fuse, piece, place, ring, TAU, turned } from './kit.mjs';
import { toPetrol } from './layout.mjs';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

const STEEL = 0xcfd9df;
const STEEL_DARK = 0x7f929e;
const BRASS = 0xe0a63e;
const WINE = 0xa02a42;
const WINE_DARK = 0x6d1a30;
const CREAM = 0xf3e3c0;
const ROSE = 0xd86f80;

/** Headgear is made around the crown, and leans back so that the face is seen from above. */
const CROWN = [0.005, 1.42, 0];
/** The body of the file stands a little to its left. */
const MIDDLE = 0.018;
const worn = (lean) => ({ at: CROWN, turn: [-lean, 0, 0] });

/** Capsules of the body that cloth stays out of: [joint, joint, radius, shift of each end]. */
const TORSO = [
  ['Waist', 'Spine02', 0.3, [0, 0, 0], [0, -0.06, 0]],
  ['Pelvis', 'Pelvis', 0.35, [-0.03, -0.06, 0], [0.03, -0.06, 0]],
];
const legs = (thick) => ['L', 'R'].flatMap((s) => [
  [`${s}_Thigh`, `${s}_Calf`, 0.15 * thick], [`${s}_Calf`, `${s}_Foot`, 0.12 * thick], [`${s}_Foot`, `${s}_ToeBase`, 0.12 * thick],
]);
const arms = (thick) => ['L', 'R'].flatMap((s) => [
  [`${s}_Upperarm`, `${s}_Forearm`, 0.1 * thick], [`${s}_Forearm`, `${s}_Hand`, 0.1 * thick],
]);

/** The Aprendiz as he is in the file, with the blues of his cap in the petrol of the game. */
export function aprendiz(body) {
  const picture = body.picture();
  toPetrol(picture.pixels.data, [0x1f, 0x6f, 0x7c]);
  body.put(picture);
  return { cloths: [], blink: eyes(body) };
}

const inPatch = (u, v, [cu, cv, w, h]) => Math.abs(u - cu) < w && Math.abs(v - cv) < h;
const onSeam = (u, v, [cu, cv, w, h], edge = 0.02) => inPatch(u, v, [cu, cv, w, h]) && !inPatch(u, v, [cu, cv, w - edge, h - edge]);

export function espadachim(body) {
  dye(body, {
    cap: hairColour, scarf: CREAM, coat: 0x8c2640, patch: BRASS, legs: 0x4a3a40, gloves: 0x5b3a30,
    boots: ({ y, z }) => (z > 0.1 && y < 0.2 ? 0x9db0bb : 0x5b3a30),
  });
  pressCap(body);

  // A sewing thimble for a helm, with its dimples and a rolled brass edge.
  const wall = [[0.408, 0], [0.404, 0.1], [0.388, 0.2], [0.362, 0.3], [0.318, 0.38], [0.22, 0.435], [0, 0.455]];
  const radiusAt = (y) => {
    const i = Math.max(1, wall.findIndex(([, high]) => high >= y));
    const [[r0, y0], [r1, y1]] = [wall[i - 1], wall[i]];
    return lerp(r0, r1, (y - y0) / (y1 - y0));
  };
  const dimples = [0.15, 0.215, 0.28, 0.34].flatMap((y, row) => {
    const many = 22 - row * 2;
    return Array.from({ length: many }, (_, i) => {
      const angle = ((i + (row % 2) / 2) / many) * TAU;
      const r = radiusAt(y) - 0.004;
      return piece(ball(8), STEEL_DARK, { at: [Math.sin(angle) * r, y, Math.cos(angle) * r], turn: [-0.3 - row * 0.18, angle, 0], scale: [0.025, 0.025, 0.008] });
    });
  });
  const helm = [
    piece(turned([[0.375, 0.0], ...wall], { around: 56 }), STEEL, { shine: 0.55 }),
    piece(ring(0.408, 0.034, 56, 10).rotateX(Math.PI / 2), BRASS, { shine: 0.6 }),
    piece(ring(0.402, 0.014, 56, 8).rotateX(Math.PI / 2), BRASS, { at: [0, 0.095, 0], shine: 0.6 }),
    dimples,
    piece(turned([[0.09, 0.43], [0.085, 0.475], [0.05, 0.5], [0.045, 0.54], [0, 0.55]], { around: 20 }), BRASS, { shine: 0.6 }),
  ];
  body.wear('Head', fuse([place(helm, worn(0.32)), locks()]));

  const lean = new THREE.Euler(-0.32, 0, 0);
  const crown = vec(...CROWN);
  const plumes = [[0, 1, 0.105], [0.5, 0.8, 0.085], [-0.5, 0.8, 0.085]].map(([aside, long, fat], n) => new Cloth(body, {
    across: 8, down: 8, round: true, joint: 'Head', thick: 0.004, fine: 4, weight: 0.5, air: 0.6,
    place(u, v) {
      const way = v ** 1.1 * long;
      const middle = vec(Math.sin(aside) * 0.5 * way, 0.51 + 0.27 * Math.sin(v * 2) * long - 0.4 * way ** 2.4, 0.03 - 0.62 * way * Math.cos(aside));
      const size = 0.022 + fat * Math.sin(Math.PI * Math.min(1, v * 0.84 + 0.1)) ** 0.75;
      const slope = lerp(1.3, -0.8, v);
      const around = u * TAU;
      middle.add(vec(Math.sin(around) * size, Math.cos(around) * size * Math.cos(slope), Math.cos(around) * size * Math.sin(slope)));
      return middle.applyEuler(lean).add(crown);
    },
    hold: (u, v) => (v < 0.1 ? 1 : lerp(0.6, 0.07, v)),
    paint: (u, v) => [WINE, 0xc8405a, WINE_DARK, 0xb7324c][Math.floor(u * 16 + n + Math.sin(v * 7)) & 3],
  }));

  // Shoulders of buttons, a belt and wide cuffs.
  for (const side of [1, -1]) {
    const s = side > 0 ? 'L' : 'R';
    body.wear(`${s}_Clavicle`, fuse([
      button(0.18, BRASS, WINE_DARK, { at: [MIDDLE + side * 0.32, 1.09, 0.015], turn: [-0.95, side * 0.95, 0] }),
      piece(ball(16), STEEL_DARK, { at: [MIDDLE + side * 0.29, 1.03, 0.01], scale: [0.15, 0.085, 0.15], turn: [0, 0, -side * 0.5], shine: 0.4 }),
    ]));
    body.wear(`${s}_Forearm`, fuse(body.along(`${s}_Forearm`, `${s}_Hand`, [
      piece(turned([[0.09, 0.03], [0.125, 0.045], [0.112, 0.1], [0.092, 0.17], [0.06, 0.18]], { around: 24 }), STEEL, { shine: 0.5 }),
      piece(ring(0.12, 0.017, 26, 8).rotateX(Math.PI / 2), BRASS, { at: [0, 0.04, 0], shine: 0.6 }),
    ])));
  }
  const belt = Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * TAU;
    return [MIDDLE + Math.sin(angle) * 0.305, 0.73, Math.cos(angle) * 0.295 + 0.02];
  });
  body.wear('Waist', fuse([
    piece(cord(belt, 0.036, { along: 60, across: 8, closed: true }), 0x4a2c22),
    button(0.085, BRASS, CREAM, { at: [MIDDLE, 0.73, 0.335] }),
  ]));

  const patches = [[0.24, 0.52, 0.12, 0.13], [0.72, 0.74, 0.11, 0.12], [0.66, 0.3, 0.09, 0.1]];
  const cape = new Cloth(body, {
    across: 10, down: 9, joint: 'Spine02', thick: 0.026, air: 1, weight: 1,
    place(u, v) {
      const side = u * 2 - 1;
      const wide = lerp(0.3, 0.46, v);
      const back = lerp(-0.23, -0.4, v ** 0.7) + 0.13 * side * side * (1 - v * 0.6);
      return vec(MIDDLE - side * wide, lerp(1.07, 0.36, v) - 0.03 * side * side * (1 - v), back);
    },
    hold: (u, v) => (v < 0.05 ? 1 : v < 0.2 ? 0.25 : 0.004),
    against: [...TORSO, ...legs(1.05), ...arms(1)],
    paint(u, v, inside) {
      if (inside) return 0xc98a3a;
      if (v > 0.9) return Math.floor(u * 28) % 2 ? CREAM : 0xe9cf9b;
      for (const [i, patch] of patches.entries()) {
        if (onSeam(u, v, patch)) return Math.floor((u + v) * 60) % 2 ? CREAM : [ROSE, CREAM, BRASS][i];
        if (inPatch(u, v, patch)) return [0xd86f80, 0xe7c98f, 0x7a1d35][i];
      }
      return Math.floor(u * 9) % 2 ? 0xab2e47 : WINE;
    },
  });
  return { cloths: [...plumes, cape], blink: eyes(body) };
}

const PLUM = 0x5c3078;
const PLUM_DARK = 0x3c1d54;
const LILAC = 0x8a56a6;
const AMBER = 0xf0a23a;
const GLOW = 0xffc866;

export function mago(body) {
  dye(body, {
    cap: hairColour, scarf: AMBER, coat: PLUM, patch: AMBER, legs: 0x35203f, gloves: 0xe9cf9b, boots: 0x6b4128,
  });
  pressCap(body);

  // The shade of a lamp for a hat: pleats, a fringe of bobbles and a tip that falls back. It
  // sits so far back that the whole face is seen from above, and glows inside.
  const LEAN = 0.5;
  const lean = new THREE.Euler(-LEAN, 0, 0);
  const crown = vec(CROWN[0], CROWN[1] + 0.05, CROWN[2] - 0.05);
  const PLEATS = 16;
  const brim = 0.62;
  const hat = new Cloth(body, {
    across: 32, down: 9, round: true, joint: 'Head', thick: 0.02, fine: 4, weight: 0.7, air: 0.5,
    place(u, v) {
      const around = u * TAU;
      const fold = 1 + 0.035 * Math.cos(around * PLEATS) * (1 - v);
      const size = (v < 0.12 ? brim : lerp(0.44, 0.02, ((v - 0.12) / 0.88) ** 0.8)) * fold;
      const high = v < 0.12 ? 0 : 0.07 + 0.86 * ((v - 0.12) / 0.88);
      const fall = Math.max(0, v - 0.45) ** 2;
      return vec(-Math.sin(around) * size - 0.2 * fall, high - 0.5 * fall, Math.cos(around) * size - 1.5 * fall).applyEuler(lean).add(crown);
    },
    hold: (u, v) => (v < 0.5 ? 1 : lerp(0.75, 0.12, (v - 0.5) * 2)),
    paint(u, v, inside) {
      if (inside) return [GLOW, 0, 0.6];
      if (v < 0.04 || (v > 0.17 && v < 0.25)) return PLUM;
      if (v > 0.86) return LILAC;
      // Lit from inside: warmer and brighter near the edge.
      const pleat = Math.cos(u * TAU * PLEATS) > 0;
      return [pleat ? 0xfbe3a8 : 0xf0b354, 0, 0.22 * (1 - v)];
    },
  });
  const bobbles = Array.from({ length: PLEATS }, (_, i) => {
    const around = (i / PLEATS) * TAU;
    return [
      piece(ball(12), i % 2 ? CREAM : PLUM, { at: [Math.sin(around) * brim * 1.03, -0.05, Math.cos(around) * brim * 1.03], scale: 0.045, shine: 0.3 }),
    ];
  });
  body.wear('Head', fuse([place(bobbles, { at: crown.toArray(), turn: [-LEAN, 0, 0] }), locks({ back: false })]));

  const stitched = (u, v) => Math.abs(v - 0.8) < 0.018 && Math.floor(u * 60) % 2;
  const robe = new Cloth(body, {
    across: 24, down: 10, round: true, joint: 'Waist', thick: 0.026, weight: 1.1,
    place(u, v) {
      const around = u * TAU;
      const size = lerp(0.24, 0.52, v ** 0.8) * (1 + 0.05 * v * Math.cos(around * 7));
      return vec(MIDDLE + Math.sin(around) * size, lerp(1.0, 0.15, v), 0.02 + Math.cos(around) * size);
    },
    hold: (u, v) => (v < 0.05 ? 1 : v < 0.3 ? 0.3 : 0.018),
    against: [...TORSO, ...legs(1.25)],
    paint(u, v, inside) {
      if (inside) return PLUM_DARK;
      const front = Math.min(u, 1 - u);
      if (v > 0.9) return Math.floor(u * 48) % 2 ? AMBER : 0xd98a2b;
      if (stitched(u, v)) return CREAM;
      const [dx, dy] = [front * TAU * lerp(0.24, 0.52, v ** 0.8), v * 0.93];
      if ([0.14, 0.3, 0.46].some((y) => Math.hypot(dx, dy - y) < 0.036)) return [AMBER, 0.4];
      if (front < 0.035) return front > 0.026 ? AMBER : 0x74418f;
      if (inPatch(u, v, [0.2, 0.55, 0.05, 0.1])) return onSeam(u, v, [0.2, 0.55, 0.05, 0.1], 0.012) ? CREAM : 0xc95c4a;
      if (inPatch(u, v, [0.62, 0.6, 0.055, 0.11])) return onSeam(u, v, [0.62, 0.6, 0.055, 0.11], 0.012) ? CREAM : LILAC;
      return Math.floor(u * 24) % 2 ? PLUM : 0x532b6d;
    },
  });
  const sleeves = [1, -1].map((side) => {
    const s = side > 0 ? 'L' : 'R';
    const start = body.at(`${s}_Upperarm`);
    const elbow = body.at(`${s}_Forearm`);
    const wrist = body.at(`${s}_Hand`);
    return new Cloth(body, {
      across: 12, down: 6, round: true, joint: `${s}_Forearm`, thick: 0.022, weight: 0.8, air: 0.6,
      place(u, v) {
        const around = u * TAU;
        const middle = v < 0.4 ? start.clone().lerp(elbow, 0.35 + v * 1.6) : elbow.clone().lerp(wrist, (v - 0.4) / 0.6 * 1.02);
        const way = wrist.clone().sub(elbow).normalize();
        const up = vec(0, 1, 0).addScaledVector(way, -way.y).normalize();
        const aside = new THREE.Vector3().crossVectors(up, way);
        const size = lerp(0.1, 0.17, v ** 1.4);
        const drop = Math.max(0, -Math.cos(around)) * 0.12 * v ** 1.5;
        return middle.addScaledVector(aside, Math.sin(around) * size).addScaledVector(up, Math.cos(around) * size - drop);
      },
      hold: (u, v) => (v < 0.1 ? 1 : lerp(0.7, 0.12, v)),
      paint: (u, v, inside) => (inside ? PLUM_DARK : v > 0.82 ? AMBER : Math.floor(u * 12) % 2 ? PLUM : 0x532b6d),
    });
  });
  return { cloths: [hat, robe, ...sleeves], blink: eyes(body) };
}

const OCHRE = 0xe39a2e;
const RUST = 0xb04a28;
const TEAL = 0x17525c;
const LEATHER = 0x7a4526;

export function arqueiro(body) {
  dye(body, {
    cap: hairColour, scarf: RUST, coat: TEAL, patch: OCHRE, legs: 0x3d2a2a, gloves: LEATHER, boots: LEATHER,
  });
  pressCap(body);

  // A hat folded from felt: a ridge from front to back, the brim turned up behind and long ahead.
  const LEAN = 0.42;
  const lean = new THREE.Euler(-LEAN, 0, 0);
  const crown = vec(CROWN[0], CROWN[1] + 0.03, CROWN[2] - 0.01);
  const hat = new Cloth(body, {
    across: 32, down: 9, round: true, joint: 'Head', thick: 0.03, fine: 3,
    place(u, v) {
      const around = u * TAU;
      const [x, z] = [Math.sin(around), Math.cos(around)];
      const ahead = Math.max(0, z);
      const behind = Math.max(0, -z);
      if (v < 0.3) {
        const t = v / 0.3;
        const out = lerp(1, 0, t);
        const size = 0.385 + out * (0.1 + 0.1 * ahead ** 4);
        const high = out * (0.05 + 0.22 * behind ** 1.5 + 0.12 * Math.abs(x) ** 2);
        return vec(-x * size, high, z * size).applyEuler(lean).add(crown);
      }
      const t = (v - 0.3) / 0.7;
      const size = 0.385 * Math.max(0.02, 1 - t ** 1.7) ** 0.85;
      return vec(-x * size * (1 - 0.3 * t), 0.56 * t, z * size - 0.36 * t ** 2.4).applyEuler(lean).add(crown);
    },
    hold: (u, v) => (v < 0.7 ? 1 : lerp(0.8, 0.3, (v - 0.7) / 0.3)),
    paint(u, v, inside) {
      if (inside) return 0x7d3220;
      if (v < 0.04) return CREAM;
      if (v > 0.32 && v < 0.43) return TEAL;
      return Math.floor(v * 40) % 2 ? RUST : 0xb9522d;
    },
  });
  const feather = new Cloth(body, {
    across: 5, down: 10, joint: 'Head', thick: 0.022, fine: 4, weight: 0.4, air: 0.8,
    place(u, v) {
      const side = u * 2 - 1;
      const wide = 0.1 * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.95)) ** 0.7;
      const way = vec(0.34 + 0.16 * v, 0.1 + 0.62 * v - 0.18 * v * v, 0.02 - 0.85 * v ** 1.3);
      return way.add(vec(-side * wide * 0.35, side * wide * 0.75, side * wide * 0.45)).applyEuler(lean).add(crown);
    },
    hold: (u, v) => (v < 0.12 ? 1 : lerp(0.7, 0.1, v)),
    paint(u, v) {
      if (Math.abs(u - 0.5) < 0.07) return 0xb98a4a;
      if (v > 0.74) return RUST;
      return Math.floor(v * 22 + Math.abs(u - 0.5) * 6) % 2 ? 0xfaf0d8 : 0xe9d8b4;
    },
  });
  body.wear('Head', fuse([locks(), button(0.06, RUST, CREAM, { at: [0.375, 1.53, 0.06], turn: [-0.3, Math.PI / 2 - 0.15, 0] })]));

  const points = 9;
  const poncho = new Cloth(body, {
    across: 27, down: 8, round: true, joint: 'Spine02', thick: 0.026, weight: 1,
    place(u, v) {
      const around = u * TAU;
      const tooth = Math.abs(((u * points) % 1) * 2 - 1);
      const long = lerp(1, 0.8 + 0.26 * tooth, v ** 2);
      const size = lerp(0.17, 0.53, v ** 0.75);
      return vec(MIDDLE + Math.sin(around) * size * 1.08, 1.09 - 0.46 * v ** 1.25 * long, 0.02 + Math.cos(around) * size * 0.86);
    },
    hold: (u, v) => (v < 0.05 ? 1 : v < 0.3 ? 0.4 : 0.03),
    against: [...TORSO, ...arms(1.15)],
    paint(u, v, inside) {
      if (inside) return RUST;
      if (v > 0.9) return CREAM;
      if (v > 0.62 && v < 0.74) return RUST;
      if (v > 0.76 && v < 0.8) return CREAM;
      return Math.floor(u * 27) % 2 ? OCHRE : 0xd98d28;
    },
  });

  // The quiver crosses the back, with the arrows over his left shoulder.
  const shaft = (x, z, long, tone) => [
    piece(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6), 0xd9b27a, { at: [x, 0.35 + long, z] }),
    ...[0, 1, 2].map((i) => piece(ball(10), tone, { at: [x, 0.52 + long, z], turn: [0, (i * TAU) / 3, 0], scale: [0.055, 0.1, 0.01] })),
  ];
  const quiver = [
    piece(turned([[0, -0.3], [0.085, -0.3], [0.1, -0.1], [0.115, 0.28], [0.09, 0.28], [0.085, 0.2]], { around: 26 }), LEATHER),
    piece(ring(0.113, 0.02, 28, 8).rotateX(Math.PI / 2), BRASS, { at: [0, 0.27, 0], shine: 0.5 }),
    piece(ring(0.098, 0.016, 28, 8).rotateX(Math.PI / 2), CREAM, { at: [0, -0.12, 0] }),
    shaft(-0.04, 0.03, 0, CREAM), shaft(0.045, 0.02, 0.05, 0xd8566a), shaft(0, -0.045, 0.09, 0x2aa0a6),
  ];
  body.wear('Spine02', fuse(place(quiver, { at: [MIDDLE + 0.06, 0.93, -0.41], turn: [0.1, 0, -0.95] })));
  body.wear('Waist', fuse([
    piece(cord(Array.from({ length: 24 }, (_, i) => [MIDDLE + Math.sin((i / 24) * TAU) * 0.32, 0.66, Math.cos((i / 24) * TAU) * 0.31 + 0.02]), 0.034, { along: 60, across: 8, closed: true }), LEATHER),
    button(0.075, BRASS, CREAM, { at: [MIDDLE, 0.66, 0.345] }),
  ]));
  return { cloths: [hat, feather, poncho], blink: eyes(body) };
}
