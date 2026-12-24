import { hitEnemy, reach } from '../combat';
import { ARENA_RADIUS, CLASSES, ENEMIES, SKILLS } from '../data';
import { Grid } from '../grid';
import { cooldownOf } from '../items';
import type { BuffSkillId, ButtonSkillId, CastSum, Enemy, ProjectileSkillId, SkillId, Stat, Vec, World, Zone, ZoneSkillId } from '../types';

/** Absorbs floating-point drift when a timer reaches zero. */
export const EPSILON = 1e-9;

/** Scratch structure, rebuilt on every use, so it holds no match state. */
const grid = new Grid();

export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** Position of the creature in range of the hero with the most others within radius of it. */
export function densestTarget(w: World, range: number, radius: number): Vec | null {
  const living = w.enemies.filter((e) => e.hp > 0);
  grid.rebuild(living);
  let best: Enemy | null = null;
  let bestCount = 0;
  for (const e of living) {
    if (reach(e, w.player.pos) > range) continue;
    const count = grid.query(e.pos, radius).length;
    if (count > bestCount) {
      best = e;
      bestCount = count;
    }
  }
  return best && { ...best.pos };
}

/** Learned and not recharging. */
export function ready(w: World, skill: SkillId): boolean {
  return w.player.skills[skill] !== undefined && !w.player.cooldowns[skill];
}

/** The attribute that scales everything the hero does in the current class. */
export const mainStat = (w: World): Stat => CLASSES[w.player.classId].stat;

export function runCooldowns(w: World, dt: number): void {
  const { cooldowns } = w.player;
  for (const skill of Object.keys(cooldowns) as (keyof typeof cooldowns)[]) {
    const left = cooldowns[skill]! - dt;
    cooldowns[skill] = left > EPSILON ? left : 0;
  }
}

/** Moves a creature away from the centre, stopping at the edge of the arena. */
export function pushAway(e: Enemy, centre: Vec, amount: number): void {
  if (e.kind === 'rei') return;
  let dx = e.pos.x - centre.x;
  let dz = e.pos.z - centre.z;
  let length = Math.hypot(dx, dz);
  if (length === 0) {
    // Exactly on the centre: any direction will do, as long as it is deterministic.
    dx = Math.cos(e.id);
    dz = Math.sin(e.id);
    length = 1;
  }
  const x = e.pos.x + (dx / length) * amount;
  const z = e.pos.z + (dz / length) * amount;
  const outside = Math.max(1, Math.hypot(x, z) / ARENA_RADIUS);
  e.pos.x = x / outside;
  e.pos.z = z / outside;
}

/** Adds what one blow of a cast did to its total, and tells the view when it grew. */
export function addToCast(w: World, cast: CastSum, skill: ButtonSkillId, pos: Vec, amount: number): void {
  if (!amount) return;
  cast.total += amount;
  w.events.push({ type: 'castTotal', castId: cast.castId, skill, pos: { ...pos }, total: cast.total });
}

export function tickZone(w: World, zone: Zone): void {
  const { mult, multPerLevel, interval, push } = SKILLS[zone.skill];
  const level = w.player.skills[zone.skill] ?? 1;
  zone.tick += interval;
  let dealt = 0;
  for (const e of w.enemies) {
    if (e.hp <= 0 || reach(e, zone.pos) > zone.radius) continue;
    dealt += hitEnemy(w, e, mult + multPerLevel * (level - 1), mainStat(w));
    if (push) pushAway(e, zone.pos, push);
  }
  addToCast(w, zone, zone.skill, zone.pos, dealt);
}

/** A zone that runs out does not tick again, so it hits duration / interval times. */
export function updateZones(w: World, dt: number): void {
  for (const zone of w.zones) {
    zone.left -= dt;
    zone.tick -= dt;
    if (zone.left > EPSILON && zone.tick <= EPSILON) tickZone(w, zone);
  }
  w.zones = w.zones.filter((zone) => zone.left > EPSILON);
}

/** Leaves a zone on the ground, which hurts for the first time right away. */
export function placeZone(w: World, skill: ZoneSkillId, pos: Vec): void {
  const { radius, duration } = SKILLS[skill];
  const zone: Zone = { skill, pos, radius, left: duration, tick: 0, castId: w.nextId++, total: 0 };
  w.zones.push(zone);
  tickZone(w, zone);
}

/** Starts the cooldown of a skill and tells the view where it went off. dir only for the ones that are aimed. */
export function announce(w: World, skill: Exclude<SkillId, 'vagalumes'>, pos: Vec, dir?: Vec): void {
  w.player.cooldowns[skill] = cooldownOf(w.player, skill);
  w.events.push({ type: 'cast', skill, pos: { ...pos }, ...(dir && { dir: { ...dir } }) });
}

/** Throws something that goes through creatures, from the hero. angle is atan2(z, x). */
export function throwProjectile(w: World, skill: ProjectileSkillId, angle: number): void {
  const dir = { x: Math.cos(angle), z: Math.sin(angle) };
  w.projectiles.push({ id: w.nextId++, skill, pos: { ...w.player.pos }, dir, left: SKILLS[skill].range, hit: [] });
}

/**
 * Moves what is flying. Each projectile hits a creature once, anywhere along the path
 * flown in the step, so a fast one skips nobody. What is behind its start is left alone.
 */
export function updateProjectiles(w: World, dt: number): void {
  for (const p of w.projectiles) {
    const { speed, radius, mult, multPerLevel } = SKILLS[p.skill];
    const level = w.player.skills[p.skill] ?? 1;
    const flown = Math.min(p.left, speed * dt);
    for (const e of w.enemies) {
      if (e.hp <= 0) continue;
      const dx = e.pos.x - p.pos.x;
      const dz = e.pos.z - p.pos.z;
      const ahead = dx * p.dir.x + dz * p.dir.z;
      if (ahead < 0) continue;
      const aside = dx * p.dir.z - dz * p.dir.x;
      const beyond = Math.max(0, ahead - flown);
      if (Math.hypot(aside, beyond) > radius + ENEMIES[e.kind].radius || p.hit.includes(e.id)) continue;
      p.hit.push(e.id);
      hitEnemy(w, e, mult + multPerLevel * (level - 1), mainStat(w));
    }
    p.pos.x += p.dir.x * flown;
    p.pos.z += p.dir.z * flown;
    p.left -= flown;
  }
  w.projectiles = w.projectiles.filter((p) => p.left > EPSILON);
}

/** Hits every creature that touches a circle, pushes it away from the centre and returns the damage dealt. */
export function hitAround(w: World, centre: Vec, radius: number, mult: number, push = 0): number {
  let dealt = 0;
  for (const e of w.enemies) {
    if (e.hp <= 0 || distance(e.pos, centre) > radius + ENEMIES[e.kind].radius) continue;
    dealt += hitEnemy(w, e, mult, mainStat(w));
    if (push) pushAway(e, centre, push);
  }
  return dealt;
}

export const buffActive = (w: World, skill: BuffSkillId): boolean => (w.buffs[skill] ?? 0) > 0;

export function runBuffs(w: World, dt: number): void {
  for (const skill of Object.keys(w.buffs) as BuffSkillId[]) {
    const left = w.buffs[skill]! - dt;
    w.buffs[skill] = left > EPSILON ? left : 0;
  }
}
