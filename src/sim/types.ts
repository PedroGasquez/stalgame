export type Vec = { x: number; z: number };

export type Intent = { move: Vec; cast: [boolean, boolean] };

export type Stat = 'forca' | 'agilidade' | 'vigor' | 'mente' | 'sorte';

export type SkillId = 'fagulhas' | 'vagalumes' | 'chuvaDeBrasas' | 'circuloDeVelas';

/** Skills cast by button, which leave a zone on the ground. */
export type ZoneSkillId = Extract<SkillId, 'chuvaDeBrasas' | 'circuloDeVelas'>;

export type Zone = {
  skill: ZoneSkillId;
  pos: Vec;
  radius: number;
  /** Seconds until it disappears. */
  left: number;
  /** Seconds until it hurts again. */
  tick: number;
};

/** A Fagulhas burst in progress. */
export type Burst = {
  targetId: number;
  hitsLeft: number;
  /** Seconds until the next hit. */
  timer: number;
  /** Damage dealt by the burst so far. */
  total: number;
};

export type Choice = { id: string; kind: 'skill' | 'upgrade' | 'stat' | 'class'; label: string };

export type Player = {
  pos: Vec;
  hp: number;
  maxHp: number;
  classId: 'aprendiz' | 'acendedora';
  baseLevel: number;
  baseXp: number;
  classLevel: number;
  classXp: number;
  stats: Record<Stat, number>;
  /** Skill level, 1 to 5. */
  skills: Partial<Record<SkillId, number>>;
  cooldowns: Partial<Record<SkillId, number>>;
  attackTimer: number;
  sucata: number;
};

export type EnemyKind = 'bulim' | 'novelo' | 'relojim';

export type Enemy = {
  id: number;
  kind: EnemyKind;
  pos: Vec;
  hp: number;
  maxHp: number;
  /** Seconds lived, drives the rest/dash cycle. */
  timer: number;
  /** Seconds until this creature can hurt the hero again. */
  contactTimer: number;
};

export type Drop = {
  id: number;
  kind: 'xp' | 'sucata' | 'pocao';
  pos: Vec;
  /** XP, sucata, or the fraction of maximum HP a potion heals. */
  value: number;
  /** Caught by the magnet: it flies to the hero until collected. */
  pulled: boolean;
};

export type GameEvent =
  | { type: 'damage'; enemyId: number; pos: Vec; amount: number; crit: boolean; total?: number }
  | { type: 'kill'; kind: EnemyKind; pos: Vec }
  | { type: 'levelUp'; track: 'base' | 'class' }
  | { type: 'pickup'; kind: Drop['kind']; value: number }
  | { type: 'playerHit'; amount: number }
  | { type: 'cast'; skill: SkillId; pos: Vec };

/** Seeded random source returning values in [0,1). */
export type Rng = () => number;

export type World = {
  time: number;
  status: 'playing' | 'choosing' | 'won' | 'lost';
  rng: Rng;
  player: Player;
  enemies: Enemy[];
  drops: Drop[];
  pending: Choice[][];
  /** What each entry of pending came from, in the same order. */
  pendingKinds: ('attribute' | 'class' | 'classLevel')[];
  events: GameEvent[];
  zones: Zone[];
  fagulhas: Burst | null;
  /** Orbit angle, and seconds until each creature (by id) can be touched again. */
  vagalumes: { angle: number; hitTimers: Record<number, number> };
  nextId: number;
  /** Fraction of a creature still owed by the spawn rate. */
  spawnBudget: number;
  stats: { kills: number; maxHit: number };
};
