import * as THREE from 'three';
import type { Vec } from '../sim/types';
import { PLACES, type PlaceId } from '../village/map';
import { type Cover, matrix } from './villagebuild';
import { COLOR_OF } from './villageground';
import { arch, ball, block, BRASS, cord, cut, Hands, hoop, IRON, lathe, LINEN, LIT, OAK, outline, PINE, plank, type Site, STEEL, TAU, tube } from './villageshapes';

// The houses of Vila Retalho, made of what was forgotten in the attic. Each one has the silhouette
// of the thing it was, a light of its own and the colour of its ribbon on the ground. They stand
// inside of the circles of src/village/map.ts, which is where nobody walks.

export const PLACE = Object.fromEntries(PLACES.map(({ id, pos }) => [id, pos])) as Record<PlaceId, Vec>;
const handsAt = (site: Site, x: number, z: number, turn = 0, scale = 1) => new Hands(site, matrix(x, 0, z, turn, scale));

// ---------------------------------------------------------------- the forge

/** Middle of the sewing machine, and how much it is turned to the square. */
const FORGE = { x: -8.95, z: -5.02, turn: 0.339 };

/** An old sewing machine. The fire burns under its arm, and the smoke leaves by a thimble. */
export function forge(site: Site): void {
  const here = handsAt(site, FORGE.x, FORGE.z, FORGE.turn);
  const iron: Cover = { ...IRON, size: 2.4 };
  here.put(block(8.5, 0.86, 2.6, 0.1), { ...OAK, size: 2.2 });
  here.put(plank(8.62, 0.09, 2.72), { ...PINE, size: 1.2 }, 0, 0.8, 0);
  for (const x of [-2.6, -0.4]) {
    here.put(block(1.8, 0.44, 0.1, 0.04), { ...PINE, size: 1.6 }, x, 0.2, 1.29);
    here.put(ball(0.08), BRASS, x, 0.42, 1.4);
  }
  here.put(block(7.9, 0.26, 2.2, 0.08), iron, 0, 0.88, 0);
  here.put(new THREE.BoxGeometry(7.5, 0.04, 0.02), BRASS, 0, 1.02, 1.11);

  // The machine, seen from its side.
  const body = new THREE.Shape();
  body.moveTo(3.75, 1.1).lineTo(3.75, 3.45).bezierCurveTo(3.75, 4.2, 3.3, 4.42, 2.7, 4.42).lineTo(-2.0, 4.2);
  body.bezierCurveTo(-2.5, 4.2, -2.7, 4.6, -3.1, 4.6).bezierCurveTo(-3.7, 4.6, -3.9, 4.2, -3.9, 3.8).lineTo(-3.9, 2.35);
  body.bezierCurveTo(-3.9, 2.05, -3.65, 1.98, -3.45, 1.98).lineTo(-2.85, 1.98).bezierCurveTo(-2.55, 1.98, -2.4, 2.15, -2.4, 2.45);
  body.bezierCurveTo(-2.4, 3.0, -2.15, 3.2, -1.65, 3.2).lineTo(0.7, 3.1).bezierCurveTo(1.45, 3.05, 1.7, 2.65, 1.7, 2.0).lineTo(1.55, 1.1);
  here.put(cut(body, 0.95, 0.17, 7), iron);
  // Its gold, on the arm and around the foot.
  const gold: Cover = { ...IRON, weave: 'scroll', print: 0xe3ad4c, shine: 0.2 };
  here.put(new THREE.PlaneGeometry(4.1, 0.72), { ...gold, times: [4, 1] }, -0.35, 3.7, 0.66, 0, 0, -0.035);
  here.put(new THREE.PlaneGeometry(0.95, 1.5), { ...gold, times: [0.5, 1] }, -3.15, 3.2, 0.66);

  // The door of the smith, up two steps, and his window.
  here.door(2.85, 1.1, 0.6, 0.86, 1.42, { color: 0xb0452f, weave: 'wood', print: 0x7c2c20, size: 1 });
  here.put(block(1.5, 0.3, 0.55, 0.05), { ...PINE }, 2.85, 0, 1.78);
  here.put(block(1.3, 0.62, 0.42, 0.05), { ...PINE }, 2.85, 0, 1.46);
  here.porthole(2.85, 3.3, 0.66, 0.4);

  // The hearth: a ring of bricks full of embers, with flames of felt.
  const fire = here.at(-0.45, 1.14, 0.12);
  fire.put(tube(0.86, 0.94, 0.62, 18), { color: 0xa8553c, weave: 'brick', print: 0xdcc3a0, times: [2, 0.5] });
  fire.put(tube(0.94, 0.94, 0.1, 18), { ...IRON }, 0, 0.6, 0);
  // Coals: black on top, and red where one touches the other.
  fire.put(new THREE.CircleGeometry(0.84, 18).rotateX(-Math.PI / 2), { color: 0xff5a1a, glow: 1 }, 0, 0.69, 0);
  for (let i = 0; i < 22; i++) {
    const [a, r] = [i * 2.4, 0.165 * Math.sqrt(i)];
    fire.put(new THREE.IcosahedronGeometry(0.17 + 0.03 * (i % 3), 0).scale(1, 0.7, 0.85), { color: [0x4a2420, 0x6a2a1c, 0x3a2028, 0xb0401c][i % 4], glow: i % 4 === 3 ? 0.7 : 0.16 }, Math.cos(a) * r, 0.7 + 0.03 * (i % 2), Math.sin(a) * r, i * 1.7, 0, 0.3 * (i % 5));
  }
  const flame = new THREE.Shape();
  flame.moveTo(0, 0).bezierCurveTo(0.42, 0.02, 0.42, 0.42, 0.18, 0.66).bezierCurveTo(0.1, 0.78, 0.12, 0.9, 0.06, 1.06).bezierCurveTo(-0.06, 0.8, -0.36, 0.6, -0.36, 0.32).bezierCurveTo(-0.36, 0.1, -0.2, 0, 0, 0);
  for (const [x, z, size, color] of [[-0.34, -0.1, 0.8, 0xff7a22], [0.32, -0.12, 0.9, 0xff6a1c], [0, -0.02, 1.12, 0xff8f2a], [-0.12, 0.2, 0.68, 0xffc64a], [0.2, 0.24, 0.6, 0xffd866]]) {
    fire.put(cut(flame, 0.05, 0.02, 5), { color, glow: 1, sway: (_x, y) => 0.22 * y * y }, x, 0.68, z, -0.2, 0, 0, size);
  }
  fire.shine(0, 1.15, 0.5, 5.2, 1.7, 2.1, 0xff8a2a);
  site.halos.at(-1)!.fire = true;
  for (let i = 0; i < 9; i++) site.embers.push(fire.world((i % 3) * 0.3 - 0.3, 0.9, 0.1 + (i % 2) * 0.2));

  // Needle, foot and the thread that comes from the spool on top.
  here.put(tube(0.13, 0.13, 0.4, 10), STEEL, -3.15, 1.66, 0);
  here.put(tube(0.05, 0.02, 0.6, 7), STEEL, -3.15, 1.1, 0);
  here.put(block(0.5, 0.07, 0.34, 0.03), STEEL, -3.1, 1.24, 0.1);
  here.spool(1.35, 4.28, 0, 0.5, 1.02, 0xc8392f);
  here.put(cord([[0.95, 4.72, 0.1], [-0.8, 4.62, 0.3], [-2.9, 4.66, 0.5], [-3.55, 3.9, 0.74], [-3.3, 2.7, 0.74], [-3.12, 1.6, 0.2]], 0.028), { color: 0xd8443a });
  for (const y of [3.95]) here.put(lathe([[0.2, 0], [0.2, 0.05], [0.09, 0.12], [0, 0.13]], 14), BRASS, -3.5, y, 0.66, 0, Math.PI / 2);
  // The wheel, at the end of the shaft.
  here.put(tube(0.22, 0.22, 0.5, 12), IRON, 3.7, 3.35, 0, 0, 0, -Math.PI / 2);
  here.put(hoop(0.86, 0.14, 26, 8), { ...IRON, shine: 0.6 }, 4.18, 3.35, 0, Math.PI / 2);
  here.put(hoop(0.86, 0.045, 26, 5), BRASS, 4.33, 3.35, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) here.put(new THREE.BoxGeometry(0.1, 1.7, 0.14), IRON, 4.18, 3.35, 0, 0, (i * Math.PI) / 3);

  // The chimney: a thimble upside down.
  here.put(tube(0.3, 0.34, 0.5, 14), { ...IRON }, -0.5, 4.2, -0.1);
  here.put(lathe([[0.32, 0], [0.36, 0.06], [0.36, 0.14], [0.42, 0.2], [0.52, 0.86], [0.57, 0.92], [0.55, 1], [0.46, 0.98]], 20), { ...BRASS, weave: 'dots', print: 0x7d4f1e, times: [3, 1.2] }, -0.5, 4.62, -0.1);
  const top = here.world(-0.5, 5.6, -0.1);
  site.chimneys.push({ ...top, size: 1.05, color: 0x9b94a6, strength: 0.62, count: 9 });

  // Matches for the fire, and needles waiting to be swords.
  for (const [x, y, z] of [[-1.9, 0.1, 1.55], [-1.62, 0.1, 1.72], [-1.76, 0.28, 1.63], [-1.45, 0.1, 1.5]]) {
    const match = here.at(x, y, z, 0.28, 1, 0, Math.PI / 2);
    match.put(tube(0.085, 0.085, 1.5, 6).translate(0, -0.75, 0), { ...PINE, color: 0xe6c48c });
    match.put(ball(0.13, 0.19, 0.13, 8), { color: 0xc9402f }, 0, 0.78, 0);
  }
  here.spool(-3.55, 0, 1.6, 0.34, 0.72, 0x5f7fa8, OAK);
  for (const [i, tall] of [1.5, 1.75, 1.35].entries()) {
    here.put(tube(0.05, 0.05, tall, 6), STEEL, -3.62 + i * 0.12, 0.55, 1.56 + (i % 2) * 0.1, 0, 0.05 * i, 0.14 - i * 0.16);
    here.put(hoop(0.07, 0.03, 8, 4), STEEL, -3.62 + i * 0.12 - (0.14 - i * 0.16) * tall, 0.6 + tall, 1.56 + (i % 2) * 0.1 + 0.05 * i * tall);
  }
  here.lantern(4.42, 2.05, 0.62, 1.05);
  here.put(cord([[4.05, 3.1, 0.5], [4.42, 3.12, 0.62], [4.42, 2.82, 0.62]], 0.03, 8), IRON);
}

// ---------------------------------------------------------------- the atelier

/** A striped hat box with its lid half open, a bow, and a pincushion on top. */
export function atelier(site: Site): void {
  const here = handsAt(site, -1.75, -9.8);
  const rose = COLOR_OF.alfinete;
  here.put(tube(2.42, 2.42, 0.16, 36), { color: 0xa84a66 });
  here.put(tube(2.34, 2.3, 2.75, 40, true), { color: 0xf4dfc6, weave: 'stripes', print: 0xd4869a, times: [7, 1] }, 0, 0.1, 0);
  here.put(new THREE.CircleGeometry(2.3, 36).rotateX(-Math.PI / 2), { ...LIT, color: 0xf0a850, glow: 0.8 }, 0, 2.7, 0);
  // A measuring tape runs around it.
  here.put(tube(2.38, 2.37, 0.24, 40, true), { color: 0xf2c84b, weave: 'stripes', print: 0x7a4a2a, times: [26, 1] }, 0, 2.28, 0);
  const lid = here.at(0, 2.92, -0.1, 0, 1, -0.1, 0.05);
  lid.put(lathe([[2.56, 0], [2.6, 0.03], [2.6, 0.66], [2.52, 0.78], [1.9, 0.86], [0, 0.94]], 40), { color: rose, weave: 'dots', print: 0xf6dfc4, times: [9, 2.2] });
  lid.put(tube(2.64, 2.63, 0.2, 40, true), { color: 0xf3e2bd, weave: 'linen', times: [9, 0.4] }, 0, 0.02, 0);
  // Its ribbon goes over the lid and closes in a bow in front.
  lid.put(new THREE.BoxGeometry(0.62, 0.05, 5.0), LINEN, 0, 0.9, 0);
  lid.put(new THREE.BoxGeometry(0.62, 0.74, 0.05), LINEN, 0, 0.42, 2.58);
  lid.bow(0, 0.98, 2.42, 2.5, { color: 0xf7e8c6, weave: 'linen', size: 0.8 }, 0, -0.35);
  // The pincushion, like a tomato.
  const cushion = lid.at(0.15, 0.86, -0.35);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    cushion.put(ball(0.52, 0.52, 0.42, 10), { color: i % 2 ? 0xd8412f : 0xcb3527, weave: 'linen', size: 0.8 }, Math.cos(a) * 0.5, 0.42, Math.sin(a) * 0.5, -a);
  }
  const leaf = new THREE.Shape();
  for (let i = 0; i <= 10; i++) leaf[i ? 'lineTo' : 'moveTo'](Math.cos((i / 10) * TAU) * (i % 2 ? 0.2 : 0.62), Math.sin((i / 10) * TAU) * (i % 2 ? 0.2 : 0.62));
  cushion.put(cut(leaf, 0.06, 0.03), { color: 0x5f9a55, weave: 'linen' }, 0, 0.94, 0, 0, -Math.PI / 2);
  for (const [x, z, tall, pitch, roll, head] of [[-0.4, 0.1, 0.95, 0.1, 0.35, 0xf0b93a], [0.42, 0.2, 1.05, 0.12, -0.32, 0x3f9a96], [0.05, -0.2, 1.3, -0.1, 0.02, 0xf6ecd6], [-0.05, 0.45, 0.75, 0.4, 0.1, 0x6f8fc4], [0.62, -0.25, 0.8, -0.2, -0.55, 0xe07a3a]]) {
    cushion.pin(x, 0.8, z, tall, head, 0.035, 0.15, pitch, roll);
  }

  // The way in, always open: a curtain on each side of the light.
  const front = here.at(0.1, 0.1, 2.26);
  front.put(cut(arch(1.5, 2.12), 0.14, 0.03), { color: 0xa84a66 }, 0, 0, 0);
  front.put(new THREE.ShapeGeometry(arch(1.2, 1.95)), { ...LIT, glow: 0.95 }, 0, 0, 0.12);
  const curtain = outline([[0, 0.02], [0.44, 0.02], [0.2, 0.8], [0.62, 1.88], [0, 1.88]]);
  for (const side of [-1, 1]) {
    front.put(new THREE.ShapeGeometry(curtain), { color: 0x4f9c97, weave: 'stripes', print: 0xbfe0d2, size: 0.55, sway: (_x, y) => 0.05 * Math.max(0, 1.6 - y) }, side * -0.62, 0, 0.16, side > 0 ? 0 : Math.PI);
  }
  front.put(block(1.7, 0.12, 0.6, 0.05), { ...PINE }, 0, -0.1, 0.35);
  front.shine(0, 1, 0.7, 3.8, 1.15, 1.9);
  for (const a of [-0.62, 0.66]) {
    const wall = here.at(Math.sin(a) * 2.36, 1.35, Math.cos(a) * 2.36, a);
    wall.porthole(0, 0.05, 0, 0.42, { color: 0xf3e2bd });
    wall.put(block(1.05, 0.26, 0.3, 0.06), { color: 0xc98a4a, weave: 'wood', print: 0x7d4f2c, size: 0.8 }, 0, -0.82, 0.16);
    for (let i = 0; i < 5; i++) {
      wall.put(ball(0.13, 0.12, 0.12, 7), { color: [0xf0b93a, 0xf6ecd6, 0xe07a8a][(i + (a > 0 ? 1 : 0)) % 3] }, -0.4 + i * 0.2, -0.44 + (i % 2) * 0.09, 0.2);
      wall.put(ball(0.16, 0.12, 0.14, 6), { color: 0x6f9f4f }, -0.4 + i * 0.2, -0.56, 0.18);
    }
  }

  // A dress on its stand, half made.
  const form = handsAt(site, -4.42, -8.35, 0.25);
  form.put(lathe([[0.42, 0], [0.4, 0.05], [0.1, 0.1], [0.05, 0.2], [0.05, 0.8]], 14), OAK);
  form.put(lathe([[0.74, 0.32], [0.62, 0.7], [0.36, 1.12], [0.24, 1.3]], 18), { color: 0x6f94b4, weave: 'plaid', print: 0xf3ead2, times: [3, 1.3] });
  form.put(lathe([[0.24, 1.28], [0.27, 1.45], [0.35, 1.7], [0.31, 1.95], [0.12, 2.06], [0.1, 2.2], [0, 2.22]], 18), { color: 0xeed7ae, weave: 'linen', times: [3, 1.5] });
  form.put(hoop(0.27, 0.05, 16, 5), { color: rose }, 0, 1.3, 0, 0, Math.PI / 2);
  form.put(ball(0.09), OAK, 0, 2.28, 0);

  // Scissors of a giant, standing on their points.
  const shears = handsAt(site, 1.28, -9.35, -0.1);
  const blade = outline([[-0.09, 0.02], [0.05, 0], [0.16, 1.35], [0.13, 1.7], [-0.08, 1.7]]);
  for (const side of [-1, 1]) {
    const half = shears.at(0, 0, side * 0.05, side > 0 ? 0 : Math.PI, 1, 0, side * 0 + 0.13);
    half.put(cut(blade, 0.06, 0.015), { ...STEEL, shine: 0.9 }, 0.02, 0, 0);
    half.put(cord([[0, 1.62, 0], [-0.12, 1.95, 0], [-0.3, 2.2, 0]], 0.08, 6, 7), { color: COLOR_OF.alfinete, shine: 0.3 });
    half.put(hoop(0.34, 0.085, 18, 7), { color: COLOR_OF.alfinete, shine: 0.3 }, -0.42, 2.48, 0, 0, 0, 0, [0.85, 1.15, 1]);
  }
  shears.put(tube(0.1, 0.1, 0.24, 10).translate(0, -0.12, 0), BRASS, 0, 1.52, 0, 0, Math.PI / 2);
  // Rolls of cloth in a basket.
  const rolls = handsAt(site, 1.05, -10.2);
  rolls.put(lathe([[0.42, 0], [0.55, 0.7], [0.58, 0.72], [0.5, 0.7]], 14), { color: 0xc49a5c, weave: 'knit', times: [2, 0.8] });
  for (const [x, z, color, print, weave, tilt] of [[-0.2, 0.05, 0x7fa58c, 0xf6ead0, 'dots', 0.12], [0.22, 0.02, 0xe3b65a, 0xc4604a, 'flowers', -0.14], [0, -0.22, 0x8f7fb0, 0xf0e2d0, 'stripes', 0]] as const) {
    rolls.put(tube(0.2, 0.2, 1.75, 12), { color, print, weave, times: [1, 1.6] }, x, 0.15, z, 0, 0, tilt);
  }
}

// ---------------------------------------------------------------- the stall

/** An open suitcase full of things to trade, under a patched umbrella with scraps hanging from it. */
export function stall(site: Site): void {
  const here = handsAt(site, 11.0, -4.75, -0.22);
  const green = COLOR_OF.retros;
  // The umbrella.
  const patches: Cover[] = [
    { color: 0x4f8f5c, weave: 'linen' }, { color: 0xf0dfb4, weave: 'stripes', print: 0x7fae78 }, { color: 0xd9a03f, weave: 'dots', print: 0xfbeec8 }, { color: 0x4f8f5c, weave: 'plaid', print: 0xbcd29a },
    { color: 0xf0dfb4, weave: 'flowers', print: 0xc8553f }, { color: 0x3f7f72, weave: 'dots', print: 0xe6e2b8 }, { color: 0xc8694a, weave: 'linen' }, { color: 0xf0dfb4, weave: 'plaid', print: 0x86b48a },
  ];
  const dome = here.at(0.1, 3.4, -0.15, 0.2, 1, -0.2, 0.06);
  const RIM = 2.72;
  const high = (r: number) => 1.42 * Math.sqrt(Math.max(0, 1 - (r / (RIM * 1.08)) ** 2)) - 0.53;
  patches.forEach((cover, i) => {
    const [from, to] = [(i / 8) * TAU, ((i + 1) / 8) * TAU];
    // Between two ribs the cloth hangs a little.
    const panel = new THREE.PlaneGeometry(1, 1, 8, 6);
    const at = panel.getAttribute('position');
    for (let k = 0; k < at.count; k++) {
      const [u, v] = [at.getX(k) + 0.5, 0.5 - at.getY(k)];
      const a = from + (to - from) * u;
      const slack = Math.sin(u * Math.PI);
      const r = v * RIM * (1 - 0.1 * slack * v);
      at.setXYZ(k, Math.sin(a) * r, high(r) - 0.12 * slack * v * v + (v > 0.99 ? 0.07 * slack : 0), Math.cos(a) * r);
    }
    panel.computeVertexNormals();
    dome.put(panel, { ...cover, times: [1.4, 1.6], sway: (x, _y, z) => 0.03 * (Math.hypot(x, z) / RIM) ** 3 });
    dome.put(cord([0, 0.35, 0.7, 1].map((t) => [Math.sin(from) * RIM * t, high(RIM * t) + 0.025, Math.cos(from) * RIM * t]), 0.03, 8, 4), PINE);
    dome.put(ball(0.075, 0.075, 0.075, 7), BRASS, Math.sin(from) * RIM, high(RIM), Math.cos(from) * RIM);
    // A scrap hangs from the end of each rib.
    if (Math.cos(from) > -0.4) {
      const flag = outline([[-0.17, 0], [0.17, 0], [0.15, -0.46], [0, -0.36], [-0.15, -0.46]]);
      const { color, weave, print } = patches[(i * 3 + 2) % 8];
      dome.put(new THREE.ShapeGeometry(flag), { color, weave, print, size: 0.5, sway: (_x, y) => -y * 0.32 }, Math.sin(from + 0.4) * RIM * 0.93, high(RIM) - 0.05, Math.cos(from + 0.4) * RIM * 0.93, from);
    }
  });
  dome.put(lathe([[0.16, 0], [0.12, 0.12], [0.05, 0.3], [0, 0.34]], 10), BRASS, 0, high(0) - 0.02, 0);
  here.put(tube(0.07, 0.07, 4.2, 8), OAK, 0.1, 0, 0.1, 0, -0.06, 0);

  // The suitcase on its trestles.
  const counter = here.at(-0.35, 0, 0.85);
  for (const x of [-1.05, 1.05]) for (const z of [-0.4, 0.4]) counter.put(plank(0.12, 0.8, 0.12), OAK, x, 0, z, 0, z * 0.18, -x * 0.06);
  const leather: Cover = { color: 0x9a5a34, weave: 'brush', size: 1.2, shine: 0.15 };
  counter.put(block(2.9, 0.5, 1.3, 0.1), leather, 0, 0.76, 0);
  counter.put(plank(2.66, 0.04, 1.08), { color: 0xf0dfb4, weave: 'plaid', print: green, size: 0.8 }, 0, 1.25, 0);
  for (const x of [-1.3, 1.3]) for (const z of [-0.5, 0.5]) counter.put(ball(0.17, 0.27, 0.17, 8), { color: 0xc9893f }, x, 1.02, z);
  for (const x of [-0.8, 0.8]) counter.put(block(0.2, 0.3, 0.06, 0.02), BRASS, x, 0.92, 0.66);
  counter.put(cord([[-0.3, 1.02, 0.66], [-0.26, 0.86, 0.78], [0.26, 0.86, 0.78], [0.3, 1.02, 0.66]], 0.05, 10, 6), OAK);
  const lid = counter.at(0, 1.24, -0.64, 0, 1, -0.32);
  lid.put(block(2.9, 1.25, 0.2, 0.09), leather, 0, 0, -0.12);
  lid.put(new THREE.PlaneGeometry(2.6, 1.02), { color: 0xf0dfb4, weave: 'plaid', print: green, size: 0.8 }, 0, 0.64, 0.0);
  // Cards pinned in the lid, and what else he has: buttons, threads, a jar.
  for (const [i, tint] of [0x4a78a8, 0xc25a78, 0xdfa23a, 0x8a68ad].entries()) {
    lid.put(block(0.4, 0.56, 0.03, 0.03, 1), { color: 0xfbf0d2 }, -0.96 + i * 0.62, 0.42, 0.04, 0, 0, i % 2 ? 0.07 : -0.05);
    lid.put(new THREE.PlaneGeometry(0.3, 0.34), { color: tint, weave: 'dots', print: 0xfbf0d2, size: 0.4 }, -0.96 + i * 0.62, 0.74, 0.08, 0, 0, i % 2 ? 0.07 : -0.05);
  }
  for (const [x, z, color] of [[-1.05, 0.1, 0xc8392f], [-0.72, 0.28, 0x3f8c94], [-0.78, -0.12, 0xe0a63c]]) counter.spool(x, 1.27, z, 0.15, 0.32, color);
  for (const [i, color] of [0xd9483f, 0xf6ecd6, 0x3f9a96, 0xf0b93a, 0x8a68ad].entries()) {
    counter.put(lathe([[0, 0], [0.13, 0], [0.14, 0.03], [0.11, 0.05], [0, 0.035]], 12), { color, shine: 0.3 }, -0.3 + (i % 3) * 0.25, 1.28 + (i > 2 ? 0.05 : 0), 0.24 - Math.floor(i / 3) * 0.22, 0, 0.1);
  }
  counter.put(lathe([[0.2, 0], [0.22, 0.05], [0.22, 0.4], [0.15, 0.48], [0.15, 0.54]], 12), { color: 0xb9d8d2, shine: 0.9 }, 0.62, 1.28, 0.05);
  for (let i = 0; i < 7; i++) counter.put(ball(0.075, 0.05, 0.075, 6), { color: [0xd9483f, 0xf0b93a, 0x4a78a8, 0xf6ecd6][i % 4] }, 0.62 + Math.cos(i * 2.2) * 0.17, 1.36 + i * 0.045, 0.05 + Math.sin(i * 2.2) * 0.17);
  // A pair of scales.
  counter.put(lathe([[0.17, 0], [0.15, 0.05], [0.03, 0.09], [0.03, 0.72], [0, 0.74]], 10), BRASS, 1.1, 1.28, 0.1);
  counter.put(new THREE.BoxGeometry(0.72, 0.035, 0.035), BRASS, 1.1, 1.94, 0.1, 0, 0, 0.12);
  for (const side of [-1, 1]) {
    const y = 1.94 + side * 0.043;
    counter.put(lathe([[0, 0], [0.12, 0.02], [0.17, 0.07]], 10), BRASS, 1.1 + side * 0.35, y - 0.36, 0.1);
    for (const lean of [-0.4, 0.4]) counter.put(tube(0.008, 0.008, 0.33, 4), BRASS, 1.1 + side * 0.35 + lean * 0.36, y - 0.3, 0.1, 0, 0, lean * 1.05);
  }
  here.lantern(-1.25, 2.02, 1.55, 1.0, 3.8, 1.1);
  here.put(cord([[-1.25, 2.8, 1.55], [-1.18, 3.1, 1.5]], 0.012, 3, 4), IRON);
  here.shine(0.2, 2.5, 0.4, 3.4, 0.7, 0);

  // Baskets of scraps beside it.
  for (const [x, z, size] of [[1.5, 1.55, 1], [-1.9, -0.4, 0.86]]) {
    const basket = here.at(x, 0, z, 0.3, size);
    basket.put(lathe([[0.44, 0], [0.56, 0.5], [0.6, 0.52], [0.52, 0.5]], 14), { color: 0xc49a5c, weave: 'knit', times: [2.4, 0.7] });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const { color, weave, print } = patches[i % 8];
      basket.put(ball(0.24, 0.13, 0.2, 7), { color, weave, print, size: 0.5 }, Math.cos(a) * 0.1 * Math.sqrt(i), 0.52 + 0.1 * (1 - i / 9), Math.sin(a) * 0.12 * Math.sqrt(i), a);
    }
  }
}

// ---------------------------------------------------------------- the board and the gate

/** A board of cork between two pencils, with a ruler for a roof. */
export function board(site: Site): void {
  const here = handsAt(site, PLACE.mural.x, PLACE.mural.z - 0.28);
  for (const [x, tint] of [[-1.2, 0xe3b23c], [1.2, 0x4a78a8]]) {
    here.put(tube(0.11, 0.11, 2.7, 6), { color: tint, times: [1, 2] }, x, 0, 0);
    here.put(tube(0.115, 0.115, 0.14, 10), { color: 0xc9c6b2, shine: 0.6 }, x, 2.7, 0);
    here.put(tube(0.1, 0.11, 0.2, 10), { color: 0xe88f8f }, x, 2.84, 0);
  }
  here.put(block(2.5, 1.62, 0.12, 0.04), { ...OAK }, 0, 0.72, 0);
  here.put(new THREE.PlaneGeometry(2.24, 1.36), { color: 0xd9a566, weave: 'cork', print: 0x8f5f34, size: 0.9 }, 0, 1.53, 0.09);
  // The ruler.
  const ruler = here.at(0, 2.5, 0.12, 0, 1, 0.5);
  ruler.put(new THREE.BoxGeometry(3.1, 0.56, 0.07), { ...PINE, color: 0xf0c56a, print: 0xc9963c });
  for (let i = 0; i < 25; i++) ruler.put(new THREE.BoxGeometry(0.025, i % 4 ? 0.12 : 0.22, 0.02), { color: 0x6b3d26 }, -1.44 + i * 0.12, -0.28 + (i % 4 ? 0.06 : 0.11), 0.04);
  // The ranking, a blue ribbon with a medal, and notes.
  const paper: Cover = { color: 0xfbf0d2, weave: 'paper', print: 0x8a7a68 };
  here.put(new THREE.PlaneGeometry(0.86, 1.08), { ...paper, times: [1, 1] }, -0.12, 1.5, 0.11, 0, 0, 0.015);
  here.put(new THREE.PlaneGeometry(0.86, 0.2), { color: COLOR_OF.mural }, -0.12, 1.94, 0.115, 0, 0, 0.015);
  for (const [x, y, w, h, tilt, color] of [[-0.82, 1.72, 0.46, 0.5, 0.1, 0xf6d98a], [-0.84, 1.14, 0.42, 0.42, -0.12, 0xf2c0b4], [0.7, 1.24, 0.5, 0.56, -0.08, 0xcfe0c8]]) {
    here.put(new THREE.PlaneGeometry(w, h), { ...paper, color, times: [0.6, 0.6] }, x, y, 0.11, 0, 0, tilt);
  }
  const medal = here.at(0.76, 1.86, 0.13);
  medal.put(new THREE.ShapeGeometry(outline([[-0.13, 0], [0.13, 0], [0.2, -0.46], [0.08, -0.36], [0, -0.5], [-0.08, -0.36], [-0.2, -0.46]])), { color: COLOR_OF.mural, sway: (_x, y) => -y * 0.08 });
  medal.put(tube(0.2, 0.2, 0.05, 16).rotateX(Math.PI / 2), BRASS, 0, 0.04, 0);
  for (const [x, y, color] of [[-0.12, 2.06, 0xd9483f], [-0.8, 1.93, 0x3f9a96], [-0.86, 1.31, 0xf0b93a], [0.72, 1.49, 0x4a78a8]]) here.put(ball(0.055, 0.055, 0.055, 7), { color, shine: 0.7 }, x, y, 0.14);
  here.lantern(-1.52, 1.78, 0.2, 0.9, 3.2, 0.95);
  here.put(cord([[-1.24, 2.42, 0.05], [-1.52, 2.62, 0.15], [-1.52, 2.44, 0.2]], 0.025, 8, 5), IRON);
  here.shine(0.2, 2.1, 0.9, 2.6, 0.55, 0);
}

/** Two pins of giants and a zipper that opens between them: beyond it is the field. */
export function gate(site: Site): void {
  const { x, z } = PLACE.portao;
  const here = handsAt(site, x, z - 0.6);
  for (const side of [-1, 1]) {
    here.put(tube(0.13, 0.13, 4.0, 10), { ...STEEL, shine: 0.9 }, side * 2, 0, 0, 0, 0, side * -0.03);
    here.put(ball(0.56, 0.56, 0.56, 18), { color: 0xd8483f, shine: 1 }, side * 2.12, 4.35, 0);
    // Stuck in a cushion of cloth.
    here.put(ball(0.68, 0.42, 0.62, 14), { color: side < 0 ? 0xdfa23a : 0x4f8f5c, weave: side < 0 ? 'dots' : 'plaid', print: 0xf6ead0, size: 0.7 }, side * 2, 0.16, 0);
  }
  // The zipper: a ribbon on each side of a row of brass teeth, going up and over.
  const curve = (t: number, out = 0): [number, number] => {
    const a = Math.PI * t;
    return [-Math.cos(a) * (1.92 + out), 2.35 + Math.sin(a) * (1.3 + out)];
  };
  const band = (inner: number, outer: number) => {
    const steps = 22;
    const shape = new THREE.Shape();
    for (let i = 0; i <= steps; i++) shape[i ? 'lineTo' : 'moveTo'](...curve(i / steps, outer));
    for (let i = steps; i >= 0; i--) shape.lineTo(...curve(i / steps, inner));
    return shape;
  };
  here.put(cut(band(0.09, 0.52), 0.05, 0.02), { color: 0x2f6f86, weave: 'linen', size: 0.7 }, 0, 0, 0.02);
  here.put(cut(band(-0.48, -0.09), 0.05, 0.02), { color: 0x2f6f86, weave: 'linen', size: 0.7 }, 0, 0, 0.02);
  for (let i = 0; i <= 34; i++) {
    const [cx, cy] = curve(i / 34, i % 2 ? 0.035 : -0.035);
    here.put(new THREE.BoxGeometry(0.24, 0.1, 0.16), { ...BRASS, shine: 0.9 }, cx, cy, 0.08, 0, 0, Math.atan2(cy - 2.35, cx));
  }
  // The slider hangs in the middle, with the lamp of the gate.
  const slider = here.at(0, 3.66, 0.14);
  slider.put(cut(outline([[-0.24, 0.28], [0.24, 0.28], [0.32, 0], [0.16, -0.34], [-0.16, -0.34], [-0.32, 0]]), 0.2, 0.05), { ...BRASS, shine: 0.8 });
  slider.put(hoop(0.12, 0.035, 12, 6), BRASS, 0, -0.42, 0.05);
  slider.lantern(0, -1.32, 0.05, 1.18, 5, 1.35);
  // The two leaves of the zipper, open, are the fence.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const post = here.at(side * (2.9 + i * 0.95), 0, 0.05 * i);
      post.put(tube(0.13, 0.15, 1.05, 7), PINE);
      post.put(ball(0.15, 0.1, 0.15, 8), PINE, 0, 1.05, 0);
    }
    for (const y of [0.36, 0.76]) here.put(new THREE.BoxGeometry(2.8, 0.16, 0.08), { ...PINE, color: 0xd9a868 }, side * 3.55, y, 0.06, 0, 0, side * 0.01);
  }
  // Which way the valley is.
  const post = here.at(-1.78, 0, 0.42, 0.15);
  post.put(tube(0.07, 0.08, 1.5, 7), OAK);
  post.put(cut(outline([[-0.5, 0], [0.38, 0], [0.6, 0.17], [0.38, 0.34], [-0.5, 0.34]]), 0.07, 0.02), { ...PINE, color: 0xe6bd78 }, 0.05, 1.08, 0.08, 0, 0, 0.5);
}

// ---------------------------------------------------------------- the well

/** The spool in the middle of everything, full of water, with a needle across and a thimble for a bucket. */
export function well(site: Site): void {
  const here = handsAt(site, 0, -0.5);
  const wood: Cover = { ...PINE, size: undefined, times: [4, 0.5] };
  here.put(lathe([[1.5, 0], [1.56, 0.05], [1.56, 0.17], [1.48, 0.23], [1.1, 0.23]], 36), wood);
  here.put(lathe([[1.16, 0.2], [1.24, 0.5], [1.16, 0.82]], 36), { color: 0x3f7fa6, weave: 'yarn', times: [4, 0.62] });
  here.put(lathe([[1.14, 0.8], [1.5, 0.8], [1.58, 0.85], [1.58, 0.99], [1.5, 1.05], [1.0, 1.05], [0.95, 0.99], [0.95, 0.6]], 36), wood);
  here.put(new THREE.CircleGeometry(0.98, 28).rotateX(-Math.PI / 2), { color: 0x63b7c4, weave: 'brush', size: 1.3, shine: 0.7, glow: 0.35 }, 0, 0.8, 0);
  here.put(new THREE.RingGeometry(0.5, 0.56, 24).rotateX(-Math.PI / 2), { color: 0xd8f2ee, glow: 0.4 }, 0.1, 0.81, 0.05);
  // Two crochet hooks hold the needle.
  for (const side of [-1, 1]) {
    here.put(tube(0.07, 0.09, 1.55, 8), { color: side < 0 ? 0xd98a4a : 0x8a68ad, shine: 0.4 }, side * 1.26, 1.0, 0);
    here.put(hoop(0.12, 0.05, 10, 6, 4.4), { color: side < 0 ? 0xd98a4a : 0x8a68ad, shine: 0.4 }, side * 1.26, 2.62, 0, Math.PI / 2, 0, 0.6);
  }
  here.put(tube(0.05, 0.05, 3.1, 7).translate(0, -1.55, 0), { ...STEEL, shine: 1 }, 0, 2.3, 0, 0, 0, Math.PI / 2);
  here.put(tube(0.17, 0.17, 0.6, 12).translate(0, -0.3, 0), { color: 0xc8392f, weave: 'yarn', times: [1, 0.5] }, 0, 2.3, 0, 0, 0, Math.PI / 2);
  here.put(tube(0.014, 0.014, 0.9, 4), { color: 0xd8443a }, 0.12, 1.42, 0.14);
  const thimble = here.at(0.12, 1.02, 0.14);
  thimble.put(lathe([[0, 0], [0.13, 0.01], [0.17, 0.06], [0.21, 0.32], [0.23, 0.34], [0.2, 0.33]], 14), { ...BRASS, weave: 'dots', print: 0x7d4f1e, times: [2, 0.6] });
  thimble.put(hoop(0.2, 0.014, 12, 4, Math.PI), BRASS, 0, 0.33, 0);
}

// ---------------------------------------------------------------- the neighbours

/** An old enamel kettle where somebody lives, behind the forge. */
export function kettle(site: Site): void {
  const here = handsAt(site, -10.7, -9.7, 0.1, 1.08);
  const enamel: Cover = { color: 0x3f7fa8, weave: 'speckles', print: 0xf3f0e2, times: [4, 2], shine: 0.7 };
  here.put(lathe([[1.9, 0], [2.25, 0.12], [2.42, 0.7], [2.3, 1.6], [1.85, 2.5], [1.35, 3.0], [1.2, 3.1]], 34), enamel);
  here.put(lathe([[2.27, 0.02], [2.34, 0.14], [2.3, 0.2]], 34), { color: 0x24425a });
  here.put(lathe([[1.32, 3.02], [1.42, 3.08], [1.4, 3.16], [0.9, 3.42], [0.2, 3.56], [0, 3.58]], 28), { ...enamel, times: [2, 0.7] });
  here.put(ball(0.24, 0.24, 0.24, 12), { color: 0x24323f, shine: 0.6 }, 0, 3.76, 0);
  // Spout and handle.
  const spout = new THREE.CatmullRomCurve3([[2.0, 0.9], [2.85, 1.35], [3.05, 2.3], [3.55, 3.0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const pipe = new THREE.TubeGeometry(spout, 14, 0.36, 12);
  const at = pipe.getAttribute('position');
  const middle = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    const t = Math.floor(i / 13) / 14;
    spout.getPointAt(t, middle);
    const thin = 1.25 - 0.62 * t;
    at.setXYZ(i, middle.x + (at.getX(i) - middle.x) * thin, middle.y + (at.getY(i) - middle.y) * thin, at.getZ(i) * thin);
  }
  pipe.computeVertexNormals();
  here.put(pipe, { ...enamel, times: [2, 1] });
  here.put(cord([[-1.55, 2.6, 0], [-1.7, 3.9, 0], [-0.9, 4.75, 0], [0.9, 4.75, 0], [1.7, 3.9, 0], [1.55, 2.6, 0]], 0.09, 26, 7), STEEL);
  here.put(cord([[-0.8, 4.78, 0], [0, 4.86, 0], [0.8, 4.78, 0]], 0.17, 8, 8), OAK);
  site.chimneys.push({ ...here.world(3.75, 3.2, 0), size: 0.85, color: 0xf6efe0, strength: 0.5, count: 7 });
  // Home.
  here.window(-0.95, 1.55, 2.18, 0.72, 0.86, PINE, -0.4);
  here.window(0.95, 1.6, 2.18, 0.72, 0.86, PINE, 0.4);
  here.porthole(0, 2.55, 1.84, 0.3);
}

/** Books that nobody came back for, one on the other, with a plant on top. */
export function books(site: Site): void {
  const here = handsAt(site, -5.75, -9.55, 0.2);
  const stack: [number, number, number, number, number][] = [[2.3, 0.44, 1.7, 0x9c3546, 0.05], [2.0, 0.36, 1.5, 0x2f6f86, -0.14], [2.1, 0.5, 1.55, 0xd29a3e, 0.12], [1.7, 0.32, 1.3, 0x5f8f55, -0.08]];
  let y = 0;
  for (const [wide, tall, deep, color, turn] of stack) {
    const book = here.at(0, y, 0, turn);
    for (const side of [0, tall - 0.06]) book.put(block(wide, 0.06, deep, 0.025, 1), { color, weave: 'linen', size: 0.8 }, 0, side, 0);
    book.put(plank(wide - 0.16, tall - 0.1, deep - 0.14), { color: 0xf3e4c0, weave: 'stripes', print: 0xcbb68c, size: 0.16 }, 0.04, 0.05, 0.02);
    // The spine looks at the square, with its title.
    book.put(block(wide, tall, 0.12, 0.05), { color, weave: 'linen', size: 0.8 }, 0, 0, deep / 2 - 0.02);
    for (const x of [-0.36, 0.36]) book.put(new THREE.BoxGeometry(0.05, tall * 0.92, 0.02), { ...BRASS }, wide * x, tall / 2, deep / 2 + 0.05);
    book.put(new THREE.BoxGeometry(wide * 0.4, tall * 0.26, 0.02), { ...BRASS }, 0, tall / 2, deep / 2 + 0.05);
    y += tall;
  }
  const pot = here.at(0.05, y, 0.05);
  pot.put(lathe([[0.3, 0], [0.42, 0.42], [0.47, 0.44], [0.47, 0.54], [0.4, 0.55], [0.36, 0.45]], 16), { color: 0xc96a48, weave: 'brush' });
  for (let i = 0; i < 13; i++) {
    const [a, lean] = [i * 2.4, 0.3 + 0.55 * ((i * 0.618) % 1)];
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0).quadraticCurveTo(0.17, 0.4, 0, 0.95).quadraticCurveTo(-0.17, 0.4, 0, 0);
    const stem = pot.at(0, 0.42, 0, a, 1, lean);
    stem.put(new THREE.ShapeGeometry(leaf, 5), { color: i % 3 ? 0x6fa04c : 0x93bd5a, weave: 'brush', size: 0.8, sway: (_x, up) => up * 0.09 });
  }
  here.lantern(1.35, 0, 0.75, 0.95, 2.6, 0.7);
}

/** A little house with an open book for a roof, beside the stall. */
export function bookHouse(site: Site): void {
  const here = handsAt(site, 12.3, -9.5, -0.2);
  here.put(block(3.9, 2.35, 3.2, 0.08), { color: 0xf0d8a8, weave: 'flowers', print: 0xcf8a6a, size: 1.5 });
  for (const x of [-1.95, 1.95]) for (const z of [-1.55, 1.55]) here.put(tube(0.13, 0.13, 2.4, 6), { color: x < 0 ? 0xc8553f : 0x3f8c94 }, x, 0, z);
  here.put(plank(4.1, 0.24, 3.4), { ...OAK, size: 1.4 });
  // The book: its spine is the ridge.
  const slope = 0.72;
  for (const side of [-1, 1]) {
    const cover = here.at(0, 3.72, 0, 0, 1, 0, side * -slope);
    cover.put(block(2.95, 0.1, 4.2, 0.04, 1), { color: 0x2f7f6f, weave: 'linen', size: 0.9 }, side * 1.42, -0.02, 0);
    cover.put(plank(2.72, 0.24, 3.96), { color: 0xf6e8c6, weave: 'stripes', print: 0xd2bd92, size: 0.14 }, side * 1.36, -0.27, 0);
    cover.put(plank(1.3, 0.03, 1.9), { ...BRASS, color: 0xe0b45a }, side * 1.42, 0.08, 0);
    cover.put(plank(1.1, 0.04, 1.7), { color: 0x2f7f6f, weave: 'linen', size: 0.9 }, side * 1.42, 0.085, 0);
    for (const z of [-1.96, 1.96]) cover.put(plank(2.5, 0.03, 0.08), { ...BRASS, color: 0xe0b45a }, side * 1.46, 0.08, z);
  }
  here.put(tube(0.2, 0.2, 4.24, 10).rotateX(Math.PI / 2).translate(0, 0, -2.12), { color: 0x25695c, weave: 'linen', size: 0.9 }, 0, 3.74, 0);
  // A marker comes out of the pages.
  here.put(new THREE.PlaneGeometry(0.3, 1.2, 1, 5), { color: 0xc8392f, weave: 'linen', sway: (_x, y) => 0.1 * (0.6 - y) }, -0.05, 3.15, 2.02, 0, -0.1);
  here.door(-0.95, 0.22, 1.6, 0.82, 1.42, { color: 0x3f8c94, weave: 'wood', print: 0x24606a, size: 1 });
  here.window(0.85, 1.32, 1.62, 0.95, 0.86);
  here.put(outlineGable(), { color: 0xf0d8a8, weave: 'flowers', print: 0xcf8a6a, size: 1.5 }, 0, 2.3, 1.45);
  here.porthole(0, 2.86, 1.56, 0.26);
  // A crayon for a chimney.
  here.put(tube(0.26, 0.26, 1.3, 14), { color: 0xd98a3a, weave: 'stripes', print: 0x8a4a22, times: [1, 0.6] }, 1.15, 2.9, -0.7);
  here.put(tube(0.17, 0.26, 0.3, 14), { color: 0xd98a3a }, 1.15, 4.2, -0.7);
  site.chimneys.push({ ...here.world(1.15, 4.6, -0.7), size: 0.8, color: 0xc9bfc6, strength: 0.45, count: 6 });
  here.lantern(-1.72, 1.42, 1.75, 0.85, 2.8, 0.75);
}
/** The wall under the roof of the house of the book. */
const outlineGable = () => cut(outline([[-1.95, 0], [1.95, 0], [0, 1.52]]), 0.1, 0);
