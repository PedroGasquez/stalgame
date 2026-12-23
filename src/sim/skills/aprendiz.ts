import { ENEMIES, SKILLS } from '../data';
import type { World } from '../types';
import { announce, distance, hitAround, ready } from './shared';

/** Lampejo, on every step: a flash around the hero, who keeps it in every class. */
export function updateAprendiz(w: World, _dt: number): void {
  if (!ready(w, 'lampejo')) return;
  const { pos, skills } = w.player;
  const { radius, mult, multPerLevel } = SKILLS.lampejo;
  if (!w.enemies.some((e) => e.hp > 0 && distance(e.pos, pos) <= radius + ENEMIES[e.kind].radius)) return;
  announce(w, 'lampejo', pos);
  hitAround(w, pos, radius, mult + multPerLevel * (skills.lampejo! - 1));
}
