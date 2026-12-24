import { hurtHero } from './combat';
import {
  ARENA_RADIUS,
  CALM,
  CHAMPION,
  CONTACT_COOLDOWN,
  ENEMIES,
  ENEMY_HP_GROWTH_PER_MINUTE,
  HERO_RADIUS,
  isBoss,
  KING,
  SPAWN,
  VALETE,
} from './data';
import { Grid } from './grid';
import type { Enemy, EnemyKind, HordeKind, Vec, World } from './types';

const KINDS: HordeKind[] = ['bulim', 'novelo', 'relojim'];
const MAX_RADIUS = Math.max(...KINDS.map((k) => ENEMIES[k].radius));
/** Slack so that a creature resting against the hero still counts as touching. */
const CONTACT_SLACK = 0.05;
const SPAWN_TRIES = 8;

/** Scratch structure, rebuilt on every use, so it holds no match state. */
const grid = new Grid();

/** Creatures per second at time t. */
export function spawnRate(t: number): number {
  return SPAWN.baseRate + (SPAWN.ratePerMinute * t) / 60;
}

export function enemyHp(kind: EnemyKind, t: number): number {
  if (isBoss(kind)) return ENEMIES[kind].hp;
  return Math.round(ENEMIES[kind].hp * ENEMY_HP_GROWTH_PER_MINUTE ** (t / 60));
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
  e.hp = e.maxHp = e.maxHp * CHAMPION.hp;
  w.events.push({ type: 'championSpawn', enemyId: e.id, kind, pos: { ...pos } });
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

function spawn(w: World, dt: number): void {
  w.spawnBudget += spawnRate(w.time) * (w.king ? KING.spawnShare : 1) * dt;
  const unlocked = KINDS.filter((k) => w.time >= ENEMIES[k].unlockAt);
  for (; w.spawnBudget >= 1; w.spawnBudget--) {
    if (w.enemies.length >= SPAWN.maxAlive) continue; // the excess is discarded
    const kind = unlocked[Math.floor(w.rng() * unlocked.length)];
    const e = spawnEnemy(w, kind, spawnPoint(w));
    if (kind === 'bulim') e.calm = w.rng() < CALM.share;
  }
}

/** Walks towards the hero, stopping at touching distance. */
function chase(e: Enemy, hero: Vec, dt: number): void {
  const { speed, rest, dash, radius } = ENEMIES[e.kind];
  e.timer += dt;
  if (rest > 0 && e.timer % (rest + dash) < rest) return;
  const dx = hero.x - e.pos.x;
  const dz = hero.z - e.pos.z;
  const distance = Math.hypot(dx, dz);
  const advance = Math.min(speed * dt, distance - radius - HERO_RADIUS);
  if (advance <= 0) return;
  e.pos.x += (dx / distance) * advance;
  e.pos.z += (dz / distance) * advance;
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
    const radius = ENEMIES[a.kind].radius;
    for (const b of grid.query(a.pos, radius + MAX_RADIUS)) {
      if (b.id <= a.id) continue; // each pair once
      let dx = b.pos.x - a.pos.x;
      let dz = b.pos.z - a.pos.z;
      let distance = Math.hypot(dx, dz);
      const overlap = radius + ENEMIES[b.kind].radius - distance;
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

/** The Rei is not moved by anyone: whoever is in its way is the one that moves. */
function makeWay(w: World): void {
  const king = w.king && w.enemies.find((e) => e.id === w.king!.enemyId);
  if (!king) return;
  for (const e of w.enemies) {
    if (e === king) continue;
    const reach = ENEMIES[e.kind].radius + ENEMIES.rei.radius;
    let dx = e.pos.x - king.pos.x;
    let dz = e.pos.z - king.pos.z;
    if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue;
    let distance = Math.hypot(dx, dz);
    if (distance >= reach) continue;
    if (distance === 0) {
      dx = Math.cos(e.id);
      dz = Math.sin(e.id);
      distance = 1;
    }
    e.pos.x = king.pos.x + (dx / distance) * reach;
    e.pos.z = king.pos.z + (dz / distance) * reach;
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
  if (e.calm || e.contactTimer > 0 || player.hp <= 0) return;
  const { damage, radius } = ENEMIES[e.kind];
  const distance = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
  if (distance > radius + HERO_RADIUS + CONTACT_SLACK) return;
  e.contactTimer = CONTACT_COOLDOWN;
  hurtHero(w, damage, true);
}

/** Spawns, moves and separates the creatures, then applies contact damage. The Rei is left to king.ts. */
export function updateEnemies(w: World, dt: number): void {
  spawn(w, dt);
  const horde = w.king ? w.enemies.filter((e) => e.kind !== 'rei') : w.enemies;
  for (const e of horde) {
    if (e.calm) stroll(e, dt);
    else chase(e, w.player.pos, dt);
  }
  separate(horde);
  makeWay(w);
  for (const e of horde) {
    keepInArena(e);
    touch(w, e, dt);
  }
}
