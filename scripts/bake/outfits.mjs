// The clothes of each class, made on the body of the Aprendiz in the pose of the file: he faces +z
// with his arms open. Each outfit dresses a body and returns what the poses must move.
import * as THREE from 'three';
import { Cloth } from './cloth.mjs';
import { clearFace, dye, eyes, hairColour, locks, pressCap, regionAt } from './head.mjs';
import { ball, button, cord, fuse, piece, place, ring, TAU, turned } from './kit.mjs';
import { toPetrol } from './layout.mjs';

const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

const STEEL = 0xb7c6d1;
const STEEL_DARK = 0x6f838f;
const BRASS = 0xe0a63e;
const WINE = 0xa02a42;
const WINE_DARK = 0x6d1a30;
const CREAM = 0xf3e3c0;
const ROSE = 0xd86f80;

/** The body of the file stands a little to its left. */
const MIDDLE = 0.018;
/**
 * Headgear is made around y, and worn high and leaning back: the camera is above, and a brim over
 * the forehead would hide the face. Gives where pieces go, and how to take a point there.
 */
function crown(lean, up, back) {
  const at = [0.005, 1.42 + up, -back];
  const turn = new THREE.Euler(-lean, 0, 0);
  return { pieces: { at, turn: [-lean, 0, 0] }, point: (p) => p.applyEuler(turn).add(vec(...at)) };
}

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

/** The Aprendiz as he is in the file, with his cap in the petrol of the game and no grey on leather. */
export function aprendiz(body) {
  const picture = body.picture();
  toPetrol(picture.pixels.data, [0x1f, 0x6f, 0x7c]);
  body.put(picture);
  body.repaint((at, colour) => {
    if (!['boots', 'gloves', 'legs'].includes(regionAt(at, colour))) return;
    const light = Math.max(colour.r, colour.g, colour.b);
    const grey = 1 - THREE.MathUtils.smoothstep((light - Math.min(colour.r, colour.g, colour.b)) / (light + 0.01), 0.2, 0.5);
    colour.lerp(new THREE.Color(0.92 * light, 0.58 * light, 0.42 * light), 0.85 * grey);
  });
  return { cloths: [], blink: eyes(body) };
}

const inPatch = (u, v, [cu, cv, w, h]) => Math.abs(u - cu) < w && Math.abs(v - cv) < h;
const onSeam = (u, v, [cu, cv, w, h], edge = 0.02) => inPatch(u, v, [cu, cv, w, h]) && !inPatch(u, v, [cu, cv, w - edge, h - edge]);

export function espadachim(body) {
  dye(body, {
    cap: hairColour, scarf: CREAM, coat: 0x8c2640, patch: BRASS, legs: 0x4a3a40, gloves: 0x5b3a30,
    boots: ({ y, z }) => (z > 0.1 && y < 0.2 ? 0x8496a2 : 0x5b3a30),
  });
  pressCap(body);
  clearFace(body);
  const worn = crown(0.44, 0.07, 0.035);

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
  body.wear('Head', fuse([place(helm, worn.pieces), locks()]));

  const plumes = [[0, 1, 0.105], [0.5, 0.8, 0.085], [-0.5, 0.8, 0.085]].map(([aside, long, fat], n) => new Cloth(body, {
    across: 8, down: 8, round: true, joint: 'Head', thick: 0.004, fine: 4, weight: 0.5, air: 0.6,
    place(u, v) {
      const way = v ** 1.1 * long;
      const middle = vec(Math.sin(aside) * 0.5 * way, 0.51 + 0.27 * Math.sin(v * 2) * long - 0.4 * way ** 2.4, 0.03 - 0.62 * way * Math.cos(aside));
      const size = 0.022 + fat * Math.sin(Math.PI * Math.min(1, v * 0.84 + 0.1)) ** 0.75;
      const slope = lerp(1.3, -0.8, v);
      const around = u * TAU;
      middle.add(vec(Math.sin(around) * size, Math.cos(around) * size * Math.cos(slope), Math.cos(around) * size * Math.sin(slope)));
      return worn.point(middle);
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
      piece(turned([[0.1, 0.02], [0.14, 0.035], [0.13, 0.1], [0.115, 0.17], [0.08, 0.19]], { around: 24 }), STEEL, { shine: 0.5 }),
      piece(ring(0.135, 0.017, 26, 8).rotateX(Math.PI / 2), BRASS, { at: [0, 0.03, 0], shine: 0.6 }),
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
    across: 10, down: 9, joint: 'Spine02', thick: 0.026, air: 0.85, weight: 1.45,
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
    cap: hairColour, scarf: AMBER, coat: PLUM, patch: AMBER, legs: 0x35203f, gloves: 0xe9cf9b, boots: 0x7d4a2a,
  });
  pressCap(body);
  clearFace(body, 0.95); // the hat gives light

  // The shade of a lamp for a hat: pleats, a fringe of bobbles and a tip that falls back.
  const worn = crown(0.55, 0.1, 0.12);
  const PLEATS = 16;
  const brim = 0.56;
  const hat = new Cloth(body, {
    across: 32, down: 9, round: true, joint: 'Head', thick: 0.02, fine: 4, weight: 0.7, air: 0.5,
    place(u, v) {
      const around = u * TAU;
      const fold = 1 + 0.035 * Math.cos(around * PLEATS) * (1 - v);
      const size = (v < 0.12 ? brim : lerp(0.44, 0.02, ((v - 0.12) / 0.88) ** 0.8)) * fold;
      const high = v < 0.12 ? 0 : 0.07 + 0.86 * ((v - 0.12) / 0.88);
      const fall = Math.max(0, v - 0.45) ** 2;
      return worn.point(vec(-Math.sin(around) * size - 0.2 * fall, high - 0.5 * fall, Math.cos(around) * size - 1.5 * fall));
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
  body.wear('Head', fuse([place(bobbles, worn.pieces), locks({ back: false })]));

  const stitched = (u, v) => Math.abs(v - 0.8) < 0.018 && Math.floor(u * 60) % 2;
  const robe = new Cloth(body, {
    across: 24, down: 10, round: true, joint: 'Waist', thick: 0.026, weight: 1.1,
    place(u, v) {
      const around = u * TAU;
      const size = lerp(0.24, 0.52, v ** 0.8) * (1 + 0.05 * v * Math.cos(around * 7));
      return vec(MIDDLE + Math.sin(around) * size, lerp(1.0, 0.27, v), 0.02 + Math.cos(around) * size);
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
  // A hat folded from felt: the brim turned up over the forehead, held by a button, and behind the
  // tail of a bird.
  clearFace(body);
  const worn = crown(0.42, 0.08, 0.04);
  const hat = new Cloth(body, {
    across: 32, down: 10, round: true, joint: 'Head', thick: 0.03, fine: 3,
    place(u, v) {
      const around = u * TAU;
      const [x, z] = [Math.sin(around), Math.cos(around)];
      const ahead = Math.max(0, z);
      const behind = Math.max(0, -z);
      if (v < 0.3) {
        const out = 1 - v / 0.3;
        const size = 0.38 + out * (0.09 + 0.32 * behind ** 7);
        const high = out * (0.03 + 0.2 * ahead ** 1.5 + 0.13 * Math.abs(x) ** 2 - 0.03 * behind);
        return worn.point(vec(-x * size, high, z * size));
      }
      const t = (v - 0.3) / 0.7;
      const size = 0.38 * Math.max(0.02, 1 - t ** 1.7) ** 0.85;
      return worn.point(vec(-x * size * (1 - 0.3 * t), 0.52 * t, z * size - 0.36 * t ** 2.4));
    },
    hold: (u, v) => (v < 0.7 ? 1 : lerp(0.8, 0.3, (v - 0.7) / 0.3)),
    paint(u, v, inside) {
      if (v < 0.035) return CREAM;
      if (inside) return v < 0.3 ? TEAL : 0x7d3220;
      if (v > 0.32 && v < 0.43) return TEAL;
      return Math.floor(v * 40) % 2 ? RUST : 0xb9522d;
    },
  });
  // A long feather with some body, so that it is seen from every side.
  const quill = (v) => worn.point(vec(0.34 + 0.44 * v, 0.1 + 0.62 * v - 0.16 * v * v, 0.12 - 0.62 * Math.max(0, v) ** 1.4));
  const feather = new Cloth(body, {
    across: 10, down: 10, round: true, joint: 'Head', thick: 0.004, fine: 4, weight: 0.4, air: 0.8,
    place(u, v) {
      const way = quill(v + 0.02).sub(quill(v - 0.02)).normalize();
      const flat = new THREE.Vector3().crossVectors(way, vec(Math.cos(0.5 + 0.8 * v), Math.sin(0.5 + 0.8 * v), 0)).normalize();
      const full = Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.93)) ** 0.7;
      const around = u * TAU;
      return quill(v)
        .addScaledVector(flat, Math.sin(around) * 0.105 * full)
        .addScaledVector(new THREE.Vector3().crossVectors(way, flat), Math.cos(around) * 0.035 * full);
    },
    hold: (u, v) => (v < 0.12 ? 1 : lerp(0.7, 0.1, v)),
    paint(u, v) {
      if (Math.abs(Math.sin(u * TAU)) < 0.16) return 0xb98a4a;
      if (v > 0.76) return RUST;
      return Math.floor(v * 20 + Math.abs(Math.sin(u * TAU)) * 1.5) % 2 ? 0xfaf0d8 : 0xe6d3aa;
    },
  });
  body.wear('Head', fuse([locks(), place(button(0.065, BRASS, WINE_DARK, { at: [0.375, 0.14, 0.29], turn: [-0.45, 0.91, 0] }), worn.pieces)]));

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
    against: [...TORSO, ...arms(1.45)],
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
