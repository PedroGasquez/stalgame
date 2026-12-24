import { STEP } from '../clock';
import { LEBRE, SOPEIRA } from '../sim/data';
import type { Enemy, EnemyKind } from '../sim/types';

// How the creatures of the torn deck act: from what the rules say they are doing to a picture of
// them. Their walks follow the ground that goes by, so that no foot slides, whatever the speed.
// scene.ts draws what this file decides, and scripts/bake/{valete,lebre,sopeira}.mjs has the poses.

export type Act = {
  /** Which of its sheets: 0 is the walk, 1 the blow. */
  sheet: number;
  frame: number;
  /** Units above the ground. */
  high: number;
  /** Units it is moved to its right, while it trembles. */
  aside: number;
  /** How much wider and taller than it is. */
  wide: number;
  tall: number;
};

/** Those with a blow of their own, which act by what the rules say and not by the clock alone. */
export type TornKind = 'valete' | 'lebre' | 'sopeira';
export const isTorn = (kind: EnemyKind): kind is TornKind => kind === 'valete' || kind === 'lebre' || kind === 'sopeira';

const act = (sheet: number, frame: number, more: Partial<Act> = {}): Act => ({ sheet, frame, high: 0, aside: 0, wide: 1, tall: 1, ...more });

/** Its height, and what it covers with two steps: STRIDE in scripts/bake/valete.mjs, for that height. */
export const VALETE_TALL = 1.9;
export const VALETE_STRIDE = 0.66 * VALETE_TALL;
const MARCH = 8;
/** Seconds that the needle takes to come down, that the first picture of the lunge stays, and that a beat of it takes. */
const LOWER = 0.13;
const SPRING = 0.09;
const BEAT = 0.09;
/** Seconds folded over the needle, and of each breath after that. */
const FOLDED = 0.32;
const BREATH = 0.34;

function valete({ id, phase, time }: Enemy, age: number, walked: number, still: boolean): Act {
  switch (phase) {
    case 'mira':
      if (age < LOWER) return act(1, 0);
      // The spring is wound: the closer to letting go, the more it trembles.
      return act(1, 1, { aside: still ? 0 : 0.035 * (age / time) ** 2 * Math.sin(age * 70) });
    case 'avanca':
      return act(1, age < SPRING ? 2 : 3 + (Math.floor((age - SPRING) / BEAT) % 2));
    case 'para':
      return act(1, age < FOLDED ? 5 : 6 + (Math.floor((age - FOLDED) / BREATH) % 2));
    default:
      // Each one has a step of its own, but in a row they are close to marching together.
      return act(0, Math.floor((walked / VALETE_STRIDE) * MARCH + (id % 3)) % MARCH);
  }
}

/** What was 1 in its file, and what it covers with one hop: STRIDE in scripts/bake/lebre.mjs, for that height. */
export const LEBRE_TALL = 1.95;
export const LEBRE_STRIDE = 0.86 * LEBRE_TALL;
const HOPS = 8;
/** Share of a hop that its boots are on the ground (DOWN in the same file), and how high it goes in the rest. */
export const LEBRE_DOWN = 0.42;
const HOP_HIGH = 0.4;
/** Seconds it takes to crouch, and that it stays flat where it lands, and how high it leaps. */
const CROUCH = 0.12;
const FLAT = 0.13;
const LEAP_HIGH = 2.6;
const PANT = 0.16;

const arc = (t: number) => 4 * t * (1 - t);

function lebre({ id, phase, time }: Enemy, age: number, walked: number, still: boolean): Act {
  switch (phase) {
    case 'salta': {
      const crouched = time - LEBRE.flight;
      if (age < CROUCH) return act(1, 0);
      if (age < crouched) return act(1, 1, { aside: still ? 0 : 0.03 * (age / crouched) ** 2 * Math.sin(age * 75) });
      const t = Math.min(1, (age - crouched) / LEBRE.flight);
      // As long as it can be on the way up, and its hooks over its head on the way down.
      return act(1, t < 0.5 ? 2 : 3, { high: LEAP_HIGH * arc(t) });
    }
    case 'descansa':
      if (age < FLAT) return act(1, 4, { wide: 1.12 - (0.12 * age) / FLAT, tall: 0.86 + (0.14 * age) / FLAT });
      return act(1, 5 + (Math.floor((age - FLAT) / PANT) % 2));
    default: {
      // None of them hops with another.
      const share = (((walked / LEBRE_STRIDE + id * 0.37) % 1) + 1) % 1;
      const t = (share - LEBRE_DOWN) / (1 - LEBRE_DOWN);
      return act(0, Math.floor(share * HOPS) % HOPS, { high: t > 0 ? HOP_HIGH * arc(t) : 0 });
    }
  }
}

/** What was 1 in its file, and what it covers while each leg steps once: STRIDE in scripts/bake/sopeira.mjs, for that height. */
export const SOPEIRA_TALL = 2.3;
export const SOPEIRA_STRIDE = 0.36 * SOPEIRA_TALL;
const CRAWL = 8;
/** Its pictures after the walk: it boils over, it lands on what it spilt, and it aims, when somebody plays it. */
const [SPILLS, LANDS, AIMS] = [8, 9, 10];
/** Seconds that it swells before its soup boils over, that it is in the air then, and that it stays down after. */
const SWELL = 0.55;
const THROWN = 0.26;
const DOWN = 0.24;
const THROWN_HIGH = 0.5;
/** Seconds of each picture of its legs when it is sent running. */
const SCUTTLE = 0.045;

function sopeira({ id, phase, time, timer }: Enemy, age: number, walked: number, still: boolean, alpha: number): Act {
  switch (phase) {
    case 'mira':
      return act(0, AIMS, { aside: still ? 0 : 0.03 * (age / time) ** 2 * Math.sin(age * 60) });
    case 'avanca':
      return act(0, Math.floor(age / SCUTTLE) % CRAWL);
    case 'para':
      return act(0, LANDS);
    default: {
      const walk = Math.floor((walked / SOPEIRA_STRIDE) * CRAWL + id * 3) % CRAWL;
      const seconds = timer - (1 - alpha) * STEP;
      const since = seconds % SOPEIRA.puddle;
      // The first puddle comes at the end of the first turn of the clock.
      if (seconds >= SOPEIRA.puddle && since < THROWN) return act(0, SPILLS, { high: THROWN_HIGH * arc(since / THROWN) });
      if (seconds >= SOPEIRA.puddle && since < THROWN + DOWN) {
        const t = (since - THROWN) / DOWN;
        return act(0, LANDS, { wide: 1.08 - 0.08 * t, tall: 0.9 + 0.1 * t });
      }
      // The lid holds what wants to come out, and the pot swells and shakes.
      const swell = Math.max(0, 1 - (SOPEIRA.puddle - since) / SWELL);
      return act(0, walk, { wide: 1 + 0.09 * swell, tall: 1 + 0.05 * swell, aside: still ? 0 : 0.045 * swell ** 2 * Math.sin(seconds * 65) });
    }
  }
}

/**
 * What a creature of the torn deck shows. walked: units of ground it covered since it was born.
 * still: for who asked for less movement, nothing trembles. alpha: how far between two steps.
 */
export function tornAct(e: Enemy, walked: number, still: boolean, alpha = 1): Act {
  const age = Math.max(0, e.time - e.left - (1 - alpha) * STEP);
  return (e.kind === 'lebre' ? lebre : e.kind === 'sopeira' ? sopeira : valete)(e, age, walked, still, alpha);
}
