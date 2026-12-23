import { hitEnemy, nearestEnemy } from '../combat';
import { ENEMIES, SKILLS } from '../data';
import type { ButtonSkillId, Vec, World } from '../types';
import { announce, densestTarget, distance, EPSILON, mainStat, placeZone, ready } from './shared';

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
  burst.total += hitEnemy(w, target, SKILLS.fagulhas.mult, mainStat(w), burst.total);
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
    hitEnemy(w, e, mult, mainStat(w));
  }
}

/** The automatic skills, on every step. */
export function updateMago(w: World, dt: number): void {
  updateFagulhas(w, dt);
  updateVagalumes(w, dt);
}

/** Casts a button skill. Without a target nothing happens and the cooldown is kept. */
export function castMago(w: World, skill: ButtonSkillId): void {
  if (skill !== 'chuvaDeBrasas' && skill !== 'circuloDeVelas') return;
  const { range, radius } = SKILLS[skill];
  const near = () => nearestEnemy(w, w.player.pos, range) && { ...w.player.pos };
  const pos = skill === 'chuvaDeBrasas' ? densestTarget(w, range, radius) : near();
  if (!pos) return;
  announce(w, skill, pos);
  placeZone(w, skill, pos);
}
