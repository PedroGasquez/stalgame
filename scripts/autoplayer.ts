import { STEP } from '../src/clock';
import {
  ARENA_RADIUS, CHAMPION, CLASSES, DENSITY_RADIUS, ENEMIES, HERO, isBoss, ITEMS, KING, laneOf, leapOf, PUPPET, radiusOf,
} from '../src/sim/data';
import { equip } from '../src/sim/items';
import { choose } from '../src/sim/progression';
import { onThread } from '../src/sim/puppet';
import { createRng } from '../src/sim/rng';
import type { CardId, Choice, ClassId, Enemy, Fighter, Gear, HeldItem, Intent, ItemId, Vec, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

/** Seconds between two decisions, about the reaction time of a person. */
const REACTION = 0.2;
/**
 * How far from the nearest creature it likes to be, in units. Closer than flee it runs away; farther than
 * chase it walks up to the creature; in between it is free to collect items.
 * The classes that hit from afar never have to come closer, and 4 units leave time to react even to a Relojim
 * (7 units/s, so half a second). An Espadachim cuts up to 3 units away and is touched at about 1, so it does
 * what a person does with a short sword: steps in until the blade reaches, and steps back while the creature
 * still has more than 1 unit to go, which is what the hero walks in one reaction (5 units/s x 0.2 s).
 */
const DISTANCE: Record<ClassId, { flee: number; chase: number }> = {
  aprendiz: { flee: 4, chase: Infinity },
  espadachim: { flee: 2.4, chase: 3 },
  mago: { flee: 4, chase: Infinity },
  arqueiro: { flee: 4, chase: Infinity },
};
/** It does not go after a creature farther than this, and collects items instead. */
const SIGHT = 7;
/** This close to the edge it also steers back to the centre, so it is not cornered. */
const EDGE = 8;
/** It leaves a danger by a little more than its edge. */
const MARGIN = 0.3;
/** Directions it looks at to get out of a danger. */
const WAYS = 24;

/** How much each item is worth to each class, from 1 to 5, as a player who knows the game would judge. */
const WORTH: Record<ItemId, Record<Fighter, number>> = {
  chapeuDeDedal: { espadachim: 3, mago: 3, arqueiro: 3 },
  toucaDeDormir: { espadachim: 3, mago: 3, arqueiro: 3 },
  oculosDeLupa: { espadachim: 3, mago: 4, arqueiro: 3 },
  coleteAcolchoado: { espadachim: 4, mago: 4, arqueiro: 4 },
  capaDeCortina: { espadachim: 2, mago: 3, arqueiro: 3 },
  aventalDeBolsos: { espadachim: 2, mago: 2, arqueiro: 2 },
  luvasDeForno: { espadachim: 5, mago: 5, arqueiro: 5 },
  dedeiras: { espadachim: 4, mago: 3, arqueiro: 5 },
  luvaDeIma: { espadachim: 1, mago: 2, arqueiro: 2 },
  botasDeFeltro: { espadachim: 2, mago: 3, arqueiro: 3 },
  meiasGrossas: { espadachim: 5, mago: 3, arqueiro: 2 },
  patinsDeCarretel: { espadachim: 2, mago: 2, arqueiro: 2 },
  botaoDaSorte: { espadachim: 3, mago: 3, arqueiro: 4 },
  relogioDeBolso: { espadachim: 3, mago: 5, arqueiro: 4 },
  agulhaDourada: { espadachim: 4, mago: 4, arqueiro: 4 },
};

export type Result = {
  seed: number;
  classId: ClassId;
  time: number;
  baseLevel: number;
  classLevel: number;
  /** Seconds at which class levels 10 and 15 were reached, or null. */
  classTenAt: number | null;
  classFifteenAt: number | null;
  kills: number;
  maxHit: number;
  won: boolean;
  /** Cards picked up, equipped or not. */
  cardsFound: number;
  /** Which they were. */
  found: CardId[];
  sucata: number;
  /** Parcels that fell, and that were opened. */
  parcels: number;
  opened: number;
  /** Seconds at which the first parcel fell, or null. */
  firstParcelAt: number | null;
  /** What the hero ended with. */
  items: HeldItem[];
  /** The Rei arrived while the hero was alive. */
  kingMet: boolean;
  kingBeaten: boolean;
  /** Seconds from the arrival to its defeat, or to the end of the match; null without a fight. */
  kingFight: number | null;
  /** The same for Dona Fiapo. */
  puppetMet: boolean;
  puppetBeaten: boolean;
  puppetFight: number | null;
  champions: number;
  /** HP lost, in all. */
  hurt: number;
  /** The biggest single blow of each source, as a share of the maximum life of that moment. */
  blows: Record<string, number>;
  /** The blow that killed, the same way, or null when it did not die. */
  lastBlow: { source: string; share: number } | null;
};

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

function nearest<T extends { pos: Vec }>(items: T[], from: Vec): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (!best || distance(item.pos, from) < distance(best.pos, from)) best = item;
  }
  return best;
}

/** How far a creature is, as the hero judges it: the bosses and the champions are big. */
const gapTo = (e: Enemy, from: Vec) => distance(e.pos, from) - (radiusOf(e) - ENEMIES.bulim.radius);

/**
 * Whether going this way (a unit vector, or zero) gets the hero out of every warned danger in time: the Rei's,
 * Dona Fiapo's, the lanes of the valetes, the circles of the lebres and, with puddles, the Sopeira's soup.
 * A danger is only seen after it has been on the screen for a reaction.
 */
function safe(w: World, way: Vec, puddles = true): boolean {
  const { player, hangers, king, kingFall, puppet, puppetFall, enemies } = w;
  const { pos } = player;
  const after = (seconds: number) => ({
    x: pos.x + way.x * HERO.speed * seconds,
    z: pos.z + way.z * HERO.speed * seconds,
  });
  const clearOf = (at: Vec, radius: number, seconds: number) => distance(after(seconds), at) > radius + MARGIN;
  for (const h of hangers) {
    if (h.time - h.left >= REACTION && !clearOf(h.pos, h.radius, h.left)) return false;
  }
  if (kingFall && kingFall.left < 2 && !clearOf(kingFall.pos, KING.fall.radius, kingFall.left)) return false;
  if (puppetFall && puppetFall.left < 2 && !clearOf(puppetFall.pos, PUPPET.fall.radius, puppetFall.left)) return false;
  if (puppet && puppet.time - puppet.left >= REACTION) {
    // A shadow that follows is only worth dodging once it stops.
    if (puppet.move === 'sobe' && (!puppet.lock || puppet.left <= puppet.lock - REACTION)) {
      if (!clearOf(puppet.target, puppet.lock ? PUPPET.yank.chase.radius : PUPPET.yank.radius, puppet.left)) return false;
    }
    if (puppet.move === 'fios' && puppet.threads.some((t) => onThread(t, after(puppet.left), MARGIN))) return false;
  }
  /** Out of a lane whose blow runs along dir from `from`, when it gets to where the hero will be. */
  const offLane = (from: Vec, dir: Vec, length: number, width: number, time: number) => {
    const end = after(time);
    const t = Math.min(length, Math.max(0, (end.x - from.x) * dir.x + (end.z - from.z) * dir.z));
    return Math.hypot(end.x - from.x - dir.x * t, end.z - from.z - dir.z * t) > width / 2 + MARGIN;
  };
  const along = (p: Vec, from: Vec, dir: Vec, length: number) =>
    Math.min(length, Math.max(0, (p.x - from.x) * dir.x + (p.z - from.z) * dir.z));
  for (const e of enemies) {
    if (e.phase === 'anda' || e.time - e.left < REACTION) continue;
    if (e.phase === 'salta') {
      if (!clearOf(e.aim, leapOf(e.kind).radius * (e.champion ? CHAMPION.size : 1), e.left)) return false;
    } else if ((e.phase === 'mira' || e.phase === 'avanca') && !e.struck) {
      const lane = laneOf(e.kind);
      const from = e.phase === 'mira' ? e.from : e.pos;
      const length = e.phase === 'mira' ? lane.length : lane.dashSpeed * e.left;
      const run = along(pos, from, e.aim, length) / lane.dashSpeed;
      const time = e.phase === 'mira' ? e.left + run : run;
      if (!offLane(from, e.aim, length, lane.width, time)) return false;
    }
  }
  const seen = king && (king.move === 'investe' || (king.move === 'mira' && king.time - king.left >= REACTION));
  if (seen && !king.struck) {
    const { from, dir, length } = king;
    const rei = enemies.find((e) => e.id === king.enemyId)!;
    // Seconds until it runs past the hero.
    const time =
      king.move === 'mira'
        ? king.left + along(pos, from, dir, length) / KING.charge.speed
        : (along(pos, from, dir, length) - along(rei.pos, from, dir, length)) / KING.charge.speed;
    if (time >= 0 && !offLane(from, dir, length, KING.charge.width, time)) return false;
  }
  // Out of the soup, or at least on the way out of it.
  if (puddles) {
    for (const p of w.puddles) {
      if (p.time - p.left < REACTION) continue;
      const now = distance(pos, p.pos);
      if (distance(after(0.3), p.pos) <= Math.min(p.radius + MARGIN, now + HERO.speed * 0.15)) return false;
    }
  }
  return true;
}

/** The wanted move, or when it leads into a danger, the safe direction closest to it. */
function dodge(w: World, wanted: Vec): Vec {
  const length = Math.hypot(wanted.x, wanted.z);
  const aim = length ? { x: wanted.x / length, z: wanted.z / length } : { x: 0, z: 0 };
  // With no way out of everything, the soup is the one it walks through.
  for (const puddles of [true, false]) {
    if (safe(w, aim, puddles)) return wanted;
    let best: Vec | null = null;
    let score = -Infinity;
    // Half speed too: the way out of the threads is often a short step.
    for (let i = 0; i < WAYS * 2; i++) {
      const angle = (i / WAYS) * Math.PI * 2;
      const pace = i < WAYS ? 1 : 0.5;
      const way = { x: Math.cos(angle) * pace, z: Math.sin(angle) * pace };
      const fits = way.x * aim.x + way.z * aim.z;
      const inside = Math.hypot(w.player.pos.x + way.x * 3, w.player.pos.z + way.z * 3) <= ARENA_RADIUS;
      if (fits > score && inside && safe(w, way, puddles)) {
        best = way;
        score = fits;
      }
    }
    if (best) return best;
  }
  return wanted;
}

/**
 * Keeps the distance of its class from the angry creatures. With none close it takes a card, else the nearest
 * item, and with nothing on the ground goes after a calm one.
 */
function decideMove({ player, enemies, drops, king, puppet }: World): Vec {
  const { pos } = player;
  const { range } = CLASSES[player.classId].attack;
  const fight = king ?? puppet;
  const boss = fight && enemies.find((e) => e.id === fight.enemyId);
  const towards = (p: Vec) => ({ x: p.x - pos.x, z: p.z - pos.z });
  // Dizzy, it is the time to strike: up to it, whatever else is around.
  if (boss && (king?.move === 'tonto' || puppet?.move === 'tonta')) {
    return distance(boss.pos, pos) - radiusOf(boss) > Math.min(range, 6) - 1 ? towards(boss.pos) : { x: 0, z: 0 };
  }
  const angry = enemies.filter((e) => !e.calm);
  let threat: Enemy | null = null;
  for (const e of angry) if (!threat || gapTo(e, pos) < gapTo(threat, pos)) threat = e;
  const gap = threat ? gapTo(threat, pos) : Infinity;
  const { flee, chase } = DISTANCE[player.classId];
  if (threat && gap > chase && gap < SIGHT) return towards(threat.pos);
  // A boss fight: with nothing on top of it, it stays within reach of the boss.
  if (boss && gap > flee && distance(boss.pos, pos) - radiusOf(boss) > range - 0.5) return towards(boss.pos);
  if (!threat || gap > flee) {
    // Cards and parcels are what a player goes for first.
    const cards = drops.filter((d) => d.kind === 'carta' || d.kind === 'embrulho');
    // The golden magnet is worth the walk when the floor is full of XP.
    const magnet = drops.find((d) => d.kind === 'imaDourado');
    const full = drops.length > 25;
    const beads = drops.filter((d) => d.kind !== 'imaDourado');
    let goal = nearest(cards.length ? cards : magnet && full ? [magnet] : beads, pos)?.pos;
    if (!goal) {
      const prey = nearest(enemies.filter((e) => e.calm), pos);
      if (prey && distance(prey.pos, pos) > CLASSES[player.classId].attack.range - 1) goal = prey.pos;
    }
    return goal ? { x: goal.x - pos.x, z: goal.z - pos.z } : { x: 0, z: 0 };
  }
  const group = isBoss(threat.kind) ? [threat] : angry.filter((e) => !isBoss(e.kind) && distance(e.pos, threat.pos) <= DENSITY_RADIUS);
  const centre = { x: 0, z: 0 };
  for (const e of group) {
    centre.x += e.pos.x / group.length;
    centre.z += e.pos.z / group.length;
  }
  const away = distance(centre, pos) || 1;
  const move = { x: (pos.x - centre.x) / away, z: (pos.z - centre.z) / away };
  const fromMiddle = Math.hypot(pos.x, pos.z);
  if (fromMiddle > ARENA_RADIUS - EDGE) {
    move.x -= pos.x / fromMiddle;
    move.z -= pos.z / fromMiddle;
  }
  return move;
}

/** The item that adds the most worth: improving one it has counts, and what leaves is taken off. */
function pickItem({ pending, player }: World, classId: Fighter): number {
  const gain = ({ id, kind, level = 1 }: Choice): number => {
    if (kind !== 'item') return 0;
    const item = id.slice('item:'.length) as ItemId;
    const held = player.items[ITEMS[item].place];
    return WORTH[item][classId] * level - (held ? WORTH[held.id][classId] * held.level : 0);
  };
  const gains = pending[0].map(gain);
  return gains.indexOf(Math.max(...gains));
}

/** The card of the wanted class, or any card when the choice is another. */
function pickCard({ pending }: World, classId: ClassId, rng: () => number): number {
  const wanted = pending[0].findIndex(({ id }) => id === `class:${classId}`);
  return wanted >= 0 ? wanted : Math.floor(rng() * pending[0].length);
}

/** Plays a whole match with the real rules. The same seed and class always give the same result. */
export function playMatch(
  seed: number,
  classId: ClassId,
  cards: CardId[] = [],
  gear?: Gear,
  { parcels = true, items = [] }: { parcels?: boolean; items?: HeldItem[] } = {},
): Result {
  const w = createWorld(seed, cards, gear);
  for (const { id, level } of items) equip(w, id, level);
  let dropped = 0;
  let opened = 0;
  let firstParcelAt: number | null = null;
  const rng = createRng(seed + 1_000_000); // its own, so its choices do not disturb the match
  // The skills are held down: they go off as soon as they are ready and have a target.
  const intent: Intent = { move: { x: 0, z: 0 }, cast: [true, true] };
  let classTenAt: number | null = null;
  let classFifteenAt: number | null = null;
  let decideAt = 0;
  const found: CardId[] = [];
  let hurt = 0;
  const blows: Record<string, number> = {};
  let lastBlow: Result['lastBlow'] = null;
  let puppetAt: number | null = null;
  let puppetEnd: number | null = null;
  let arrivedAt: number | null = null;
  let fightEnd: number | null = null;
  while (w.status === 'playing' || w.status === 'choosing') {
    if (w.status === 'choosing') {
      choose(w, w.pendingKinds[0] === 'item' ? pickItem(w, classId as Fighter) : pickCard(w, classId, rng));
      continue;
    }
    if (w.time >= decideAt) {
      intent.move = dodge(w, decideMove(w));
      decideAt = w.time + REACTION;
    }
    step(w, intent, STEP);
    // Left unseen, a match is the same as before there were items.
    if (!parcels) w.drops = w.drops.filter((d) => d.kind !== 'embrulho');
    for (const e of w.events) {
      if (e.type === 'playerHit') {
        hurt += e.amount;
        const source = e.source ?? '?';
        const share = e.amount / w.player.maxHp;
        blows[source] = Math.max(blows[source] ?? 0, share);
        // The first that leaves no life is the one that killed.
        if (w.player.hp <= 0) lastBlow ??= { source, share };
      }
      if (e.type === 'puppetDefeated' || e.type === 'puppetLeaves') puppetEnd = w.time;
      if (e.type === 'cardFound') found.push(e.card);
      else if (e.type === 'parcelOpened') opened++;
      else if (e.type === 'parcelDrop' && parcels) {
        dropped++;
        firstParcelAt ??= w.time;
      }
    }
    if (w.king) arrivedAt ??= w.time;
    if (w.puppet) puppetAt ??= w.time;
    if (w.kingStage === 'derrotado') fightEnd ??= w.time;
    if (w.player.classLevel >= 10) classTenAt ??= w.time;
    if (w.player.classLevel >= 15) classFifteenAt ??= w.time;
  }
  const { baseLevel, classLevel, sucata } = w.player;
  const { kills, maxHit } = w.stats;
  const won = w.status === 'won';
  return {
    parcels: dropped, opened, firstParcelAt, items: Object.values(w.player.items),
    seed, classId, time: w.time, baseLevel, classLevel, classTenAt, classFifteenAt, kills, maxHit, won, cardsFound: found.length, found, sucata,
    kingMet: arrivedAt !== null,
    kingBeaten: w.kingStage === 'derrotado',
    kingFight: arrivedAt === null ? null : (fightEnd ?? w.time) - arrivedAt,
    puppetMet: puppetAt !== null,
    puppetBeaten: w.puppetStage === 'derrotada',
    puppetFight: puppetAt === null ? null : (puppetEnd ?? w.time) - puppetAt,
    champions: w.champions,
    hurt,
    blows,
    lastBlow,
  };
}
