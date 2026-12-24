import { nearestEnemy } from '../combat';
import { ENEMIES, SKILLS } from '../data';
import type { ButtonSkillId, Vec, World } from '../types';
import { addToCast, announce, buffActive, distance, EPSILON, hitAround, ready, throwProjectile } from './shared';

/** Damage multiplier of a skill at the level the hero has it. */
function multOf(w: World, skill: 'redemoinho' | 'pancada' | 'muralha'): number {
  const { mult, multPerLevel } = SKILLS[skill];
  return mult + multPerLevel * ((w.player.skills[skill] ?? 1) - 1);
}

function updateRedemoinho(w: World): void {
  if (!ready(w, 'redemoinho')) return;
  const { pos } = w.player;
  const { radius, push } = SKILLS.redemoinho;
  // By the body, like the hit itself.
  if (!w.enemies.some((e) => e.hp > 0 && distance(e.pos, pos) <= radius + ENEMIES[e.kind].radius)) return;
  announce(w, 'redemoinho', pos);
  hitAround(w, pos, radius, multOf(w, 'redemoinho'), push);
}

function updateCorteDeVento(w: World): void {
  if (!ready(w, 'corteDeVento')) return;
  const { pos } = w.player;
  const target = nearestEnemy(w, pos, SKILLS.corteDeVento.range);
  if (!target) return;
  const angle = Math.atan2(target.pos.z - pos.z, target.pos.x - pos.x);
  announce(w, 'corteDeVento', pos, { x: Math.cos(angle), z: Math.sin(angle) });
  throwProjectile(w, 'corteDeVento', angle);
}

/** Hurts whoever is close to the hero, wherever the hero is now. */
function muralhaHit(w: World): void {
  const { pos } = w.player;
  const dealt = hitAround(w, pos, SKILLS.muralha.radius, multOf(w, 'muralha'));
  addToCast(w, w.muralha!, 'muralha', pos, dealt);
}

/** The hits come from the time left, so they never drift. The first one is on the cast. */
function updateMuralha(w: World, dt: number): void {
  if (!buffActive(w, 'muralha')) return;
  const { duration, interval } = SKILLS.muralha;
  const elapsed = duration - w.buffs.muralha!;
  const hitsBy = (time: number) => Math.floor((time + EPSILON) / interval);
  if (hitsBy(elapsed) > hitsBy(elapsed - dt)) muralhaHit(w);
}

/** The automatic skills and the Muralha in progress, on every step. */
export function updateEspadachim(w: World, dt: number): void {
  updateRedemoinho(w);
  updateCorteDeVento(w);
  updateMuralha(w, dt);
}

/** Where a button skill would go off now. Pancada needs a creature close. */
export function aimEspadachim(w: World, skill: ButtonSkillId): Vec | null {
  const { pos } = w.player;
  return skill !== 'pancada' || nearestEnemy(w, pos, SKILLS.pancada.range) ? pos : null;
}

export function castEspadachim(w: World, skill: ButtonSkillId, pos: Vec): void {
  if (skill === 'pancada') {
    const { radius, push } = SKILLS.pancada;
    announce(w, skill, pos);
    const cast = { castId: w.nextId++, total: 0 };
    addToCast(w, cast, skill, pos, hitAround(w, pos, radius, multOf(w, skill), push));
  } else if (skill === 'muralha') {
    announce(w, skill, pos);
    w.buffs.muralha = SKILLS.muralha.duration;
    w.muralha = { castId: w.nextId++, total: 0 };
    muralhaHit(w);
  }
}
