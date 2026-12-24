import { hz, kit, loudness, type Kit } from './sound';

// The music and the air of the place, all made by code. Notes are written ahead on the audio
// clock, so a slow frame never makes them stumble.

export type Voice = 'box' | 'flute' | 'pad' | 'bass' | 'pluck' | 'wood' | 'kick' | 'shaker' | 'high' | 'reed' | 'creak';
export type Note = { at: number; midi: number; beats: number; voice: Voice };
export type Score = {
  bpm: number;
  /** Length of the loop, in beats. */
  beats: number;
  loop: boolean;
  /** Pitch classes of the key, 0 being C. */
  key: number[];
  /** The first always plays; the others join as the horde grows. */
  layers: Note[][];
};
export type ThemeName = 'title' | 'village' | 'field' | 'king' | 'puppet' | 'victory' | 'defeat';
export type Theme = ThemeName | 'silence';

/** Voices that are noise, with no pitch of their own. */
export const UNPITCHED: Voice[] = ['kick', 'shaker'];

const F_MAJOR = [5, 7, 9, 10, 0, 2, 4];
const G_MAJOR = [7, 9, 11, 0, 2, 4, 6];
const C_MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** D harmonic minor. */
const D_MINOR = [2, 4, 5, 7, 9, 10, 1];

export const CHORDS = {
  F: [53, 57, 60], Dm: [50, 53, 57], Bb: [46, 50, 53], C: [48, 52, 55], Am: [45, 48, 52], Gm: [43, 46, 50],
  G: [55, 59, 62], Em: [52, 55, 59], D: [50, 54, 57], Bm: [47, 50, 54], A: [45, 49, 52], E: [52, 56, 59],
};
type Chord = keyof typeof CHORDS;

const note = (voice: Voice, at: number, midi: number, beats: number): Note => ({ voice, at, midi, beats });

/** A melody written bar by bar, each note as [beat of the bar, midi, beats]. */
const melody = (bar: number, bars: [number, number, number][][], voice: Voice = 'box'): Note[] =>
  bars.flatMap((notes, i) => notes.map(([at, midi, beats]) => note(voice, i * bar + at, midi, beats)));

const perBar = (chords: Chord[], bar: number, write: (chord: number[], start: number) => Note[]): Note[] =>
  chords.flatMap((name, i) => write(CHORDS[name], i * bar));

const pad = (bar: number) => (chord: number[], start: number) => chord.map((midi) => note('pad', start, midi, bar));

// The title: a slow waltz, a music box over soft strings.
const TITLE_CHORDS: Chord[] = ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'F', 'Dm', 'Am', 'Bb', 'F', 'Gm', 'C', 'F', 'C'];
const TITLE: Note[] = [
  ...melody(3, [
    [[0, 81, 1], [1, 84, 0.5], [1.5, 81, 0.5], [2, 79, 1]],
    [[0, 77, 2], [2, 74, 1]],
    [[0, 74, 1], [1, 77, 1], [2, 82, 1]],
    [[0, 79, 2.5]],
    [[0, 81, 0.5], [0.5, 82, 0.5], [1, 84, 1], [2, 89, 1]],
    [[0, 88, 1.5], [1.5, 84, 0.5], [2, 81, 1]],
    [[0, 86, 1], [1, 82, 1], [2, 79, 1]],
    [[0, 77, 3]],
    [[0, 86, 1.5], [1.5, 84, 0.5], [2, 81, 1]],
    [[0, 84, 2], [2, 76, 1]],
    [[0, 82, 1], [1, 86, 1], [2, 89, 1]],
    [[0, 84, 3]],
    [[0, 82, 1], [1, 81, 0.5], [1.5, 79, 1.5]],
    [[0, 76, 1], [1, 79, 1], [2, 84, 1]],
    [[0, 81, 2], [2, 77, 1]],
    [[0, 79, 2], [2, 76, 1]],
  ]),
  ...perBar(TITLE_CHORDS, 3, pad(3)),
  ...perBar(TITLE_CHORDS, 3, (chord, start) => [
    note('bass', start, chord[0] - 12, 1.5),
    note('pluck', start + 1, chord[1] + 12, 0.5),
    note('pluck', start + 2, chord[2] + 12, 0.5),
  ]),
];

// The village: home at the end of the day. The motif leaps up a sixth and walks back down; a
// soft flute sings it, and the music box answers in the third line.
export const VILLAGE_CHORDS: Chord[] = ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G', 'F', 'C', 'Dm', 'G', 'C', 'Am', 'G', 'C'];
const HOMECOMING: [number, number, number][] = [[0, 67, 1], [1, 76, 1.5], [2.5, 74, 0.5], [3, 72, 1]];
const VILLAGE_THEME: Note[] = [
  ...melody(4, [
    HOMECOMING,
    [[0, 69, 2], [2, 72, 1], [3, 71, 1]],
    [[0, 69, 1], [1, 77, 1.5], [2.5, 76, 0.5], [3, 74, 1]],
    [[0, 74, 2.5], [3, 67, 1]],
    HOMECOMING,
    [[0, 71, 2], [2, 76, 1], [3, 79, 1]],
    [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1], [3, 76, 1]],
    [[0, 74, 3]],
  ], 'flute'),
  ...melody(4, [
    [[0, 72, 1], [1, 81, 1.5], [2.5, 79, 0.5], [3, 77, 1]],
    [[0, 76, 2], [2, 72, 1], [3, 74, 1]],
    [[0, 74, 1], [1, 77, 1.5], [2.5, 76, 0.5], [3, 74, 1]],
    [[0, 71, 1.5], [1.5, 72, 0.5], [2, 74, 2]],
  ], 'box').map((n) => ({ ...n, at: n.at + 32 })),
  ...melody(4, [
    HOMECOMING,
    [[0, 69, 2], [2, 72, 1], [3, 76, 1]],
    [[0, 74, 1.5], [1.5, 72, 0.5], [2, 71, 1], [3, 74, 1]],
    [[0, 72, 2], [2, 67, 2]],
  ], 'flute').map((n) => ({ ...n, at: n.at + 48 })),
  ...perBar(VILLAGE_CHORDS, 4, pad(4)),
  ...perBar(VILLAGE_CHORDS, 4, (chord, start) => [
    note('bass', start, chord[0] - 12, 2),
    note('bass', start + 2, chord[2] - 12, 2),
    // A lap harp that rises and turns back, into the next bar too.
    ...[0, 1, 2, 1].map((tone, i) => note('pluck', start + 0.5 + i, chord[tone], 0.5)),
  ]),
];

// The field: a light walk that fills up as the creatures arrive.
const FIELD_CHORDS: Chord[] = ['G', 'Em', 'C', 'D', 'G', 'Bm', 'C', 'D', 'Em', 'C', 'G', 'D', 'C', 'Am', 'D', 'D'];
const FIELD_CALM: Note[] = [
  ...melody(4, [
    [[0, 79, 1.5], [1.5, 83, 0.5], [2, 81, 1], [3, 79, 1]],
    [[0, 76, 3]],
    [[0, 76, 1], [1, 79, 1], [2, 84, 2]],
    [[0, 81, 2.5], [3, 78, 1]],
    [[0, 79, 1.5], [1.5, 83, 0.5], [2, 86, 1.5]],
    [[0, 83, 1], [1, 78, 1], [2, 81, 2]],
    [[0, 79, 1], [1.5, 76, 0.5], [2, 72, 2]],
    [[0, 74, 3]],
    [[0, 83, 1], [1, 79, 0.5], [1.5, 76, 1.5], [3, 79, 1]],
    [[0, 84, 2], [2, 83, 1], [3, 79, 1]],
    [[0, 81, 0.5], [0.5, 83, 0.5], [1, 86, 2]],
    [[0, 81, 3]],
    [[0, 76, 1], [1, 79, 1], [2, 84, 1], [3, 88, 1]],
    [[0, 84, 2], [2, 81, 2]],
    [[0, 78, 1], [1, 81, 1], [2, 86, 1.5]],
    [[0, 74, 1], [2, 78, 1]],
  ]),
  ...perBar(FIELD_CHORDS, 4, pad(4)),
  ...perBar(FIELD_CHORDS, 4, (chord, start) => [
    note('bass', start, chord[0] - 12, 1.8),
    note('bass', start + 2, chord[2] - 12, 1.8),
  ]),
];
const FIELD_STRINGS = perBar(FIELD_CHORDS, 4, (chord, start) =>
  [0, 1, 2, 1, 0, 1, 2, 1].map((tone, i) => note('pluck', start + i / 2, chord[tone] + 12, 0.5)),
);
const FIELD_DRUMS = perBar(FIELD_CHORDS, 4, (_, start) => [
  ...[0, 2].map((at) => note('kick', start + at, 43, 0.5)),
  ...[1, 3].map((at) => note('wood', start + at, 79, 0.25)),
  ...[0.5, 1.5, 2.5, 3.5].map((at) => note('shaker', start + at, 90, 0.25)),
]);
const FIELD_BELLS = perBar(FIELD_CHORDS, 4, (chord, start) => [
  note('high', start + 1, chord[2] + 24, 0.5),
  note('high', start + 2.5, chord[0] + 24, 0.5),
  note('high', start + 3, chord[1] + 24, 0.5),
  note('bass', start + 1.5, chord[0] - 12, 0.4),
  note('bass', start + 3.5, chord[0] - 12, 0.4),
]);

// The Rei: a heavy dance of old furniture that limps, seven halves of a beat to the bar. Its
// motif is three knocks on wood and a leap, as the warning of his arrival.
export const KING_BAR = 3.5;
export const KING_CHORDS: Chord[] = ['Dm', 'Dm', 'A', 'Dm', 'Dm', 'Gm', 'A', 'Dm', 'Bb', 'Bb', 'Gm', 'A', 'Dm', 'Gm', 'A', 'A'];
/** Three knocks on one note, a leap, and the thud after it. */
const knocked = (on: number, leap: number, thud: number): [number, number, number][] =>
  [[0, on, 0.5], [0.5, on, 0.5], [1, on, 0.5], [2, leap, 0.75], [3, thud, 0.5]];
const KING_THEME: Note[] = [
  ...melody(KING_BAR, [
    knocked(62, 69, 65),
    knocked(65, 74, 69),
    [[0, 73, 1], [1, 69, 0.5], [1.5, 70, 0.5], [2, 69, 0.75], [3, 64, 0.5]],
    [[0, 65, 0.5], [0.5, 64, 0.5], [1, 62, 1], [2, 57, 1.5]],
    knocked(62, 69, 65),
    knocked(67, 74, 70),
    [[0, 73, 0.5], [0.5, 74, 0.5], [1, 76, 0.5], [1.5, 74, 0.5], [2, 73, 0.75], [3, 69, 0.5]],
    [[0, 74, 1], [1, 69, 0.5], [2, 62, 1]],
    [[0, 70, 1.5], [2, 74, 0.75], [3, 70, 0.5]],
    [[0, 77, 1], [1, 74, 0.5], [1.5, 70, 0.5], [2, 65, 1.5]],
    [[0, 67, 0.5], [0.5, 69, 0.5], [1, 70, 1], [2, 74, 1.5]],
    [[0, 73, 1.5], [2, 69, 0.75], [3, 64, 0.5]],
    knocked(62, 69, 65),
    knocked(67, 74, 67),
    [[0, 76, 0.5], [0.5, 74, 0.5], [1, 73, 0.5], [1.5, 70, 0.5], [2, 69, 1], [3, 67, 0.5]],
    [[0, 64, 0.5], [0.5, 64, 0.5], [1, 64, 0.5], [2, 61, 1.5]],
  ], 'reed'),
  // A tuba step, the chord on the off beats and knocks on the wood: the long third leg is the limp.
  ...perBar(KING_CHORDS, KING_BAR, (chord, start) => [
    note('bass', start, chord[0] - 12, 0.8),
    note('bass', start + 1, chord[2] - 12, 0.8),
    note('bass', start + 2, chord[0] - 12, 0.9),
    note('bass', start + 3, chord[2] - 12, 0.4),
    ...[0.5, 1.5, 2.5].flatMap((at) => [1, 2].map((tone) => note('pluck', start + at, chord[tone] + 12, 0.5))),
    note('kick', start, 43, 0.5),
    note('kick', start + 2, 43, 0.5),
    note('wood', start + 1, 67, 0.25),
    note('wood', start + 3, 62, 0.25),
  ]),
];

// Dona Fiapo: a crooked waltz of a music box, over the creak of old wood. Where the tune should
// rest, it stumbles.
/** A harmonic minor. */
const A_MINOR = [9, 11, 0, 2, 4, 5, 8];
export const PUPPET_CHORDS: Chord[] = ['Am', 'Am', 'E', 'Am', 'Dm', 'Am', 'E', 'E', 'Am', 'F', 'Dm', 'E', 'Am', 'Dm', 'E', 'Am'];
const PUPPET_THEME: Note[] = [
  ...melody(3, [
    [[0, 81, 1], [1, 88, 0.5], [1.5, 84, 1.5]],
    [[0, 83, 0.5], [0.5, 81, 0.5], [1, 76, 2]],
    [[0, 80, 1], [1, 83, 0.5], [2, 88, 1]],
    [[0, 84, 2.5]],
    [[0, 86, 1], [1, 89, 0.5], [1.5, 86, 1.5]],
    [[0, 84, 1], [1.25, 81, 0.5], [2, 76, 1]],
    [[0, 77, 0.5], [0.5, 76, 0.5], [1, 80, 1], [2.25, 83, 0.75]],
    [[0, 88, 1.5]],
    [[0, 81, 1], [1, 88, 0.5], [1.5, 84, 1.5]],
    [[0, 89, 1], [1, 84, 1], [2, 81, 1]],
    [[0, 86, 0.5], [0.5, 84, 0.5], [1, 81, 1], [2, 77, 1]],
    [[0, 76, 1], [1, 80, 1], [2.5, 83, 0.5]],
    [[0, 84, 1], [1, 83, 0.5], [1.5, 81, 1.5]],
    [[0, 77, 1], [1, 81, 1], [2, 86, 1]],
    [[0, 83, 0.5], [0.75, 80, 0.5], [1.75, 76, 0.5], [2.5, 80, 0.5]],
    [[0, 81, 2]],
  ]),
  ...perBar(PUPPET_CHORDS, 3, (chord, start) => [
    note('bass', start, chord[0] - 12, 1),
    note('pluck', start + 1, chord[1] + 12, 0.5),
    note('pluck', start + 2, chord[2] + 12, 0.5),
    note('creak', start, chord[0], 1.5),
    note('wood', start + 2.5, 76, 0.25),
  ]),
];

export const SCORES: Record<ThemeName, Score> = {
  puppet: { bpm: 138, beats: PUPPET_CHORDS.length * 3, loop: true, key: A_MINOR, layers: [PUPPET_THEME] },
  king: { bpm: 126, beats: KING_CHORDS.length * KING_BAR, loop: true, key: D_MINOR, layers: [KING_THEME] },
  title: { bpm: 84, beats: 48, loop: true, key: F_MAJOR, layers: [TITLE] },
  village: { bpm: 76, beats: VILLAGE_CHORDS.length * 4, loop: true, key: C_MAJOR, layers: [VILLAGE_THEME] },
  field: { bpm: 100, beats: 64, loop: true, key: G_MAJOR, layers: [FIELD_CALM, FIELD_STRINGS, FIELD_DRUMS, FIELD_BELLS] },
  victory: {
    bpm: 120,
    beats: 8,
    loop: false,
    key: G_MAJOR,
    layers: [[
      ...[74, 79, 83, 86].map((midi, i) => note('box', i * 0.5, midi, 1)),
      note('box', 2.5, 83, 0.5),
      ...[79, 83, 86, 91].map((midi) => note('box', 3, midi, 3)),
      ...CHORDS.G.map((midi) => note('pad', 3, midi, 3)),
      note('bass', 3, 43, 3),
      note('wood', 3, 67, 1),
    ]],
  },
  defeat: {
    bpm: 72,
    beats: 8,
    loop: false,
    key: G_MAJOR,
    layers: [[
      ...[79, 76, 71].map((midi, i) => note('box', i, midi, 1.5)),
      note('box', 3, 67, 3),
      ...CHORDS.Em.map((midi) => note('pad', 2.5, midi, 3.5)),
      note('bass', 3, 40, 3),
    ]],
  },
};

/** Creatures alive that bring in each layer of the field. */
export const LAYER_AT = [0, 25, 80, 160];

/** The highest layer to play. One that came in stays until the horde is well below its mark. */
export function layersFor(creatures: number, current: number): number {
  const reached = LAYER_AT.filter((mark) => creatures >= mark).length - 1;
  if (reached >= current) return reached;
  return creatures < LAYER_AT[current] * 0.6 ? reached : current;
}

/** Every note that starts in [from, to), in beats counted from the start of the theme. */
export function notesBetween({ beats, loop, layers }: Score, from: number, to: number, top = layers.length - 1) {
  const found: { note: Note; layer: number; beat: number }[] = [];
  const last = loop ? Math.floor(to / beats) : 0;
  for (let turn = loop ? Math.floor(from / beats) : 0; turn <= last; turn++) {
    for (let layer = 0; layer <= Math.min(top, layers.length - 1); layer++) {
      for (const n of layers[layer]) {
        const beat = turn * beats + n.at;
        if (beat >= from && beat < to) found.push({ note: n, layer, beat });
      }
    }
  }
  return found;
}

// ------------------------------------------------------------------ instruments

function playNote(k: Kit, { voice, midi }: Note, seconds: number): void {
  switch (voice) {
    case 'box':
      return k.bell(midi, 0, Math.max(0.5, seconds * 1.4), 0.075);
    case 'reed':
      // A wheezy old bassoon.
      k.tone({ freq: hz(midi), type: 'sawtooth', attack: 0.02, decay: seconds, gain: 0.028 });
      return k.tone({ freq: hz(midi), type: 'triangle', attack: 0.015, decay: seconds * 1.1, gain: 0.095 });
    case 'flute':
      // A breathy wooden flute: a round note and a little of its octave.
      k.tone({ freq: hz(midi) * 2, attack: 0.06, decay: seconds * 0.8, gain: 0.012 });
      return k.tone({ freq: hz(midi), type: 'triangle', attack: 0.05, decay: seconds * 1.2, gain: 0.07 });
    case 'high':
      return k.bell(midi, 0, 0.5, 0.028);
    case 'creak':
      // A hinge of old wood: a rough note that bends up as it is pulled.
      return k.tone({ freq: hz(midi), to: hz(midi) * 1.06, type: 'sawtooth', attack: seconds * 0.6, decay: seconds * 0.5, gain: 0.018 });
    case 'pad':
      // The tail runs into the next chord, or each bar would end in a hole.
      k.tone({ freq: hz(midi), attack: seconds * 0.3, decay: seconds * 1.7, gain: 0.02 });
      return k.tone({ freq: hz(midi) * 1.004, attack: seconds * 0.3, decay: seconds * 1.7, gain: 0.014 });
    case 'bass':
      return k.tone({ freq: hz(midi), type: 'triangle', attack: 0.02, decay: seconds, gain: 0.07 });
    case 'pluck':
      return k.tone({ freq: hz(midi), type: 'triangle', decay: 0.28, gain: 0.032 });
    case 'wood':
      return k.wood(midi, 0, 0.04, 0.07);
    case 'kick':
      return k.tone({ freq: 120, to: 55, decay: 0.13, gain: 0.09 });
    case 'shaker':
      return k.noise({ filter: 'highpass', freq: 6500, decay: 0.045, gain: 0.02 });
  }
}

/** Some tines of her box have sagged: a third of a half step, always the same ones. */
const tuneOf = (theme: Theme, { voice, midi }: Note) =>
  theme === 'puppet' && voice === 'box' && midi % 12 === 0 ? 0.98 : 1;

/** 0 to 100 on the slider. The music sits under the effects. */
const musicLoudness = (volume: number) => (volume / 100) ** 2 * 1.1;

// ------------------------------------------------------------------ the player

/** How far ahead the notes are written, and how often, in seconds. */
const AHEAD = 1.2;
const EVERY = 0.2;
/** The music steps back while the match is paused. */
const PAUSED = 0.4;

export type Scene = {
  theme: Theme;
  creatures: number;
  paused: boolean;
  /** 0 far from the stream, 1 in it. */
  water: number;
};

type Playing = { name: Theme; out: GainNode; layers: GainNode[]; start: number; beat: number; top: number };

export function createMusic(context: () => AudioContext | undefined, random = Math.random) {
  let on = true;
  let volume = 60;
  let airOn = true;
  let airVolume = 70;
  let scene: Scene = { theme: 'silence', creatures: 0, paused: false, water: 0 };
  let master: GainNode | undefined;
  let air: { out: GainNode; water: GainNode } | undefined;
  let playing: Playing | undefined;
  /** The end-of-match tune already heard, which a visit to the album must not repeat. */
  let sung: Theme = 'silence';
  let nextBird = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const set = (gain: GainNode, value: number, ctx: AudioContext, seconds: number) =>
    gain.gain.setTargetAtTime(value, ctx.currentTime, seconds);

  /** The wind and the stream: filtered noise that never stops. */
  function breeze(ctx: AudioContext) {
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    const hiss = (type: BiquadFilterType, freq: number, q: number, level: number) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      source.start();
      return { gain, filter };
    };
    const wind = hiss('lowpass', 420, 0.5, 0.05);
    // A slow swell, so that the wind comes and goes.
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.08;
    const depth = ctx.createGain();
    depth.gain.value = 0.025;
    swell.connect(depth);
    depth.connect(wind.gain.gain);
    swell.start();
    return { out, water: hiss('bandpass', 1900, 0.8, 0).gain };
  }

  /** A few quick whistles, now and then. */
  function bird(ctx: AudioContext, out: GainNode): void {
    const k = kit(ctx, out, ctx.currentTime + 0.1);
    const base = 2300 + random() * 1400;
    const chirps = 2 + Math.floor(random() * 3);
    for (let i = 0; i < chirps; i++) {
      k.tone({ freq: base, to: base * (random() < 0.5 ? 1.3 : 0.8), at: i * 0.13, attack: 0.02, decay: 0.07, gain: 0.022 });
    }
  }

  function change(ctx: AudioContext, name: Theme): void {
    const old = playing;
    if (old) {
      set(old.out, 0, ctx, 0.3);
      setTimeout(() => old.out.disconnect(), 3000);
    }
    const out = ctx.createGain();
    out.connect(master!);
    // Going into the village and out of it, the themes melt into each other.
    if (name === 'village' || old?.name === 'village') {
      out.gain.value = 0;
      set(out, 1, ctx, 0.5);
    }
    const layers = (name === 'silence' ? [] : SCORES[name].layers).map((_, i) => {
      const gain = ctx.createGain();
      gain.gain.value = i === 0 ? 1 : 0;
      gain.connect(out);
      return gain;
    });
    playing = { name, out, layers, start: ctx.currentTime + 0.15, beat: 0, top: 0 };
  }

  /** Writes what comes in the next moments. */
  function tick(): void {
    const ctx = context();
    if (!ctx || ctx.state !== 'running') return;
    if (!master) {
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      air = breeze(ctx);
    }
    set(master, on ? musicLoudness(volume) * (scene.paused ? PAUSED : 1) : 0, ctx, 0.2);
    set(air!.out, airOn ? loudness(airVolume) * (scene.paused ? PAUSED : 1) : 0, ctx, 0.3);
    set(air!.water, scene.water * 0.06, ctx, 0.3);
    if (airOn && ctx.currentTime >= nextBird) {
      if (nextBird) bird(ctx, air!.out);
      nextBird = ctx.currentTime + 4 + random() * 9;
    }

    let want = scene.theme;
    if (want === 'field' || want === 'king' || want === 'puppet') sung = 'silence';
    if ((want === 'victory' || want === 'defeat') && sung === want && playing?.name !== want) want = 'silence';
    if (want === 'victory' || want === 'defeat') sung = want;
    if (!on) want = 'silence';
    if (playing?.name !== want) change(ctx, want);
    const now = playing!;
    if (now.name === 'silence') return;

    const score = SCORES[now.name];
    const second = score.bpm / 60;
    now.top = now.name === 'field' ? layersFor(scene.creatures, now.top) : 0;
    now.layers.forEach((gain, i) => set(gain, i <= now.top ? 1 : 0, ctx, 0.8));
    // After a long stall the past is skipped, not played all at once.
    const from = Math.max(now.beat, (ctx.currentTime - now.start) * second);
    const to = (ctx.currentTime + AHEAD - now.start) * second;
    for (const { note: n, layer, beat } of notesBetween(score, from, to, now.top)) {
      playNote(kit(ctx, now.layers[layer], now.start + beat / second, tuneOf(now.name, n)), n, n.beats / second);
    }
    now.beat = Math.max(from, to);
  }

  return {
    tick,
    /** What is on screen, told on every frame: it only takes note. */
    update(next: Scene): void {
      const changed = next.theme !== scene.theme || next.paused !== scene.paused;
      scene = next;
      timer ??= setInterval(tick, EVERY * 1000);
      if (changed) tick();
    },
    /** The music and the air of the place have their own switches: the air goes with the effects. */
    setOptions(music: boolean, level: number, effects: boolean, effectsLevel: number): void {
      on = music;
      volume = level;
      airOn = effects;
      airVolume = effectsLevel;
      tick();
    },
    stop(): void {
      clearInterval(timer);
      timer = undefined;
    },
  };
}

// ------------------------------------------------------------------ checking

export type MusicMeasure = {
  name: ThemeName;
  peak: number;
  /** Average loudness. */
  rms: number;
  /** Loudness of the half second on each side of the point where the loop starts again. */
  seam: [number, number] | null;
  /** The biggest step between two samples around that point, and anywhere else. */
  jump: [number, number] | null;
};

/** Renders each theme offline with every layer, the looping ones one turn and a bit more. */
export async function measureMusic(volume = 100): Promise<MusicMeasure[]> {
  const rate = 22050;
  const measures: MusicMeasure[] = [];
  for (const [name, score] of Object.entries(SCORES) as [ThemeName, Score][]) {
    const second = score.bpm / 60;
    const turn = score.beats / second;
    const extra = score.loop ? 4 : 1;
    const ctx = new OfflineAudioContext(1, Math.ceil(rate * (turn + extra)), rate);
    const out = ctx.createGain();
    out.gain.value = musicLoudness(volume);
    out.connect(ctx.destination);
    for (const { note: n, beat } of notesBetween(score, 0, (turn + extra) * second)) {
      playNote(kit(ctx, out, beat / second, tuneOf(name, n)), n, n.beats / second);
    }
    const data = (await ctx.startRendering()).getChannelData(0);
    const stats = (from: number, to: number) => {
      let peak = 0;
      let sum = 0;
      let jump = 0;
      const first = Math.max(1, Math.round(from * rate));
      const end = Math.min(data.length, Math.round(to * rate));
      for (let i = first; i < end; i++) {
        peak = Math.max(peak, Math.abs(data[i]));
        jump = Math.max(jump, Math.abs(data[i] - data[i - 1]));
        sum += data[i] ** 2;
      }
      return { peak, jump, rms: Math.sqrt(sum / (end - first)) };
    };
    const { peak, rms } = stats(0, turn + extra);
    const seam = score.loop;
    measures.push({
      name,
      peak,
      rms,
      seam: seam ? [stats(turn - 0.5, turn).rms, stats(turn, turn + 0.5).rms] : null,
      jump: seam ? [stats(turn - 0.02, turn + 0.02).jump, stats(1, turn - 0.5).jump] : null,
    });
  }
  return measures;
}
