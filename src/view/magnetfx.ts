import * as THREE from 'three';
import type { Drop, Vec, World } from '../sim/types';
import { LOOK } from './marks';
import { CREAM, TAU, TURQUOISE } from './shapes';
import type { Kit } from './skillfx';

// The golden magnet, once the hero has it: every crystal of the field comes to him in a spiral, as if
// wound on a spool. How far each one is from him is what the rules say, in src/sim/drops.ts: only the
// side it comes from is ours, so it arrives when it is taken.

const GOLD = new THREE.Color(0xffc22e);
/** Turns around the hero that a crystal makes on its way, and how high it goes in the middle of it, over the crowd. */
const TURNS = 0.6;
const HIGH = 1.8;
/** The most crystals with a thread of light behind them in a frame. */
const THREADS = 48;
/** Seconds of the threads on the ground that wind into him, and how far away they start. */
const WHIRL = { time: 0.6, reach: 8.5 };

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Where a crystal is seen, from the hero, when it really is at away and the magnet called it from far. heading is
 * where it goes, as the yaw of a creature.
 */
export function spiral(away: Vec, far: number): Vec & { up: number; heading: number } {
  const left = clamp01(Math.hypot(away.x, away.z) / (far || 1));
  const done = 1 - left;
  const by = TAU * TURNS * done * done;
  const [sin, cos] = [Math.sin(by), Math.cos(by)];
  const x = away.x * cos + away.z * sin;
  const z = away.z * cos - away.x * sin;
  // It goes around him by this much for each unit that it comes nearer.
  const around = TAU * TURNS * 2 * done * left;
  const yaw = Math.atan2(x, z);
  return { x, z, up: HIGH * Math.sin(Math.PI * done), heading: yaw + Math.PI - Math.atan(around) };
}

export function createMagnetFx({ pose, marks, over, burst, ring, shine, shake }: Kit) {
  /** How far each crystal was when it was called. */
  let calls = new WeakMap<Drop, number>();
  let since = Infinity;
  let threads = 0;
  /** Crystals on their way, in this frame and in the one before it. */
  let coming = 0;
  let before = 0;
  const strong = () => 0.65 + 0.35 * shine();

  return {
    afterStep(w: World): void {
      for (const e of w.events) {
        if (e.type !== 'magnetGold') continue;
        since = 0;
        ring(e.pos, 0.4, 5.5, 0.5, GOLD);
        burst(e.pos, 0.9, 20, [GOLD, CREAM], 8, 0.18);
        shake(0.2);
      }
    },
    /** Where a crystal that it called is seen, from the hero. straight: they do not turn around him. */
    crystal(d: Drop, away: Vec, hero: Vec, straight: boolean): ReturnType<typeof spiral> {
      let far = calls.get(d);
      if (far === undefined) calls.set(d, (far = Math.hypot(away.x, away.z)));
      coming++;
      const seen = straight ? { ...away, up: 0, heading: Math.atan2(-away.x, -away.z) } : spiral(away, far);
      if (threads < THREADS) {
        threads++;
        const long = 0.75;
        over.add(
          pose(hero.x + seen.x - Math.sin(seen.heading) * long, 0.35 + seen.up, hero.z + seen.z - Math.cos(seen.heading) * long, 0.13, 1, long, 0, seen.heading),
          LOOK.streak, 0, GOLD, 0.8 * strong(),
        );
      }
      return seen;
    },
    /** After the crystals. still: nothing turns. */
    draw(hero: Vec, dt: number, still: boolean): void {
      since += dt;
      const t = since / WHIRL.time;
      if (t < 1 && !still) marks.add(pose(hero.x, 0.08, hero.z, WHIRL.reach), LOOK.whirl, t, GOLD, strong(), since * 2.5);
      if (coming) marks.add(pose(hero.x, 0.09, hero.z, 1.6), LOOK.glow, 0, GOLD, 0.8 * strong());
      else if (before) {
        // The last one is in.
        ring(hero, 0.4, 2.8, 0.4, TURQUOISE);
        burst(hero, 1, 16, [TURQUOISE, GOLD, CREAM], 6, 0.15);
      }
      before = coming;
      coming = threads = 0;
    },
    clear(): void {
      calls = new WeakMap();
      since = Infinity;
      coming = before = threads = 0;
    },
  };
}
