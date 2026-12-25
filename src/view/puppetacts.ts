import type { PuppetMove } from '../sim/types';

// How Dona Fiapo acts: from the moment of a move to her picture, to how high her threads hold her
// and to which of them are tight. She does nothing: it is done to her. She goes up at once and comes
// down by her own weight, and what has no thread only hangs.

/** How she is on this frame. desce: she comes down before the fight. fim: her defeat. leva: her threads take her back. */
export type PuppetPose = {
  x: number;
  z: number;
  /** atan2(x, z) of where she goes. */
  yaw: number;
  move: PuppetMove | 'desce' | 'fim' | 'leva';
  /** Seconds since the move started, and that it takes. */
  age: number;
  time: number;
  /** Units of ground she has covered on her feet. */
  walked: number;
  /** One of her threads has snapped. */
  rage: boolean;
  /** Seconds since she last hit the ground. */
  fallen: number;
  /** 1 when she was just hit, down to 0. */
  flash: number;
  /** She does not tremble: "Sem tremor" is on. */
  steady?: boolean;
};

/** The pictures of her blows, with the names they have in scripts/bake/marionete.mjs. */
export type PuppetPicture =
  | 'rege' | 'rege2' | 'corta' | 'corta2' | 'regeSo' | 'regeSo2' | 'cortaSo' | 'cortaSo2'
  | 'junta' | 'lanca' | 'toca' | 'juntaSo' | 'lancaSo' | 'tocaSo'
  | 'puxada' | 'pende' | 'pende2' | 'cai' | 'bate' | 'tonta' | 'tonta2' | 'tonta3' | 'tonta4'
  | 'rompe' | 'grita' | 'grita2' | 'solta' | 'desaba' | 'monte' | 'monte2';

/** The threads that hold her, in the order of the sheet: where they are tied. */
export const THREADS = { leftWrist: 0, rightWrist: 1, leftKnee: 2, rightKnee: 3, head: 4, leftShoulder: 5, rightShoulder: 6 } as const;
const COUNT = Object.keys(THREADS).length;

export type PuppetAct = {
  /** A step of her walk, before or after a thread snapped, or a picture of a blow, which faces the camera. */
  walk?: { sheet: 'anda' | 'manca'; frame: number };
  picture?: PuppetPicture;
  /** Units above the ground. She is not seen above UNSEEN. */
  high: number;
  /** Units that her planted feet are behind the middle of her, which goes on without them. */
  behind: number;
  /** Radians she swings on her threads, as one whole thing. */
  swing: number;
  /** Units that her top goes to the right of the screen. */
  aside: number;
  /** Her height, in times what it is. */
  tall: number;
  /** Units she trembles. */
  shake: number;
  /** Each thread: 1 is tight and 0 loose. Those that snapped are not here. */
  threads: (number | null)[];
  /** From 1 to 0, as she turns to dust. */
  shown: number;
};

/** Her height, and the ground she covers with two steps: STRIDE in scripts/bake/marionete.mjs, for that height. */
export const PUPPET_TALL = 5.6;
export const PUPPET_STRIDE = 0.68 * PUPPET_TALL;
const STEPS = 8;
/** Height at which she is out of the picture, wherever she is, also on a phone held upright. */
export const UNSEEN = 22;
/** Seconds that she takes to fall from there. */
export const PLUNGE = 0.42;
/** Seconds that she takes to come down before the fight, and at which of them she wakes up and is let go. */
export const DESCENT = 3.4;
const WAKES = DESCENT - 0.62;
const DROPPED = DESCENT - 0.2;
/** How high she hangs before that. */
const HUNG = 2.1;
/** Seconds folded where she fell, before she is pulled up or gets tangled. */
export const FOLDED = 0.2;
/** Seconds that her defeat takes, when each of her threads snaps, and when she is a heap on the ground. */
export const PUPPET_END = 3.1;
export const SNAPS: readonly (readonly [thread: number, at: number])[] = [
  [THREADS.leftWrist, 0.05], [THREADS.rightKnee, 0.17], [THREADS.leftShoulder, 0.27], [THREADS.leftKnee, 0.36],
  [THREADS.rightShoulder, 0.44], [THREADS.rightWrist, 0.02], [THREADS.head, 0.62],
];
const LET_GO = SNAPS[COUNT - 1][1];
export const PUPPET_HEAP = LET_GO + 0.24;
/** Seconds that her threads take to pull her out of sight at the end of her time. */
export const TAKEN = 1.3;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);
/** One of two pictures, each for so many seconds. */
const either = <T>(age: number, beat: number, ...pictures: T[]): T => pictures[Math.floor(Math.max(0, age) / beat) % pictures.length];

/** Pulled up: at once, and faster and faster. */
const risen = (age: number) => 0.3 * clamp01(age / 0.05) + 72 * Math.max(0, age) ** 2;
/** Height from which she still falls, that many seconds before the ground. */
export const falls = (left: number) => UNSEEN * (1 - (1 - clamp01(left / PLUNGE)) ** 2);
/** What is left of the spring of something that was just stopped, going from 1 through 0 and back. */
const settle = (age: number, beat: number, damp: number) => (age === Infinity ? 0 : Math.exp(-age * damp) * Math.cos(age * beat));

export function puppetAct(pose: PuppetPose): PuppetAct {
  const { move, age, time, walked, rage, fallen, steady } = pose;
  const held = Array.from({ length: COUNT }, (_, i) => (rage && i === THREADS.rightWrist ? null : 1));
  const act = (more: Partial<PuppetAct>): PuppetAct => ({ high: 0, behind: 0, swing: 0, aside: 0, tall: 1, threads: held, shown: 1, ...more, shake: steady ? 0 : more.shake ?? 0 });
  const blow = (picture: PuppetPicture, more: Partial<PuppetAct> = {}) => act({ picture, ...more });
  /** The same picture with one arm hanging, once its thread is gone. */
  const now = (picture: 'rege' | 'rege2' | 'corta' | 'corta2' | 'junta' | 'lanca' | 'toca'): PuppetPicture =>
    (rage ? (picture.endsWith('2') ? `${picture.slice(0, -1)}So2` : `${picture}So`) : picture) as PuppetPicture;
  /** Flat on the ground where she fell, and a little less with each bounce. */
  const crashed = () => blow('bate', { tall: 1 - 0.26 * settle(fallen, 26, 11), threads: held.map((thread) => thread && 0.15) });

  switch (move) {
    case 'anda': {
      if (fallen < FOLDED) return crashed();
      // The picture of a step is right at its middle: before and after that her feet stay where they are.
      const share = (walked / PUPPET_STRIDE) * STEPS;
      const step = Math.round(share);
      const lift = settle(Math.max(0, fallen - FOLDED), 13, 6);
      return act({
        walk: { sheet: rage ? 'manca' : 'anda', frame: ((step % STEPS) + STEPS) % STEPS },
        behind: ((share - step) / STEPS) * PUPPET_STRIDE,
        tall: 1 - 0.1 * lift,
      });
    }
    case 'fios': {
      // Her hands gather the threads of the ground higher and higher.
      const t = clamp01(age / time);
      return blow(either(age, 0.12, now('rege'), now('rege2')), { high: 0.35 * ease(t), aside: 0.09 * Math.sin(age * 9), tall: 1 + 0.03 * t, shake: 0.02 + 0.03 * t });
    }
    case 'corta':
      return blow(now(age < time * 0.34 ? 'corta' : 'corta2'), { tall: 1 - 0.08 * settle(age, 22, 9) });
    case 'sobe': {
      const wait = fallen < FOLDED * 0.6 ? FOLDED * 0.6 - fallen : 0;
      if (wait) return crashed();
      const left = time - age;
      if (left < PLUNGE) return blow('cai', { high: falls(left), tall: 1.05, threads: held.map((thread) => thread && 0.35) });
      const since = fallen < age + FOLDED ? fallen - FOLDED * 0.6 : age;
      const high = Math.min(UNSEEN, risen(since));
      return blow(high < 4 ? 'puxada' : 'pende', { high, swing: 0.05 * Math.sin(since * 16), tall: 1 + 0.07 * clamp01(1 - since / 0.2) });
    }
    case 'tonta': {
      if (fallen < FOLDED) return crashed();
      const left = time - age;
      const loose = held.map((thread, i) => thread && (i === THREADS.head ? 0.5 : 0));
      // Pulled up by the head again, when it is over.
      if (left < 0.22) return blow('solta', { high: 0.25 * ease(1 - left / 0.22), tall: 1.04, threads: held.map((thread, i) => thread && (i === THREADS.head ? 1 : 0.4)) });
      return blow(either(age - FOLDED, 0.17, 'tonta', 'tonta2', 'tonta3', 'tonta4'), { aside: 0.14 * Math.sin((age - FOLDED) * 9.2), threads: loose });
    }
    case 'prende': {
      if (age < 0.2) return blow(now('junta'), { tall: 1 - 0.05 * clamp01(age / 0.1) });
      if (age < 0.5) return blow(now('lanca'), { tall: 1 + 0.05 * settle(age - 0.2, 20, 8), high: 0.1 });
      return blow(either(age - 0.5, 0.17, now('toca'), now('lanca')), { high: 0.1 + 0.05 * Math.sin(age * 14), aside: 0.08 * Math.sin(age * 9) });
    }
    case 'furia': {
      const snap = 0.3;
      if (age < snap) return blow('rompe', { high: 0.3 * Math.sin((Math.PI * age) / snap), swing: -0.05 * settle(age, 18, 6), threads: held });
      const over = clamp01((time - age) / 0.2);
      return blow(either(age - snap, 0.08, 'grita', 'grita2'), { high: 0.18, shake: 0.08 * over, tall: 1 + 0.06 * settle(age - snap, 16, 4) });
    }
    case 'desce': {
      if (age >= DROPPED) return blow('cai', { high: HUNG * (1 - ((age - DROPPED) / (DESCENT - DROPPED)) ** 2) });
      const wakes = age - WAKES;
      if (wakes >= 0) return blow('puxada', { high: HUNG + 0.3 * clamp01(wakes / 0.06), swing: 0.03 * settle(wakes, 24, 7), tall: 1.03 });
      // As limp as cloth, she comes out of the dark, and slower as she gets near.
      const t = clamp01(age / (WAKES - 0.35));
      const beat = age * 2.7;
      const swing = 0.075 * Math.sin(beat) * (1 - 0.6 * t);
      return blow(Math.cos(beat) > 0 ? 'pende' : 'pende2', { high: HUNG + (UNSEEN - HUNG) * (1 - t) ** 2.2, swing });
    }
    case 'fim': {
      const threads = held.map((thread, i) => (thread !== null && age < SNAPS.find(([one]) => one === i)![1] ? 1 : null));
      if (age < LET_GO) {
        // Each thread that snaps leaves her a little lower, and swinging.
        const last = Math.max(0, ...SNAPS.map(([, at]) => (at <= age ? at : 0)));
        return blow('solta', { high: 0.35 - 0.3 * clamp01(age / LET_GO), swing: 0.055 * settle(age - last, 21, 7) * (threads.filter(Boolean).length % 2 ? 1 : -1), threads, shake: 0.03 });
      }
      const shown = 1 - clamp01((age - 2.2) / (PUPPET_END - 2.2));
      if (age < PUPPET_HEAP) return blow('desaba', { tall: 1 - 0.1 * clamp01((age - LET_GO) / 0.2), threads });
      const lying = age - PUPPET_HEAP;
      // The ember goes out like one: it flickers first.
      const lit = lying < 0.55 || (lying < 1.1 && Math.sin(lying * 47) > 0);
      return blow(lit ? 'monte' : 'monte2', { tall: 1 - 0.3 * settle(lying, 24, 9), threads, shown });
    }
    case 'leva': {
      const pulled = age - 0.35;
      const high = pulled < 0 ? 0.3 * ease(clamp01(age / 0.35)) : Math.min(UNSEEN, 0.3 + 26 * pulled ** 2);
      return blow(pulled < 0.35 ? 'puxada' : 'pende', { high, swing: 0.05 * Math.sin(age * 7), shown: 1 });
    }
  }
}
