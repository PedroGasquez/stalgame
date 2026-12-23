import { CLASSES, KING } from '../sim/data';
import { baseXpToNext, choose, classXpToNext, gainXp } from '../sim/progression';
import type { ClassId, World } from '../sim/types';
import type { SpriteSource } from './sprites';

/** Milliseconds between two updates of the label, slow enough to be read. */
const REFRESH = 500;

const DRAWN: Record<SpriteSource<unknown>['state'], string> = {
  shape: 'forma',
  loading: 'forma (carregando)',
  failed: 'forma (sprite falhou)',
  sprite: 'sprite',
};

/** About what a match that survives has when the Rei comes. */
const KING_LEVEL = 20;
/** Seconds before the warning where the jump lands. */
const LEAD = 1;

/** XP from one level of a track to another. */
const xpBetween = (from: number, to: number, next: (level: number) => number) => {
  let xp = 0;
  for (let level = from; level < to; level++) xp += next(level);
  return xp;
};

/** Levels the hero, takes the cards for the player and puts the match just before the warning. */
export function jumpToKing(w: World, classId: Exclude<ClassId, 'aprendiz'>): void {
  const { player } = w;
  player.baseXp = xpBetween(player.baseLevel, KING_LEVEL, baseXpToNext);
  player.classXp = xpBetween(player.classLevel, KING_LEVEL, classXpToNext);
  gainXp(w, 0);
  const points = [CLASSES[classId].stat, 'vigor', 'agilidade'];
  let taken = 0;
  while (w.status === 'choosing') {
    const ids = w.pending[0].map(({ id }) => id);
    let pick = ids.indexOf(`class:${classId}`);
    // Skills before attributes, which take turns.
    if (pick < 0) pick = ids.findIndex((id) => !id.startsWith('stat:'));
    if (pick < 0) pick = ids.indexOf(`stat:${points[taken++ % points.length]}`);
    choose(w, Math.max(0, pick));
  }
  w.events.length = 0;
  player.hp = player.maxHp;
  w.time = KING.warnAt - LEAD;
}

/**
 * The fps label, the crowd and Rei buttons and the switches between shapes and sprites, for measuring
 * on any device without developer tools. Only created with ?teste in the address.
 */
export function createTestPanel(
  root: HTMLElement,
  on: {
    read(): { fps: number; creatures: number };
    addCrowd(): void;
    callKing(): void;
    sprites: { heroi: SpriteSource<unknown>; bulim: SpriteSource<unknown> };
  },
): { update(now: number): void } {
  const panel = document.createElement('div');
  panel.className = 'test-panel';
  const label = document.createElement('output');
  const addButton = (press: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', press);
    panel.append(button);
    return button;
  };
  panel.append(label);
  addButton(() => on.addCrowd()).textContent = '+150 criaturas';
  const switches = ([['Herói', on.sprites.heroi], ['Bulim', on.sprites.bulim]] as const).map(([name, art]) => {
    const button = addButton(() => {
      art.enabled = !art.enabled || art.state === 'failed'; // after a failure, tries again
      tell();
    });
    /** Pictures arrive, or fail, at any moment. */
    const tell = () => {
      const text = `${name}: ${DRAWN[art.state]}`;
      if (button.textContent !== text) button.textContent = text;
    };
    tell();
    return tell;
  });
  // Last, so that the others keep their places.
  addButton(() => on.callKing()).textContent = 'Chamar o Rei';
  root.prepend(panel); // first, so that the cards and the pause cover it

  let shownAt = -Infinity;
  return {
    update(now) {
      for (const tell of switches) tell();
      if (now - shownAt < REFRESH) return;
      shownAt = now;
      const { fps, creatures } = on.read();
      label.textContent = `${Math.round(fps)} fps, ${creatures} criaturas`;
    },
  };
}
