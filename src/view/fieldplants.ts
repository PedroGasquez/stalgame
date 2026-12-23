import { ARENA_RADIUS } from '../sim/data';
import { createRng } from '../sim/rng';
import { type Card, CARDS } from './fieldcards';
import { FORD, heightAt, inside, insidePaths, ledgeAt, STREAM } from './fieldmap';
import { FENCE, GIANTS } from './fieldprops';
import { TILT } from './sprites';

// Everything that has its own place in the field and is a painted card: the woods around the
// arena, the bushes along the fence, reeds and stones. The small grass is not here: it follows
// the camera (carpetMaterial).

export type Plant = {
  card: Card; x: number; y: number; z: number; size: number; flip: boolean;
  /** Units that a point 1 unit high goes to each side with the wind. */
  sway: number;
  tint: [number, number, number];
  /** How much it takes the tone of the lawn where it stands, from 0 to 1. */
  lawn: number;
  /** Units around it that stay in its shadow, when it has one. */
  shade: number;
};

const TAU = Math.PI * 2;

/** Whether a card would cover part of the arena, as the camera sees it: tall things reach up on the screen. */
export function hidesArena(card: Card, size: number, x: number, z: number): boolean {
  const half = ((card.width / card.scale) * size) / 2;
  const reach = (((card.height - card.foot) / card.scale) * size) / Math.tan(TILT);
  return [0, 0.5, 1].some((t) => [-half, half].some((side) => Math.hypot(x + side * 0.85, z - reach * t) < ARENA_RADIUS + 0.4));
}

export function growPlants(): Plant[] {
  const rng = createRng(88);
  const plants: Plant[] = [];
  const pick = <T>(list: T[]) => list[Math.floor(rng() * list.length)];
  const around = () => rng() + rng() - 1;
  const put = (card: Card, x: number, z: number, size: number, more: Partial<Plant> = {}) => {
    const bright = 1 + around() * 0.07;
    plants.push({
      card, x, z, size, y: heightAt(x, z) - 0.04, flip: rng() < 0.5, sway: 0.02,
      tint: [bright * (1 + around() * 0.05), bright, bright * (1 + around() * 0.05)], lawn: 0, shade: 0, ...more,
    });
  };
  const free = (x: number, z: number, room: number) =>
    insidePaths(x, z) < -room && inside(STREAM, x, z) < -room
    && GIANTS.every((giant) => Math.hypot(x - giant.x, z - giant.z) > giant.size * 1.5 + room)
    // Nothing tall right in front of a giant, which has to be seen.
    && GIANTS.every((giant) => z < giant.z || z > giant.z + 9 || Math.abs(x - giant.x) > giant.size * 1.4 + room + 2);
  const clump = (x: number, z: number, size: number) => put(pick(CARDS.clumps), x, z, size, { lawn: 1, sway: 0.05 });

  // ---- woods: groves with room between them, and bushes at their feet
  const trees: { x: number; z: number }[] = [];
  const tree = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const luck = rng();
    const card = luck < 0.5 ? CARDS.roundTree : luck < 0.82 ? CARDS.tallTree : CARDS.blossomTree;
    const size = 0.86 + rng() * 0.4;
    if (r < FENCE + 1.8 || r > 92 || !free(x, z, 1.6) || hidesArena(card, size, x, z)) return;
    if (Math.abs(r - ledgeAt(Math.atan2(z, x)).away) < 1.1) return;
    if (trees.some((other) => Math.hypot(other.x - x, (other.z - z) * 1.3) < 3.2)) return;
    trees.push({ x, z });
    put(card, x, z, size, { sway: 0.012, shade: 2.7 * size, lawn: 0.15 });
    for (let i = 0; i < 2; i++) clump(x + around() * 1.4, z + 0.3 + rng() * 0.4, 0.7 + rng() * 0.4);
    if (rng() < 0.45) bush(x + around() * 3.4, z + 0.8 + rng() * 1.4);
  };
  const bush = (x: number, z: number) => {
    const card = pick(CARDS.bushes);
    const size = 0.62 + rng() * 0.4;
    if (Math.hypot(x, z) < FENCE + 1 || !free(x, z, 1) || hidesArena(card, size, x, z)) return;
    put(card, x, z, size, { sway: 0.018, shade: 1.1 * size, lawn: 0.25 });
  };
  for (let grove = 0; grove < 60; grove++) {
    const a = ((grove + rng() * 0.8) / 60) * TAU;
    const r = grove % 3 ? 64.5 + rng() * 5 : 70 + rng() * 12;
    for (let i = 0; i < 8; i++) tree(Math.cos(a) * r + around() * 5.5, Math.sin(a) * r + around() * 4.5);
  }

  // ---- along the fence, outside: bushes in runs, and tall grass on both sides
  for (let i = 0; i < 90; i++) {
    const a = rng() * TAU;
    if (Math.sin(a * 9 + 1) + Math.sin(a * 23) > 0.1) bush(Math.cos(a) * (FENCE + 1.7 + rng()), Math.sin(a) * (FENCE + 1.7 + rng()));
  }
  for (let i = 0; i < 230; i++) {
    const a = rng() * TAU;
    const r = FENCE + around() * 1.5;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (insidePaths(x, z) < -0.3 && inside(STREAM, x, z) < -0.3) clump(x, z, 0.55 + rng() * 0.35);
  }
  // ---- at the foot of the steps, and on their edge
  for (let i = 0; i < 260; i++) {
    const a = rng() * TAU;
    const { away, high } = ledgeAt(a);
    if (high < 0.6) continue;
    const foot = rng() < 0.6;
    const r = foot ? away - 0.45 - rng() * 0.4 : away + 0.6 + rng() * 0.3;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const luck = rng();
    if (luck < 0.7) clump(x, z, 0.5 + rng() * 0.35);
    else if (foot && luck < 0.86) put(pick(CARDS.stones), x, z, 0.6 + rng() * 0.7, { sway: 0 });
    else if (foot) bush(x, z - 0.2);
  }
  // ---- on the hills
  for (let i = 0; i < 190; i++) {
    const a = rng() * TAU;
    const r = 63.5 + rng() * 26;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (!free(x, z, 0.8)) continue;
    if (i % 12 === 0 && !hidesArena(CARDS.boulders[0], 0.8, x, z)) put(pick(CARDS.boulders), x, z, 0.5 + rng() * 0.45, { sway: 0, shade: 1.2 });
    else clump(x, z, 0.7 + rng() * 0.45);
  }

  // ---- in the arena: low, and never in the way
  const low = (cards: Card[], x: number, z: number, size: number) => put(pick(cards), x, z, size, { sway: 0, lawn: 0 });
  STREAM.forEach(({ x, z, half }, i) => {
    if (Math.hypot(x, z) > ARENA_RADIUS + 3 || Math.hypot(x - FORD.x, z - FORD.z) < 4) return;
    const [before, after] = [STREAM[i - 1], STREAM[i + 1]];
    const length = Math.hypot(after.x - before.x, after.z - before.z);
    for (const side of [-1, 1]) {
      const at = (out: number): [number, number] => [x - ((after.z - before.z) / length) * side * out, z + ((after.x - before.x) / length) * side * out];
      const wild = Math.sin(x * 0.21 + side * 2) + Math.sin(z * 0.33 + x * 0.1);
      if (rng() < 0.12) low(CARDS.stones, ...at(half + around() * 0.6), 0.35 + rng() * 0.4);
      if (wild > 0.75 && rng() < 0.42) put(pick(CARDS.reeds), ...at(half + 0.05 + around() * 0.35), 0.75 + rng() * 0.35, { lawn: 0.6, sway: 0.05 });
      else if (wild > -0.2 && rng() < 0.17) clump(...at(half + 0.75 + rng() * 0.5), 0.55 + rng() * 0.25);
    }
  });
  for (let i = 0; i < 70; i++) {
    const [x, z] = [around() * 58, around() * 58];
    if (Math.hypot(x, z) > ARENA_RADIUS - 1 || insidePaths(x, z) > -0.2 || inside(STREAM, x, z) > -0.6) continue;
    if (i % 2) low(CARDS.stones, x, z, 0.3 + rng() * 0.3);
    else clump(x, z, 0.6 + rng() * 0.25);
  }
  // Stones to cross the ford without getting wet, and leaves on the pool.
  for (let i = 0; i < 5; i++) {
    const [across, along] = [(i - 2) * 0.72, (i % 2 ? 0.5 : -0.35) + around() * 0.3];
    put(CARDS.slabs[i % 2], FORD.x + across * 0.31 + along * 0.95, FORD.z - across * 0.95 + along * 0.31, 0.72 + rng() * 0.2, { sway: 0 });
  }
  for (let i = 0; i < 40; i++) {
    const [x, z] = [36 + around() * 14, 9.5 + around() * 9];
    const deep = inside(STREAM, x, z);
    if (deep > 1.1 && deep < 3) put(pick(CARDS.lilies), x, z, 0.7 + rng() * 0.35, { sway: 0 });
  }
  return plants;
}
