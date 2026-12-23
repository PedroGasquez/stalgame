import { nearestEnemy } from '../combat';
import { SKILLS } from '../data';
import type { ButtonSkillId, World } from '../types';
import { announce, densestTarget, placeZone, ready, throwProjectile } from './shared';

/** Throws arrows spread evenly over arc, centred on the nearest creature. Without one it stays ready. */
function shoot(w: World, skill: 'flechaPerfurante' | 'lequeDeFlechas', arrows: number, arc: number): void {
  const { pos } = w.player;
  const target = nearestEnemy(w, pos, SKILLS[skill].range);
  if (!target) return;
  const aim = Math.atan2(target.pos.z - pos.z, target.pos.x - pos.x);
  announce(w, skill, pos, { x: Math.cos(aim), z: Math.sin(aim) });
  for (let i = 0; i < arrows; i++) {
    throwProjectile(w, skill, aim + (arrows > 1 ? (i / (arrows - 1) - 0.5) * arc : 0));
  }
}

/** The automatic skills, on every step. Arrows in the air are moved by updateProjectiles. */
export function updateArqueiro(w: World, _dt: number): void {
  if (ready(w, 'flechaPerfurante')) shoot(w, 'flechaPerfurante', 1, 0);
  if (ready(w, 'lequeDeFlechas')) {
    const { count, countPerLevel, arc } = SKILLS.lequeDeFlechas;
    shoot(w, 'lequeDeFlechas', count + countPerLevel * (w.player.skills.lequeDeFlechas! - 1), arc);
  }
}

/** Casts a button skill. Tempestade without a target does nothing and keeps the cooldown. */
export function castArqueiro(w: World, skill: ButtonSkillId): void {
  if (skill === 'ventoAFavor') {
    announce(w, skill, w.player.pos);
    w.buffs.ventoAFavor = SKILLS.ventoAFavor.duration;
  } else if (skill === 'tempestadeDeFlechas') {
    const { range, radius } = SKILLS.tempestadeDeFlechas;
    const pos = densestTarget(w, range, radius);
    if (!pos) return;
    announce(w, skill, pos);
    placeZone(w, skill, pos);
  }
}
