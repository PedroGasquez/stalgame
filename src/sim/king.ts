// Rei Guarda-Roupa: one per match, a creature of World.enemies moved by these rules instead of the horde's.
import { cardOf } from './cards';
import { hurtHero } from './combat';
import { ARENA_RADIUS, CONTACT_COOLDOWN, DROPS, ECHO, ENEMIES, HERO, HERO_RADIUS, KING, PARCELS, SPAWN } from './data';
import { collect, dropItem } from './drops';
import { dropParcel } from './items';
import { spawnEnemy } from './enemies';
import type { CardId, Enemy, Intent, King, KingMove, Vec, World } from './types';

/** Absorbs floating-point drift when a timer reaches zero. */
const EPSILON = 1e-9;
const TRIES = 8;
/** Directions a person might run to, when looking for a way out of the hangers. */
const WAYS = 16;
/** Seconds to notice a new circle, for the way out. */
const NOTICE = 0.3;
/** Opening, in radians, of the arc in front of the doors where the summoned appear. */
const SUMMON_ARC = 4.2;
const RADIUS = ENEMIES.rei.radius;
/** The farthest from the middle of the arena its centre goes. */
const LIMIT = ARENA_RADIUS - RADIUS;

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

function towards(from: Vec, to: Vec): Vec {
  const x = to.x - from.x;
  const z = to.z - from.z;
  const length = Math.hypot(x, z);
  return length ? { x: x / length, z: z / length } : { x: 1, z: 0 };
}

/** A point at distance d from the hero where the whole body of a boss fits, limit from the middle. */
export function fallPoint(w: World, d: number, limit: number): Vec {
  const hero = w.player.pos;
  for (let i = 0; i < TRIES; i++) {
    const angle = w.rng() * Math.PI * 2;
    const x = hero.x + Math.cos(angle) * d;
    const z = hero.z + Math.sin(angle) * d;
    if (Math.hypot(x, z) <= limit) return { x, z };
  }
  // Only reachable near the edge: the point towards the centre is always inside.
  const scale = 1 - d / Math.hypot(hero.x, hero.z);
  return { x: hero.x * scale, z: hero.z * scale };
}

function arrive(w: World, pos: Vec): void {
  const e = spawnEnemy(w, 'rei', { ...pos });
  w.kingStage = 'luta';
  w.kingFall = null;
  w.king = {
    enemyId: e.id,
    move: 'anda',
    left: 0,
    time: 0,
    dir: towards(pos, w.player.pos),
    from: { ...pos },
    length: KING.charge.length,
    rage: false,
    last: null,
    charges: 0,
    struck: false,
    toThrow: 0,
    throwTimer: 0,
  };
  w.events.push({ type: 'kingArrived', pos: { ...pos } });
  if (distance(pos, w.player.pos) <= KING.fall.radius) hurtHero(w, KING.fall.damage, false, 'quedaDoRei');
  startMove(w, e, 'anda');
}

function duration(king: King, move: KingMove): number {
  const { charge, dizzy, hangers, pause, rage, summon } = KING;
  switch (move) {
    case 'anda':
      return king.rage ? pause.rage : pause.calm;
    case 'mira':
      return charge.aim;
    case 'investe':
      return king.length / charge.speed;
    case 'tonto':
      return dizzy.time;
    case 'cabides':
      return ((king.rage ? hangers.countRage : hangers.count) - 1) * hangers.every + hangers.fall;
    case 'invoca':
      return summon.time;
    case 'furia':
      return rage.time;
  }
}

/** How far a lane from this point goes: all of it, or until its body would leave the arena. */
function laneLength(from: Vec, dir: Vec): number {
  const b = from.x * dir.x + from.z * dir.z;
  const edge = -b + Math.sqrt(Math.max(0, b * b - (from.x * from.x + from.z * from.z - LIMIT * LIMIT)));
  return Math.max(0, Math.min(KING.charge.length, edge));
}

/** Starts a move of the Rei, whose creature is e. */
export function startMove(w: World, e: Enemy, move: KingMove): void {
  const king = w.king!;
  king.move = move;
  if (move !== 'investe' && move !== 'tonto') king.dir = towards(e.pos, w.player.pos);
  if (move === 'mira') {
    king.from = { ...e.pos };
    king.length = laneLength(king.from, king.dir);
  }
  if (move === 'investe') king.struck = false;
  if (move === 'cabides') {
    king.toThrow = king.rage ? KING.hangers.countRage : KING.hangers.count;
    king.throwTimer = 0;
  }
  king.time = king.left = duration(king, move);
  w.events.push({ type: 'kingMove', move, pos: { ...e.pos }, dir: { ...king.dir }, time: king.time });
}

/** One of the three attacks, never the one before. */
function attack(w: World, e: Enemy): void {
  const king = w.king!;
  const options = (['mira', 'cabides', 'invoca'] as const).filter((move) => move !== king.last);
  const move = options[Math.floor(w.rng() * options.length)];
  king.last = move;
  if (move === 'mira') king.charges = (king.rage ? KING.charge.timesRage : KING.charge.times) - 1;
  startMove(w, e, move);
}

function walk(w: World, e: Enemy, dt: number): void {
  const king = w.king!;
  const hero = w.player.pos;
  const gap = distance(e.pos, hero);
  const speed = ENEMIES.rei.speed * (gap > KING.far.distance ? KING.far.speed : 1);
  king.dir = towards(e.pos, hero);
  const advance = Math.max(0, Math.min(speed * dt, gap - RADIUS - HERO_RADIUS));
  e.pos.x += king.dir.x * advance;
  e.pos.z += king.dir.z * advance;
}

/** Runs along the lane. */
function rush(w: World, e: Enemy, dt: number): void {
  const king = w.king!;
  const { from, dir } = king;
  const run = (e.pos.x - from.x) * dir.x + (e.pos.z - from.z) * dir.z;
  const next = Math.min(king.length, run + KING.charge.speed * dt);
  e.pos.x = from.x + dir.x * next;
  e.pos.z = from.z + dir.z * next;
  if (king.struck) return;
  // Everything swept in this step counts, so the hero is never jumped over.
  const { x, z } = w.player.pos;
  const along = Math.min(next, Math.max(run, (x - from.x) * dir.x + (z - from.z) * dir.z));
  if (Math.hypot(x - from.x - dir.x * along, z - from.z - dir.z * along) > KING.charge.width / 2) return;
  king.struck = true;
  e.contactTimer = CONTACT_COOLDOWN;
  hurtHero(w, KING.charge.damage, false, 'investida');
}

/**
 * Whether the hero, running in a straight line, can still be outside every circle when it lands, the new one
 * even after taking a moment to notice it. A circle already too late to leave is lost either way.
 */
function hasWayOut(w: World, pos: Vec): boolean {
  const hero = w.player.pos;
  const { radius, fall } = KING.hangers;
  const open = w.hangers.filter((h) => h.radius - distance(hero, h.pos) < HERO.speed * h.left);
  for (let i = 0; i < WAYS; i++) {
    const angle = (i / WAYS) * Math.PI * 2;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const outside = (circle: Vec, size: number, time: number) => {
      const end = { x: hero.x + x * HERO.speed * time, z: hero.z + z * HERO.speed * time };
      return Math.hypot(end.x, end.z) <= ARENA_RADIUS && distance(end, circle) > size;
    };
    if (!outside(pos, radius, fall - NOTICE) || !outside(pos, radius, fall)) continue;
    if (open.every((h) => outside(h.pos, h.radius, h.left))) return true;
  }
  return false;
}

/**
 * Calls one hanger: the first of every three where the hero is heading, the others around there.
 * One that would close every way out is aimed somewhere else, or not called at all.
 */
function throwHanger(w: World, move: Vec, index: number): void {
  const { radius, fall, spread } = KING.hangers;
  const hero = w.player.pos;
  const length = Math.max(1, Math.hypot(move.x, move.z));
  const ahead = (HERO.speed * fall) / length;
  for (let i = 0; i < TRIES; i++) {
    const lead = index % 3 === 0 ? 1 : w.rng();
    const angle = w.rng() * Math.PI * 2;
    const off = index % 3 === 0 && !i ? 0 : spread * Math.sqrt(w.rng());
    const pos = {
      x: hero.x + move.x * ahead * lead + Math.cos(angle) * off,
      z: hero.z + move.z * ahead * lead + Math.sin(angle) * off,
    };
    if (!hasWayOut(w, pos)) continue;
    w.hangers.push({ id: w.nextId++, pos, radius, left: fall, time: fall });
    return;
  }
}

function updateHangers(w: World, dt: number): void {
  w.hangers = w.hangers.filter((hanger) => {
    hanger.left -= dt;
    if (hanger.left > EPSILON) return true;
    w.events.push({ type: 'hangerFell', pos: { ...hanger.pos }, radius: hanger.radius });
    if (distance(hanger.pos, w.player.pos) <= hanger.radius) hurtHero(w, KING.hangers.damage, false, 'cabide');
    return false;
  });
}

/** Creatures around it, in front of the doors. They cannot hurt while they are still coming out. */
function summon(w: World, e: Enemy): void {
  const { kind, count, countRage } = KING.summon;
  const total = w.king!.rage ? countRage : count;
  const ring = RADIUS + ENEMIES[kind].radius + 0.3;
  const { dir } = w.king!;
  const front = Math.atan2(dir.z, dir.x);
  for (let i = 0; i < total && w.enemies.length < SPAWN.maxAlive; i++) {
    const angle = front + ((i + 0.5) / total - 0.5) * SUMMON_ARC;
    const pos = { x: e.pos.x + Math.cos(angle) * ring, z: e.pos.z + Math.sin(angle) * ring };
    spawnEnemy(w, kind, pos).contactTimer = CONTACT_COOLDOWN;
  }
}

const rageDue = (w: World, e: Enemy) => !w.king!.rage && e.hp <= e.maxHp * KING.rage.at;

/** The roar, at half of its life and only once. Charging and dizzy are let to end first. */
function rage(w: World, e: Enemy): void {
  w.king!.rage = true;
  w.king!.toThrow = 0;
  startMove(w, e, 'furia');
}

/** What follows each move when its time is over. */
function finish(w: World, e: Enemy): void {
  const king = w.king!;
  switch (king.move) {
    case 'anda':
      return attack(w, e);
    case 'mira':
      return startMove(w, e, 'investe');
    case 'investe':
      if (king.charges > 0) {
        king.charges--;
        return startMove(w, e, 'mira');
      }
      return startMove(w, e, 'tonto');
    case 'tonto':
      return rageDue(w, e) ? rage(w, e) : startMove(w, e, 'anda');
    default:
      return startMove(w, e, 'anda');
  }
}

function touch(w: World, e: Enemy, dt: number): void {
  e.contactTimer = Math.max(0, e.contactTimer - dt);
  // Running and dizzy, it has no touch of its own: the charge has its blow, and dizzy is the time to hit it.
  const { move } = w.king!;
  if (move === 'investe' || move === 'tonto' || e.contactTimer > 0) return;
  if (distance(e.pos, w.player.pos) > RADIUS + HERO_RADIUS + 0.05) return;
  e.contactTimer = CONTACT_COOLDOWN;
  hurtHero(w, ENEMIES.rei.damage, true, 'toque:rei');
}

/** Runs the warning, the fall and the fight, on every step. */
export function updateKing(w: World, { move }: Intent, dt: number): void {
  if (w.kingStage === 'esperando') {
    if (w.time < KING.warnAt - EPSILON) return;
    const pos = fallPoint(w, KING.fall.distance, LIMIT);
    const left = Math.max(0, KING.arriveAt - w.time);
    w.kingStage = 'aviso';
    w.kingFall = { pos, left };
    w.events.push({ type: 'kingWarning', pos: { ...pos }, time: left });
    return;
  }
  if (w.kingStage === 'aviso') {
    w.kingFall!.left = Math.max(0, KING.arriveAt - w.time);
    if (w.time >= KING.arriveAt - EPSILON) arrive(w, w.kingFall!.pos);
    return;
  }
  if (w.kingReward) {
    w.kingReward.left -= dt;
    if (w.kingReward.left <= EPSILON) {
      dropReward(w, w.kingReward.pos);
      w.kingReward = null;
    }
    return;
  }
  const { king } = w;
  const e = king && w.enemies.find((enemy) => enemy.id === king.enemyId);
  if (!king || !e) return;
  updateHangers(w, dt);
  if (rageDue(w, e) && king.move !== 'mira' && king.move !== 'investe' && king.move !== 'tonto') rage(w, e);
  if (king.move === 'anda') walk(w, e, dt);
  king.left -= dt;
  if (king.move === 'investe') rush(w, e, dt);
  if (king.move === 'cabides') {
    king.throwTimer -= dt;
    if (king.toThrow > 0 && king.throwTimer <= EPSILON) {
      const count = king.rage ? KING.hangers.countRage : KING.hangers.count;
      throwHanger(w, move, count - king.toThrow);
      king.toThrow--;
      king.throwTimer += KING.hangers.every;
    }
  }
  // The doors burst open halfway through.
  const half = king.time / 2;
  if (king.move === 'invoca' && king.left <= half && king.left + dt > half) summon(w, e);
  touch(w, e, dt);
  if (king.left <= EPSILON) finish(w, e);
}

/** Pulled back inside the arena, like every item on the ground. */
export function onGround({ x, z }: Vec): Vec {
  const outside = Math.max(1, Math.hypot(x, z) / (ARENA_RADIUS - DROPS.scatter));
  return { x: x / outside, z: z / outside };
}

/** Splits an amount in piles of whole numbers, in a ring around pos. */
export function shower(w: World, kind: 'xp' | 'sucata', amount: number, pos: Vec, ring: number, piles: number): void {
  const start = w.rng() * Math.PI * 2;
  for (let i = 0; i < piles; i++) {
    const value = Math.floor(amount / piles) + (i < amount % piles ? 1 : 0);
    const angle = start + (i / piles) * Math.PI * 2;
    if (value) dropItem(w, kind, value, onGround({ x: pos.x + Math.cos(angle) * ring, z: pos.z + Math.sin(angle) * ring }));
  }
}

/** The fight is won: everything of his goes away, and the reward comes once he has fallen to pieces. */
export function defeatKing(w: World, e: Enemy): void {
  w.kingStage = 'derrotado';
  w.king = null;
  w.returns.reiDesmontado = w.time + ECHO.first;
  w.hangers = [];
  w.kingReward = { pos: { ...e.pos }, left: KING.reward.after };
  w.events.push({ type: 'kingDefeated', pos: { ...e.pos } });
}

/** The Rei's card with his chance, else a common one. */
function rewardCard(w: World): CardId {
  if (w.rng() < KING.reward.cardChance) return cardOf('rei', true);
  const common = ['bulim', 'novelo', 'relojim'] as const;
  return cardOf(common[Math.floor(w.rng() * common.length)], false);
}

/**
 * The match is won: what was still to fall, or his card not yet taken, goes to the hero at once, so a Rei
 * beaten in the last moments is not beaten for nothing. The card of a horde creature stays where it is.
 */
export function claimReward(w: World): void {
  if (w.kingReward) {
    w.kingReward = null;
    collect(w, { kind: 'carta', card: rewardCard(w), value: 0 });
    collect(w, { kind: 'sucata', value: KING.reward.sucata });
    return;
  }
  // Only his card has a wait.
  const his = w.drops.find((d) => d.kind === 'carta' && d.wait !== undefined);
  if (!his) return;
  w.drops = w.drops.filter((d) => d !== his);
  collect(w, his);
}

function dropReward(w: World, at: Vec): void {
  const { sucata, piles, cardAt, cardWait } = KING.reward;
  shower(w, 'xp', ENEMIES.rei.xp, at, 2, piles);
  shower(w, 'sucata', sucata, at, 3.2, piles);
  dropItem(w, 'pocao', DROPS.pocaoHeal, { x: at.x + 0.8, z: at.z });
  const card = rewardCard(w);
  // Beside the heap he leaves, on the hero's side, so it is not drawn over his face.
  const side = towards(at, w.player.pos);
  const pos = onGround({ x: at.x + side.x * cardAt, z: at.z + side.z * cardAt });
  dropItem(w, 'carta', 0, pos, card);
  // It is still in the air: without this a hero standing there would take a card never seen.
  w.drops.at(-1)!.wait = cardWait;
  w.events.push({ type: 'cardDrop', card, pos: { ...pos } });
  // His parcel falls to one side of the card. It has an id of its own, after those of the horde.
  const parcel = { x: at.x + side.x - side.z * cardAt, z: at.z + side.z + side.x * cardAt };
  dropParcel(w, parcel, PARCELS.reiBonus, -(PARCELS.max + 1));
}
