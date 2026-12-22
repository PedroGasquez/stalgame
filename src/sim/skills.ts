import { hitEnemy, nearestEnemy } from './combat';
import { ARENA_RADIUS, DENSITY_RADIUS, ENEMIES, SKILL_STAT, SKILLS } from './data';
import { Grid } from './grid';
import type { Enemy, Intent, Vec, World, Zone, ZoneSkillId } from './types';

/** Absorbs floating-point drift when a timer reaches zero. */
const EPSILON = 1e-9;

/** Button skills, in the order of Intent.cast (Q, E). */
const BUTTONS: ZoneSkillId[] = ['chuvaDeBrasas', 'circuloDeVelas'];

/** Scratch structure, rebuilt on every use, so it holds no match state. */
const grid = new Grid();

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** Position of the creature in range of the hero with the most neighbours. */
export function densestTarget(w: World, range: number): Vec | null {
  const living = w.enemies.filter((e) => e.hp > 0);
  grid.rebuild(living);
  let best: Enemy | null = null;
  let bestCount = 0;
  for (const e of living) {
    if (distance(e.pos, w.player.pos) > range) continue;
    const count = grid.query(e.pos, DENSITY_RADIUS).length;
    if (count > bestCount) {
      best = e;
      bestCount = count;
    }
  }
  return best && { ...best.pos };
}

function ready(w: World, skill: ZoneSkillId | 'fagulhas'): boolean {
  return w.player.skills[skill] !== undefined && !w.player.cooldowns[skill];
}

function runCooldowns(w: World, dt: number): void {
  const { cooldowns } = w.player;
  for (const skill of Object.keys(cooldowns) as (keyof typeof cooldowns)[]) {
    const left = cooldowns[skill]! - dt;
    cooldowns[skill] = left > EPSILON ? left : 0;
  }
}

/** One hit of the burst in progress. A dead target is replaced by the nearest one. */
function strike(w: World): void {
  const burst = w.fagulhas!;
  let target = w.enemies.find((e) => e.id === burst.targetId && e.hp > 0) ?? null;
  target ??= nearestEnemy(w, w.player.pos, SKILLS.fagulhas.range);
  if (!target) {
    w.fagulhas = null;
    return;
  }
  burst.targetId = target.id;
  burst.total += hitEnemy(w, target, SKILLS.fagulhas.mult, SKILL_STAT, burst.total);
  burst.timer += SKILLS.fagulhas.interval;
  if (--burst.hitsLeft <= 0) w.fagulhas = null;
}

function updateFagulhas(w: World, dt: number): void {
  if (w.fagulhas) {
    w.fagulhas.timer -= dt;
    if (w.fagulhas.timer <= EPSILON) strike(w);
  }
  if (!ready(w, 'fagulhas')) return;
  const { range, hits, hitsPerLevel, cooldown } = SKILLS.fagulhas;
  const target = nearestEnemy(w, w.player.pos, range);
  if (!target) return;
  w.player.cooldowns.fagulhas = cooldown;
  const hitsLeft = hits + hitsPerLevel * (w.player.skills.fagulhas! - 1);
  w.fagulhas = { targetId: target.id, hitsLeft, timer: 0, total: 0 };
  strike(w);
}

/** Where the fireflies are now, evenly spaced around the hero. */
export function vagalumePositions(w: World): Vec[] {
  const level = w.player.skills.vagalumes;
  if (level === undefined) return [];
  const { count, countPerLevel, orbitRadius } = SKILLS.vagalumes;
  const total = count + countPerLevel * (level - 1);
  return Array.from({ length: total }, (_, i) => {
    const angle = w.vagalumes.angle + (i / total) * Math.PI * 2;
    return {
      x: w.player.pos.x + Math.cos(angle) * orbitRadius,
      z: w.player.pos.z + Math.sin(angle) * orbitRadius,
    };
  });
}

function updateVagalumes(w: World, dt: number): void {
  if (w.player.skills.vagalumes === undefined) return;
  const { turnSpeed, contactRadius, interval, mult } = SKILLS.vagalumes;
  const { hitTimers } = w.vagalumes;
  w.vagalumes.angle = (w.vagalumes.angle + turnSpeed * dt) % (Math.PI * 2);
  for (const id of Object.keys(hitTimers).map(Number)) {
    hitTimers[id] -= dt;
    if (hitTimers[id] <= EPSILON) delete hitTimers[id];
  }
  const fireflies = vagalumePositions(w);
  for (const e of w.enemies) {
    if (e.hp <= 0 || hitTimers[e.id] !== undefined) continue;
    const reach = ENEMIES[e.kind].radius + contactRadius;
    if (!fireflies.some((f) => distance(f, e.pos) <= reach)) continue;
    hitTimers[e.id] = interval;
    hitEnemy(w, e, mult, SKILL_STAT);
  }
}

/** Moves a creature away from the centre, stopping at the edge of the arena. */
function pushAway(e: Enemy, centre: Vec, amount: number): void {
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

function tickZone(w: World, zone: Zone): void {
  const { mult, multPerLevel, interval, push } = SKILLS[zone.skill];
  const level = w.player.skills[zone.skill] ?? 1;
  zone.tick += interval;
  for (const e of w.enemies) {
    if (e.hp <= 0 || distance(e.pos, zone.pos) > zone.radius) continue;
    hitEnemy(w, e, mult + multPerLevel * (level - 1), SKILL_STAT);
    if (push) pushAway(e, zone.pos, push);
  }
}

/** A zone that runs out does not tick again, so it hits duration / interval times. */
function updateZones(w: World, dt: number): void {
  for (const zone of w.zones) {
    zone.left -= dt;
    zone.tick -= dt;
    if (zone.left > EPSILON && zone.tick <= EPSILON) tickZone(w, zone);
  }
  w.zones = w.zones.filter((zone) => zone.left > EPSILON);
}

/** Where the skill would be cast now, or null without a target. */
function aim(w: World, skill: ZoneSkillId): Vec | null {
  const { range } = SKILLS[skill];
  if (skill === 'chuvaDeBrasas') return densestTarget(w, range);
  return nearestEnemy(w, w.player.pos, range) && { ...w.player.pos };
}

function cast(w: World, skill: ZoneSkillId): void {
  const pos = aim(w, skill);
  if (!pos) return; // the cooldown is kept for when there is a target
  const { cooldown, radius, duration } = SKILLS[skill];
  w.player.cooldowns[skill] = cooldown;
  w.events.push({ type: 'cast', skill, pos: { ...pos } });
  const zone: Zone = { skill, pos, radius, left: duration, tick: 0 };
  w.zones.push(zone);
  tickZone(w, zone); // the first tick happens on cast
}

/** Runs cooldowns, the effects in progress and the new casts. */
export function updateSkills(w: World, intent: Intent, dt: number): void {
  runCooldowns(w, dt);
  updateZones(w, dt);
  updateFagulhas(w, dt);
  updateVagalumes(w, dt);
  BUTTONS.forEach((skill, i) => {
    if (intent.cast[i] && ready(w, skill)) cast(w, skill);
  });
  // Creatures killed this step, by anything, are forgotten.
  for (const e of w.enemies) if (e.hp <= 0) delete w.vagalumes.hitTimers[e.id];
}
