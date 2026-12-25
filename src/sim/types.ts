export type Vec = { x: number; z: number };

export type Intent = { move: Vec; cast: [boolean, boolean] };

export type Stat = 'forca' | 'agilidade' | 'vigor' | 'mente' | 'sorte';

export type ClassId = 'aprendiz' | 'espadachim' | 'mago' | 'arqueiro';

/** The classes with a weapon of their own. */
export type Fighter = Exclude<ClassId, 'aprendiz'>;

export type SkillId =
  | 'lampejo'
  | 'redemoinho' | 'corteDeVento' | 'pancada' | 'muralha'
  | 'fagulhas' | 'vagalumes' | 'chuvaDeBrasas' | 'circuloDeVelas'
  | 'flechaPerfurante' | 'lequeDeFlechas' | 'tempestadeDeFlechas' | 'ventoAFavor';

/** Skills cast by button. */
export type ButtonSkillId = Extract<
  SkillId,
  'pancada' | 'muralha' | 'chuvaDeBrasas' | 'circuloDeVelas' | 'tempestadeDeFlechas' | 'ventoAFavor'
>;

/** Button skills that leave a zone on the ground. */
export type ZoneSkillId = Extract<ButtonSkillId, 'chuvaDeBrasas' | 'circuloDeVelas' | 'tempestadeDeFlechas'>;

/** Button skills that change the hero for some seconds. */
export type BuffSkillId = Extract<ButtonSkillId, 'muralha' | 'ventoAFavor'>;

/** Skills that throw something that flies and goes through creatures. */
export type ProjectileSkillId = Extract<SkillId, 'corteDeVento' | 'flechaPerfurante' | 'lequeDeFlechas'>;

export type Projectile = {
  id: number;
  skill: ProjectileSkillId;
  pos: Vec;
  /** Unit vector. */
  dir: Vec;
  /** Units it can still fly. */
  left: number;
  /** Creatures it already went through, each hit once. */
  hit: number[];
};

export type Zone = {
  skill: ZoneSkillId;
  pos: Vec;
  radius: number;
  /** Seconds until it disappears. */
  left: number;
  /** Seconds until it hurts again. */
  tick: number;
  castId: number;
  /** Damage dealt so far. */
  total: number;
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

export type CardId =
  | 'bulim' | 'bulimDourado' | 'novelo' | 'noveloDourado' | 'relojim' | 'relojimDourado'
  | 'valete' | 'valeteDourado' | 'lebre' | 'lebreDourada' | 'sopeira' | 'sopeiraDourada'
  | 'rei' | 'marionete';

/** What a card adds. Everything is a sum, and 0 or absent changes nothing. */
export type CardEffect = {
  maxHp?: number;
  /** HP recovered by each kill. */
  lifeOnKill?: number;
  /** Fractions: 0.08 is 8% more. */
  moveSpeed?: number;
  attackSpeed?: number;
  damage?: number;
  /** Fraction of the damage taken that is spared. */
  guard?: number;
  /** Added to DAMAGE.critMultiplier. */
  critMultiplier?: number;
  /** Added to the chance of a critical hit: 0.05 is 5 points. */
  critChance?: number;
  /** HP recovered per second. */
  regen?: number;
  /** Fraction of the contact damage that is spared. */
  contactGuard?: number;
  /** Fraction of every skill cooldown that is taken off. */
  haste?: number;
  /** Fraction of XP added to every bead. */
  xpGain?: number;
};

/** The five places of the hero for items, one item in each. */
export type ItemPlace = 'cabeca' | 'corpo' | 'maos' | 'pes' | 'amuleto';

export type ItemId =
  | 'chapeuDeDedal' | 'toucaDeDormir' | 'oculosDeLupa'
  | 'coleteAcolchoado' | 'capaDeCortina' | 'aventalDeBolsos'
  | 'luvasDeForno' | 'dedeiras' | 'luvaDeIma'
  | 'botasDeFeltro' | 'meiasGrossas' | 'patinsDeCarretel'
  | 'botaoDaSorte' | 'relogioDeBolso' | 'agulhaDourada';

/** An item on the hero, level 1 to 3. */
export type HeldItem = { id: ItemId; level: number };

/** What one level of an item does. Everything absent changes nothing. */
export type ItemEffect = CardEffect & {
  /** Units added to the reach that pulls items. */
  magnet?: number;
  /** A critical hit also hurts whoever is within radius of it, by this share of the blow. */
  lupa?: { radius: number; share: number; most: number };
  /** A potion takes this share off the wait of every skill. */
  recharge?: number;
  /** A trail behind the hero: radius of each spot, seconds it lasts and damage multiplier of a blow. */
  trail?: { radius: number; time: number; mult: number };
  /** Every this many kills, a blow of this multiplier in this radius. */
  needle?: { kills: number; radius: number; mult: number };
};

/** Where the skates passed: it hurts for left seconds, out of time. */
export type TrailSpot = { id: number; pos: Vec; radius: number; left: number; time: number };

/** Damage of one cast of a button skill. */
export type CastSum = { castId: number; total: number };

/** A button skill being prepared. It goes off at pos when left reaches 0. */
export type Casting = { skill: ButtonSkillId; pos: Vec; left: number; total: number };

export type Choice = {
  id: string;
  kind: 'skill' | 'upgrade' | 'stat' | 'class' | 'item';
  label: string;
  /** Only for kind 'item': the level it will have if chosen. */
  level?: number;
  /** Only for kind 'item': another item that leaves its place. */
  replaces?: HeldItem;
};

/** What was bought in the village and goes into every match. */
export type Gear = {
  /** Places for cards, from CARD_SLOTS to MAX_CARD_SLOTS. */
  slots: number;
  /** Level of the weapon of each class, 0 to FORGE.maxLevel. */
  weapons: Record<Fighter, number>;
};

export type Player = {
  pos: Vec;
  hp: number;
  maxHp: number;
  classId: ClassId;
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
  /** Cards in effect, at most slots. */
  cards: CardId[];
  /** Places for cards, and the level of each weapon: what was bought in the village. */
  slots: number;
  weapons: Record<Fighter, number>;
  casting: Casting | null;
  /** Items found in this match. */
  items: Partial<Record<ItemPlace, HeldItem>>;
};

/** The creatures that come in numbers. */
export type HordeKind = 'bulim' | 'novelo' | 'relojim' | 'valete' | 'lebre' | 'sopeira';
/** The bosses, each one per match and moved by its own rules: marionete is Dona Fiapo, rei the Rei Guarda-Roupa. */
export type BossKind = 'rei' | 'marionete';
/**
 * What a beaten boss comes back as in the same match: smaller, weaker, with one of its blows, and again each time it
 * falls. fiapoDesfiada leaps like a lebre; reiDesmontado charges along a lane like a valete.
 */
export type EchoKind = 'fiapoDesfiada' | 'reiDesmontado';
/** The ones that have cards. */
export type CardSource = HordeKind | BossKind;
export type EnemyKind = CardSource | EchoKind;

/**
 * What a creature of the horde with a move of its own is doing; the others stay in 'anda'.
 * Creatures bound to Dona Fiapo charge the same way as a valete.
 * valete: anda (marches in its row), mira (needle aimed, lane on the ground), avanca (dashes), para (rests).
 * lebre: anda, salta (the circle is on the ground: it crouches at `from`, then flies to `aim`), descansa.
 */
export type EnemyPhase = 'anda' | 'mira' | 'avanca' | 'para' | 'salta' | 'descansa';

/**
 * Dona Fiapo. fios: aims her threads, lines on the ground (puppet.threads). corta: they stretch and cut.
 * sobe: she is yanked off the floor, over the shadow at puppet.target, where she falls when it ends.
 * prende: ties threads to creatures. tonta: tangled on the floor, takes more damage. furia: a thread snaps.
 */
export type PuppetMove = 'anda' | 'fios' | 'corta' | 'sobe' | 'tonta' | 'prende' | 'furia';

export type Thread = { from: Vec; to: Vec; width: number };

export type Puppet = {
  /** Its creature in World.enemies. */
  enemyId: number;
  move: PuppetMove;
  /** Seconds left of this move, and how long it lasts in all. */
  left: number;
  time: number;
  /** Unit vector: where she faces. */
  dir: Vec;
  /** Where the yank started, and where its shadow is, during sobe. */
  from: Vec;
  target: Vec;
  /** During a sobe that chases: the target follows the hero until this many seconds are left. 0 when it is still. */
  lock?: number;
  /** The lines on the ground during fios and corta. */
  threads: Thread[];
  rage: boolean;
  /** The last attack chosen, never picked twice in a row. */
  last: 'fios' | 'sobe' | 'prende' | null;
  /** Repeats of the current attack still to come, in rage. */
  again: number;
  /** Creatures tied to her, and for how many seconds more. */
  bound: number[];
  boundLeft: number;
};

/**
 * What the Rei is doing. mira: aims the charge, with its lane on the ground. investe: runs along the lane.
 * tonto: dizzy with the doors open, takes more damage. cabides: calls the hangers. invoca: spits out creatures.
 * furia: the roar at half of its life.
 */
export type KingMove = 'anda' | 'mira' | 'investe' | 'tonto' | 'cabides' | 'invoca' | 'furia';

export type King = {
  /** Its creature in World.enemies. */
  enemyId: number;
  move: KingMove;
  /** Seconds left of this move, and how long it lasts in all. */
  left: number;
  time: number;
  /** Unit vector: where it faces, and the lane of the charge during mira and investe. */
  dir: Vec;
  /** Where the lane of the charge starts. */
  from: Vec;
  rage: boolean;
  /** How long the lane is from `from`: KING.charge.length, or less when the arena ends first. */
  length: number;
  /** The last attack chosen, never picked twice in a row. */
  last: 'mira' | 'cabides' | 'invoca' | null;
  /** Charges still to come after this one. */
  charges: number;
  /** This charge already hurt the hero. */
  struck: boolean;
  /** Hangers still to be called, and seconds until the next one. */
  toThrow: number;
  throwTimer: number;
};

/** A hanger about to fall: it hurts whoever is in the circle when left reaches 0. */
export type Hanger = { id: number; pos: Vec; radius: number; left: number; time: number };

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
  /** It strolls and hurts nobody, until it or a neighbour of its kind is hit. */
  calm: boolean;
  /** A crowned one: bigger (radiusOf), much more life, golden outline. */
  champion: boolean;
  /** Its move, seconds left of it and how long it lasts. left and time are 0 in 'anda'. */
  phase: EnemyPhase;
  left: number;
  time: number;
  /** valete: unit direction of its lane. lebre: where it lands. */
  aim: Vec;
  /** Where the lane or the leap starts. */
  from: Vec;
  /** The marching row of a valete, or 0. */
  row: number;
  /** This dash already hurt the hero. */
  struck: boolean;
  /** Seconds a thread of Dona Fiapo still pulls it. 0 when free. */
  bound: number;
};

/** A puddle of the Sopeira. It only hurts after PUDDLE.arm seconds (left <= time - arm), and goes at left 0. */
export type Puddle = { id: number; pos: Vec; radius: number; left: number; time: number };

/** Defeats in a row. tier 0 to 5 is the step reached; left: seconds until it ends. xpRest: bonus XP not yet whole. */
export type Streak = { count: number; tier: number; left: number; xpRest: number };

export type Drop = {
  id: number;
  /** embrulho: a parcel with a choice of items. imaDourado: pulls all the XP. Neither is pulled, like a card. */
  kind: 'xp' | 'sucata' | 'pocao' | 'carta' | 'embrulho' | 'imaDourado';
  /** Only for kind 'carta'. */
  card?: CardId;
  pos: Vec;
  /** XP, sucata, or the fraction of maximum HP a potion heals. A parcel: extra levels of its items. */
  value: number;
  /** Caught by the magnet: it flies to the hero until collected. */
  pulled: boolean;
  /** Only for kind 'embrulho' with a golden ribbon: how many of its items are taken, 2 or 3. */
  takes?: number;
  /** Caught by the golden magnet: it flies much faster. */
  rushed?: boolean;
  /** Seconds before it can be taken. The card of the Rei's reward and the parcels have it. */
  wait?: number;
};

export type GameEvent =
  | { type: 'damage'; enemyId: number; pos: Vec; amount: number; crit: boolean; total?: number }
  | { type: 'kill'; kind: EnemyKind; pos: Vec }
  | { type: 'levelUp'; track: 'base' | 'class' }
  | { type: 'classChange'; classId: ClassId; pos: Vec }
  /** A card fell on the ground. */
  | { type: 'cardDrop'; card: CardId; pos: Vec }
  /** The hero took a card. equipped: it went into a free slot and already counts. */
  | { type: 'cardFound'; card: CardId; equipped: boolean }
  | { type: 'parcelDrop'; pos: Vec }
  | { type: 'parcelOpened'; pos: Vec; takes?: number }
  /** A parcel with a golden ribbon fell: takes of its items will be taken. */
  | { type: 'luckyParcel'; pos: Vec; takes: number }
  /** A valete stops and aims: the lane, from pos along dir, is on the ground for time seconds. One per valete. */
  | { type: 'lanceAim'; enemyId: number; row: number; pos: Vec; dir: Vec; length: number; width: number; time: number; echo?: EchoKind }
  | { type: 'lanceDash'; enemyId: number; row: number; pos: Vec; dir: Vec; length: number; time: number; echo?: EchoKind }
  /** A lebre crouches: it lands on the circle at pos in time seconds. */
  | { type: 'leapAim'; enemyId: number; pos: Vec; from: Vec; radius: number; time: number; echo?: EchoKind }
  | { type: 'leapLand'; enemyId: number; pos: Vec; radius: number; echo?: EchoKind }
  /** A puddle of the Sopeira, on the floor for time seconds. */
  | { type: 'puddle'; id: number; pos: Vec; radius: number; time: number }
  /** A beaten boss is back, small. */
  | { type: 'echoSpawn'; enemyId: number; kind: EchoKind; pos: Vec }
  | { type: 'championSpawn'; enemyId: number; kind: HordeKind; pos: Vec }
  | { type: 'championDown'; kind: HordeKind; pos: Vec }
  /** Dona Fiapo comes down at pos in time seconds. */
  | { type: 'puppetWarn'; pos: Vec; time: number }
  | { type: 'puppetArrive'; pos: Vec }
  /** aim: the lines appear, for time seconds. cut: they stretch and cut now. */
  | { type: 'puppetThreads'; phase: 'aim' | 'cut'; lines: Thread[]; time: number }
  /** She is yanked from pos and falls on the shadow at target in time seconds. */
  | { type: 'puppetLift'; pos: Vec; target: Vec; radius: number; time: number; lock?: number }
  | { type: 'puppetFall'; pos: Vec; radius: number }
  /** Threads from pos to these creatures, for at most time seconds. */
  | { type: 'puppetBind'; pos: Vec; ids: number[]; targets: Vec[]; time: number }
  | { type: 'puppetDizzy'; pos: Vec; time: number }
  | { type: 'puppetRage'; pos: Vec; time: number }
  | { type: 'puppetDefeated'; pos: Vec }
  /** The threads take her back: no reward. */
  | { type: 'puppetLeaves'; pos: Vec }
  /** The streak reached the step tier (1 to 5), at count defeats. */
  | { type: 'streakUp'; tier: number; count: number; pos: Vec }
  | { type: 'streakEnd'; tier: number; count: number }
  /** The golden magnet was taken: pulled beads of XP fly to the hero. */
  | { type: 'magnetGold'; pos: Vec; pulled: number }
  /** A level up pushes the creatures around pos away, during time seconds. */
  | { type: 'levelPush'; pos: Vec; radius: number; time: number }
  | { type: 'itemEquipped'; id: ItemId; level: number; replaced?: HeldItem }
  /** A critical hit through the magnifying glasses also hurt who was near. */
  | { type: 'lupa'; pos: Vec; radius: number }
  /** The blow of the golden needle. */
  | { type: 'agulha'; pos: Vec; radius: number }
  /** A potion recharged the skills, through the apron. */
  | { type: 'bolsos'; pos: Vec }
  /** A creature, or a group of them, stopped being calm. */
  | { type: 'angered'; pos: Vec }
  | { type: 'castStart'; skill: ButtonSkillId; pos: Vec; time: number }
  /** Damage of one cast so far, each time it grows. castId tells casts apart. */
  | { type: 'castTotal'; castId: number; skill: ButtonSkillId; pos: Vec; total: number }
  | { type: 'pickup'; kind: Drop['kind']; value: number }
  /** source: what hurt, for the measures of the balance. */
  | { type: 'playerHit'; amount: number; source?: string }
  /** The Rei falls at pos in time seconds. */
  | { type: 'kingWarning'; pos: Vec; time: number }
  | { type: 'kingArrived'; pos: Vec }
  /** The Rei started a move, that lasts time seconds. */
  | { type: 'kingMove'; move: KingMove; pos: Vec; dir: Vec; time: number }
  | { type: 'hangerFell'; pos: Vec; radius: number }
  | { type: 'kingDefeated'; pos: Vec }
  /** A basic attack went out. targets are the creatures it reached, the aimed one first. */
  | { type: 'attack'; classId: ClassId; pos: Vec; targets: Vec[] }
  /** A skill went off, automatic or by button. dir only for the ones that are aimed. */
  | { type: 'cast'; skill: SkillId; pos: Vec; dir?: Vec };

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
  /** What each entry of pending came from, in the same order. classSkill is the first automatic skill of a new class. */
  pendingKinds: ('attribute' | 'class' | 'classSkill' | 'classLevel' | 'item')[];
  /** Extra levels of the items of each 'item' entry of pending, in order. */
  parcelBonus: number[];
  /**
   * Picks still to make in each 'item' entry of pending, in order: 1, or 2 or 3 for a golden ribbon.
   * choose() takes one; while picks remain, pending[0] is made again with the items left.
   */
  parcelTakes: number[];
  /** Behind the skates, and seconds until it can hurt each creature (by id) again. */
  trail: TrailSpot[];
  trailTimers: Record<number, number>;
  /** Kills counted towards the next blow of the golden needle. */
  needle: number;
  /** Parcels have a random stream of their own (state), so they do not change the rest of the match. */
  parcels: { state: number; fallen: number; lastAt: number };
  events: GameEvent[];
  zones: Zone[];
  projectiles: Projectile[];
  /** Seconds left of each effect on the hero. Absent or 0 when it is off. */
  buffs: Partial<Record<BuffSkillId, number>>;
  fagulhas: Burst | null;
  /** The last Muralha cast, whose hits go on adding up. */
  muralha: CastSum | null;
  /** Orbit angle, and seconds until each creature (by id) can be touched again. */
  vagalumes: { angle: number; hitTimers: Record<number, number> };
  nextId: number;
  /** Fraction of a creature still owed by the spawn rate. */
  spawnBudget: number;
  /** esperando, then aviso (it falls at kingFall.pos), luta while king is set, and derrotado. */
  kingStage: 'esperando' | 'aviso' | 'luta' | 'derrotado';
  /** Where it will fall and in how many seconds, during aviso. */
  kingFall: { pos: Vec; left: number } | null;
  king: King | null;
  hangers: Hanger[];
  /** The Rei is beaten and his reward falls in left seconds, where he was. */
  kingReward: { pos: Vec; left: number } | null;
  puddles: Puddle[];
  /** Seconds until a puddle can hurt the hero again. */
  puddleTimer: number;
  streak: Streak;
  /** The times of the next row of valetes, lebre, sopeira, champion and golden magnet. */
  next: { valete: number; lebre: number; sopeira: number; champion: number; magnet: number };
  /** When each beaten boss comes back. Null while it is not beaten, or is already back. */
  returns: Record<EchoKind, number | null>;
  /** Champions fallen. */
  champions: number;
  /** The push of a level up in progress, or about to start. */
  push: { left: number; started: boolean } | null;
  /** esperando, aviso, luta while puppet is set, then derrotada or recolhida (taken back by the threads). */
  /** Seconds in which no blow of hers hurts, after one that landed. */
  herGrace: number;
  puppetStage: 'esperando' | 'aviso' | 'luta' | 'derrotada' | 'recolhida';
  puppetFall: { pos: Vec; left: number } | null;
  puppet: Puppet | null;
  /** She is beaten and the reward falls in left seconds, where she was. */
  puppetReward: { pos: Vec; left: number } | null;
  stats: { kills: number; maxHit: number };
};
