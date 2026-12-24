import { KING, PUPPET } from './sim/data';
import type { ButtonSkillId, ClassId, EnemyKind, GameEvent, KingMove } from './sim/types';
import { KING_BURST, knocks } from './view/knocks';

// Every effect of the game, synthesised: music box, felt, wood and little bells.

export type SoundName =
  | 'golpe' | 'critico' | 'item' | 'sucata' | 'pocao' | 'cartaCaiu' | 'carta'
  | 'nivel' | 'nivelClasse' | 'classe' | 'conjura' | 'dano'
  | 'reiAviso' | 'reiQueda' | 'reiMira' | 'reiInvestida' | 'reiTonto' | 'reiCabides' | 'reiCabide'
  | 'reiInvoca' | 'reiFuria' | 'reiDerrota'
  | 'embrulhoCaiu' | 'embrulhoAberto' | 'vestir' | 'lupa' | 'agulha' | 'bolsos'
  | 'martelo' | 'sucesso' | 'falha' | 'costura' | 'troca' | 'fala' | 'portao'
  | 'valeteMira' | 'valeteAvanca' | 'valeteCai' | 'lebreSalto' | 'lebreCai' | 'lebreFim' | 'sopeiraPoca' | 'sopeiraQuebra'
  | 'campeao' | 'campeaoCai'
  | 'fiapoAviso' | 'fiapoChega' | 'fiapoFios' | 'fiapoCorta' | 'fiapoPuxa' | 'fiapoCai' | 'fiapoPrende' | 'fiapoTonta'
  | 'fiapoFuria' | 'fiapoFim' | 'fiapoLeva' | 'degrau' | 'degrauFim' | 'imaDourado' | 'sorte' | 'empurrao'
  | ButtonSkillId;

/** Sounds playing at once, whatever the size of the crowd. */
export const MAX_VOICES = 12;

type Tone = {
  freq: number;
  /** Where the pitch glides to. */
  to?: number;
  type?: OscillatorType;
  at?: number;
  attack?: number;
  decay: number;
  gain: number;
};
type Noise = Omit<Tone, 'type'> & { filter?: BiquadFilterType; q?: number };

/** Draws one sound from the time it starts. */
export type Kit = {
  tone(t: Tone): void;
  noise(n: Noise): void;
  /** A tine of a music box: the note and a short, out of tune overtone. */
  bell(midi: number, at: number, decay: number, gain: number): void;
  /** A felt mallet on wood. */
  wood(midi: number, at: number, gain: number, decay?: number): void;
};

type Sound = {
  /** Seconds it takes, tail included. */
  length: number;
  /** Least seconds between two of these: a crowd of hits becomes one. */
  gap: number;
  /** Of this one, at once. */
  max: number;
  /** Never dropped: it takes the place of a lesser one. */
  important?: boolean;
  play(k: Kit, step: number): void;
};

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** The steps the XP climbs while it keeps coming. */
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];

export const SOUNDS: Record<SoundName, Sound> = {
  golpe: {
    length: 0.12, gap: 0.11, max: 2,
    play: (k) => {
      k.noise({ freq: 900, to: 400, q: 0.8, decay: 0.07, gain: 0.18 });
      k.tone({ freq: 210, to: 130, type: 'triangle', decay: 0.08, gain: 0.15 });
    },
  },
  critico: {
    length: 0.35, gap: 0.14, max: 2,
    play: (k) => {
      k.wood(64, 0, 0.16);
      k.bell(93, 0.02, 0.26, 0.09);
    },
  },
  item: {
    length: 0.22, gap: 0.07, max: 3,
    play: (k, step) => k.bell(81 + PENTATONIC[step % PENTATONIC.length], 0, 0.17, 0.09),
  },
  sucata: {
    length: 0.22, gap: 0.09, max: 2,
    play: (k) => {
      k.wood(91, 0, 0.07, 0.06);
      k.wood(98, 0.06, 0.07, 0.08);
    },
  },
  pocao: {
    length: 0.5, gap: 0.2, max: 1,
    play: (k) => {
      k.tone({ freq: hz(67), to: hz(79), decay: 0.3, attack: 0.04, gain: 0.12 });
      k.bell(84, 0.18, 0.28, 0.07);
    },
  },
  // A rising music box call: it says "rare" before the card is seen.
  cartaCaiu: {
    length: 1.7, gap: 0.6, max: 1, important: true,
    play: (k) => {
      [76, 81, 83, 88, 93, 95].forEach((note, i) => k.bell(note, i * 0.11, 0.9, 0.13));
      k.tone({ freq: hz(100), at: 0.65, attack: 0.2, decay: 0.75, gain: 0.04 });
      k.tone({ freq: hz(100) + 7, at: 0.65, attack: 0.2, decay: 0.75, gain: 0.04 });
    },
  },
  carta: {
    length: 1.7, gap: 0.6, max: 1, important: true,
    play: (k) => {
      [72, 79, 84, 88].forEach((note, i) => k.bell(note, i * 0.035, 1.1, 0.11));
      [95, 100, 96].forEach((note, i) => k.bell(note, 0.4 + i * 0.13, 0.8, 0.09));
      k.wood(48, 0, 0.16, 0.3);
    },
  },
  // Four mallet steps up a major chord, then the bells answer.
  nivel: {
    length: 1.2, gap: 0.3, max: 1, important: true,
    play: (k) => {
      [60, 64, 67, 72].forEach((note, i) => k.wood(note, i * 0.09, 0.2, 0.22));
      k.bell(84, 0.36, 0.75, 0.11);
      k.bell(76, 0.36, 0.75, 0.08);
      k.noise({ filter: 'highpass', freq: 5000, at: 0.34, attack: 0.1, decay: 0.45, gain: 0.025 });
    },
  },
  nivelClasse: {
    length: 0.75, gap: 0.3, max: 1, important: true,
    play: (k) => {
      k.wood(67, 0.05, 0.13, 0.2);
      k.wood(74, 0.17, 0.13, 0.25);
      k.bell(86, 0.17, 0.5, 0.07);
    },
  },
  // Swells until the clothes change, about 0.9 s in, then rings.
  classe: {
    length: 2.2, gap: 1, max: 1, important: true,
    play: (k) => {
      for (const note of [48, 55, 64]) k.tone({ freq: hz(note), attack: 0.85, decay: 0.9, gain: 0.07 });
      k.noise({ freq: 300, to: 3000, q: 1.5, attack: 0.85, decay: 0.2, gain: 0.05 });
      [72, 76, 79, 84].forEach((note, i) => k.bell(note, 0.9 + i * 0.05, 1.1, 0.11));
      k.wood(48, 0.9, 0.2, 0.4);
    },
  },
  conjura: {
    length: 0.4, gap: 0.2, max: 1,
    play: (k) => {
      k.tone({ freq: 330, to: 660, attack: 0.22, decay: 0.14, gain: 0.08 });
      k.noise({ freq: 1200, to: 2600, q: 3, attack: 0.22, decay: 0.12, gain: 0.03 });
    },
  },
  pancada: {
    length: 0.5, gap: 0.3, max: 1,
    play: (k) => {
      k.tone({ freq: 140, to: 48, decay: 0.38, gain: 0.3 });
      k.noise({ filter: 'lowpass', freq: 700, to: 150, decay: 0.3, gain: 0.18 });
      k.wood(48, 0, 0.12, 0.15);
    },
  },
  muralha: {
    length: 0.55, gap: 0.3, max: 1,
    play: (k) => {
      k.noise({ filter: 'lowpass', freq: 250, to: 900, attack: 0.09, decay: 0.28, gain: 0.2 });
      k.wood(55, 0.1, 0.15, 0.2);
      k.wood(62, 0.18, 0.13, 0.3);
    },
  },
  chuvaDeBrasas: {
    length: 1, gap: 0.3, max: 1,
    play: (k) => {
      k.noise({ filter: 'lowpass', freq: 1400, to: 300, attack: 0.08, decay: 0.8, gain: 0.13 });
      for (let i = 0; i < 9; i++) k.noise({ freq: 1800 + ((i * 733) % 1900), q: 4, at: i * 0.085, decay: 0.03, gain: 0.16 });
      k.tone({ freq: 110, to: 70, decay: 0.5, gain: 0.14 });
    },
  },
  circuloDeVelas: {
    length: 0.9, gap: 0.3, max: 1,
    play: (k) => {
      [69, 73, 76].forEach((note, i) => {
        k.noise({ freq: 500 + i * 250, q: 1.2, at: i * 0.11, attack: 0.05, decay: 0.16, gain: 0.08 });
        k.bell(note, i * 0.11, 0.6, 0.1);
      });
    },
  },
  tempestadeDeFlechas: {
    length: 0.9, gap: 0.3, max: 1,
    play: (k) => {
      for (let i = 0; i < 5; i++) {
        k.noise({ freq: 3200 - i * 150, to: 900, q: 5, at: i * 0.11, attack: 0.03, decay: 0.18, gain: 0.2 });
        k.wood(60 + (i % 3) * 3, 0.2 + i * 0.11, 0.07, 0.05);
      }
    },
  },
  ventoAFavor: {
    length: 1, gap: 0.3, max: 1,
    play: (k) => {
      k.noise({ freq: 400, to: 2200, q: 2, attack: 0.35, decay: 0.55, gain: 0.14 });
      k.bell(83, 0.15, 0.6, 0.07);
      k.bell(90, 0.3, 0.65, 0.07);
    },
  },
  dano: {
    length: 0.25, gap: 0.35, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 190, to: 85, type: 'triangle', decay: 0.18, gain: 0.34 });
      k.noise({ filter: 'lowpass', freq: 450, decay: 0.12, gain: 0.26 });
    },
  },

  // ---- the Rei: wood, hinges and hangers

  // One knock from inside an old wardrobe. See warning().
  reiAviso: {
    length: 0.35, gap: 0.2, max: 2, important: true,
    play: (k) => {
      k.wood(43, 0, 0.55, 0.3);
      k.tone({ freq: 140, to: 70, decay: 0.22, gain: 0.45 });
      k.noise({ filter: 'lowpass', freq: 1200, decay: 0.05, gain: 0.4 });
    },
  },
  // The crash of the landing, and everything inside rattling.
  reiQueda: {
    length: 1.2, gap: 1, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 120, to: 34, decay: 0.8, gain: 0.45 });
      k.noise({ filter: 'lowpass', freq: 1100, to: 90, decay: 0.55, gain: 0.34 });
      [31, 38, 34].forEach((note, i) => k.wood(note, i * 0.08, 0.2, 0.45));
      [86, 81, 84, 79].forEach((note, i) => k.bell(note, 0.15 + i * 0.09, 0.5, 0.04));
    },
  },
  // Warning of the charge: a hinge that strains upwards, with knocks that hurry.
  reiMira: {
    length: 1, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 130, to: 390, type: 'sawtooth', attack: 0.7, decay: 0.2, gain: 0.1 });
      k.tone({ freq: 196, to: 590, attack: 0.7, decay: 0.2, gain: 0.09 });
      [0, 0.3, 0.52, 0.69, 0.82].forEach((at, i) => k.wood(64 + i * 3, at, 0.16, 0.07));
    },
  },
  // The charge: heavy feet and the air moved.
  reiInvestida: {
    length: 0.95, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.noise({ freq: 250, to: 1100, q: 0.9, attack: 0.12, decay: 0.7, gain: 0.24 });
      for (let i = 0; i < 6; i++) {
        k.tone({ freq: 95, to: 48, at: i * 0.12, decay: 0.11, gain: 0.3 });
        k.wood(i % 2 ? 41 : 36, i * 0.12, 0.14, 0.09);
      }
    },
  },
  // Little bells going round his head.
  reiTonto: {
    length: 1.5, gap: 1, max: 1,
    play: (k) => {
      [88, 84, 91, 86, 83, 89, 84].forEach((note, i) => k.bell(note, i * 0.16, 0.45, 0.07));
      k.tone({ freq: 230, to: 140, type: 'triangle', attack: 0.3, decay: 0.9, gain: 0.09 });
    },
  },
  // Warning of the hangers: whistles coming down.
  reiCabides: {
    length: 1.3, gap: 0.8, max: 1, important: true,
    play: (k) => {
      [1900, 2250, 1650].forEach((freq, i) => {
        k.tone({ freq, to: freq * 0.35, at: i * 0.13, attack: 0.12, decay: 0.9, gain: 0.11 });
      });
    },
  },
  // One hanger hits the ground: a clack of wood and its spring.
  reiCabide: {
    length: 0.32, gap: 0.14, max: 3,
    play: (k) => {
      k.tone({ freq: 170, to: 70, decay: 0.16, gain: 0.36 });
      k.wood(72, 0, 0.24, 0.09);
      k.tone({ freq: 420, to: 900, at: 0.03, decay: 0.2, gain: 0.07 });
    },
  },
  // The doors creak open and spit out balls of yarn.
  reiInvoca: {
    length: 1.2, gap: 0.8, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 150, to: 230, type: 'sawtooth', attack: 0.25, decay: 0.35, gain: 0.08 });
      k.tone({ freq: 233, to: 160, type: 'sawtooth', at: 0.3, attack: 0.15, decay: 0.25, gain: 0.05 });
      [0.72, 0.84, 0.96].forEach((at, i) => {
        k.tone({ freq: 260 + i * 70, to: 700 + i * 90, at, decay: 0.13, gain: 0.14 });
        k.noise({ filter: 'lowpass', freq: 800, at, decay: 0.07, gain: 0.14 });
      });
    },
  },
  // The roar: two low reeds that beat against each other, and the trunk of clothes bursting.
  reiFuria: {
    length: 1.6, gap: 1, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 87, to: 146, type: 'sawtooth', attack: 0.3, decay: 1.1, gain: 0.16 });
      k.tone({ freq: 93, to: 139, type: 'sawtooth', attack: 0.3, decay: 1.1, gain: 0.14 });
      k.noise({ freq: 280, to: 800, q: 0.9, attack: 0.35, decay: 0.9, gain: 0.2 });
      k.wood(36, 0, 0.22, 0.35);
    },
  },
  // He creaks apart, the doors burst, and the box of bells answers.
  reiDerrota: {
    length: 2.4, gap: 1, max: 1, important: true,
    play: (k) => {
      [55, 50, 53, 46, 49, 43].forEach((note, i) => {
        k.wood(note, i * 0.15, 0.2, 0.2);
        k.noise({ filter: 'lowpass', freq: 1200 - i * 150, at: i * 0.15, decay: 0.08, gain: 0.14 });
      });
      k.tone({ freq: 110, to: 36, at: KING_BURST, decay: 0.6, gain: 0.4 });
      k.noise({ filter: 'lowpass', freq: 2400, to: 200, at: KING_BURST, decay: 0.45, gain: 0.3 });
      [74, 78, 81, 86].forEach((note, i) => k.bell(note, KING_BURST + 0.15 + i * 0.12, 0.85, 0.11));
    },
  },

  // ---- the parcels and what comes out of them: paper, string and thread

  // A heavy little thud, paper that crumples and a string plucked twice, going up.
  embrulhoCaiu: {
    length: 1.1, gap: 0.6, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 150, to: 60, decay: 0.2, gain: 0.3 });
      [0, 0.06, 0.11].forEach((at, i) => k.noise({ freq: 3400 + i * 900, q: 1.5, at, decay: 0.045, gain: 0.2 }));
      [62, 69, 74].forEach((note, i) => {
        k.tone({ freq: hz(note) * 1.04, to: hz(note), type: 'triangle', at: 0.2 + i * 0.16, decay: 0.3, gain: 0.2 });
        k.wood(note + 24, 0.2 + i * 0.16, 0.06, 0.05);
      });
    },
  },
  // The string gives, the paper tears open.
  embrulhoAberto: {
    length: 0.8, gap: 0.4, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 500, to: 170, type: 'triangle', decay: 0.12, gain: 0.16 });
      k.noise({ filter: 'highpass', freq: 1500, to: 4500, at: 0.08, attack: 0.16, decay: 0.14, gain: 0.13 });
      for (let i = 0; i < 6; i++) k.noise({ freq: 2200 + ((i * 977) % 2600), q: 3, at: 0.1 + i * 0.045, decay: 0.025, gain: 0.14 });
      k.bell(79, 0.38, 0.35, 0.08);
      k.bell(86, 0.45, 0.3, 0.07);
    },
  },
  // Cloth that settles on the hero, a snap button and a chord.
  vestir: {
    length: 0.9, gap: 0.3, max: 1, important: true,
    play: (k) => {
      k.noise({ filter: 'lowpass', freq: 500, to: 1600, attack: 0.08, decay: 0.12, gain: 0.14 });
      k.wood(81, 0.18, 0.14, 0.05);
      k.wood(69, 0.22, 0.14, 0.1);
      [65, 69, 72].forEach((note) => k.bell(note + 12, 0.26, 0.55, 0.06));
    },
  },
  // Glass: two high notes, very short.
  lupa: {
    length: 0.3, gap: 0.6, max: 1,
    play: (k) => {
      k.bell(100, 0, 0.14, 0.04);
      k.bell(105, 0.05, 0.18, 0.035);
    },
  },
  // A thread pulled fast through cloth.
  agulha: {
    length: 0.45, gap: 0.8, max: 1,
    play: (k) => {
      k.noise({ freq: 1400, to: 6000, q: 5, attack: 0.12, decay: 0.12, gain: 0.09 });
      k.bell(96, 0.18, 0.2, 0.045);
    },
  },
  // Buttons knocking in a pocket.
  bolsos: {
    length: 0.3, gap: 0.6, max: 1,
    play: (k) => {
      [74, 79, 83].forEach((note, i) => k.wood(note, i * 0.05, 0.08, 0.06));
    },
  },

  // ---- the torn deck: paper, needle, stuffing and china. Each creature warns and falls its own way.

  // The needle drawn: a thin scrape that rises.
  valeteMira: {
    length: 0.7, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.noise({ freq: 2400, to: 6500, q: 8, attack: 0.5, decay: 0.15, gain: 0.3 });
      k.tone({ freq: hz(88), to: hz(95), attack: 0.45, decay: 0.2, gain: 0.05 });
      k.wood(86, 0, 0.1, 0.05);
    },
  },
  valeteAvanca: {
    length: 0.45, gap: 0.4, max: 1,
    play: (k) => {
      k.noise({ freq: 900, to: 3800, q: 1.4, attack: 0.08, decay: 0.3, gain: 0.28 });
      [0, 0.07, 0.14].forEach((at) => k.wood(55, at, 0.1, 0.06));
    },
  },
  // A card torn in two.
  valeteCai: {
    length: 0.3, gap: 0.12, max: 2,
    play: (k) => {
      for (let i = 0; i < 5; i++) k.noise({ filter: 'highpass', freq: 2000 + i * 500, at: i * 0.035, decay: 0.04, gain: 0.16 });
      k.wood(79, 0, 0.06, 0.05);
    },
  },
  // A spring that winds, and wobbles.
  lebreSalto: {
    length: 0.55, gap: 0.3, max: 2, important: true,
    play: (k) => {
      [0, 0.12, 0.23, 0.32].forEach((at, i) => k.tone({ freq: 190 + i * 90, to: 300 + i * 120, type: 'triangle', at, decay: 0.12, gain: 0.15 }));
    },
  },
  lebreCai: {
    length: 0.3, gap: 0.15, max: 2,
    play: (k) => {
      k.tone({ freq: 160, to: 55, decay: 0.18, gain: 0.3 });
      k.noise({ filter: 'lowpass', freq: 900, to: 250, decay: 0.2, gain: 0.18 });
    },
  },
  // The seam gives and the stuffing puffs out.
  lebreFim: {
    length: 0.5, gap: 0.15, max: 2,
    play: (k) => {
      k.tone({ freq: 620, to: 180, type: 'triangle', decay: 0.2, gain: 0.13 });
      k.noise({ filter: 'lowpass', freq: 2200, to: 400, at: 0.05, attack: 0.05, decay: 0.35, gain: 0.14 });
    },
  },
  // Something boils over and the lid rattles.
  sopeiraPoca: {
    length: 0.8, gap: 0.6, max: 1, important: true,
    play: (k) => {
      for (let i = 0; i < 6; i++) k.tone({ freq: 140 + ((i * 97) % 160), to: 320 + ((i * 131) % 200), at: i * 0.09, decay: 0.07, gain: 0.13 });
      k.bell(91, 0.02, 0.2, 0.05);
      k.noise({ filter: 'lowpass', freq: 700, attack: 0.1, decay: 0.5, gain: 0.1 });
    },
  },
  // China breaking, and the forks.
  sopeiraQuebra: {
    length: 0.9, gap: 0.3, max: 1,
    play: (k) => {
      k.noise({ filter: 'highpass', freq: 3000, decay: 0.12, gain: 0.3 });
      [96, 91, 99, 89, 94].forEach((note, i) => k.bell(note, i * 0.06, 0.35, 0.07));
      k.tone({ freq: 150, to: 60, decay: 0.25, gain: 0.25 });
    },
  },
  // A toy trumpet: the crowned one is here.
  campeao: {
    length: 0.8, gap: 1, max: 1, important: true,
    play: (k) => {
      [67, 67, 74].forEach((note, i) => {
        k.tone({ freq: hz(note), type: 'sawtooth', at: i * 0.14, attack: 0.02, decay: i === 2 ? 0.4 : 0.09, gain: 0.07 });
        k.tone({ freq: hz(note + 12), type: 'triangle', at: i * 0.14, decay: i === 2 ? 0.4 : 0.09, gain: 0.07 });
      });
    },
  },
  campeaoCai: {
    length: 1.2, gap: 0.6, max: 1, important: true,
    play: (k) => {
      k.wood(48, 0, 0.22, 0.3);
      [72, 79, 84, 88].forEach((note, i) => k.bell(note, i * 0.07, 0.6, 0.09));
      for (let i = 0; i < 6; i++) k.wood(91 + ((i * 5) % 9), 0.3 + i * 0.07, 0.06, 0.06);
    },
  },

  // ---- Dona Fiapo: old wood that creaks, thread that snaps and a music box out of tune

  // Her warning: the box is wound and gives three notes, one of them flat. See warning().
  fiapoAviso: {
    length: 1.1, gap: 0.6, max: 1, important: true,
    play: (k) => {
      [0, 0.07, 0.14].forEach((at) => k.wood(76, at, 0.09, 0.04));
      [81, 84, 80].forEach((note, i) => k.bell(note, 0.25 + i * 0.17, 0.5, 0.12));
      k.tone({ freq: 118, to: 176, type: 'sawtooth', at: 0.2, attack: 0.25, decay: 0.35, gain: 0.07 });
    },
  },
  // She comes down: the threads whine, the wood clatters.
  fiapoChega: {
    length: 1.5, gap: 1, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 1500, to: 300, type: 'triangle', attack: 0.05, decay: 0.3, gain: 0.1 });
      [57, 52, 60, 48, 55].forEach((note, i) => k.wood(note, 0.3 + i * 0.07, 0.24, 0.18));
      k.tone({ freq: 110, to: 40, at: 0.3, decay: 0.6, gain: 0.35 });
      [80, 75, 72].forEach((note, i) => k.bell(note, 0.65 + i * 0.16, 0.45, 0.09));
    },
  },
  // The lines on the floor: strings tightened, higher and higher.
  fiapoFios: {
    length: 1.1, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 220, to: 880, type: 'sawtooth', attack: 0.85, decay: 0.15, gain: 0.07 });
      k.tone({ freq: 223, to: 902, type: 'triangle', attack: 0.85, decay: 0.15, gain: 0.1 });
      [0, 0.35, 0.6, 0.8].forEach((at, i) => k.wood(69 + i * 4, at, 0.11, 0.06));
    },
  },
  fiapoCorta: {
    length: 0.5, gap: 0.3, max: 1, important: true,
    play: (k) => {
      k.noise({ filter: 'highpass', freq: 3500, decay: 0.06, gain: 0.35 });
      k.tone({ freq: 700, to: 160, type: 'sawtooth', decay: 0.3, gain: 0.12 });
      k.tone({ freq: 930, to: 240, type: 'triangle', at: 0.04, decay: 0.3, gain: 0.12 });
    },
  },
  // She is yanked up: a creak that climbs.
  fiapoPuxa: {
    length: 1.1, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 90, to: 420, type: 'sawtooth', attack: 0.75, decay: 0.3, gain: 0.09 });
      [0, 0.22, 0.4, 0.55, 0.68, 0.8].forEach((at, i) => k.wood(50 + i * 3, at, 0.15, 0.06));
    },
  },
  fiapoCai: {
    length: 0.7, gap: 0.5, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 130, to: 42, decay: 0.45, gain: 0.4 });
      k.noise({ filter: 'lowpass', freq: 900, to: 150, decay: 0.3, gain: 0.25 });
      [62, 55, 66, 59].forEach((note, i) => k.wood(note, i * 0.05, 0.16, 0.12));
    },
  },
  // Threads tied to the creatures: plucks, one after the other.
  fiapoPrende: {
    length: 0.9, gap: 0.5, max: 1, important: true,
    play: (k) => {
      [69, 72, 76, 68, 74, 80].forEach((note, i) => k.tone({ freq: hz(note) * 1.06, to: hz(note), type: 'triangle', at: i * 0.09, decay: 0.3, gain: 0.15 }));
    },
  },
  // The box runs down.
  fiapoTonta: {
    length: 1.6, gap: 1, max: 1,
    play: (k) => {
      let at = 0;
      [84, 81, 80, 76, 75, 72].forEach((note, i) => {
        k.bell(note, at, 0.4, 0.1);
        at += 0.12 + i * 0.035;
      });
    },
  },
  // A thread snaps, and the box screams.
  fiapoFuria: {
    length: 1.6, gap: 1, max: 1, important: true,
    play: (k) => {
      k.noise({ filter: 'highpass', freq: 4000, decay: 0.08, gain: 0.35 });
      k.tone({ freq: 1100, to: 200, type: 'sawtooth', decay: 0.4, gain: 0.1 });
      [93, 92, 87, 86, 81, 80].forEach((note, i) => k.bell(note, 0.3 + i * 0.08, 0.6, 0.11));
      k.tone({ freq: 98, to: 147, type: 'sawtooth', at: 0.2, attack: 0.4, decay: 0.8, gain: 0.11 });
    },
  },
  // Every joint comes apart, and the last notes of the box, slower and slower.
  fiapoFim: {
    length: 2.6, gap: 1, max: 1, important: true,
    play: (k) => {
      [67, 62, 65, 58, 60, 53, 50].forEach((note, i) => k.wood(note, i * 0.1, 0.2, 0.15));
      [84, 80, 76, 72, 69].forEach((note, i) => k.bell(note, 0.8 + i * 0.2 + i * i * 0.025, 0.55, 0.12));
    },
  },
  fiapoLeva: {
    length: 1.6, gap: 1, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 200, to: 1200, type: 'triangle', attack: 0.9, decay: 0.5, gain: 0.09 });
      [72, 76, 80, 84].forEach((note, i) => k.bell(note, i * 0.22, 0.5, 0.08));
    },
  },

  // ---- the rewards

  // A step of the streak. Played a tone higher at each one: see events().
  degrau: {
    length: 0.8, gap: 0.3, max: 1, important: true,
    play: (k) => {
      [72, 76, 79].forEach((note, i) => k.bell(note, i * 0.06, 0.55, 0.12));
      k.wood(60, 0, 0.16, 0.2);
    },
  },
  degrauFim: {
    length: 0.4, gap: 0.5, max: 1,
    play: (k) => {
      k.wood(67, 0, 0.08, 0.1);
      k.wood(62, 0.12, 0.08, 0.2);
    },
  },
  // The golden magnet: a run up the scale as the crystals come spiralling in.
  imaDourado: {
    length: 1.6, gap: 0.8, max: 1, important: true,
    play: (k) => {
      [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24].forEach((step, i) => k.bell(72 + step, i * 0.07, 0.6, 0.08));
      k.noise({ freq: 500, to: 4000, q: 2, attack: 0.6, decay: 0.4, gain: 0.07 });
    },
  },
  // The golden ribbon: it shines before anything is opened.
  sorte: {
    length: 1.4, gap: 0.6, max: 1, important: true,
    play: (k) => {
      [88, 95, 92, 100, 97].forEach((note, i) => k.bell(note, 0.1 + i * 0.09, 0.7, 0.09));
      k.tone({ freq: hz(64), to: hz(76), type: 'triangle', attack: 0.3, decay: 0.3, gain: 0.1 });
    },
  },
  // The ring that pushes at a new level.
  empurrao: {
    length: 0.45, gap: 0.3, max: 1,
    play: (k) => {
      k.noise({ filter: 'lowpass', freq: 200, to: 1800, attack: 0.1, decay: 0.3, gain: 0.14 });
    },
  },

  // ---- the village: the anvil, needle and thread, buttons and hinges

  martelo: {
    length: 0.6, gap: 0.15, max: 2, important: true,
    play: (k) => {
      k.tone({ freq: 160, to: 70, decay: 0.14, gain: 0.3 });
      k.noise({ freq: 2600, q: 2, decay: 0.05, gain: 0.2 });
      // The ring of the anvil.
      k.tone({ freq: hz(86), decay: 0.5, gain: 0.07 });
      k.tone({ freq: hz(86) * 2.41, decay: 0.22, gain: 0.035 });
    },
  },
  sucesso: {
    length: 1.7, gap: 0.6, max: 1, important: true,
    play: (k) => {
      [67, 72, 76, 79, 84].forEach((note, i) => k.bell(note, i * 0.08, 1, 0.12));
      k.wood(48, 0.32, 0.18, 0.35);
      k.noise({ filter: 'highpass', freq: 5000, at: 0.3, attack: 0.15, decay: 0.6, gain: 0.03 });
    },
  },
  // Two notes that sag and a spring that gives: a pity, not a scare.
  falha: {
    length: 1.1, gap: 0.6, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: hz(64), to: hz(63), type: 'triangle', decay: 0.3, gain: 0.16 });
      k.tone({ freq: hz(58), to: hz(52), type: 'triangle', at: 0.3, decay: 0.55, gain: 0.18 });
      k.noise({ filter: 'lowpass', freq: 900, to: 200, attack: 0.02, decay: 0.4, gain: 0.08 });
    },
  },
  costura: {
    length: 0.9, gap: 0.5, max: 1, important: true,
    play: (k) => {
      [0, 0.18, 0.36].forEach((at) => {
        k.noise({ freq: 1500, to: 3800, q: 4, at, attack: 0.05, decay: 0.08, gain: 0.14 });
        k.wood(84, at + 0.11, 0.06, 0.05);
      });
      k.bell(88, 0.55, 0.3, 0.09);
    },
  },
  troca: {
    length: 0.55, gap: 0.2, max: 1,
    play: (k) => {
      [79, 84, 81, 88].forEach((note, i) => k.wood(note, i * 0.07, 0.09, 0.07));
      k.bell(91, 0.3, 0.22, 0.06);
    },
  },
  // Three soft syllables. Each resident has their own tune.
  fala: {
    length: 0.35, gap: 0.2, max: 1,
    play: (k) => {
      [220, 262, 196].forEach((freq, i) => {
        k.tone({ freq, to: freq * 0.9, type: 'triangle', at: i * 0.09, attack: 0.015, decay: 0.06, gain: 0.1 });
      });
    },
  },
  portao: {
    length: 1.45, gap: 0.8, max: 1, important: true,
    play: (k) => {
      k.tone({ freq: 190, to: 320, type: 'sawtooth', attack: 0.25, decay: 0.35, gain: 0.035 });
      k.wood(43, 0.55, 0.24, 0.45);
      [72, 79, 84].forEach((note, i) => k.bell(note, 0.65 + i * 0.09, 0.6, 0.08));
    },
  },
};

// ------------------------------------------------------------------ synthesis

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** A quick rise and a fall to nothing, on a new gain node before out. */
function envelope(ctx: BaseAudioContext, out: AudioNode, start: number, attack: number, decay: number, peak: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  gain.connect(out);
  return gain;
}

function glide(param: AudioParam, from: number, to: number | undefined, start: number, end: number): void {
  param.setValueAtTime(from, start);
  if (to) param.exponentialRampToValueAtTime(to, end);
}

/** tuned multiplies the pitch of the tones. */
export function kit(ctx: BaseAudioContext, out: AudioNode, t0: number, tuned = 1): Kit {
  const tone = ({ freq, to, type = 'sine', at = 0, attack = 0.004, decay, gain }: Tone) => {
    const start = t0 + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    glide(osc.frequency, freq * tuned, to && to * tuned, start, start + attack + decay);
    osc.connect(envelope(ctx, out, start, attack, decay, gain));
    osc.start(start);
    osc.stop(start + attack + decay + 0.02);
  };
  const noise = ({ freq, to, filter = 'bandpass', q = 1, at = 0, attack = 0.004, decay, gain }: Noise) => {
    const start = t0 + at;
    const source = ctx.createBufferSource();
    source.buffer = noiseOf(ctx);
    const band = ctx.createBiquadFilter();
    band.type = filter;
    band.Q.value = q;
    glide(band.frequency, freq, to, start, start + attack + decay);
    source.connect(band);
    band.connect(envelope(ctx, out, start, attack, decay, gain));
    source.start(start);
    source.stop(start + attack + decay + 0.02);
  };
  return {
    tone,
    noise,
    bell(midi, at, decay, gain) {
      tone({ freq: hz(midi), at, decay, gain });
      tone({ freq: hz(midi) * 2.76, at, decay: decay * 0.3, gain: gain * 0.22 });
    },
    wood(midi, at, gain, decay = 0.12) {
      tone({ freq: hz(midi), at, decay, gain, type: 'triangle' });
      tone({ freq: hz(midi) * 4, at, decay: 0.025, gain: gain * 0.2 });
    },
  };
}

/** Volume, then a compressor that holds the peaks of many sounds at once. Returns the way in. */
function mixer(ctx: BaseAudioContext): GainNode {
  const input = ctx.createGain();
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = -14;
  press.knee.value = 6;
  press.ratio.value = 14;
  press.attack.value = 0.002;
  press.release.value = 0.2;
  const ceiling = ctx.createGain();
  ceiling.gain.value = 0.8;
  input.connect(press);
  press.connect(ceiling);
  ceiling.connect(ctx.destination);
  return input;
}

/** 0 to 100 on the slider, finer at the quiet end. */
export const loudness = (volume: number) => (volume / 100) ** 2 * 1.5;

// ------------------------------------------------------------------ limits

/** Decides which sounds get to play. start makes the sound and returns how to cut it. */
export function createVoices() {
  let live: { name: SoundName; end: number; stop(): void }[] = [];
  const last = new Map<SoundName, number>();

  /** Cuts the oldest voice that matches. */
  function steal(match: (name: SoundName) => boolean): boolean {
    const index = live.findIndex((voice) => match(voice.name));
    if (index < 0) return false;
    live.splice(index, 1)[0].stop();
    return true;
  }

  return {
    get count() {
      return live.length;
    },
    play(name: SoundName, now: number, start: () => () => void): boolean {
      const { gap, max, length, important } = SOUNDS[name];
      if (now - (last.get(name) ?? -Infinity) < gap) return false;
      live = live.filter((voice) => voice.end > now);
      if (live.filter((voice) => voice.name === name).length >= max) {
        if (!important) return false;
        steal((other) => other === name);
      }
      if (live.length >= MAX_VOICES) {
        if (!important) return false;
        if (!steal((other) => !SOUNDS[other].important)) steal(() => true);
      }
      last.set(name, now);
      live.push({ name, end: now + length, stop: start() });
      return true;
    },
    clear() {
      for (const voice of live) voice.stop();
      live = [];
    },
  };
}

const CAST_SOUNDS: Partial<Record<string, ButtonSkillId>> = {
  pancada: 'pancada',
  muralha: 'muralha',
  chuvaDeBrasas: 'chuvaDeBrasas',
  circuloDeVelas: 'circuloDeVelas',
  tempestadeDeFlechas: 'tempestadeDeFlechas',
  ventoAFavor: 'ventoAFavor',
};

/** His aims and blows. Walking is silent. */
const KING_SOUNDS: Partial<Record<KingMove, SoundName>> = {
  mira: 'reiMira',
  investe: 'reiInvestida',
  tonto: 'reiTonto',
  cabides: 'reiCabides',
  invoca: 'reiInvoca',
  furia: 'reiFuria',
};

/** How each creature of the torn deck falls; the old ones fall without a sound. */
const FALLS: Partial<Record<EnemyKind, SoundName>> = { valete: 'valeteCai', lebre: 'lebreFim', sopeira: 'sopeiraQuebra', fiapoDesfiada: 'campeaoCai', reiDesmontado: 'campeaoCai' };

/** What one event of the match sounds like, if anything. */
export function soundOf(e: GameEvent): SoundName | undefined {
  switch (e.type) {
    case 'attack':
      return e.targets.length ? 'golpe' : undefined;
    case 'damage':
      return e.crit ? 'critico' : undefined;
    case 'pickup':
      return e.kind === 'xp' ? 'item' : e.kind === 'sucata' ? 'sucata' : e.kind === 'pocao' ? 'pocao' : undefined;
    case 'cardDrop':
      return 'cartaCaiu';
    case 'cardFound':
      return 'carta';
    case 'levelUp':
      return e.track === 'base' ? 'nivel' : 'nivelClasse';
    case 'classChange':
      return 'classe';
    case 'castStart':
      return 'conjura';
    case 'cast':
      return CAST_SOUNDS[e.skill];
    case 'playerHit':
      return 'dano';
    case 'kingArrived':
      return 'reiQueda';
    case 'kingMove':
      return KING_SOUNDS[e.move];
    case 'hangerFell':
      return 'reiCabide';
    case 'kingDefeated':
      return 'reiDerrota';
    case 'kill':
      return FALLS[e.kind];
    case 'lanceAim':
      return e.echo ? 'reiMira' : 'valeteMira';
    case 'lanceDash':
      return e.echo ? 'reiInvestida' : 'valeteAvanca';
    case 'leapAim':
      return e.echo ? 'fiapoPuxa' : 'lebreSalto';
    case 'leapLand':
      return e.echo ? 'fiapoCai' : 'lebreCai';
    case 'puddle':
      return 'sopeiraPoca';
    case 'echoSpawn':
    case 'championSpawn':
      return 'campeao';
    case 'championDown':
      return 'campeaoCai';
    // Her warning goes by the clock: see warning().
    case 'puppetArrive':
      return 'fiapoChega';
    case 'puppetThreads':
      return e.phase === 'aim' ? 'fiapoFios' : 'fiapoCorta';
    case 'puppetLift':
      return 'fiapoPuxa';
    case 'puppetFall':
      return 'fiapoCai';
    case 'puppetBind':
      return e.ids.length ? 'fiapoPrende' : undefined;
    case 'puppetDizzy':
      return 'fiapoTonta';
    case 'puppetRage':
      return 'fiapoFuria';
    case 'puppetDefeated':
      return 'fiapoFim';
    case 'puppetLeaves':
      return 'fiapoLeva';
    case 'streakUp':
      return 'degrau';
    case 'streakEnd':
      return e.tier ? 'degrauFim' : undefined;
    case 'magnetGold':
      return 'imaDourado';
    case 'luckyParcel':
      return 'sorte';
    case 'levelPush':
      return 'empurrao';
    case 'parcelDrop':
      return 'embrulhoCaiu';
    case 'parcelOpened':
      return 'embrulhoAberto';
    case 'itemEquipped':
      return 'vestir';
    case 'lupa':
    case 'agulha':
    case 'bolsos':
      return e.type;
    default:
      return undefined;
  }
}

/** Seconds into the warning of Dona Fiapo at which her box is heard, closer and closer. */
export const PUPPET_TICKS = [0, 2.6, 4.9, 6.8, 8.3, 9.3];
/** Each step of the streak sounds a tone above the one before. */
export const stepTune = (tier: number) => 2 ** ((2 * (tier - 1)) / 12);

/** Each class strikes on its own pitch. */
const BLOW_PITCH: Record<ClassId, number> = { aprendiz: 1, espadachim: 0.8, mago: 1.15, arqueiro: 1.35 };

export function createSound(make: () => AudioContext = () => new AudioContext()) {
  let ctx: AudioContext | undefined;
  let mix: GainNode;
  let enabled = true;
  let volume = 70;
  let hidden = false;
  let pitch = 1;
  /** How far the run of XP has climbed, and when it was last heard. */
  let step = 0;
  let lastItem = -Infinity;
  const voices = createVoices();

  /** Silent while the sound is off; the whole context sleeps while the tab is hidden. */
  function wake(): void {
    if (!enabled || hidden) voices.clear();
    if (!ctx) return;
    void (hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  }

  /** tune multiplies the pitch of the tones: the voice of each resident. */
  function play(name: SoundName, tune = 1): boolean {
    // Scheduling on a sleeping context would let it all out at once later.
    if (!ctx || !enabled || hidden || ctx.state !== 'running') return false;
    const audio = ctx;
    const now = audio.currentTime;
    return voices.play(name, now, () => {
      const out = audio.createGain();
      out.connect(mix);
      if (name === 'item') {
        step = now - lastItem < 0.9 ? step + 1 : 0;
        lastItem = now;
      }
      SOUNDS[name].play(kit(audio, out, now + 0.005, name === 'golpe' ? pitch : tune), step);
      return () => {
        out.gain.setTargetAtTime(0, audio.currentTime, 0.015);
      };
    });
  }

  /** The knocks of a warning, in seconds from its start, played as the clock of the match reaches them. */
  function ticking(total: number, marks: number[], name: SoundName) {
    let played = 0;
    return (left: number | null) => {
      if (left === null) played = 0;
      else if (played < marks.length && total - left >= marks[played]) {
        played++;
        play(name);
      }
    };
  }
  const king = ticking(KING.arriveAt - KING.warnAt, knocks(KING.arriveAt - KING.warnAt), 'reiAviso');
  const puppet = ticking(PUPPET.arriveAt - PUPPET.warnAt, PUPPET_TICKS, 'fiapoAviso');

  return {
    /** Browsers only let sound start from a key or a touch: call this on each. */
    unlock(): void {
      if (!ctx) {
        try {
          ctx = make();
          mix = mixer(ctx);
          mix.gain.value = loudness(volume);
        } catch {
          ctx = undefined; // the game goes on without sound
          return;
        }
      }
      if (ctx.state !== 'running') wake();
    },
    play,
    /** The one context of the page, for the music too. Absent before the first gesture. */
    context: (): AudioContext | undefined => ctx,
    /** The events of one step, or of one choice. */
    events(events: GameEvent[]): void {
      for (const e of events) {
        if (e.type === 'attack') pitch = BLOW_PITCH[e.classId];
        const name = soundOf(e);
        if (name) play(name, e.type === 'streakUp' ? stepTune(e.tier) : 1);
      }
    },
    /**
     * After each step: the seconds until the Rei and Dona Fiapo fall, or null out of each warning. The knocks go by
     * the clock of the match, as the shakes of the screen do, so that a pause keeps them together.
     */
    warning(kingLeft: number | null, puppetLeft: number | null = null): void {
      king(kingLeft);
      puppet(puppetLeft);
    },
    setOptions(on: boolean, level: number): void {
      const changed = on !== enabled;
      enabled = on;
      volume = level;
      if (ctx) mix.gain.value = loudness(volume);
      if (changed) wake();
    },
    setHidden(value: boolean): void {
      hidden = value;
      wake();
    },
  };
}

// ------------------------------------------------------------------ checking

/** length: what the sound says it lasts. */
export type Measure = { name: string; peak: number; seconds: number; length: number };

/**
 * Renders the sounds offline, at the given volume, to see how loud and long they are.
 * "todos" is the worst case: every one of them starting together.
 */
export async function measureSounds(volume = 100): Promise<Measure[]> {
  const names = Object.keys(SOUNDS) as SoundName[];
  const measure = async (name: string, play: SoundName[]): Promise<Measure> => {
    const rate = 44100;
    const ctx = new OfflineAudioContext(1, rate * 3, rate);
    const mix = mixer(ctx);
    mix.gain.value = loudness(volume);
    for (const sound of play) SOUNDS[sound].play(kit(ctx, mix, 0), 0);
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0;
    let end = 0;
    data.forEach((value, i) => {
      peak = Math.max(peak, Math.abs(value));
      if (Math.abs(value) > 0.002) end = i;
    });
    return { name, peak, seconds: end / rate, length: Math.max(...play.map((sound) => SOUNDS[sound].length)) };
  };
  const measures = [];
  for (const name of names) measures.push(await measure(name, [name]));
  measures.push(await measure('todos', names));
  return measures;
}
