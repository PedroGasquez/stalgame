import { damageTaken } from './combat';
import {
  ARENA_RADIUS,
  CALM,
  CONTACT_COOLDOWN,
  ENEMIES,
  ENEMY_HP_GROWTH_PER_MINUTE,
  HERO_RADIUS,
  SPAWN,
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
  return Math.round(ENEMIES[kind].hp * ENEMY_HP_GROWTH_PER_MINUTE ** (t / 60));
}

export function spawnEnemy(w: World, kind: EnemyKind, pos: Vec): Enemy {
  const hp = enemyHp(kind, w.time);
  const enemy: Enemy = { id: w.nextId++, kind, pos, hp, maxHp: hp, timer: 0, contactTimer: 0, calm: false };
  w.enemies.push(enemy);
  return enemy;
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
  w.spawnBudget += spawnRate(w.time) * dt;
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
  const amount = damage * damageTaken(w);
  player.hp = Math.max(0, player.hp - amount);
  w.events.push({ type: 'playerHit', amount });
}

/** Spawns, moves and separates the creatures, then applies contact damage. */
export function updateEnemies(w: World, dt: number): void {
  spawn(w, dt);
  for (const e of w.enemies) {
    if (e.calm) stroll(e, dt);
    else chase(e, w.player.pos, dt);
  }
  separate(w.enemies);
  for (const e of w.enemies) {
    keepInArena(e);
    touch(w, e, dt);
  }
}
