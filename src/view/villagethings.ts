import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Vec } from '../sim/types';
import { button, openBook, spool } from './fieldprops';
import { type Cover, matrix } from './villagebuild';
import { COLOR_OF } from './villageground';
import { PLACE } from './villagehouses';
import { VALLEY } from './villageland';
import { ball, block, BRASS, cord, cut, Hands, hoop, IRON, lathe, LINEN, LIT, OAK, outline, PINE, plank, type Site, STEEL, TAU, tube } from './villageshapes';

// What makes the square of Vila Retalho somebody's: clothes on the line, a cup with flowers, lamps
// around the well, little flags from house to house, and the things of each one who lives there.

const handsAt = (site: Site, x: number, z: number, turn = 0, scale = 1) => new Hands(site, matrix(x, 0, z, turn, scale));

/** The street lamps, crochet hooks with a lantern: who walks goes around them (src/village/map.ts). */
export const LAMPS: Vec[] = [{ x: -3.7, z: -4.3 }, { x: -5.1, z: 1.0 }, { x: 5.1, z: -3.2 }, { x: 5.4, z: 1.2 }];

function streetLamp(site: Site, { x, z }: Vec, tint: number): void {
  const here = handsAt(site, x, z, x < 0 ? 0 : Math.PI);
  here.put(lathe([[0.3, 0], [0.3, 0.08], [0.16, 0.14], [0.09, 0.3], [0.075, 0.5]], 12), { color: 0x7d4f2c, weave: 'wood', print: 0x5a3820, times: [2, 1] });
  here.put(tube(0.06, 0.075, 2.3, 8), { color: tint, shine: 0.5 }, 0, 0.4, 0);
  here.put(cord([[0, 2.6, 0], [0.04, 2.95, 0], [0.28, 3.12, 0], [0.52, 2.98, 0], [0.5, 2.8, 0]], 0.065, 12, 7), { color: tint, shine: 0.5 });
  here.lantern(0.5, 1.98, 0, 1.12, 4.4, 1.15);
}

/** A line of clothes in the wind. */
function clothesline(site: Site): void {
  const [from, to] = [new THREE.Vector3(-14.2, 2.3, 3.5), new THREE.Vector3(-10.1, 2.25, 2.5)];
  const here = handsAt(site, 0, 0);
  for (const [{ x, z }, tint] of [[from, 0xd98a4a], [to, 0x3f9a96]] as const) {
    here.put(tube(0.075, 0.09, 2.35, 8), { color: tint, shine: 0.4 }, x, 0, z);
    here.put(lathe([[0.28, 0], [0.26, 0.1], [0.1, 0.16]], 12), PINE, x, 0, z);
    here.put(ball(0.12), { color: tint, shine: 0.4 }, x, 2.38, z);
  }
  const at = (t: number) => from.clone().lerp(to, t).setY(2.25 - 0.28 * Math.sin(Math.PI * t));
  here.put(cord([0, 0.25, 0.5, 0.75, 1].map((t) => at(t).toArray() as [number, number, number]), 0.018, 16, 4), LINEN);
  const turn = Math.atan2(from.z - to.z, to.x - from.x);
  const hang = (t: number, shape: THREE.BufferGeometry, cover: Cover, tall: number) => {
    const { x, y, z } = at(t);
    // Held by its upper side: only what is below moves.
    here.put(shape, { ...cover, sway: (_x, up) => Math.min(0.42, 0.3 * (-up / tall) ** 1.3) }, x, y, z, turn);
  };
  const sheet = (wide: number, tall: number) => new THREE.PlaneGeometry(wide, tall, 5, 6).translate(0, -tall / 2, 0);
  const shirt = new THREE.ShapeGeometry(outline([[-0.24, 0], [-0.1, -0.06], [0.1, -0.06], [0.24, 0], [0.56, -0.26], [0.42, -0.48], [0.27, -0.36], [0.29, -0.98], [-0.29, -0.98], [-0.27, -0.36], [-0.42, -0.48], [-0.56, -0.26]]));
  const sock = new THREE.ShapeGeometry(outline([[-0.08, 0], [0.09, 0], [0.1, -0.4], [0.28, -0.5], [0.27, -0.62], [0.02, -0.62], [-0.08, -0.5]]));
  hang(0.13, shirt, { color: 0x6f94b4, weave: 'stripes', print: 0xf3ead2, size: 0.7 }, 1);
  hang(0.33, sheet(0.95, 1.15), { color: 0xe3b65a, weave: 'plaid', print: 0xfff0c8, size: 0.9 }, 1.15);
  hang(0.51, sock, { color: 0xc8553f, weave: 'stripes', print: 0xf6ead0, size: 0.35 }, 0.62);
  hang(0.585, sock, { color: 0xc8553f, weave: 'stripes', print: 0xf6ead0, size: 0.35 }, 0.62);
  hang(0.75, sheet(0.8, 1.0), { color: 0xf6ead0, weave: 'flowers', print: 0xc25a78, size: 0.9 }, 1);
  hang(0.91, sheet(0.42, 0.5), { color: 0x7fa58c, weave: 'dots', print: 0xf6ead0, size: 0.5 }, 0.5);
  for (const t of [0.04, 0.21, 0.24, 0.43, 0.5, 0.58, 0.66, 0.84, 0.88, 0.95]) here.put(plank(0.045, 0.16, 0.05), PINE, at(t).x, at(t).y - 0.1, at(t).z, turn);
  // The basket, and a second line of thread waiting for tomorrow.
  const basket = handsAt(site, -12.7, 1.75);
  basket.put(lathe([[0.5, 0], [0.64, 0.42], [0.68, 0.44], [0.6, 0.42]], 16), { color: 0xc49a5c, weave: 'knit', times: [2.6, 0.7] });
  for (const [x, z, color, weave] of [[-0.2, 0.1, 0xf6ead0, 'linen'], [0.2, 0.05, 0xc98a98, 'dots'], [0, -0.2, 0x6f94b4, 'plaid']] as const) basket.put(ball(0.34, 0.18, 0.28, 8), { color, weave, print: 0xf6ead0, size: 0.5 }, x, 0.46, z);
  spoolSeat(site, -11.2, 3.9, 0xe0a63c);
}
const spoolSeat = (site: Site, x: number, z: number, thread: number) => handsAt(site, x, z).spool(0, 0, 0, 0.42, 0.62, thread);

/** Flowers with a button in the middle, in a teacup and in an old drawer. */
function garden(site: Site): void {
  const cup = handsAt(site, 12.5, 3.55, 0.3);
  const china: Cover = { color: 0xf4ead2, weave: 'flowers', print: 0x4a78a8, times: [3, 1], shine: 0.7 };
  cup.put(lathe([[0, 0.02], [1.2, 0.02], [1.75, 0.2], [1.78, 0.25], [1.7, 0.27], [0.9, 0.12]], 32), { ...china, times: [4, 0.6] });
  cup.put(lathe([[0.62, 0.1], [0.62, 0.2], [0.95, 0.42], [1.24, 0.95], [1.32, 1.35], [1.34, 1.4], [1.26, 1.4], [1.18, 1.2]], 32), china);
  cup.put(lathe([[1.33, 1.3], [1.36, 1.36], [1.31, 1.42]], 32), { color: 0x4a78a8, shine: 0.5 });
  cup.put(hoop(0.4, 0.1, 16, 7, Math.PI * 1.1), china, 1.32, 0.86, 0, 0, 0, -Math.PI * 0.55);
  cup.put(new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2), { color: 0x6a4632 }, 0, 1.24, 0);
  const flower = (hands: Hands, x: number, y: number, z: number, tall: number, petal: number, heart: number, lean: number, size = 1) => {
    const stem = hands.at(x, y, z, 0, 1, 0.08, lean);
    stem.put(tube(0.03, 0.035, tall, 5), { color: 0x5f8f45 });
    stem.put(ball(0.2, 0.05, 0.1, 6), { color: 0x7fae52 }, 0.16, tall * 0.4, 0, 0, 0, 0.5);
    stem.put(ball(0.2, 0.05, 0.1, 6), { color: 0x6f9f4a }, -0.16, tall * 0.55, 0, 0, 0, -0.5);
    const head = stem.at(0, tall, 0.04, 0, size, -0.6);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      head.put(ball(0.14, 0.17, 0.05, 7), { color: petal, weave: 'linen' }, Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0, 0, 0, -a);
    }
    head.put(lathe([[0, 0.02], [0.1, 0.02], [0.14, 0.05], [0.14, 0.0]].reverse() as [number, number][], 12).rotateX(Math.PI / 2), { color: heart, shine: 0.4 }, 0, 0, 0.05);
    for (const [dx, dy] of [[-0.035, 0.035], [0.035, 0.035], [-0.035, -0.035], [0.035, -0.035]]) head.put(ball(0.018, 0.018, 0.012, 5), { color: 0x4a2a1c }, dx, dy, 0.1);
  };
  const PETALS = [0xe0607c, 0xf0b93a, 0xf6ecd6, 0x8a78c0, 0xe07a3a];
  for (let i = 0; i < 13; i++) {
    const [a, r] = [i * 2.4 + 0.4, 0.26 * Math.sqrt(i)];
    flower(cup, Math.cos(a) * r, 1.22, Math.sin(a) * r, 0.55 + 0.5 * (1 - r) + 0.12 * (i % 3), PETALS[i % 5], i % 5 === 1 ? 0x8a4a22 : 0xf0c04a, -Math.cos(a) * r * 0.42);
  }
  for (let i = 0; i < 9; i++) cup.put(ball(0.36, 0.24, 0.32, 7), { color: i % 2 ? 0x6f9f4a : 0x86b454, sway: (_x, y) => 0.03 + 0.03 * y }, Math.cos(i * 2.4) * 0.3 * Math.sqrt(i), 1.32, Math.sin(i * 2.4) * 0.3 * Math.sqrt(i));

  const bed = handsAt(site, 12.1, 1.35, -0.16);
  bed.put(plank(2.7, 0.06, 1.05), OAK);
  for (const z of [-0.52, 0.52]) bed.put(plank(2.7, 0.44, 0.08), PINE, 0, 0, z);
  for (const x of [-1.31, 1.31]) bed.put(plank(0.08, 0.44, 1.05), PINE, x, 0, 0);
  bed.put(ball(0.1), BRASS, 0, 0.24, 0.6);
  bed.put(plank(2.56, 0.3, 0.98), { color: 0x6a4632, weave: 'cork', print: 0x3f2a20, size: 0.8 }, 0, 0.04, 0);
  for (let i = 0; i < 5; i++) {
    // Cabbages of felt.
    const x = -1.02 + i * 0.51;
    bed.put(ball(0.17, 0.17, 0.17, 8), { color: 0xc4d98a }, x, 0.46, i % 2 ? 0.14 : -0.12);
    for (let k = 0; k < 5; k++) bed.put(ball(0.18, 0.05, 0.13, 6), { color: k % 2 ? 0x8fbf6a : 0x74a656 }, x + Math.cos(k * 1.256) * 0.17, 0.42, (i % 2 ? 0.14 : -0.12) + Math.sin(k * 1.256) * 0.17, -k * 1.256, 0, 0.5);
  }
  // A watering can that was a thimble.
  const can = handsAt(site, 10.75, 2.5, 0.5);
  can.put(lathe([[0, 0], [0.26, 0], [0.27, 0.05], [0.23, 0.5], [0.2, 0.52]], 14), { ...STEEL, weave: 'dots', print: 0x6f7886, times: [3, 0.8] });
  can.put(cord([[0.22, 0.14, 0], [0.42, 0.3, 0], [0.56, 0.56, 0]], 0.045, 6, 6), STEEL);
  can.put(tube(0.1, 0.05, 0.1, 9), STEEL, 0.55, 0.52, 0, 0, 0, -0.6);
  can.put(hoop(0.2, 0.03, 12, 5, Math.PI), STEEL, -0.18, 0.28, 0, 0, 0, Math.PI / 2);
  streetLamp(site, { x: 10.6, z: 3.7 }, 0xc8553f);
}

/** From one house to the next: small lamps on some strings, paper flags on the others. */
function strings(site: Site): void {
  const rng = createRng(9);
  const here = handsAt(site, 0, 0);
  const PAPERS = [0xe05a4a, 0xf0b93a, 0x3f9a96, 0xf6ecd6, 0x7a68b4, 0xe58a3a, 0x5f9f5a];
  let count = 0;
  const string = (from: [number, number, number], to: [number, number, number], sag: number, lamps: boolean) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const at = (t: number) => a.clone().lerp(b, t).add(new THREE.Vector3(0, -4 * sag * t * (1 - t), 0));
    const long = a.distanceTo(b);
    here.put(cord([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => at(t).toArray() as [number, number, number]), 0.016, 18, 4), { color: lamps ? 0x4a3a3a : 0xe9d8b0 });
    const each = lamps ? 0.72 : 0.44;
    const many = Math.floor(long / each);
    const turn = Math.atan2(a.z - b.z, b.x - a.x);
    for (let i = 1; i < many; i++) {
      const { x, y, z } = at(i / many);
      if (lamps) {
        here.put(tube(0.045, 0.045, 0.08, 6), BRASS, x, y - 0.09, z);
        here.put(ball(0.085, 0.11, 0.085, 7), { ...LIT, color: 0xffd06a }, x, y - 0.18, z);
        site.halos.push({ x, y: y - 0.18, z, size: 0.52, color: 0xffa63c, strength: 0.42 });
        if (i % 3 === 1) site.lamps.push({ x, y: y - 0.18, z, reach: 2.2, strength: 0.3 });
      } else {
        const flag = outline([[-0.17, 0], [0.17, 0], [0.17, -0.44], [0, -0.3], [-0.17, -0.44]]);
        here.put(new THREE.ShapeGeometry(flag), { color: PAPERS[count++ % 7], weave: count % 3 ? 'brush' : 'dots', print: 0xfbf0d2, size: 0.5, sway: (_x, up) => -up * 0.2 }, x, y - 0.01, z, turn, 0, (rng() - 0.5) * 0.1);
      }
    }
  };
  string([-5.45, 4.3, -6.1], [-3.7, 3.9, -8.4], 0.35, true);
  string([0.4, 3.95, -8.7], [3.75, 4.3, -9.8], 0.5, false);
  string([8.05, 4.3, -9.8], [11.2, 4.65, -4.8], 0.75, false);
  string([-14.2, 2.4, 3.5], [-11.8, 4.55, -4.0], 0.5, false);
  string([-3.2, 2.95, -4.3], [4.6, 2.95, -3.2], 0.55, true);
  string([-4.6, 2.95, 1.0], [-3.7, 3.05, -4.3], 0.35, true);
  string([4.9, 2.95, 1.2], [5.1, 3.05, -3.2], 0.35, true);
}

/** The things of who lives in the square. */
function belongings(site: Site): void {
  // Vó Fita: her basket of yarn, and the radio that she never turns off.
  const yarn = handsAt(site, PLACE.fita.x + 1.55, PLACE.fita.z + 0.55);
  yarn.put(lathe([[0.32, 0], [0.42, 0.3], [0.45, 0.32], [0.38, 0.3]], 14), { color: 0xc49a5c, weave: 'knit', times: [2, 0.6] });
  for (const [x, y, z, r, color] of [[-0.14, 0.36, 0.08, 0.2, 0xc8392f], [0.17, 0.38, 0.02, 0.19, 0x8a68ad], [0.02, 0.4, -0.2, 0.18, 0xe0a63c], [0.02, 0.56, 0, 0.17, 0x3f9a96]]) {
    yarn.put(ball(r, r, r, 12), { color, weave: 'yarn', times: [1, 1] }, x, y, z, 0, 0.6, 0.5);
  }
  for (const lean of [-0.4, 0.3]) yarn.pin(lean * 0.4, 0.4, 0, 0.75, lean < 0 ? 0xf0b93a : 0xf0b93a, 0.022, 0.05, 0.1, -lean);
  const table = handsAt(site, PLACE.fita.x + 1.95, PLACE.fita.z - 0.75, -0.25);
  table.spool(0, 0, 0, 0.44, 0.66, 0x6f94b4);
  const radio = new THREE.Shape();
  radio.moveTo(-0.36, 0).lineTo(0.36, 0).lineTo(0.36, 0.42).bezierCurveTo(0.34, 0.74, 0.12, 0.84, 0, 0.9).bezierCurveTo(-0.12, 0.84, -0.34, 0.74, -0.36, 0.42);
  table.put(cut(radio, 0.36, 0.03), { ...OAK, size: 0.7 }, 0, 0.68, 0);
  table.put(new THREE.CircleGeometry(0.2, 16), { color: 0xe6c88c, weave: 'linen', size: 0.2 }, 0, 1.24, 0.215);
  table.put(hoop(0.2, 0.025, 16, 5), BRASS, 0, 1.24, 0.215);
  table.put(new THREE.PlaneGeometry(0.44, 0.13), { ...LIT, color: 0xffc765 }, 0, 0.9, 0.215);
  for (const x of [-0.18, 0.18]) table.put(ball(0.045, 0.045, 0.03, 7), BRASS, x, 0.78, 0.22);
  table.shine(0, 0.95, 0.5, 1.8, 0.4, 0.42);

  // Her thread rolls across the square to the cushion of Bulim Manso.
  const { x, z } = PLACE.bulim;
  const rolled = [[8.2, 0.34, 5.1], [7.6, 0.05, 5.9], [6.2, 0.05, 6.2], [4.8, 0.05, 5.6], [4.1, 0.05, 4.2], [4.9, 0.05, 3.1], [4.5, 0.05, 2.3], [x + 0.72, 0.05, z + 0.5]] as [number, number, number][];
  handsAt(site, 0, 0).put(cord(rolled, 0.05, 90, 5), { color: 0xc8392f, weave: 'yarn', times: [20, 1] });
  handsAt(site, x + 0.95, z + 0.42).put(ball(0.24, 0.24, 0.24, 12), { color: 0xc8392f, weave: 'yarn', times: [1, 1] }, 0, 0.24, 0, 0, 0.5, 0.6);

  // Botão plays with bottle caps and a spinning top.
  const toys = handsAt(site, PLACE.botao.x - 1.15, PLACE.botao.z + 0.75);
  toys.put(lathe([[0, 0], [0.03, 0.03], [0.2, 0.24], [0.22, 0.32], [0.16, 0.38], [0.04, 0.4], [0.035, 0.52], [0, 0.53]], 14), { color: 0xd8483f, weave: 'stripes', print: 0xf0c04a, times: [0.5, 1] }, 0, 0.02, 0, 0, 0.1, 0.42);
  for (const [dx, dz, color] of [[0.6, 0.35, 0x3f9a96], [0.35, 0.62, 0xf0b93a], [-0.35, 0.5, 0xc25a78]]) toys.put(tube(0.13, 0.14, 0.06, 12), { color, shine: 0.6 }, dx, 0.02, dz);

  // Seats around the well for who has time.
  spoolSeat(site, -8.7, 6.2, 0x3f9a96);
}

/** Pencils and thread close the blanket on the near side, low enough to never hide who walks behind them. */
function fence(site: Site): void {
  const here = handsAt(site, 0, 0);
  const tints = [0xe3b23c, 0x3f8c94, 0xc8553f, 0x8a68ad, 0x6f9f4a];
  const spots: [number, number][] = [];
  for (let x = -14; x <= 14.1; x += 2) spots.push([x, x < -10.6 || x > 10.6 ? 9.0 : 11.35]);
  spots.forEach(([x, z], i) => {
    const tall = 0.62 + (i % 3) * 0.08;
    here.put(tube(0.11, 0.11, tall, 6), { color: tints[i % 5] }, x, 0, z, 0.3 * i, (i % 2 ? 1 : -1) * 0.04, (i % 3 - 1) * 0.05);
    here.put(tube(0.02, 0.11, 0.2, 6), { color: 0xe9c795 }, x, tall, z, 0.3 * i, 0, 0);
    if (i % 4 === 1) here.lantern(x + 0.42, 0, z + 0.1, 0.82, 2.6, 0.7);
    const next = spots[i + 1];
    if (next && next[1] === z) here.put(cord([[x, tall - 0.12, z], [(x + next[0]) / 2, 0.22, z], [next[0], 0.55, z]], 0.028, 8, 4), LINEN);
  });
}

/** What the field keeps, seen from the gate. */
function valley(site: Site): void {
  for (const { what, x, z, size, turn } of VALLEY) {
    if (what === 'openBook') openBook(site.build, matrix(x, -0.1, z, turn, size, 0.06), 0x9c3546, 0);
    else if (what === 'spool') spool(site.build, matrix(x, -0.15, z, turn, size, 0, 0.05), 0xc8434d, 0);
    else button(site.build, matrix(x, 0.9, z, turn, size, 1.02), 0xf4e3bd, 0xc8434d, 0);
  }
  const here = handsAt(site, 0, 0);
  // The fence of the field, coming to the gate.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const [x, z] = [5.9 + side * (4.9 + i * 1.9), -10.9 - 0.25 * i - 0.12 * i * i];
      here.put(tube(0.14, 0.17, 1.15, 7), { ...PINE, color: i % 2 ? 0xcfa470 : 0xb58657 }, x, -0.02, z, i, 0.05 * Math.sin(i * 5), 0.05 * Math.cos(i * 3));
      if (i === 8) continue;
      const [nx, nz] = [5.9 + side * (4.9 + (i + 1) * 1.9), -10.9 - 0.25 * (i + 1) - 0.12 * (i + 1) ** 2];
      const long = Math.hypot(nx - x, nz - z);
      for (const y of [0.36, 0.78]) here.put(new THREE.BoxGeometry(long + 0.2, 0.17, 0.09), { ...PINE, color: (i + (y > 0.5 ? 1 : 0)) % 2 ? 0xdab583 : 0xc09060 }, (x + nx) / 2, y, (z + nz) / 2, Math.atan2(z - nz, nx - x));
    }
  }
}

/** A square of felt with a button on it, where Bulim Manso sleeps. */
function cushion(site: Site): void {
  const { x, z } = PLACE.bulim;
  const here = handsAt(site, x, z + 0.02, 0.5);
  here.put(block(1.25, 0.16, 1.05, 0.08), { color: COLOR_OF.bulim, weave: 'plaid', print: 0xf6e2b4, size: 0.7 });
  for (const [dx, dz] of [[-0.62, -0.52], [0.62, -0.52], [-0.62, 0.52], [0.62, 0.52]]) here.put(ball(0.09, 0.07, 0.09, 7), { color: 0xc8392f }, dx, 0.08, dz);
}

/** Everything small, in its place. */
export function furnish(site: Site): void {
  const tints = [0xc8553f, 0x3f9a96, 0xdfa23a, 0x8a68ad];
  LAMPS.forEach((lamp, i) => streetLamp(site, lamp, tints[i]));
  clothesline(site);
  garden(site);
  strings(site);
  belongings(site);
  fence(site);
  valley(site);
  cushion(site);
  void IRON;
}
