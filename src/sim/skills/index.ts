import { CASTING, CLASSES } from '../data';
import type { ButtonSkillId, Intent, Vec, World } from '../types';
import { updateAprendiz } from './aprendiz';
import { aimArqueiro, castArqueiro, updateArqueiro } from './arqueiro';
import { aimEspadachim, castEspadachim, updateEspadachim } from './espadachim';
import { aimMago, castMago, updateMago } from './mago';
import { EPSILON, ready, runBuffs, runCooldowns, updateProjectiles, updateZones } from './shared';

export { vagalumePositions } from './mago';
export { densestTarget } from './shared';

const AIM = {
  aprendiz: () => null,
  espadachim: aimEspadachim,
  mago: aimMago,
  arqueiro: aimArqueiro,
};

const CAST = {
  aprendiz: () => {},
  espadachim: castEspadachim,
  mago: castMago,
  arqueiro: castArqueiro,
};

/** These go off around wherever the hero is when the casting ends. */
const AROUND_HERO: ButtonSkillId[] = ['pancada', 'circuloDeVelas'];

/** A button was pressed: the target is chosen now, and without one nothing happens. */
function press(w: World, skill: ButtonSkillId): void {
  const { player } = w;
  const target: Vec | null = AIM[player.classId](w, skill);
  if (!target) return;
  const time = CASTING.time[skill];
  if (!time) return CAST[player.classId](w, skill, target);
  const pos = { ...target };
  player.casting = { skill, pos, left: time, total: time };
  w.events.push({ type: 'castStart', skill, pos: { ...pos }, time });
}

/** casting.pos is always where the skill would go off. */
function runCasting(w: World, dt: number): void {
  const { player } = w;
  const { casting } = player;
  if (!casting) return;
  casting.left -= dt;
  if (AROUND_HERO.includes(casting.skill)) casting.pos = { ...player.pos };
  if (casting.left > EPSILON) return;
  player.casting = null;
  CAST[player.classId](w, casting.skill, casting.pos);
}

/** Runs cooldowns, the effects in progress and the new casts. */
export function updateSkills(w: World, intent: Intent, dt: number): void {
  runCooldowns(w, dt);
  runBuffs(w, dt);
  updateZones(w, dt);
  updateProjectiles(w, dt);
  updateAprendiz(w, dt);
  updateEspadachim(w, dt);
  updateMago(w, dt);
  updateArqueiro(w, dt);
  runCasting(w, dt);
  CLASSES[w.player.classId].buttons.forEach((skill, i) => {
    if (intent.cast[i] && !w.player.casting && ready(w, skill)) press(w, skill);
  });
  // Creatures killed this step, by anything, are forgotten.
  for (const e of w.enemies) if (e.hp <= 0) delete w.vagalumes.hitTimers[e.id];
}
