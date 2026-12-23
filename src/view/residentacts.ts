// What the people of Vila Retalho are doing, from the clock and from what goes on in the village.
// residents.ts draws it. Nothing here knows three.js.
import type { Vec } from '../sim/types';
import type { PlaceId } from '../village/map';
import { BLOWS, FORGE_TIME, type VillageState } from './villagestate';

/** Who lives there. The board and the gate are nobody. */
export type ResidentId = Exclude<PlaceId, 'mural' | 'portao'>;

/** Where somebody looks, as the rows of every sheet: 0 at the camera, 1 to the right of the screen and 7 to the left. */
export type Facing = 0 | 1 | 7;

/** The strips of pictures of a sheet. The ones with a number are the same act looking to that side. */
export type Strip =
  | 'parado' | 'parado1' | 'parado7' | 'fala' | 'fala1' | 'fala7' | 'gesto' | 'martela' | 'espera' | 'sucesso' | 'falha';

/** First picture of each strip, and how many it has. */
export type Strips = Partial<Record<Strip, readonly number[]>>;

export type Act = {
  strip: Strip;
  /** Picture of the strip, from 0. */
  frame: number;
  /** Height, 1 at rest. The width follows, so that the body keeps its size. */
  tall: number;
  /** Radians he leans to the side, and units he is above the ground. */
  roll: number;
  hop: number;
};

const TAU = Math.PI * 2;
/** Whoever is this close to the hero looks at him, and stops when he is a little farther. */
const NOTICE = { from: 5, until: 6 };
/** Beyond this from straight ahead they turn, and back to the middle a little before it. In radians. */
const TURN = { from: 0.5, until: 0.3 };

/** Where somebody looks to see a point. previous is where he looks now. */
export function facingTo(from: Vec, to: Vec, previous: Facing): Facing {
  const away = Math.hypot(to.x - from.x, to.z - from.z);
  if (away > (previous ? NOTICE.until : NOTICE.from)) return 0;
  const angle = Math.atan2(to.x - from.x, to.z - from.z);
  if (Math.abs(angle) < (previous ? TURN.until : TURN.from)) return 0;
  // Right behind them, one side is as good as the other: they keep the one they have.
  if (Math.abs(angle) > 2.8 && previous) return previous;
  return angle > 0 ? 1 : 7;
}

/**
 * How each one breathes and sways: seconds of one breath and of one sway, how much taller he gets
 * and how far he leans. And how often he does what only he does: seconds between two times, and
 * pictures per second.
 */
const HABITS: Record<ResidentId, { breath: number; depth: number; swing: number; sway: number; every: number; fps: number }> = {
  dedal: { breath: 2.9, depth: 0.016, swing: 6, sway: 0, every: 6.5, fps: 12 },
  alfinete: { breath: 3.4, depth: 0.009, swing: 6.8, sway: 0.008, every: 8, fps: 9 },
  retros: { breath: 2.6, depth: 0.012, swing: 5.2, sway: 0.014, every: 7, fps: 10 },
  botao: { breath: 1.7, depth: 0.016, swing: 3.4, sway: 0.02, every: 5.5, fps: 10 },
  // She is the one in a rocking chair.
  fita: { breath: 4, depth: 0.007, swing: 3.2, sway: 0.04, every: 9, fps: 8 },
  bulim: { breath: 2.2, depth: 0.02, swing: 4.4, sway: 0.02, every: 5, fps: 12 },
};
export const RESIDENTS = Object.keys(HABITS) as ResidentId[];

/** Seconds that the mouth moves when a conversation starts; the window may stay open for minutes. */
const SPEECH = 2.4;
/** Then a word now and then. */
const WORD = { every: 7, long: 0.6 };
/** Which picture of fala comes after which, and how many in a second. */
const SYLLABLES = [0, 1, 0, 2, 1, 2, 0, 2, 1, 0, 1, 2];
const SYLLABLE_FPS = 6.5;

const STILL = { tall: 1, roll: 0, hop: 0 };

/** The hammer: raised, high, behind the head, coming down, on the anvil and bouncing off it. */
const HAMMER = { low: 0, high: 1, top: 2, down: 3, hit: 4, bounce: 5 };

/** Mestre Dedal at the anvil, from 0 to 1 of the three blows and of the wait after them. */
function hammering(progress: number, time: number): Act {
  const last = BLOWS.filter((at) => at <= progress).at(-1);
  const next = BLOWS.find((at) => at > progress);
  const second = 1 / FORGE_TIME.martela;
  if (last !== undefined) {
    const since = (progress - last) / second;
    if (since < 0.09) return { ...STILL, strip: 'martela', frame: HAMMER.hit, tall: 0.95 + since * 0.4 };
    if (since < 0.16) return { ...STILL, strip: 'martela', frame: HAMMER.bounce };
    // Nobody breathes. He leans over the weapon and only his hands tremble.
    if (next === undefined) return { ...STILL, strip: 'espera', frame: Math.floor(time * 3) % 2, roll: 0.006 * Math.sin(time * 40) };
  }
  const left = (next! - progress) / second;
  if (left < 0.045) return { ...STILL, strip: 'martela', frame: HAMMER.down };
  if (left < 0.17) return { ...STILL, strip: 'martela', frame: HAMMER.top, tall: 1.03 };
  return { ...STILL, strip: 'martela', frame: left < 0.25 ? HAMMER.high : HAMMER.low };
}

/** A jump of that height, from 0 to 1. */
const leap = (t: number, high: number) => (t > 0 && t < 1 ? 4 * high * t * (1 - t) : 0);

/** Two jumps and a laugh. The pictures: he crouches, flies, flies higher, laughs and laughs. */
function cheering(progress: number, time: number): Act {
  const [first, second] = [(progress - 0.08) / 0.26, (progress - 0.4) / 0.2];
  const hop = leap(first, 0.5) + leap(second, 0.28);
  if (hop > 0) return { strip: 'sucesso', frame: hop > 0.3 ? 2 : 1, tall: 1.05, roll: 0.03 * Math.sin(time * 18), hop };
  if (progress < 0.4) return { ...STILL, strip: 'sucesso', frame: 0, tall: 0.92 };
  return { strip: 'sucesso', frame: 3 + (Math.floor(time * 7) % 2), tall: 1 + 0.02 * Math.sin(time * 22), roll: 0.02 * Math.sin(time * 11), hop: 0 };
}

/** He jumps back, holds his head, shakes it and at last the thimble falls over his eyes. */
function despairing(progress: number, time: number): Act {
  if (progress < 0.13) return { ...STILL, strip: 'falha', frame: 0, tall: 1.06 - progress * 0.4, hop: leap(progress / 0.1, 0.12) };
  if (progress < 0.24) return { ...STILL, strip: 'falha', frame: 1 };
  if (progress < 0.62) return { ...STILL, strip: 'falha', frame: 2 + (Math.floor(time * 5) % 2) };
  const fallen = (progress - 0.62) / 0.06;
  return { ...STILL, strip: 'falha', frame: 4, tall: fallen < 1 ? 0.93 + 0.05 * fallen : 0.98 + 0.006 * Math.sin(time * 2) };
}

/** What each strip has, when the sheet says nothing: the shapes only move as a whole. */
const count = (strips: Strips, strip: Strip) => strips[strip]?.[1] ?? 1;

/**
 * What somebody does now. time is in seconds, since the village opened; spoke is how long ago the
 * conversation with him began, or null.
 */
export function actOf(id: ResidentId, facing: Facing, time: number, spoke: number | null, { forge }: Pick<VillageState, 'forge'>, strips: Strips): Act {
  const place = RESIDENTS.indexOf(id);
  const { breath, depth, swing, sway, every, fps } = HABITS[id];
  if (forge && id === 'dedal') {
    const act = { martela: hammering, sucesso: cheering, falha: despairing }[forge.act](forge.progress, time);
    return { ...act, frame: Math.min(act.frame, count(strips, act.strip) - 1) };
  }
  const own = time + place * 1.37;
  const calm = {
    tall: 1 + depth * Math.sin((own / breath) * TAU),
    roll: sway * Math.sin((own / swing) * TAU),
    hop: 0,
  };
  // Not everybody has pictures looking to the side.
  const turned = facing !== 0 && strips[`parado${facing}`] !== undefined;
  const side = (name: 'parado' | 'fala') => (turned ? `${name}${facing}` : name) as Strip;
  // Closed for a moment, now and then twice.
  const blink = own % 3.3 < 0.13 || (own % 9.9 > 0.26 && own % 9.9 < 0.38);
  const still: Act = { ...calm, strip: side('parado'), frame: blink ? count(strips, side('parado')) - 1 : 0 };
  if (forge) {
    // The whole square waits for the weapon with him.
    if (forge.act === 'sucesso') {
      const hop = leap((forge.progress * 3.2 + place * 0.13) % 1, 0.22) * Number(forge.progress < 0.75);
      return { ...calm, strip: side('fala'), frame: 0, tall: 1 + hop * 0.2, hop };
    }
    if (forge.act === 'falha') return { ...still, tall: 0.97 };
    return forge.progress > BLOWS.at(-1)! ? { ...still, frame: 0, tall: 1.015, roll: 0 } : still;
  }
  if (spoke !== null) {
    const words = spoke < SPEECH || (spoke - SPEECH) % WORD.every > WORD.every - WORD.long;
    if (!words) return still;
    const frame = SYLLABLES[Math.floor(spoke * SYLLABLE_FPS) % SYLLABLES.length] % count(strips, side('fala'));
    return { ...calm, strip: side('fala'), frame, tall: calm.tall + 0.012 * Math.abs(Math.sin(spoke * SYLLABLE_FPS * 1.5)) };
  }
  const pictures = count(strips, 'gesto');
  const into = own % every;
  if (!turned && strips.gesto && into < pictures / fps) return { ...calm, strip: 'gesto', frame: Math.floor(into * fps) };
  return still;
}
