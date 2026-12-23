import type { KingMove } from '../sim/types';

// How the Rei acts: from the moment of a move to his picture, and to how it bends, leans and looks.
// He is heavy, so everything has three parts: he prepares slowly, does it at once and takes long
// to settle. king.ts draws what this file decides.

/** How the Rei is on this frame. cai: falling from the sky, before the fight. fim: its defeat. */
export type KingPose = {
  x: number;
  z: number;
  /** Units above the ground. */
  high: number;
  /** atan2(x, z) of where it faces. */
  yaw: number;
  move: KingMove | 'cai' | 'fim';
  /** How far into the move, from 0 to 1. */
  progress: number;
  /** Seconds it has been walking, which go by faster when it walks faster. */
  walk: number;
  rage: boolean;
  /** 1 when it was just hit, down to 0. */
  flash: number;
};

/** Seconds of KingPose.walk between a foot that lands and the next one. */
export const KING_STEP = 0.5;
/** Progress at which its doors burst open in the moves that spit something out. */
export const KING_BEAT = { invoca: 0.5, cabides: 0.2, furia: 0.25, fim: 0.3 };
/** Progress of cai at which it reaches the ground. The rest is the squash. */
export const KING_LANDS = 0.7;
/** Seconds that its defeat takes. */
export const KING_END = 2.8;
/** Progress of fim at which he is a heap of clothes on the ground. */
export const KING_HEAP = 0.45;

/** The pictures of him, with the names they have in scripts/bake/rei.mjs. */
export type KingPicture =
  | 'parado' | 'esquerda' | 'direita' | 'mira' | 'corre' | 'cabides' | 'abre'
  | 'tonto' | 'tontinho' | 'furia' | 'cai' | 'cede' | 'monte' | 'acena';

export type Face = {
  /** 0 is shut and 1 open; more than that is a fright. */
  lids: number;
  /** From -1, which begs, to 1, which is about to charge. */
  frown: number;
  /** Where the pupils are, from the middle: to the right of the screen and up. */
  look: [number, number];
  /** Eyes that go round and round, from 0 to 1. */
  dizzy: number;
  /** Fire in the eyes, from 0 to 1. */
  fire: number;
};

export type Act = {
  picture: KingPicture;
  /** He faces the camera, wherever he was going. */
  front: boolean;
  /** Whether he may turn to another direction now: with a foot in the air nobody sees him jump. */
  turns: boolean;
  /** Degrees he leans ahead, rolls to his right and twists, around a point of the ground: x to his left, z ahead. */
  lean: number;
  roll: number;
  twist: number;
  pivot: [number, number];
  /** Height, around 1. The width makes up for it. */
  tall: number;
  /** Units above the ground. */
  hop: number;
  /** Units that he trembles. */
  shake: number;
  /** Units that his top is late, to his left and ahead. */
  late: [number, number];
  face: Face;
  /** Degrees that the crown slides on his head: ahead and to his right. */
  slip: [number, number];
  /** From 1 to 0 as he fades away. */
  shown: number;
};

/** Angles of the pictures of him walking, aiming, running and dizzy. */
const STEP = { roll: 8, twist: 10 };
const AIM = -17;
const RUN = 21;
const REEL = 7;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** From 0 to 1 while t goes from one to the other, softly. */
const ease = (t: number, from: number, to: number) => {
  const s = clamp01((t - from) / (to - from));
  return s * s * (3 - 2 * s);
};
/** The same, fast at first. */
const dash = (t: number, from: number, to: number) => 1 - (1 - clamp01((t - from) / (to - from))) ** 3;
/** What is left of a shake that began t seconds ago: 1 at first, then to and fro, less and less. */
const settle = (t: number, tempo: number, fade: number) => (t < 0 ? 0 : Math.exp(-t * fade) * Math.cos(t * tempo));
/** A knock at t = 0, which takes a moment to be felt. */
const thud = (t: number, fade: number) => (t < 0 ? 0 : t < 0.04 ? t / 0.04 : Math.exp((0.04 - t) * fade));

const CALM: Face = { lids: 0.72, frown: 0.12, look: [0, 0], dizzy: 0, fire: 0 };
const MAD: Face = { lids: 0.86, frown: 0.85, look: [0, 0], dizzy: 0, fire: 1 };

/** time is any clock that stops with the game, for what trembles and blinks. */
export function actOf(pose: KingPose, time: number): Act {
  const { move, progress: t, rage } = pose;
  const face = { ...(rage ? MAD : CALM) };
  // He blinks slowly, like whoever was woken up.
  if (time % 3.4 < 0.16) face.lids = 0;
  const still: Act = {
    picture: 'parado', front: false, turns: true, lean: 0, roll: 0, twist: 0, pivot: [0, 0], tall: 1, hop: 0,
    shake: rage ? 0.012 : 0, late: [0, 0], face, slip: [0, 0], shown: 1,
  };

  switch (move) {
    case 'anda': return { ...still, ...walking(pose), face };

    case 'mira': {
      // Back as far as he can, and at the end a little more: he will come from there.
      const back = dash(t, 0, 0.32);
      const lean = AIM * back - 5 * ease(t, 0.72, 1);
      return {
        ...still, picture: lean < AIM * 0.45 ? 'mira' : 'parado', lean, pivot: [0, -0.8], turns: t < 0.12,
        tall: 1 + 0.05 * settle(t - 0.2, 14, 5) - 0.07 * ease(t, 0.6, 1), shake: 0.015 + 0.055 * t * t, slip: [6 * back, 0],
        face: { ...face, lids: 0.58, frown: 1, look: [0, -0.06] },
      };
    }

    case 'investe': {
      const stride = t * 5;
      const [bounce, side] = [Math.abs(Math.sin(stride * Math.PI)), Math.floor(stride) % 2 ? 1 : -1];
      const lean = lerp(AIM - 5, RUN, dash(t, 0, 0.12)) - 14 * ease(t, 0.9, 1);
      return {
        ...still, picture: lean > RUN * 0.3 ? 'corre' : 'parado', lean, pivot: [0, 0.7], turns: false,
        roll: 4.5 * side * bounce, twist: 6 * side * bounce, hop: 0.3 * bounce, tall: 0.97 + 0.08 * bounce, late: [0, -0.35 * (1 - ease(t, 0.85, 1))],
        face: { ...face, lids: 0.95, frown: 1 }, slip: [-9, 0],
      };
    }

    case 'tonto': return { ...still, ...reeling(t * 2, t), face: t < 0.86 ? { ...face, lids: 1.12, frown: -0.55, dizzy: 1, fire: 0 } : { ...face, lids: time % 0.24 < 0.1 ? 0.1 : 0.8 } };

    case 'cabides': {
      const open = t >= KING_BEAT.cabides && t < 0.93;
      const rattle = Math.sin(time * 41);
      return {
        ...still, picture: open ? 'cabides' : 'parado', lean: open ? -6 : -5 * ease(t, 0, KING_BEAT.cabides), pivot: [0, -0.8],
        tall: open ? 1.02 + 0.05 * Math.abs(Math.sin(time * 17)) : 1 - 0.1 * ease(t, 0, KING_BEAT.cabides) * (t < 0.5 ? 1 : 0),
        roll: open ? 1.6 * rattle : 0, shake: 0.03, slip: [4 * rattle, 5 * Math.sin(time * 29)],
        face: { ...face, lids: open ? 1.08 : 0.5, frown: 0.55, look: open ? [0, 0.3] : [0, 0] },
      };
    }

    case 'invoca': {
      const since = t - KING_BEAT.invoca;
      const swell = ease(t, 0, KING_BEAT.invoca);
      // What is inside knocks twice before it gets out.
      const knocks = (t > 0.2 && t < 0.27) || (t > 0.37 && t < 0.44);
      return {
        ...still, picture: since < 0 ? (knocks ? 'cabides' : 'parado') : t < 0.86 ? 'abre' : t < 0.94 ? 'cabides' : 'parado',
        pivot: [0, -0.8], lean: since < 0 ? 5 * swell : -8 - 13 * settle(since * 1.2, 9, 5) * (t < 0.86 ? 1 : 0),
        tall: since < 0 ? 1 - 0.13 * swell : 1 + 0.17 * settle(since * 1.2, 15, 6), shake: since < 0 ? 0.02 + 0.07 * swell : 0.02,
        face: since < 0 ? { ...face, lids: knocks ? 1.1 : 0.35, frown: 0.7 } : { ...face, lids: 0.25 + 0.6 * ease(t, 0.65, 0.8), frown: 0.8 },
      };
    }

    case 'furia': {
      const since = (t - KING_BEAT.furia) * 1.4;
      if (since < 0) {
        const swell = ease(t, 0, KING_BEAT.furia);
        return { ...still, front: true, lean: 9 * swell, tall: 1 - 0.2 * swell, shake: 0.02 + 0.06 * swell, face: { ...MAD, lids: 0, fire: swell } };
      }
      return {
        ...still, front: true, picture: t < 0.92 ? 'furia' : 'parado', lean: -12 - 8 * settle(since, 11, 4), pivot: [0, -0.8],
        roll: 2.2 * Math.sin(time * 37), tall: 1.04 + 0.2 * settle(since, 14, 5), shake: 0.075, slip: [5 * Math.sin(time * 43), 6 * Math.sin(time * 31)],
        face: { ...MAD, lids: 1.15, frown: 1 },
      };
    }

    case 'cai': {
      if (t < KING_LANDS) return { ...still, front: true, picture: 'cai', tall: 1.08 + 0.08 * (t / KING_LANDS), roll: 3 * Math.sin(time * 9), face: { ...CALM, lids: 1.15, frown: -0.4, look: [0, -0.25] } };
      // He spreads on the ground, comes up too high and settles. Only then he looks who woke him up.
      const since = (t - KING_LANDS) / (1 - KING_LANDS);
      return {
        ...still, front: true, tall: 1 - 0.4 * thud(since, 5) * Math.cos(since * 9), face: { ...CALM, lids: 0.72 * ease(since, 0.45, 0.8), frown: lerp(-0.4, 0.3, since) },
      };
    }

    case 'fim': return { ...still, ...falling(t, time) };
  }
}

/** From foot to foot: one goes up slowly and comes down at once, and the whole house shakes. */
function walking({ walk }: KingPose): Partial<Act> {
  const step = Math.floor(walk / KING_STEP);
  const t = walk / KING_STEP - step;
  /** 1 when his left foot is in the air, -1 when it is the right one. */
  const side = step % 2 ? 1 : -1;
  const up = t < 0.62 ? 1 - (1 - t / 0.62) ** 2 : 1 - ((t - 0.62) / 0.38) ** 2;
  const landed = t * KING_STEP;
  return {
    picture: up < 0.45 ? 'parado' : side > 0 ? 'esquerda' : 'direita',
    turns: up > 0.45,
    roll: STEP.roll * side * up, twist: -STEP.twist * side * up, pivot: [-side, 0],
    tall: 1 + 0.03 * up - 0.12 * thud(landed, 14),
    // The top goes on when the foot stops, and stays behind when it goes up.
    late: [-side * 0.24 * settle(landed, 17, 7) + side * 0.07 * up, 0],
    slip: [0, -side * 7 * settle(landed, 21, 6)],
  };
}

/** Dizzy: the doors burst open and he goes round on his feet, from one door to the other. */
function reeling(seconds: number, t: number): Partial<Act> {
  if (t >= 0.86) {
    const awake = t < 0.94;
    return { front: true, picture: awake ? 'cabides' : 'parado', roll: awake ? 5 * Math.sin(seconds * 44) : 0, lean: awake ? -4 : 0, slip: [0, 9 * Math.sin(seconds * 44)] };
  }
  const round = seconds * 4.6;
  const sway = Math.sin(round) * Math.min(1, seconds * 3);
  return {
    front: true,
    picture: t < 0.025 ? 'cabides' : sway >= 0 ? 'tonto' : 'tontinho',
    roll: (REEL + 2) * sway, lean: -3 + 4 * Math.cos(round), pivot: [sway >= 0 ? -0.7 : 0.7, 0],
    tall: 1 + 0.2 * settle(seconds, 16, 5) + 0.025 * Math.cos(round * 2), late: [0.2 * Math.cos(round), 0],
    slip: [9 * Math.cos(round * 1.3), 12 + 8 * Math.sin(round * 1.3)],
  };
}

/** His defeat: he holds it in, it all bursts out, and what is left waves a white handkerchief. */
function falling(t: number, time: number): Partial<Act> {
  const fright: Face = { lids: 1.15, frown: -0.8, look: [0.12 * Math.sin(time * 19), 0.05], dizzy: 0, fire: 0 };
  if (t < KING_BEAT.fim) {
    const swell = t / KING_BEAT.fim;
    return { front: true, tall: 1 - 0.1 * ease(swell, 0, 0.5) + 0.24 * ease(swell, 0.55, 1), lean: -5 * swell, pivot: [0, -0.8], shake: 0.03 + 0.12 * swell * swell, face: fright };
  }
  if (t < KING_HEAP) {
    const down = clamp01((t - 0.36) / (KING_HEAP - 0.36));
    return { front: true, picture: 'cede', lean: -10 - 16 * dash(t, KING_BEAT.fim, 0.4), roll: 5 + 5 * down, pivot: [0, -0.8], tall: 1.12 - 0.58 * down * down, shake: 0.05, face: fright };
  }
  const since = (t - KING_HEAP) * KING_END;
  const sad: Face = { lids: t > 0.92 || time % 1.5 < 0.14 ? 0 : 0.8, frown: -1, look: [0, 0.12], dizzy: 0, fire: 0 };
  const waves = t > 0.56 && Math.floor(time * 5) % 2 === 0;
  return { front: true, picture: waves ? 'acena' : 'monte', tall: 1 - 0.3 * settle(since, 13, 6), face: sad, shown: 1 - ease(t, 0.9, 1) };
}
