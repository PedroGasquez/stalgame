import { STEP } from '../clock';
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
export const isTorn = (kind: EnemyKind) => kind === 'valete' || kind === 'lebre' || kind === 'sopeira';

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

/**
 * What a creature of the torn deck shows. walked: units of ground it covered since it was born.
 * still: for who asked for less movement, nothing trembles. alpha: how far between two steps.
 */
export function tornAct(e: Enemy, walked: number, still: boolean, alpha = 1): Act {
  const age = Math.max(0, e.time - e.left - (1 - alpha) * STEP);
  return valete(e, age, walked, still);
}
