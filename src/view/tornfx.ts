import * as THREE from 'three';
import { STEP } from '../clock';
import { CHAMPION, laneOf, leapOf, PUDDLE } from '../sim/data';
import type { Enemy, HordeKind, Vec, World } from '../sim/types';
import { Pool } from './batches';
import { DANGER } from './kingfx';
import { KING_LOOK } from './kingmarks';
import { LOOK, type MarkBatch } from './marks';
import { CREAM, STEAM, TAU, WHITE } from './shapes';
import { FACING, type Kit } from './skillfx';
import { liftOf, TILT } from './sprites';
import { LANCE_RIM, LEAP_RIM, TORN_LOOK } from './tornmarks';

// Everything around the creatures of the torn deck and the champions that is not their bodies: the
// ground where a blow is coming, the soup, the crowns, and what each one comes apart into. The rules
// are in src/sim/enemies.ts, and nothing here has a size or a time of its own for what hurts.

const color = (hex: number) => new THREE.Color(hex);
const GOLD = color(0xffc22e);
const DUST = color(0xdfc596);
const PAPERS = [0xe9d8ae, 0xdcc48e, 0xf2e6c6, 0xd2b47c].map(color);
const COTTONS = [0xf5ecd8, 0xe9dcc0, 0xfff7e6].map(color);
const RAGS = [0xc9566a, 0x4f8f9a, 0xd9a441, 0x8a6f4e].map(color);
const CHINAS = [0xf7f1e2, 0xe8e2d0, 0xffffff].map(color);
const SILVER = color(0xc3cad2);
const BROTH = [color(0x8a3fb0), color(0x5d2a78), color(0xffb347)];

/** Where the top of the head of each kind is, for its crown: how high, and how far ahead of its middle. */
const HEADS: Record<HordeKind, [up: number, ahead: number]> = {
  bulim: [1.22, 0], novelo: [0.98, 0], relojim: [1.18, 0], valete: [1.62, 0], lebre: [1.72, 0.42], sopeira: [2.05, -0.12],
};
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];
/** Seconds that a puddle takes to dry, at the end of its time. */
const DRYING = 0.8;
/** With more of them falling apart in one step than this, each one leaves less behind. */
const FEW = 3;

const { clamp, lerp } = THREE.MathUtils;
const clamp01 = (t: number) => clamp(t, 0, 1);
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** Something that came off. air: how much the air holds it, from china (0.3) to cotton (4). */
const newBit = () => ({
  age: 0, life: 0, look: 0, at: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, air: 1, turn: 0, spin: 0, flip: 0, lying: 0, color: WHITE,
});
export type Scatter = { look: number; count: number; colors: THREE.Color[]; speed: number; up: number; size: [number, number]; air: number; high: number };

/** What each one comes apart into. The first creatures have only the bits of scene.ts. */
const INSIDES: Partial<Record<HordeKind, Scatter[]>> = {
  valete: [{ look: TORN_LOOK.scrap, count: 9, colors: PAPERS, speed: 5, up: 7, size: [0.2, 0.36], air: 2.6, high: 1 }],
  lebre: [
    { look: TORN_LOOK.tuft, count: 7, colors: COTTONS, speed: 4.5, up: 5.5, size: [0.2, 0.38], air: 4, high: 0.8 },
    { look: TORN_LOOK.scrap, count: 2, colors: RAGS, speed: 5, up: 7, size: [0.18, 0.28], air: 2.4, high: 0.9 },
    { look: KING_LOOK.button, count: 1, colors: [GOLD], speed: 5, up: 8, size: [0.16, 0.2], air: 0.4, high: 1 },
  ],
  sopeira: [
    { look: TORN_LOOK.shard, count: 9, colors: CHINAS, speed: 7, up: 8, size: [0.26, 0.5], air: 0.3, high: 0.8 },
    { look: TORN_LOOK.fork, count: 4, colors: [SILVER], speed: 6, up: 10, size: [0.34, 0.44], air: 0.3, high: 0.9 },
  ],
};

export function createTornFx(kit: Kit, danger: MarkBatch) {
  const { pose, marks, burst, ring, shake, shine, particles } = kit;
  const bits = new Pool(170, newBit);
  let clock = 0;
  let steam = 0;
  /** Places where something is about to hit, drawn in this frame. */
  let dangers = 0;

  const sizeOf = (e: Enemy) => (e.champion ? CHAMPION.size : 1);
  const strong = () => 0.7 + 0.3 * shine();
  /** How far into its phase a creature is in this frame, from 0 to 1. */
  const progressOf = ({ left, time }: Enemy, alpha: number) => (time > 0 ? clamp01(1 - (left + (1 - alpha) * STEP) / time) : 1);

  /** Throws bits of that kind out of a place. big: in times its usual size. share: how many of them. */
  function scatter(at: Vec, { look, count, colors, speed, up, size, air, high }: Scatter, big = 1, share = 1): void {
    const start = Math.random() * TAU;
    for (let i = 0; i < Math.ceil(count * share); i++) {
      const angle = start + (i / count) * TAU + randomBetween(-0.3, 0.3);
      const out = speed * randomBetween(0.35, 1);
      Object.assign(bits.take(), {
        look, at: Math.floor(Math.random() * 40), life: randomBetween(0.9, 1.5) + air * 0.12,
        x: at.x + Math.sin(angle) * 0.2, y: high * big * randomBetween(0.7, 1.2), z: at.z + Math.cos(angle) * 0.2,
        vx: Math.sin(angle) * out, vz: Math.cos(angle) * out, vy: up * randomBetween(0.55, 1.1),
        size: randomBetween(...size) * (0.6 + 0.4 * big), air,
        turn: Math.random() * TAU, spin: randomBetween(-9, 9), flip: Math.random() * TAU, lying: 0, color: pick(colors),
      });
    }
  }

  function dust(at: Vec, count: number, speed: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + randomBetween(-0.3, 0.3);
      const p = particles.take();
      p.life = randomBetween(0.3, 0.55);
      [p.x, p.y, p.z] = [at.x + Math.sin(angle) * 0.3, 0.15, at.z + Math.cos(angle) * 0.3];
      [p.vx, p.vy, p.vz] = [Math.sin(angle) * speed, randomBetween(0.6, 2), Math.cos(angle) * speed];
      p.size = size * randomBetween(0.7, 1.2);
      p.stretch = 1;
      p.gravity = 5;
      p.color = DUST;
    }
  }

  function afterStep(w: World): void {
    const fallen = w.events.reduce((n, e) => n + (e.type === 'kill' && e.kind in INSIDES ? 1 : 0), 0);
    for (const e of w.events) {
      switch (e.type) {
        case 'kill':
          for (const inside of INSIDES[e.kind as HordeKind] ?? []) scatter(e.pos, inside, 1, Math.max(0.35, Math.min(1, FEW / fallen)));
          if (e.kind === 'sopeira') burst(e.pos, 0.7, 10, BROTH, 5, 0.2);
          break;
        case 'championDown':
          ring(e.pos, 0.6, 4.2, 0.45, GOLD);
          for (const inside of INSIDES[e.kind] ?? []) scatter(e.pos, inside, CHAMPION.size, 1);
          scatter(e.pos, { look: TORN_LOOK.coronet, count: 1, colors: [GOLD], speed: 2, up: 11, size: [0.55, 0.55], air: 0.3, high: 1.6 }, 1, 1);
          burst(e.pos, 1, 22, [GOLD, CREAM], 9, 0.2);
          shake(0.35);
          break;
        case 'lanceDash':
          dust({ x: e.pos.x - e.dir.x * 0.4, z: e.pos.z - e.dir.z * 0.4 }, 4, 3, 0.26);
          break;
        case 'leapLand':
          dust(e.pos, 10, 5.5, 0.3);
          ring(e.pos, 0.4, e.radius, 0.28, DUST);
          shake(0.16);
          break;
        case 'puddle':
          burst(e.pos, 0.4, 8, BROTH, 4.5, 0.16);
          break;
      }
    }
    // The needle ends its lane stuck in the ground.
    for (const e of w.enemies) {
      if (e.kind !== 'valete' || e.phase !== 'para' || e.left < e.time) continue;
      dust({ x: e.pos.x + e.aim.x * 1.1, z: e.pos.z + e.aim.z * 1.1 }, 3, 2.6, 0.2);
    }
  }

  /** The lane of a needle: from behind him to beyond where he stops, where it ends in a point. */
  function drawLance(e: Enemy, alpha: number): void {
    const wide = (laneOf(e.kind).width / 2) * sizeOf(e) * LANCE_RIM;
    const unit = wide / 0.8;
    const [back, front] = [-0.4 * sizeOf(e) - 0.13 * unit, laneOf(e.kind).length + 1.04 * unit];
    const [middle, half] = [(front + back) / 2, (front - back) / 2];
    const t = progressOf(e, alpha);
    const { from, aim } = e;
    danger.add(
      pose(from.x + aim.x * middle, 0.055, from.z + aim.z * middle, wide, 1, half, 0, Math.atan2(aim.x, aim.z)),
      TORN_LOOK.lance, e.phase === 'mira' ? t : 1 + t, DANGER, e.phase === 'mira' ? Math.min(1, t * 8) : 1, half / wide,
    );
    dangers++;
  }

  function drawDangers(w: World, alpha: number): void {
    dangers = 0;
    for (const { id, pos, radius, left, time } of w.puddles) {
      const seconds = left + (1 - alpha) * STEP;
      const age = time - seconds;
      const at = age < PUDDLE.arm ? clamp01(age / PUDDLE.arm) : 1 + clamp01(1 - seconds / DRYING);
      danger.add(pose(pos.x, 0.05, pos.z, radius / 0.9), TORN_LOOK.soup, at, DANGER, 1, clock * 1.3 + (id % 17));
      dangers++;
    }
    if (w.status === 'won' || w.status === 'lost') return;
    for (const e of w.enemies) {
      if (e.phase === 'mira' || e.phase === 'avanca') drawLance(e, alpha);
      else if (e.phase === 'salta') {
        const reach = leapOf(e.kind).radius * sizeOf(e);
        const t = progressOf(e, alpha);
        danger.add(pose(e.aim.x, 0.06, e.aim.z, reach * LEAP_RIM), TORN_LOOK.leap, t, DANGER, Math.min(1, t * 9), reach);
        dangers++;
      }
    }
  }

  function drawBits(dt: number): void {
    bits.each(dt, (p) => {
      if (p.y > 0.07 || p.vy > 0) {
        // Paper and cotton are held by the air and swing on their way down; china only falls.
        p.vy = Math.max(-26 / (1 + p.air * 3.5), p.vy - (20 / (1 + p.air * 0.25)) * dt);
        const drag = Math.exp(-(0.35 + p.air * 0.7) * dt);
        p.vx *= drag;
        p.vz *= drag;
        const sway = p.vy < 0 && p.air > 1 ? Math.sin(p.age * 6 + p.at) * 1.1 : 0;
        p.x += (p.vx + sway) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.turn += p.spin * dt;
        p.flip += dt * (p.air > 1 ? 5 : 11);
        if (p.y < 0.07 && p.air < 1 && p.vy < -5) {
          p.y = 0.08;
          p.vy *= -0.34;
          p.vx *= 0.55;
          p.vz *= 0.55;
        }
      } else p.lying = Math.min(1, p.lying + dt * 8);
      const round = p.look === TORN_LOOK.tuft || p.look === TORN_LOOK.coronet;
      const wide = round ? 1 : lerp(Math.cos(p.flip) * 0.7 + 0.3, 1, p.lying);
      danger.add(
        pose(p.x, Math.max(0.07, p.y), p.z, p.size * wide, 1, p.size, lerp(FACING, -Math.PI, round ? 0 : p.lying)),
        p.look, p.at, p.color, Math.min(1, (p.life - p.age) / 0.25), p.turn,
      );
    });
  }

  /** Now and then the soup lets off steam. */
  function boil(w: World, dt: number): void {
    steam -= dt;
    if (steam > 0 || !w.puddles.length) return;
    steam = 0.16;
    const { pos, radius } = pick(w.puddles);
    const p = particles.take();
    p.life = randomBetween(0.6, 0.9);
    [p.x, p.y, p.z] = [pos.x + randomBetween(-0.6, 0.6) * radius, 0.2, pos.z + randomBetween(-0.6, 0.6) * radius];
    [p.vx, p.vy, p.vz] = [randomBetween(-0.3, 0.3), randomBetween(1, 1.7), 0];
    p.size = randomBetween(0.14, 0.24);
    p.stretch = 1;
    p.gravity = 0;
    p.color = STEAM;
  }

  return {
    afterStep,
    scatter,
    /**
     * What a champion wears, and the light at its feet. yaw: where it goes. tall is how high its body is now, in
     * times its usual height, and high how far it is above the ground.
     */
    crown(kind: HordeKind, id: number, x: number, z: number, yaw: number, tall: number, high: number): void {
      const nod = Math.sin(clock * 5 + id);
      const [up, ahead] = HEADS[kind];
      const far = ahead * CHAMPION.size;
      marks.add(pose(x, 0.05, z, 2.1 + 0.12 * nod), LOOK.glow, 0, GOLD, 0.75 * strong());
      // On its picture, which is flat: where its head really is, the camera would see it further from the middle of the screen.
      const seen = (up * CHAMPION.size * tall + 0.24 + 0.03 * nod) * COS - Math.cos(yaw) * far * SIN;
      const back = seen * SIN;
      danger.add(
        pose(x + Math.sin(yaw) * far, high + seen * COS, z - back, 0.5, 1.1 + back + liftOf(kind) / COS, 0.5, FACING),
        TORN_LOOK.coronet, 0, GOLD, 1, 0.1 * nod,
      );
    },
    /** What the needle leaves in the air while he dashes. */
    lunge(e: Enemy, x: number, z: number): void {
      const size = sizeOf(e);
      const { aim } = e;
      marks.add(pose(x - aim.x * 1.5 * size, 0.75 * size, z - aim.z * 1.5 * size, 0.34 * size, 1, 1.9 * size, 0, Math.atan2(aim.x, aim.z)), LOOK.streak, 0, SILVER, 0.75 * strong());
    },
    draw(w: World, alpha: number, time: number): void {
      const dt = w.status === 'choosing' ? 0 : time;
      clock += dt;
      drawDangers(w, alpha);
      boil(w, dt);
      drawBits(dt);
    },
    /** How many places where something is about to hit are drawn. */
    dangers: () => dangers,
    clear(): void {
      bits.clear();
      steam = 0;
    },
  };
}
