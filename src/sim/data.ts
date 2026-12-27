// Every balance number of the game lives in this file.
import type {
  BossKind, ButtonSkillId, CardEffect, CardId, CardSource, ClassId, EchoKind, EnemyKind, HordeKind, ItemEffect, ItemId, ItemPlace, SkillId, Stat,
} from './types';

export const HERO = {
  /** Units per second. */
  speed: 5,
  speedPerAgilidade: 0.02,
  hp: 100,
  hpPerVigor: 10,
  startingStat: 1,
};

export const ARENA_RADIUS = 60;

/** Seconds a match lasts. */
export const MATCH_DURATION = 900;

/** Body radius of the hero, used for contact with creatures. */
export const HERO_RADIUS = 0.5;

export const ENEMIES = {
  // speed is the dash speed for creatures that rest; rest and dash are seconds.
  bulim: { hp: 10, speed: 1.6, damage: 4.5, xp: 3, radius: 0.5, unlockAt: 0, rest: 0, dash: 0 },
  novelo: { hp: 10, speed: 3.6, damage: 4.5, xp: 3, radius: 0.4, unlockAt: 60, rest: 0, dash: 0 },
  relojim: { hp: 45, speed: 7, damage: 11, xp: 8, radius: 0.7, unlockAt: 180, rest: 1, dash: 0.6 },
  // These three do not come with the horde: each has a pace of its own, in VALETE, LEBRE and SOPEIRA.
  valete: { hp: 30, speed: 2.4, damage: 7, xp: 5, radius: 0.5, unlockAt: 90, rest: 0, dash: 0 },
  lebre: { hp: 40, speed: 2.8, damage: 7, xp: 8, radius: 0.55, unlockAt: 150, rest: 0, dash: 0 },
  sopeira: { hp: 200, speed: 1.1, damage: 12, xp: 30, radius: 0.95, unlockAt: 240, rest: 0, dash: 0 },
  // Its hp does not grow with time, and it never comes with the horde. The rest of it is in KING.
  rei: { hp: 125000, speed: 2.2, damage: 12, xp: 400, radius: 1.7, unlockAt: Infinity, rest: 0, dash: 0 },
  // The same for Dona Fiapo; the rest of her is in PUPPET, her blows too.
  marionete: { hp: 83000, speed: 2.6, damage: 0, xp: 200, radius: 1.3, unlockAt: Infinity, rest: 0, dash: 0 },
  // The two of them once beaten: they come by ECHO, and their life grows with time like that of the horde.
  fiapoDesfiada: { hp: 800, speed: 2.5, damage: 6, xp: 60, radius: 0.8, unlockAt: Infinity, rest: 0, dash: 0 },
  reiDesmontado: { hp: 750, speed: 2.3, damage: 6, xp: 90, radius: 1, unlockAt: Infinity, rest: 0, dash: 0 },
};

/** Valete Rasgado: a row of them marches together, stops, aims (the lane is on the floor) and dashes. */
export const VALETE = {
  /** Seconds between two rows, and how that gap shrinks every minute, down to least. */
  every: 18, faster: 2, least: 8,
  row: 5,
  spacing: 1.15,
  /** The row stops this far from the hero. */
  at: 6,
  aim: 0.7,
  length: 10,
  width: 1,
  dashSpeed: 15,
  damage: 16,
  rest: 1,
  most: 30,
};

/** Lebre Remendada: it leaps onto a circle shown on the floor. */
export const LEBRE = {
  every: 9, faster: 1, least: 3,
  /** It leaps from this close. */
  range: 9,
  /** Seconds from the circle to the landing; in the last `flight` of them it is in the air. */
  warn: 0.8, flight: 0.35,
  radius: 1.8,
  damage: 16,
  /** It can aim this far ahead of a hero that walks, in seconds of walking. */
  lead: 0.5,
  rest: 0.6,
  /** Seconds of walking between two leaps. */
  pause: 1.6,
  most: 14,
};

/** Sopeira de Garfos: slow and hard to kill. It leaves boiling puddles. */
export const SOPEIRA = {
  every: 24, faster: 3, least: 10,
  most: 6,
  /** Seconds between two puddles. */
  puddle: 4.5,
};

export const PUDDLE = { radius: 2.2, time: 4.6, arm: 0.6, damage: 11, every: 0.5, most: 24 };

/** A beaten boss that comes back, one of each at a time. Its blows grow with time like those of the horde. */
export const ECHO = {
  /** Its size next to the boss it was. */
  size: 0.6,
  /** Seconds from the defeat of the boss to its first return, and from each fall to the next. */
  first: 20, again: 22,
  /** What it leaves, in piles, always with a potion, and the chance of the card of the boss. */
  sucata: 10, piles: 5, cardChance: 0.02,
};

/** Dona Fiapo's fall onto a shadow, that she keeps. Same meanings as in LEBRE. */
const HER_LEAP = { range: 10, warn: 1.2, flight: 0.42, radius: 2.3, damage: 14, lead: 0.5, rest: 1.6, pause: 2.6 };
/** The Rei's charge, that he keeps. Same meanings as in VALETE; pause: seconds of walking between two charges. */
export const HIS_LANE = { at: 8, aim: 1, length: 12, width: 2.2, dashSpeed: 16, damage: 14, rest: 1.8, pause: 2.6 };

/** A crowned creature, every so often. */
export const CHAMPION = {
  first: 60,
  gap: { from: 60, to: 80 },
  hp: 8,
  size: 1.45,
  damage: 1.4,
  /** Its rain: XP (times the XP of its kind) and sucata, in piles. */
  xp: 8, sucata: 20, piles: 8,
  /** One parcel every this many champions. */
  parcelEvery: 2,
};

/** Defeats less than `window` seconds apart. Each step adds `xp` of XP while the streak lasts. */
export const STREAK = { window: 2.5, steps: [25, 50, 100, 200, 400], xp: 0.1 };

/** The golden magnet, that falls on the floor now and then. */
export const MAGNET = { gap: { from: 60, to: 120 }, near: 6, far: 12, pickupRadius: 1, speed: 30 };

/** The golden ribbon: share of parcels with 2 or 3 picks. */
export const LUCK = { two: 0.1, three: 0.02 };

/** The push of a level up. */
export const LEVEL_PUSH = { radius: 5, distance: 3, time: 0.4 };

/** Dona Fiapo. Times in seconds, distances in units. */
export const PUPPET = {
  /**
   * Her blows take a share of the maximum life, the same for every class; only the Muralha and the guard of cards and
   * items soften them. After one lands, no other of hers does for `grace` seconds.
   */
  touch: 0.08,
  grace: 0.8,
  /** Share of the damage of a class that reaches her: arrows go half through porcelain and straw. */
  resist: { aprendiz: 1, espadachim: 1, mago: 0.88, arqueiro: 0.55 },
  warnAt: 290,
  arriveAt: 300,
  /** Not beaten by then, the threads take her back. */
  leaveAt: 450,
  fall: { distance: 8, radius: 3, share: 0.15 },
  spawnShare: 0.5,
  far: { distance: 11, speed: 2 },
  pause: { calm: 0.4, rage: 0.2 },
  /** Crossing pairs, laid so that few ways out are left: `patterns` are tried, and a person starts to run after `notice`. */
  threads: { aim: 1, cut: 0.35, pairs: 4, pairsRage: 5, length: 22, width: 1.3, spread: 3, share: 0.28, patterns: 16, notice: 0.35 },
  /** chase: the second fall of the rage follows the hero, and its shadow stops `lock` seconds before it lands. */
  yank: { time: 1.1, radius: 3.4, share: 0.38, chase: { time: 1.5, lock: 0.8, radius: 2.9 } },
  dizzy: { time: 2, damageTaken: 1.5 },
  /** The bound aim and charge like a row of valetes (same lane), then run faster until they are let go. */
  bind: { count: 6, range: 14, time: 5, speed: 1.6, casting: 1.6, aim: 0.8, share: 0.18 },
  rage: { at: 0.5, time: 1.4 },
  reward: { sucata: 30, piles: 8, cardChance: 0.2, after: 1.3, cardAt: 3, cardWait: 0.6 },
};

/** Rei Guarda-Roupa. Times in seconds, distances in units. */
export const KING = {
  warnAt: 470,
  arriveAt: 480,
  /** How far from the hero it falls, and who is that close to the fall gets hurt. */
  fall: { distance: 9, radius: 3, damage: 20 },
  /** The horde comes at this fraction of its pace while the Rei lives. */
  spawnShare: 0.5,
  /** Farther than this from the hero it walks this many times faster. */
  far: { distance: 12, speed: 2.2 },
  /** Walking between two moves, before and after the rage. */
  pause: { calm: 2.6, rage: 1.5 },
  charge: { aim: 1, length: 15, width: 3.4, speed: 18, damage: 30, times: 1, timesRage: 2 },
  dizzy: { time: 2, damageTaken: 1.5 },
  hangers: { count: 6, countRage: 10, radius: 1.7, fall: 1.1, every: 0.18, spread: 5, damage: 18 },
  summon: { kind: 'novelo' as HordeKind, count: 6, countRage: 9, time: 1.2 },
  /** Fraction of its life that brings the rage, and how long the roar lasts. */
  rage: { at: 0.5, time: 1.4 },
  /** after: seconds from the defeat to the fall of the reward. cardAt: how far from his middle the card falls, clear of the heap. cardWait: from there until the card can be taken. */
  reward: { sucata: 40, piles: 10, cardChance: 0.2, after: 1.3, cardAt: 3.2, cardWait: 0.6 },
};

/**
 * The horde gets harder with the clock of the match until `from`, and from then on at this share of that pace: in
 * its life, its blows, its number and how often the ones with a pace of their own come.
 */
export const LATE = { from: 480, pace: 0.42 };
/** The time that says how hard the horde is, at time t of the match. */
export const hardness = (t: number) => (t <= LATE.from ? t : LATE.from + (t - LATE.from) * LATE.pace);

/** The blows of the horde grow by this share every minute from `from` on: the start stays gentle. */
export const HORDE_DAMAGE_GROWTH = { from: 240, perMinute: 0.31 };

/** Creature HP is multiplied by this every minute. */
export const ENEMY_HP_GROWTH_PER_MINUTE = 1.41;

export const SPAWN = {
  /** Creatures per second at the start, and how much that grows every minute. */
  baseRate: 0.4,
  ratePerMinute: 1.2,
  minDistance: 16,
  maxDistance: 20,
  maxAlive: 300,
};

/** Minimum seconds between two contact hits of the same creature. */
export const CONTACT_COOLDOWN = 0.5;

export const DAMAGE = {
  base: 12,
  perBaseLevel: 1.2,
  perStat: 0.1,
  /** The roll is uniform in [minSpread, minSpread + spread). */
  minSpread: 0.9,
  spread: 0.2,
  critChance: 0.05,
  critPerSorte: 0.01,
  critMultiplier: 2,
};

export const BASIC_ATTACK = {
  interval: 0.8,
  minInterval: 0.3,
  reductionPerAgilidade: 0.02,
};

type ClassData = {
  /** Scales the damage of the basic attack and of every skill. */
  stat: Stat;
  /** arc is the opening of the blow, in radians; 0 reaches only the aimed creature. */
  attack: { range: number; mult: number; arc: number };
  /** Fraction of the contact damage the hero takes. */
  damageTaken: number;
  /** Learned by class levels. */
  autos: SkillId[];
  /** Q, given with the class, and E, given at LEVELING.secondButtonAtClassLevel. */
  buttons: ButtonSkillId[];
};

export const CLASSES: Record<ClassId, ClassData> = {
  aprendiz: { stat: 'forca', attack: { range: 7, mult: 1, arc: 0 }, damageTaken: 1, autos: ['lampejo'], buttons: [] },
  espadachim: {
    stat: 'forca',
    attack: { range: 3, mult: 1.4, arc: 2.4 },
    damageTaken: 0.45,
    autos: ['redemoinho', 'corteDeVento'],
    buttons: ['pancada', 'muralha'],
  },
  mago: {
    stat: 'mente',
    attack: { range: 7, mult: 1, arc: 0 },
    damageTaken: 1,
    autos: ['fagulhas', 'vagalumes'],
    buttons: ['chuvaDeBrasas', 'circuloDeVelas'],
  },
  arqueiro: {
    stat: 'agilidade',
    attack: { range: 10, mult: 1.5, arc: 0 },
    damageTaken: 0.75,
    autos: ['flechaPerfurante', 'lequeDeFlechas'],
    buttons: ['tempestadeDeFlechas', 'ventoAFavor'],
  },
};

export const LEVELING = {
  /** XP to leave level 1, and how much the requirement grows per level. */
  baseXp: 25,
  baseGrowth: 1.35,
  classXp: 12,
  classGrowth: 1.34,
  /** Fraction of maximum HP healed by each base level. */
  baseHeal: 0.2,
  /** Class level that offers the three classes. */
  changeAtClassLevel: 10,
  /** Class level that gives the second button skill. */
  secondButtonAtClassLevel: 15,
  /** Options offered by a class level. */
  classChoices: 3,
  maxSkillLevel: 5,
};

/** Cooldowns and intervals are in seconds, distances in units. */
export const SKILLS = {
  // ---- Aprendiz
  lampejo: { cooldown: 4, radius: 3, mult: 0.8, multPerLevel: 0.3 },
  // ---- Espadachim
  redemoinho: { cooldown: 3, radius: 3.2, mult: 0.9, multPerLevel: 0.25, push: 0.5 },
  corteDeVento: { cooldown: 2.5, range: 9, speed: 14, radius: 1.1, mult: 1, multPerLevel: 0.3 },
  // range is not beyond radius, so a cast always hits someone.
  pancada: { cooldown: 11, range: 5, radius: 5, mult: 4, multPerLevel: 1, push: 2.5 },
  muralha: {
    cooldown: 18, duration: 6,
    /** Fraction of the damage that still gets through, on top of the class's own. */
    damageTaken: 0.3,
    /** Hurts what is this close, every interval. */
    radius: 1.8, interval: 0.5, mult: 0.8, multPerLevel: 0.25,
  },
  // ---- Arqueiro
  flechaPerfurante: { cooldown: 1.8, range: 14, speed: 24, radius: 0.5, mult: 2.6, multPerLevel: 0.4 },
  lequeDeFlechas: {
    cooldown: 2.6, range: 9, speed: 20, radius: 0.4, mult: 0.95, multPerLevel: 0.1,
    count: 5, countPerLevel: 1,
    /** Opening of the fan, in radians. */
    arc: 1,
  },
  tempestadeDeFlechas: {
    cooldown: 10, range: 14, radius: 5.5, duration: 4.5, interval: 0.45, mult: 1.15, multPerLevel: 0.2, push: 0,
  },
  ventoAFavor: {
    cooldown: 20, duration: 6,
    /** Walking and attack speed are multiplied by these. */
    speed: 1.4, attackSpeed: 1.8, attackSpeedPerLevel: 0.15,
  },
  // ---- Mago
  fagulhas: {
    cooldown: 2.5,
    range: 7,
    hits: 3,
    hitsPerLevel: 1,
    /** Between the hits of one burst. */
    interval: 0.1,
    mult: 0.74,
  },
  vagalumes: {
    count: 2,
    countPerLevel: 1,
    orbitRadius: 2.5,
    /** Radians per second. */
    turnSpeed: 3,
    /**
     * A firefly touches a creature this far beyond its body. Enough to also reach
     * the ones pressed against the hero, well inside the orbit.
     */
    contactRadius: 1.4,
    interval: 0.5,
    mult: 0.58,
  },
  chuvaDeBrasas: {
    cooldown: 12,
    /** How far from the hero it can aim. */
    range: 12,
    radius: 4,
    duration: 3,
    interval: 0.3,
    mult: 0.95,
    multPerLevel: 0.3,
    push: 0,
  },
  circuloDeVelas: {
    cooldown: 16,
    /** It is only cast with a creature this close to the hero. */
    range: 7,
    radius: 3.5,
    duration: 5,
    interval: 0.5,
    mult: 0.8,
    multPerLevel: 0.2,
    /** Small enough that creatures walk back before the next hit. */
    push: 0.4,
  },
};

export const DROPS = {
  sucataChance: 0.15,
  /** Sucata is worth a whole number between these, all equally likely. */
  sucataMin: 1,
  sucataMax: 3,
  pocaoChance: 0.015,
  /** Fraction of maximum HP a potion heals. */
  pocaoHeal: 0.25,
  /** Distance from a creature to each of the items it drops. */
  scatter: 0.4,
  /** An item this close to the hero is caught and flies to them at magnetSpeed. */
  magnetRadius: 3,
  magnetSpeed: 12,
  pickupRadius: 0.6,
  /** A card is never pulled: the hero has to come this close. */
  cardPickupRadius: 1,
  /** Beyond this, the oldest item on the ground is collected at once. Cards do not go. */
  maxOnGround: 250,
};

/** Radius that counts a creature's neighbours when aiming at a group. */
export const DENSITY_RADIUS = 3;

export const CARD_SLOTS = 2;
/** With every place sewn in the village. */
export const MAX_CARD_SLOTS = 4;
/** What the third and the fourth place cost. */
export const SLOT_PRICES = [{ sucata: 600, retalhos: 5 }, { sucata: 1800, retalhos: 20 }];

/** The forge of the village. The lists go by the level the weapon has before the blow. */
export const FORGE = {
  maxLevel: 10,
  /** Damage added by each level: 0.05 is 5%. */
  damagePerLevel: 0.05,
  /** A failure takes one level, never below this one. */
  safeLevel: 4,
  chance: [1, 1, 1, 1, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4],
  // Set by what the auto-player earns, about 750 to 850 sucata and 4 retalhos a match: see the README.
  sucata: [200, 400, 600, 800, 800, 800, 850, 850, 900, 900],
  retalhos: [0, 0, 0, 0, 1, 1, 2, 2, 3, 4],
};

/** Retalhos given for a spare card. */
export const SCRAP = { common: 1, golden: 5, rei: 10, marionete: 10 };

export const CARDS: Record<CardId, { from: CardSource; golden: boolean; effect: CardEffect }> = {
  bulim: { from: 'bulim', golden: false, effect: { maxHp: 30 } },
  bulimDourado: { from: 'bulim', golden: true, effect: { lifeOnKill: 0.125 } },
  novelo: { from: 'novelo', golden: false, effect: { moveSpeed: 0.08 } },
  noveloDourado: { from: 'novelo', golden: true, effect: { attackSpeed: 0.2 } },
  relojim: { from: 'relojim', golden: false, effect: { damage: 0.1 } },
  relojimDourado: { from: 'relojim', golden: true, effect: { critMultiplier: 1 } },
  valete: { from: 'valete', golden: false, effect: { critChance: 0.06 } },
  valeteDourado: { from: 'valete', golden: true, effect: { contactGuard: 0.25 } },
  lebre: { from: 'lebre', golden: false, effect: { regen: 0.6 } },
  lebreDourada: { from: 'lebre', golden: true, effect: { haste: 0.14 } },
  sopeira: { from: 'sopeira', golden: false, effect: { xpGain: 0.1 } },
  sopeiraDourada: { from: 'sopeira', golden: true, effect: { damage: 0.12, moveSpeed: 0.05 } },
  // Only Dona Fiapo drops it, by PUPPET.reward.cardChance.
  marionete: { from: 'marionete', golden: true, effect: { attackSpeed: 0.12, moveSpeed: 0.06 } },
  // Only the Rei drops it, by KING.reward.cardChance.
  rei: { from: 'rei', golden: true, effect: { guard: 0.12 } },
};

/** The 15 items, three for each place, and what each level does: the list goes from level 1 to 3. */
export const ITEMS: Record<ItemId, { place: ItemPlace; levels: [ItemEffect, ItemEffect, ItemEffect] }> = {
  chapeuDeDedal: { place: 'cabeca', levels: [{ guard: 0.05 }, { guard: 0.08 }, { guard: 0.11 }] },
  toucaDeDormir: { place: 'cabeca', levels: [{ regen: 0.3 }, { regen: 0.55 }, { regen: 0.8 }] },
  oculosDeLupa: {
    place: 'cabeca',
    levels: [
      { critChance: 0.02, lupa: { radius: 1.4, share: 0.2, most: 2 } },
      { critChance: 0.03, lupa: { radius: 1.6, share: 0.25, most: 2 } },
      { critChance: 0.04, lupa: { radius: 1.8, share: 0.3, most: 3 } },
    ],
  },
  coleteAcolchoado: { place: 'corpo', levels: [{ maxHp: 15 }, { maxHp: 27 }, { maxHp: 40 }] },
  capaDeCortina: { place: 'corpo', levels: [{ moveSpeed: 0.06 }, { moveSpeed: 0.09 }, { moveSpeed: 0.12 }] },
  aventalDeBolsos: { place: 'corpo', levels: [{ recharge: 0.3 }, { recharge: 0.45 }, { recharge: 0.6 }] },
  luvasDeForno: { place: 'maos', levels: [{ damage: 0.05 }, { damage: 0.08 }, { damage: 0.11 }] },
  dedeiras: { place: 'maos', levels: [{ attackSpeed: 0.07 }, { attackSpeed: 0.12 }, { attackSpeed: 0.17 }] },
  luvaDeIma: { place: 'maos', levels: [{ magnet: 3 }, { magnet: 5 }, { magnet: 7 }] },
  botasDeFeltro: { place: 'pes', levels: [{ moveSpeed: 0.05 }, { moveSpeed: 0.08 }, { moveSpeed: 0.11 }] },
  meiasGrossas: { place: 'pes', levels: [{ contactGuard: 0.08 }, { contactGuard: 0.13 }, { contactGuard: 0.18 }] },
  patinsDeCarretel: {
    place: 'pes',
    levels: [
      { trail: { radius: 0.5, time: 1, mult: 0.1 } },
      { trail: { radius: 0.55, time: 1.2, mult: 0.13 } },
      { trail: { radius: 0.6, time: 1.4, mult: 0.16 } },
    ],
  },
  botaoDaSorte: { place: 'amuleto', levels: [{ critChance: 0.05 }, { critChance: 0.08 }, { critChance: 0.11 }] },
  relogioDeBolso: { place: 'amuleto', levels: [{ haste: 0.05 }, { haste: 0.09 }, { haste: 0.13 }] },
  agulhaDourada: {
    place: 'amuleto',
    levels: [
      { needle: { kills: 10, radius: 1.6, mult: 0.18 } },
      { needle: { kills: 10, radius: 1.8, mult: 0.23 } },
      { needle: { kills: 10, radius: 2, mult: 0.28 } },
    ],
  },
};

/** The parcels that creatures drop, and the choice inside them. Times in seconds. */
export const PARCELS = {
  /** Chance by kill, once one may fall. It grows with the wait. */
  chance: { bulim: 0.004, novelo: 0.004, relojim: 0.012, valete: 0.006, lebre: 0.012, sopeira: 0.05 } satisfies Record<HordeKind, number>,
  /** The first may fall from `from` on; from `by` on, the next kill drops it. */
  first: { from: 60, by: 130 },
  /** The same for the others, counted from the last one that fell. */
  gap: { from: 105, by: 150 },
  /** The chance is multiplied by 1 + this for each second of wait. */
  rise: 0.1,
  /** Most parcels the horde drops in a match. The Rei gives one more. */
  max: 5,
  /** Extra levels of the items in the parcel of the Rei. */
  reiBonus: 1,
  choices: 3,
  maxLevel: 3,
  /** Before this it cannot be taken, so it is seen falling. */
  wait: 0.5,
  /** The hero has to come this close. */
  pickupRadius: 1,
  /** Skates: a spot every this many units walked, at most this many, and how often one creature can be hurt. */
  trail: { every: 0.6, max: 30, interval: 0.8 },
  /** The golden needle aims at the group this close. */
  needleRange: 8,
};

/** Chance of a card, by kill. */
export const CARD_CHANCE = { common: 0.0006, golden: 0.00015 };

export const CALM = {
  /** Calm Bulins around the hero when a match starts, between these distances. */
  atStart: 14,
  minDistance: 9,
  maxDistance: 26,
  /** Share of the new Bulins that arrives calm. */
  share: 0.35,
  /** Units per second while strolling. */
  speed: 0.7,
  /** A hit also angers the ones of the same kind this close. */
  angerRadius: 4,
};

export const CASTING = {
  /** Seconds of preparation. 0 goes off at once. */
  time: {
    pancada: 0.35, muralha: 0,
    chuvaDeBrasas: 0.7, circuloDeVelas: 0.45,
    tempestadeDeFlechas: 0.6, ventoAFavor: 0,
  } satisfies Record<ButtonSkillId, number>,
  /** The hero walks at this fraction of the speed meanwhile. */
  moveSpeed: 0.6,
};

export const isBoss = (kind: EnemyKind): kind is BossKind => kind === 'rei' || kind === 'marionete';

export const isEcho = (kind: EnemyKind): kind is EchoKind => kind === 'fiapoDesfiada' || kind === 'reiDesmontado';
/** How a creature that leaps does it, and how one that dashes does. */
export const leapOf = (kind: EnemyKind) => (kind === 'fiapoDesfiada' ? HER_LEAP : LEBRE);
export const laneOf = (kind: EnemyKind) => (kind === 'reiDesmontado' ? HIS_LANE : VALETE);

/** The body of a creature: a champion is bigger. */
export const radiusOf = ({ kind, champion }: { kind: EnemyKind; champion?: boolean }): number =>
  ENEMIES[kind].radius * (champion ? CHAMPION.size : 1);
