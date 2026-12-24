import { createSave, SAVE_KEY, type Save } from '../save';
import { CARDS, CLASSES, KING } from '../sim/data';
import { toPuppet } from '../sim/puppet';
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
/** About what a match has when Dona Fiapo comes. */
const PUPPET_LEVEL = 16;
/** Seconds before the warning where the jump lands. */
const LEAD = 1;

/** What the rich village hands out, to try everything at once. */
const RICH = { sucata: 20_000, retalhos: 100, copies: 4 };

/**
 * The save of the page, which "Vila rica" can trade for a rich copy of it, kept only in memory:
 * what is bought or found from then on is never written over the real one.
 */
export function createSwitchableSave(storage: () => Storage = () => window.localStorage): Save & { makeRich(): void } {
  let current = createSave(storage);
  function makeRich(): void {
    let data: { sucata?: number; retalhos?: number; album?: Record<string, number> } = {};
    try {
      data = JSON.parse(storage().getItem(SAVE_KEY) ?? '{}') ?? {};
    } catch {
      // Nothing to copy.
    }
    const album = Object.fromEntries(Object.keys(CARDS).map((card) => [card, (data.album?.[card] ?? 0) + RICH.copies]));
    let kept = JSON.stringify({
      ...data,
      album,
      sucata: (data.sucata ?? 0) + RICH.sucata,
      retalhos: (data.retalhos ?? 0) + RICH.retalhos,
    });
    const memory = { getItem: () => kept, setItem: (_: string, value: string) => void (kept = value) } as unknown as Storage;
    current = createSave(() => memory);
  }
  return new Proxy({} as Save & { makeRich(): void }, {
    get: (_, key) => (key === 'makeRich' ? makeRich : Reflect.get(current, key)),
  });
}

/** XP from one level of a track to another. */
const xpBetween = (from: number, to: number, next: (level: number) => number) => {
  let xp = 0;
  for (let level = from; level < to; level++) xp += next(level);
  return xp;
};

type Path = Exclude<ClassId, 'aprendiz'>;

/** Levels the hero and takes the cards for the player, to where a match would be. */
function levelUpTo(w: World, classId: Path, level: number): void {
  const { player } = w;
  player.baseXp = xpBetween(player.baseLevel, level, baseXpToNext);
  player.classXp = xpBetween(player.classLevel, level, classXpToNext);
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
}

/** Puts the match just before the warning of the Rei, with a hero that can face him. */
export function jumpToKing(w: World, classId: Path): void {
  levelUpTo(w, classId, KING_LEVEL);
  w.time = KING.warnAt - LEAD;
  // Or the minutes jumped over would count as waited, and the next creature would leave a parcel.
  w.parcels.lastAt = w.time;
}

/** The same for Dona Fiapo. */
export function jumpToPuppet(w: World, classId: Path): void {
  levelUpTo(w, classId, PUPPET_LEVEL);
  toPuppet(w, LEAD);
  w.parcels.lastAt = w.time;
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
    callPuppet?(): void;
    /** A crowned creature, a row of Valetes, a golden magnet and a parcel with a golden ribbon. */
    champion?(): void;
    row?(): void;
    magnet?(): void;
    lucky?(): void;
    /** The two bosses as they come back once beaten. */
    echoes?(): void;
    /** Drops a parcel beside the hero. */
    parcel?(): void;
    richVillage?(): void;
    /** In the village the panel is only the rich village; in a match, everything else. */
    inVillage?(): boolean;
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
  const king = addButton(() => on.callKing());
  king.textContent = 'Chamar o Rei';
  if (on.parcel) {
    // Beside the Rei: one more line would reach down to where the thumb walks on a phone.
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 6px';
    king.replaceWith(row);
    const button = addButton(() => on.parcel!());
    button.textContent = 'Embrulho';
    row.append(king, button);
  }
  // The newest, behind one button: all of them open would reach the foot of a phone lying down.
  const extra = new Set<HTMLButtonElement>();
  let open = false;
  const news = ([
    ['Dona Fiapo', on.callPuppet], ['Campeão', on.champion], ['Valetes', on.row],
    ['Ímã', on.magnet], ['Sorte', on.lucky], ['Chefes de volta', on.echoes],
  ] as const).filter(([, press]) => press);
  if (news.length) {
    const more = addButton(() => {
      open = !open;
      more.setAttribute('aria-expanded', String(open));
      for (const button of extra) button.hidden = !open;
    });
    more.textContent = 'Novidades';
    // Beside the label, not under the Rei: one more line would sit where the thumb walks on a phone.
    more.style.cssText = 'position: absolute; top: 0; left: 180px; white-space: nowrap';
    more.setAttribute('aria-expanded', 'false');
    let row: HTMLDivElement | undefined;
    news.forEach(([name, press], i) => {
      if (i % 2 === 0) {
        row = document.createElement('div');
        row.className = 'test-row';
        row.style.cssText = 'display: flex; gap: 6px';
        panel.append(row);
      }
      const button = addButton(() => press!());
      button.textContent = name;
      button.hidden = true;
      extra.add(button);
      row!.append(button);
    });
  }
  let rich: HTMLButtonElement | undefined;
  if (on.richVillage) {
    const button = addButton(() => {
      on.richVillage!();
      button.textContent = 'Vila rica ligada (não grava)';
      button.disabled = true;
    });
    button.textContent = 'Vila rica';
    button.className = 'rich';
    button.hidden = true;
    rich = button;
  }
  const buttons = [...panel.querySelectorAll('button')];
  root.prepend(panel); // first, so that the cards and the pause cover it

  let shownAt = -Infinity;
  return {
    update(now) {
      const village = on.inVillage?.() ?? false;
      for (const button of buttons) button.hidden = (button === rich) !== village || (!open && extra.has(button));
      for (const tell of switches) tell();
      if (now - shownAt < REFRESH) return;
      shownAt = now;
      const { fps, creatures } = on.read();
      label.textContent = `${Math.round(fps)} fps, ${creatures} criaturas`;
    },
  };
}
