import type { ButtonSkillId, World } from '../types';

/** The automatic skills, their projectiles and effects, on every step. */
export function updateEspadachim(_w: World, _dt: number): void {}

/** Casts a button skill. Without a target nothing happens and the cooldown is kept. */
export function castEspadachim(_w: World, _skill: ButtonSkillId): void {}
