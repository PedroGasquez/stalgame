import { hurtByHer, hurtHero } from './combat';
import {
  ARENA_RADIUS,
  CALM,
  CHAMPION,
  CONTACT_COOLDOWN,
  ENEMIES,
  ENEMY_HP_GROWTH_PER_MINUTE,
  hardness,
  HERO,
  HERO_RADIUS,
  HIS_LANE,
  HORDE_DAMAGE_GROWTH,
  isBoss,
  isEcho,
  KING,
  laneOf,
  leapOf,
  LEBRE,
  LEVEL_PUSH,
  PUDDLE,
  PUPPET,
  radiusOf,
  SOPEIRA,
  SPAWN,
  VALETE,
} from './data';
import { Grid } from './grid';
import type { EchoKind, Enemy, EnemyKind, HordeKind, Vec, World } from './types';

/** The ones that come by the spawn rate. */
const KINDS: HordeKind[] = ['bulim', 'novelo', 'relojim'];
/** Those with a move of their own come each at its own pace. */
const SPECIAL = { valete: VALETE, lebre: LEBRE, sopeira: SOPEIRA };
const ALL_KINDS: HordeKind[] = [...KINDS, 'valete', 'lebre', 'sopeira'];
const ECHOES: EchoKind[] = ['fiapoDesfiada', 'reiDesmontado'];
const MAX_RADIUS = Math.max(...ALL_KINDS.map((k) => ENEMIES[k].radius)) * CHAMPION.size;
/** The biggest body of most of the crowd. */
const COMMON_RADIUS = ENEMIES.relojim.radius;
/** Slack so that a creature resting against the hero still counts as touching. */
const CONTACT_SLACK = 0.05;
const SPAWN_TRIES = 8;
const EPSILON = 1e-9;

/** Scratch structure, rebuilt on every use, so it holds no match state. */
const grid = new Grid();

/** Creatures per second at time t. */
export function spawnRate(t: number): number {
  return SPAWN.baseRate + (SPAWN.ratePerMinute * hardness(t)) / 60;
}

export function enemyHp(kind: EnemyKind, t: number): number {
  if (isBoss(kind)) return ENEMIES[kind].hp;
  return Math.round(ENEMIES[kind].hp * ENEMY_HP_GROWTH_PER_MINUTE ** (hardness(t) / 60));
}

export function spawnEnemy(w: World, kind: EnemyKind, pos: Vec): Enemy {
  const hp = enemyHp(kind, w.time);
  const enemy: Enemy = {
    id: w.nextId++, kind, pos, hp, maxHp: hp, timer: 0, contactTimer: 0, calm: false,
    champion: false, phase: 'anda', left: 0, time: 0, aim: { x: 0, z: 0 }, from: { x: 0, z: 0 },
    row: 0, struck: false, bound: 0,
  };
  w.enemies.push(enemy);
  return enemy;
}

/** A crowned creature of this kind. */
export function spawnChampion(w: World, kind: HordeKind, pos: Vec): Enemy {
  const e = spawnEnemy(w, kind, pos);
  e.champion = true;
  if (kind === 'valete') e.row = e.id;
  e.hp = e.maxHp = e.maxHp * CHAMPION.hp;
  w.events.push({ type: 'championSpawn', enemyId: e.id, kind, pos: { ...pos } });
  return e;
}

/** A beaten boss, back and small. */
export function spawnEcho(w: World, kind: EchoKind, pos: Vec): Enemy {
  const e = spawnEnemy(w, kind, pos);
  w.returns[kind] = null;
  w.events.push({ type: 'echoSpawn', enemyId: e.id, kind, pos: { ...pos } });
  return e;
}

/** A marching row of valetes, side by side, centred on pos and facing the hero. */
export function spawnRow(w: World, pos: Vec): Enemy[] {
  const { x, z } = w.player.pos;
  const length = Math.hypot(x - pos.x, z - pos.z) || 1;
  const side = { x: -(z - pos.z) / length, z: (x - pos.x) / length };
  const row = w.nextId++;
  return Array.from({ length: VALETE.row }, (_, i) => {
    const off = (i - (VALETE.row - 1) / 2) * VALETE.spacing;
    const e = spawnEnemy(w, 'valete', { x: pos.x + side.x * off, z: pos.z + side.z * off });
    e.row = row;
    return e;
  });
}

/** The calm Bulins strolling around the hero when a match starts. */
export function spawnCalm(w: World): void {
  const { x, z } = w.player.pos;
  for (let i = 0; i < CALM.atStart; i++) {
    const angle = w.rng() * Math.PI * 2;
    const distance = CALM.minDistance + (CALM.maxDistance - CALM.minDistance) * w.rng();
    spawnEnemy(w, 'bulim', { x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance }).calm = true;
  }
}

/** A point on the ring around the hero that lies inside the arena. */
function spawnPoint(w: World): Vec {
  const hero = w.player.pos;
  const distance = SPAWN.minDistance + (SPAWN.maxDistance - SPAWN.minDistance) * w.rng();
  for (let i = 0; i < SPAWN_TRIES; i++) {
    const angle = w.rng() * Math.PI * 2;
    const x = hero.x + Math.cos(angle) * distance;
    const z = hero.z + Math.sin(angle) * distance;
    if (Math.hypot(x, z) <= ARENA_RADIUS) return { x, z };
  }
  // Only reachable near the edge: the point towards the centre is always inside.
  const scale = 1 - distance / Math.hypot(hero.x, hero.z);
  return { x: hero.x * scale, z: hero.z * scale };
}

/** Share of the usual pace at which the horde comes: less while a boss lives. */
const pace = (w: World) => (w.king ? KING.spawnShare : w.puppet ? PUPPET.spawnShare : 1);

function spawn(w: World, dt: number): void {
  w.spawnBudget += spawnRate(w.time) * pace(w) * dt;
  const unlocked = KINDS.filter((k) => w.time >= ENEMIES[k].unlockAt);
  for (; w.spawnBudget >= 1; w.spawnBudget--) {
    if (w.enemies.length >= SPAWN.maxAlive) continue; // the excess is discarded
    const kind = unlocked[Math.floor(w.rng() * unlocked.length)];
    const e = spawnEnemy(w, kind, spawnPoint(w));
    if (kind === 'bulim') e.calm = w.rng() < CALM.share;
  }
}

/** Beaten bosses, rows of valetes, lebres, sopeiras and champions, each when its time comes. */
function spawnOwnPace(w: World): void {
  // A boss fight has the floor to itself: they wait.
  if (w.king || w.puppet || w.kingFall || w.puppetFall) return;
  for (const kind of ECHOES) {
    const due = w.returns[kind];
    if (due !== null && w.time >= due && w.enemies.length < SPAWN.maxAlive) spawnEcho(w, kind, spawnPoint(w));
  }
  for (const kind of ['valete', 'lebre', 'sopeira'] as const) {
    if (w.time < w.next[kind]) continue;
    const { every, faster, least, most } = SPECIAL[kind];
    const minutes = (hardness(w.time) - ENEMIES[kind].unlockAt) / 60;
    w.next[kind] = w.time + Math.max(least, every - faster * minutes) / pace(w);
    const alive = w.enemies.reduce((n, e) => n + (e.kind === kind ? 1 : 0), 0);
    const size = kind === 'valete' ? VALETE.row : 1;
    if (alive + size > most || w.enemies.length + size > SPAWN.maxAlive) continue;
    if (kind === 'valete') spawnRow(w, spawnPoint(w));
    else spawnEnemy(w, kind, spawnPoint(w));
  }
  if (w.time < w.next.champion || w.enemies.length >= SPAWN.maxAlive) return;
  const { from, to } = CHAMPION.gap;
  w.next.champion = w.time + from + (to - from) * w.rng();
  const unlocked = ALL_KINDS.filter((k) => w.time >= ENEMIES[k].unlockAt);
  spawnChampion(w, unlocked[Math.floor(w.rng() * unlocked.length)], spawnPoint(w));
}

const gapTo = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** Walks towards the hero, stopping at touching distance. */
function chase(e: Enemy, hero: Vec, dt: number): void {
  const { speed, rest, dash } = ENEMIES[e.kind];
  e.timer += dt;
  if (rest > 0 && e.timer % (rest + dash) < rest) return;
  const dx = hero.x - e.pos.x;
  const dz = hero.z - e.pos.z;
  const distance = Math.hypot(dx, dz);
  const pull = e.bound > 0 ? PUPPET.bind.speed : 1;
  const advance = Math.min(speed * pull * dt, distance - radiusOf(e) - HERO_RADIUS);
  if (advance <= 0) return;
  e.pos.x += (dx / distance) * advance;
  e.pos.z += (dz / distance) * advance;
}

function setPhase(e: Enemy, phase: Enemy['phase'], time: number): void {
  e.phase = phase;
  e.time = e.left = time;
}

/** What a blow of this creature takes. */
const grown = (w: World) =>
  1 + HORDE_DAMAGE_GROWTH.perMinute * Math.max(0, (hardness(w.time) - HORDE_DAMAGE_GROWTH.from) / 60);
const blow = (w: World, e: Enemy, damage: number) => damage * grown(w) * (e.champion ? CHAMPION.damage : 1);

/** Says in an event that this is a boss that came back. */
const echo = ({ kind }: Enemy) => (isEcho(kind) ? { echo: kind } : {});

/** Stops and aims: the lane is on the floor for `time` seconds, and then it dashes along it. */
export function aimLane(w: World, e: Enemy, dir: Vec, time: number): void {
  setPhase(e, 'mira', time);
  e.aim = { ...dir };
  e.from = { ...e.pos };
  e.struck = false;
  w.events.push({
    type: 'lanceAim', enemyId: e.id, row: e.row, pos: { ...e.pos }, dir: { ...dir },
    length: laneOf(e.kind).length, width: laneOf(e.kind).width * (e.champion ? CHAMPION.size : 1), time, ...echo(e),
  });
}

/** The row walks as one towards the hero, each back to its place in it. */
function march(w: World, row: Enemy[], dt: number): void {
  const centre = { x: 0, z: 0 };
  for (const e of row) {
    centre.x += e.pos.x / row.length;
    centre.z += e.pos.z / row.length;
  }
  const hero = w.player.pos;
  const distance = gapTo(centre, hero) || 1;
  const dir = { x: (hero.x - centre.x) / distance, z: (hero.z - centre.z) / distance };
  if (distance <= VALETE.at) {
    for (const e of row) aimLane(w, e, dir, VALETE.aim);
    return;
  }
  // Side by side, in the order they were born.
  row.forEach((e, i) => {
    const off = (i - (row.length - 1) / 2) * VALETE.spacing;
    const settle = Math.min(1, 2 * dt);
    const step = ENEMIES.valete.speed * (e.bound > 0 ? PUPPET.bind.speed : 1) * dt;
    e.timer += dt;
    e.pos.x += dir.x * step + (centre.x - dir.z * off - e.pos.x) * settle;
    e.pos.z += dir.z * step + (centre.z + dir.x * off - e.pos.z) * settle;
  });
}

/** The dash along the lane: everything swept in this step counts, and a row hurts only once. */
function lunge(w: World, e: Enemy, row: Enemy[], dt: number): void {
  const { dashSpeed, width, damage } = laneOf(e.kind);
  const before = { ...e.pos };
  const move = dashSpeed * Math.min(dt, e.left);
  e.pos.x += e.aim.x * move;
  e.pos.z += e.aim.z * move;
  if (e.struck) return;
  const hero = w.player.pos;
  const along = Math.min(move, Math.max(0, (hero.x - before.x) * e.aim.x + (hero.z - before.z) * e.aim.z));
  const off = Math.hypot(hero.x - before.x - e.aim.x * along, hero.z - before.z - e.aim.z * along);
  if (off > (width / 2) * (e.champion ? CHAMPION.size : 1)) return;
  for (const other of row) other.struck = true;
  e.contactTimer = CONTACT_COOLDOWN;
  if (e.kind === 'valete' || isEcho(e.kind)) hurtHero(w, blow(w, e, damage), false, e.kind === 'valete' ? 'avanco' : 'avancoDoRei');
  else hurtByHer(w, PUPPET.bind.share, 'presas');
}

function updateRows(w: World, horde: Enemy[], dt: number): void {
  const rows = new Map<number, Enemy[]>();
  for (const e of horde) {
    if (e.kind !== 'valete' || e.hp <= 0) continue;
    const row = rows.get(e.row);
    if (row) row.push(e);
    else rows.set(e.row, [e]);
  }
  for (const row of rows.values()) {
    if (row[0].phase === 'anda') {
      march(w, row, dt);
      continue;
    }
    for (const e of row) runLane(w, e, row, dt);
  }
  // Those Dona Fiapo sent charging, who share one blow.
  const bound = horde.filter((e) => e.kind !== 'valete' && e.kind !== 'lebre' && !isEcho(e.kind) && e.phase !== 'anda' && e.hp > 0);
  for (const e of bound) runLane(w, e, bound, dt);
}

/** The Rei that came back: he walks, and from close enough charges along his lane. */
function charge(w: World, e: Enemy, dt: number): void {
  if (e.phase !== 'anda') return runLane(w, e, [e], dt);
  const hero = w.player.pos;
  chase(e, hero, dt);
  const { at, aim, pause } = HIS_LANE;
  const gap = gapTo(e.pos, hero);
  if (e.timer < pause || gap > at || gap === 0) return;
  e.timer = 0;
  aimLane(w, e, { x: (hero.x - e.pos.x) / gap, z: (hero.z - e.pos.z) / gap }, aim);
}

/** Aim, dash and rest. group: whoever is hurt for, once. */
function runLane(w: World, e: Enemy, group: Enemy[], dt: number): void {
  const { length, dashSpeed, rest } = laneOf(e.kind);
  if (e.phase === 'avanca') lunge(w, e, group, dt);
  e.left -= dt;
  if (e.left > EPSILON) return;
  if (e.phase === 'mira') {
    const time = length / dashSpeed;
    setPhase(e, 'avanca', time);
    w.events.push({
      type: 'lanceDash', enemyId: e.id, row: e.row, pos: { ...e.pos }, dir: { ...e.aim }, length, time, ...echo(e),
    });
  } else if (e.phase === 'avanca') setPhase(e, 'para', rest);
  else {
    setPhase(e, 'anda', 0);
    // A moment to step away from the one that ran at the hero.
    if (e.kind !== 'valete') e.contactTimer = CONTACT_COOLDOWN;
  }
}

/** Walks up, shows the circle, crouches, flies and rests. move: where the hero is walking. */
function leap(w: World, e: Enemy, move: Vec, dt: number): void {
  const hero = w.player.pos;
  const spec = leapOf(e.kind);
  const radius = spec.radius * (e.champion ? CHAMPION.size : 1);
  if (e.phase === 'anda') {
    chase(e, hero, dt);
    if (e.timer < spec.pause || gapTo(e.pos, hero) > spec.range) return;
    const ahead = (HERO.speed * spec.lead * w.rng()) / Math.max(1, Math.hypot(move.x, move.z));
    const x = hero.x + move.x * ahead;
    const z = hero.z + move.z * ahead;
    const outside = Math.max(1, Math.hypot(x, z) / ARENA_RADIUS);
    e.aim = { x: x / outside, z: z / outside };
    e.from = { ...e.pos };
    setPhase(e, 'salta', spec.warn);
    w.events.push({ type: 'leapAim', enemyId: e.id, pos: { ...e.aim }, from: { ...e.from }, radius, time: spec.warn, ...echo(e) });
    return;
  }
  e.left -= dt;
  if (e.phase === 'descansa') {
    if (e.left > EPSILON) return;
    e.timer = 0;
    setPhase(e, 'anda', 0);
    if (isEcho(e.kind)) e.contactTimer = CONTACT_COOLDOWN;
    return;
  }
  if (e.left < spec.flight) {
    const share = 1 - Math.max(0, e.left) / spec.flight;
    e.pos.x = e.from.x + (e.aim.x - e.from.x) * share;
    e.pos.z = e.from.z + (e.aim.z - e.from.z) * share;
  }
  if (e.left > EPSILON) return;
  setPhase(e, 'descansa', spec.rest);
  w.events.push({ type: 'leapLand', enemyId: e.id, pos: { ...e.pos }, radius, ...echo(e) });
  if (gapTo(e.pos, hero) <= radius) hurtHero(w, blow(w, e, spec.damage), false, e.kind === 'lebre' ? 'salto' : 'saltoDela');
}

/** Slow, and every so often it leaves a puddle where it is. */
function simmer(w: World, e: Enemy, dt: number): void {
  const before = Math.floor(e.timer / SOPEIRA.puddle);
  chase(e, w.player.pos, dt);
  if (Math.floor(e.timer / SOPEIRA.puddle) === before || w.puddles.length >= PUDDLE.most) return;
  addPuddle(w, e.pos, PUDDLE.radius * (e.champion ? CHAMPION.size : 1));
}

export function addPuddle(w: World, at: Vec, radius: number): void {
  const puddle = { id: w.nextId++, pos: { ...at }, radius, left: PUDDLE.time, time: PUDDLE.time };
  w.puddles.push(puddle);
  w.events.push({ type: 'puddle', id: puddle.id, pos: { ...at }, radius, time: PUDDLE.time });
}

/** A puddle hurts once it boils, and two of them hurt no more than one. */
function updatePuddles(w: World, dt: number): void {
  w.puddleTimer = Math.max(0, w.puddleTimer - dt);
  if (!w.puddles.length) return;
  for (const p of w.puddles) p.left -= dt;
  w.puddles = w.puddles.filter((p) => p.left > EPSILON);
  if (w.puddleTimer > EPSILON) return;
  const hero = w.player.pos;
  if (!w.puddles.some((p) => p.left <= p.time - PUDDLE.arm && gapTo(p.pos, hero) <= p.radius)) return;
  w.puddleTimer = PUDDLE.every;
  hurtHero(w, PUDDLE.damage * grown(w), false, 'poca');
}

/** In the air or on its lane, a creature is moved by nobody else. */
const committed = (e: Enemy) => e.phase === 'mira' || e.phase === 'avanca' || e.phase === 'salta';

/** The push of a level up: whoever is near slides away from the hero. */
function levelPush(w: World, horde: Enemy[], dt: number): void {
  const { push } = w;
  if (!push) return;
  const { radius, distance, time } = LEVEL_PUSH;
  const hero = w.player.pos;
  if (!push.started) {
    push.started = true;
    w.events.push({ type: 'levelPush', pos: { ...hero }, radius, time });
  }
  const step = (distance / time) * Math.min(dt, push.left);
  push.left -= dt;
  if (push.left <= EPSILON) w.push = null;
  for (const e of horde) {
    if (committed(e)) continue;
    const gap = gapTo(e.pos, hero);
    if (gap > radius || gap === 0) continue;
    e.pos.x += ((e.pos.x - hero.x) / gap) * step;
    e.pos.z += ((e.pos.z - hero.z) / gap) * step;
  }
}

/** A slow walk, on a heading of its own that keeps turning. Near the edge it turns back. */
function stroll(e: Enemy, dt: number): void {
  e.timer += dt;
  const angle = e.id * 2.4 + 2 * Math.sin(e.timer * 0.3 + e.id);
  let x = Math.cos(angle);
  let z = Math.sin(angle);
  if (Math.hypot(e.pos.x, e.pos.z) > ARENA_RADIUS - 2 && x * e.pos.x + z * e.pos.z > 0) {
    x = -x;
    z = -z;
  }
  e.pos.x += x * CALM.speed * dt;
  e.pos.z += z * CALM.speed * dt;
}

/** Pushes overlapping creatures apart, half of the overlap each. */
function separate(enemies: Enemy[]): void {
  grid.rebuild(enemies);
  for (const a of enemies) {
    const radius = radiusOf(a);
    const big = radius > COMMON_RADIUS;
    // The few big ones look farther, so that the crowd does not have to.
    for (const b of grid.query(a.pos, radius + (big ? MAX_RADIUS : COMMON_RADIUS))) {
      // Each pair once: by the big one of the two, else by the older.
      if (big === radiusOf(b) > COMMON_RADIUS ? b.id <= a.id : !big) continue;
      let dx = b.pos.x - a.pos.x;
      let dz = b.pos.z - a.pos.z;
      let distance = Math.hypot(dx, dz);
      const overlap = radius + radiusOf(b) - distance;
      if (overlap <= 0) continue;
      if (distance === 0) {
        // Exactly stacked: any direction will do, as long as it is deterministic.
        dx = Math.cos(b.id);
        dz = Math.sin(b.id);
        distance = 1;
      }
      const push = overlap / 2 / distance;
      a.pos.x -= dx * push;
      a.pos.z -= dz * push;
      b.pos.x += dx * push;
      b.pos.z += dz * push;
    }
  }
}

/** A boss is not moved by anyone: whoever is in its way is the one that moves. */
function makeWay(w: World): void {
  const fight = w.king ?? w.puppet;
  const boss = fight && w.enemies.find((e) => e.id === fight.enemyId);
  // In the air over the hero, she pushes no one.
  if (!boss || w.puppet?.move === 'sobe') return;
  for (const e of w.enemies) {
    if (e === boss) continue;
    const reach = radiusOf(e) + radiusOf(boss);
    let dx = e.pos.x - boss.pos.x;
    let dz = e.pos.z - boss.pos.z;
    if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue;
    let distance = Math.hypot(dx, dz);
    if (distance >= reach) continue;
    if (distance === 0) {
      dx = Math.cos(e.id);
      dz = Math.sin(e.id);
      distance = 1;
    }
    e.pos.x = boss.pos.x + (dx / distance) * reach;
    e.pos.z = boss.pos.z + (dz / distance) * reach;
  }
}

function keepInArena(e: Enemy): void {
  const outside = Math.hypot(e.pos.x, e.pos.z) / ARENA_RADIUS;
  if (outside > 1) {
    e.pos.x /= outside;
    e.pos.z /= outside;
  }
}

function touch(w: World, e: Enemy, dt: number): void {
  e.contactTimer = Math.max(0, e.contactTimer - dt);
  const { player } = w;
  // Dashing and leaping have their own blow. One that charged for Dona Fiapo ends on top of the hero: it is
  // harmless while it rests.
  if (e.calm || e.contactTimer > 0 || player.hp <= 0 || e.phase === 'avanca' || e.phase === 'salta') return;
  if (e.phase === 'para' && e.kind !== 'valete') return;
  // The same for Dona Fiapo back from the air: her fall was the blow.
  if (e.phase === 'descansa' && isEcho(e.kind)) return;
  const distance = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
  if (distance > radiusOf(e) + HERO_RADIUS + CONTACT_SLACK) return;
  e.contactTimer = CONTACT_COOLDOWN;
  hurtHero(w, blow(w, e, ENEMIES[e.kind].damage), true, `toque:${e.kind}`);
}

/** Spawns, moves and separates the creatures, then applies contact damage. The bosses are left to their files. */
export function updateEnemies(w: World, dt: number, move: Vec = { x: 0, z: 0 }): void {
  spawn(w, dt);
  spawnOwnPace(w);
  const horde = w.king || w.puppet ? w.enemies.filter((e) => !isBoss(e.kind)) : w.enemies;
  for (const e of horde) {
    if (e.bound > 0) e.bound = Math.max(0, e.bound - dt);
    if (e.calm) stroll(e, dt);
    else if (e.kind === 'lebre' || e.kind === 'fiapoDesfiada') leap(w, e, move, dt);
    else if (e.kind === 'reiDesmontado') charge(w, e, dt);
    else if (e.kind === 'valete' || e.phase !== 'anda') continue; // moved by its lane
    else if (e.kind === 'sopeira') simmer(w, e, dt);
    else chase(e, w.player.pos, dt);
  }
  updateRows(w, horde, dt);
  levelPush(w, horde, dt);
  separate(horde.some(committed) ? horde.filter((e) => !committed(e)) : horde);
  makeWay(w);
  for (const e of horde) {
    keepInArena(e);
    touch(w, e, dt);
  }
  updatePuddles(w, dt);
}
