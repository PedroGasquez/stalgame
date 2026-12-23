import { CLASSES } from '../data';
import type { Intent, World } from '../types';
import { updateAprendiz } from './aprendiz';
import { castArqueiro, updateArqueiro } from './arqueiro';
import { castEspadachim, updateEspadachim } from './espadachim';
import { castMago, updateMago } from './mago';
import { ready, runBuffs, runCooldowns, updateProjectiles, updateZones } from './shared';

export { vagalumePositions } from './mago';
export { densestTarget } from './shared';

const CAST = {
  aprendiz: () => {},
  espadachim: castEspadachim,
  mago: castMago,
  arqueiro: castArqueiro,
};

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
  const { classId } = w.player;
  CLASSES[classId].buttons.forEach((skill, i) => {
    if (intent.cast[i] && ready(w, skill)) CAST[classId](w, skill);
  });
  // Creatures killed this step, by anything, are forgotten.
  for (const e of w.enemies) if (e.hp <= 0) delete w.vagalumes.hitTimers[e.id];
}
