import { createSave, type Placing, type Run, type Save } from '../save';
import { CARDS, CLASSES, ITEMS, KING, LEVELING, MATCH_DURATION, MAX_CARD_SLOTS, PUPPET, SKILLS, STREAK } from '../sim/data';
import {
  CARD_NAMES, CHAMPION_NAME, ECHO_NAMES, CLASS_NAMES, ITEM_NAMES, KING_NAME, PLACE_NAMES, PUPPET_NAME, SKILL_NAMES, STREAK_NAMES,
  WEAPON_NAMES,
} from '../sim/names';
import { cooldownOf } from '../sim/items';
import { baseXpToNext, classXpToNext } from '../sim/progression';
import type { ButtonSkillId, CardId, Choice, ClassId, Fighter, GameEvent, ItemId, ItemPlace, World } from '../sim/types';
import { cardArt, cardFace } from './cardart';
import { classFace, classPortrait, crownIcon, kingFace, noticeIcon, puppetFace } from './hudart';
import { describe, describeCard, describeClass, describePoints, hintCard, type Path } from './cardtext';
import { LOCK_ICON, NUT_ICON, PAUSE_ICON, SKILL_ICONS, svg } from './icons';
import { itemArt, placeArt } from './itemart';
import { describeItem } from './itemtext';
import { formatNumber } from './numbers';
import { titleArt } from './titleart';

/** The checkboxes of the pause. */
type Toggle = 'fewerNumbers' | 'noShake' | 'lessGlow';
/** The volumes go from 0 to 100: effects, and music. */
export type Options = Record<Toggle | 'sound' | 'music', boolean> & { volume: number; musicVolume: number };

type Handlers = {
  choose(i: number): void;
  restart(): void;
  /** "Jogar" on the title screen. */
  play?(): void;
  /** "Vila" on the title screen, "Voltar para a vila" on the end screen. */
  village?(): void;
  /** Pauses or resumes. */
  pause(): void;
  /** Called with the saved options at once, and again whenever one changes. */
  options?(o: Options): void;
};

type Screen = 'none' | 'title' | 'album' | 'ranking' | 'options' | 'cards' | 'pause' | 'end';
/** The panels the village borrows. */
type Panel = 'album' | 'ranking' | 'options';

export type Hud = {
  /** celebrating: the class change scene is playing, and the cards wait. */
  update(w: World, paused: boolean, celebrating?: boolean): void;
  /** Shows the title screen, until "Jogar". */
  title(): void;
  /** Takes the match off the screen: the village is there. */
  enterVillage(): void;
  leaveVillage(): void;
  /** One of the panels over the village. closed: it was shut. */
  open(panel: Panel, closed: () => void): void;
  /** True on the title, in the album and in the ranking: there is no match being played. */
  inMenu(): boolean;
  /** Shows a card just picked up, large, without stopping the match. */
  found(card: CardId, equipped: boolean): void;
  /** The events of one step, for the short notices. */
  events(events: GameEvent[]): void;
  /** Where the match that just ended got in the ranking, for its end screen. */
  result(placing: Placing): void;
};

/** Clicks and keys are ignored for this long after a screen or new cards appear. */
const GUARD_MS = 300;
const STORAGE_KEY = 'stalgame.options';
/** Seconds of the match during which the controls are explained. */
const HINT_TIME = 7;
/** Milliseconds a found card stays up. */
const FOUND_TIME = 2600;
const DEFAULT_VOLUME = 70;
const DEFAULT_MUSIC = 60;
/** How long a short notice stays, how long it takes to leave, and how many stack up. */
const NOTICE_TIME = 2200;
const NOTICE_LEAVING = 250;
/** The explanation of the parcel is a whole sentence: it stays longer than a line of what was picked up. */
const PARCEL_HINT_TIME = 4200;
const MAX_NOTICES = 4;
/** How long a bar stays lit after its level goes up. */
const LEVEL_LIGHT = 1000;
const PARCEL_HINT = 'Um embrulho! Chegue perto para abrir.';
/** The counter of the streak appears from this many defeats. */
const STREAK_SHOWN = 5;
/** Milliseconds the bow of a lucky parcel trembles before its cards show. A tap or a key skips it. */
export const OPENING_TIME = 900;
/** Milliseconds the numbers of the end screen take to count up. */
export const COUNT_TIME = 1400;
const PLACES = Object.keys(PLACE_NAMES) as ItemPlace[];
const ALL_CARDS = Object.keys(CARDS) as CardId[];
const ALL_CLASSES = Object.keys(CLASSES) as ClassId[];
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

/** The hit flash: milliseconds, weakest opacity and how much the share of life lost adds. */
const HIT_FLASH = { time: 380, base: 0.1, perShare: 3 };

const OPTION_LABELS: [Toggle, string, string][] = [
  ['fewerNumbers', 'Menos números', 'Mostra só os mais recentes e soma os do mesmo alvo'],
  ['noShake', 'Sem tremor', 'A câmera não treme'],
  ['lessGlow', 'Menos brilho', 'Clarões e luzes mais fracos'],
];

/** The two skill buttons. What they cast depends on the class. */
const BUTTONS = [
  { key: 'Q', lock: `Classe ${LEVELING.changeAtClassLevel}` },
  { key: 'E', lock: `Classe ${LEVELING.secondButtonAtClassLevel}` },
];

const MARKUP = `
  <div class="vignette"></div>
  <div class="top">
    <div class="status">
      <span class="avatar"></span>
      <div class="who"><strong class="class-name"></strong><em class="weapon-level" hidden></em><span class="equipped"></span></div>
      <div class="bars">
        <div class="bar hp"><i></i><b></b></div>
        <div class="bar base"><i></i><b></b><em></em></div>
        <div class="bar class"><i></i><b></b><em></em></div>
      </div>
      <div class="worn" hidden></div>
    </div>
    <div class="clock"><strong></strong><span>de ${MATCH_DURATION / 60} min</span></div>
    <div class="side">
      <div class="sucata" title="Sucata">${svg(NUT_ICON, 'nut')}<b></b><span class="sr">de sucata</span></div>
      <button type="button" class="pause-button" aria-label="Pausar">${svg(PAUSE_ICON)}</button>
    </div>
  </div>
  <div class="king-bar" hidden>
    <span class="king-face" aria-hidden="true"></span>
    <p class="king-title"><strong></strong><span class="king-state"></span></p>
    <div class="king-life" role="meter" aria-valuemin="0" aria-valuemax="100"><i></i><em class="king-half"></em></div>
  </div>
  <div class="streak" aria-hidden="true" hidden><b></b><span></span><i></i></div>
  <div class="toast" role="status"></div>
  <ul class="notices" role="log"></ul>
  <p class="hint">
    <span class="for-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ou setas para andar. O ataque é automático.</span>
    <span class="for-touch">Arraste o polegar na metade esquerda para andar. O ataque é automático.</span>
  </p>
  <div class="skills">
    ${BUTTONS.map(
      ({ key, lock }, i) => `
      <button type="button" class="cast" data-cast="${i}" tabindex="-1">
        <span class="face"><span class="icon"></span>${svg(LOCK_ICON, 'lock')}<span class="cool"></span><b></b><kbd>${key}</kbd></span>
        <span class="name"></span><span class="needs">${lock}</span>
      </button>`,
    ).join('')}
  </div>
  <div class="found-card" role="status"></div>
  <p class="sr announce" role="status"></p>
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="panel-title" hidden>
    <div class="panel" tabindex="-1"></div>
  </div>`;

const CROWN = `<span class="crown" role="img" aria-label="Derrotou o Rei" title="Derrotou o Rei">${crownIcon()}</span>`;

const CARD_TAGS: Record<Choice['kind'], string> = {
  stat: 'Atributo',
  skill: 'Skill nova',
  upgrade: 'Melhoria',
  class: 'Classe',
  item: 'Item',
};

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const END_FORMATS = { time: formatTime, number: formatNumber };

/** How far a bar is, never showing 100% before the level comes. */
const percentOf = (value: number, max: number) => `${Math.max(0, Math.min(99, Math.floor((value / max) * 100)))}%`;

function loadOptions(): Options {
  const noShake = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const options: Options = {
    fewerNumbers: false,
    noShake,
    lessGlow: false,
    sound: true,
    volume: DEFAULT_VOLUME,
    music: true,
    musicVolume: DEFAULT_MUSIC,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Options> | null;
    for (const name of [...OPTION_LABELS.map(([toggle]) => toggle), 'sound', 'music'] as const) {
      if (typeof saved?.[name] === 'boolean') options[name] = saved[name];
    }
    for (const name of ['volume', 'musicVolume'] as const) {
      const value = saved?.[name];
      if (typeof value === 'number') options[name] = Math.max(0, Math.min(100, value));
    }
  } catch {
    // Storage blocked or damaged: the game goes on with the defaults.
  }
  return options;
}

function saveOptions(options: Options): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // They still hold until the page closes.
  }
}

/** Everything drawn over the world. Built once per page; new matches reuse it. */
export function createHud(root: HTMLElement, on: Handlers, save: Save = createSave()): Hud {
  root.innerHTML = MARKUP;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector)!;

  /** Writes to the page only when the value changed. */
  const text = (selector: string) => {
    const element = find(selector);
    let shown = '';
    return (value: string) => {
      if (value !== shown) element.textContent = shown = value;
    };
  };
  const bar = (name: string) => {
    const frame = find(`.bar.${name}`);
    const label = text(`.${name} b`);
    let shown = -1;
    return (value: number, max: number, caption: string) => {
      const share = Math.round(Math.max(0, Math.min(1, value / max)) * 500) / 500;
      if (share !== shown) frame.style.setProperty('--share', String((shown = share)));
      label(caption);
    };
  };

  const hpBar = bar('hp');
  const baseBar = bar('base');
  const classBar = bar('class');
  const clock = text('.clock strong');
  const sucata = text('.sucata b');
  const basePercent = text('.base em');
  const classPercent = text('.class em');
  const className = text('.class-name');
  const status = find('.status');
  const avatar = find('.avatar');
  const equippedBox = find('.status .equipped');
  const weaponLevel = find('.weapon-level');
  const noticeList = find('.notices');
  let portraitOf = '';
  let slotsShown: string | null = null;
  const wornBox = find('.worn');
  let wornShown = '';
  /** The parcel is explained at most once in each match. */
  let parcelTold = false;
  type Notice = { element: HTMLElement; key: string; amount: number; until: number };
  let notices: Notice[] = [];
  /** When the light of each bar goes out. */
  const lit = { base: 0, class: 0 };
  let result: Placing | null = null;
  let tab: ClassId | undefined;
  const toast = find('.toast');
  const hint = find('.hint');
  const vignette = find('.vignette');
  const overlay = find('.overlay');
  const top = find('.top');
  const skills = find('.skills');
  const announce = find('.announce');
  const panel = find('.panel');
  const buttons = BUTTONS.map((info, i) => ({
    ...info,
    element: find(`[data-cast="${i}"]`),
    icon: find(`[data-cast="${i}"] .icon`),
    name: text(`[data-cast="${i}"] .name`),
    seconds: text(`[data-cast="${i}"] b`),
    skill: undefined as ButtonSkillId | undefined,
    state: '',
    sweep: -1,
  }));

  const options = loadOptions();
  const applyOptions = () => {
    root.classList.toggle('less-glow', options.lessGlow);
    on.options?.({ ...options });
  };

  let match: World | null = null;
  let screen: Screen = 'none';
  let cards: Choice[] | null = null;
  let armedAt = 0;
  let lastHp = 0;
  let lastSucata = 0;
  /** Button skills won and not announced yet. */
  let news: string[] = [];
  let menu: 'title' | Panel | null = null;
  /** In the village there is no match to show, only the panels asked for. */
  let away = false;
  let panelClosed: (() => void) | undefined;
  /** Where "Voltar" leads: the title, or else the end of the match. */
  let fromTitle = false;
  let celebrating = false;

  const flash = vignette.animate?.([{ opacity: 0 }, { opacity: 0 }], HIT_FLASH.time);
  let flashStrength = 0;

  /** Stronger the more life was lost. A weak hit never cuts a strong flash short. */
  function flashHit(share: number): void {
    if (!flash) return;
    const past = Math.min(1, Number(flash.currentTime ?? HIT_FLASH.time) / HIT_FLASH.time);
    const fading = flashStrength * (1 - past);
    flashStrength = Math.max(fading, Math.min(1, HIT_FLASH.base + HIT_FLASH.perShare * share));
    (flash.effect as KeyframeEffect).setKeyframes([{ opacity: flashStrength }, { opacity: 0 }]);
    flash.currentTime = 0;
    flash.play();
  }

  const armed = () => performance.now() >= armedAt;

  const pickCard = (index: number) => {
    if (screen !== 'cards' || !cards?.[index] || !armed()) return;
    cards = null; // the next cards are not on screen yet, so a second tap must not pick one
    on.choose(index);
  };

  panel.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('button');
    if (!button) return;
    if (button.dataset.card) return pickCard(Number(button.dataset.card));
    if (!armed()) return;
    const { action, equip, remove } = button.dataset;
    if (button.dataset.tab !== undefined) showTab(button.dataset.tab as ClassId | '');
    else if (equip) changeSlot(equip as CardId, true);
    else if (remove) changeSlot(remove as CardId, false);
    else if (action === 'resume') on.pause();
    else if (action === 'restart') on.restart();
    else if (action === 'village') on.village?.();
    else if (action === 'play') {
      menu = null;
      on.play?.();
    } else if (action === 'album' || action === 'ranking') openMenu(action);
    else if (action === 'back') closeMenu();
    else if (action === 'mute') toggleSound(button);
  });
  const setOption = (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (input.type === 'range') options[input.name as 'volume' | 'musicVolume'] = Number(input.value);
    else options[input.name as Toggle | 'sound' | 'music'] = input.checked;
    saveOptions(options);
    applyOptions();
  };
  panel.addEventListener('change', setOption);
  panel.addEventListener('input', setOption);
  find('.pause-button').addEventListener('click', () => on.pause());
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat) {
      // A held Enter would otherwise click through one screen after another.
      if (screen !== 'none' && e.code === 'Enter') e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      if (screen === 'album' || screen === 'ranking' || screen === 'options') {
        e.preventDefault(); // the village must not open its menu with the same key
        closeMenu();
      } else if (away) return;
      else if (foundShown()) dropFound();
      else if (!menu && screen !== 'end' && !celebrating) on.pause();
    }
    const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    if (digit) pickCard(Number(digit[1]) - 1);
  });

  // ------------------------------------------------------------- screens

  /** One of the three paths, much larger than the other cards. */
  function classCard(w: World, choice: Choice, i: number): string {
    const classId = choice.id.split(':')[1] as Path;
    const skills = CLASSES[classId].buttons.map((skill, slot) => {
      const later = slot === 1 ? ` <i>na ${BUTTONS[slot].lock.toLowerCase()}</i>` : '';
      return `<li>${svg(SKILL_ICONS[skill])}<kbd>${BUTTONS[slot].key}</kbd><span>${SKILL_NAMES[skill]}${later}</span></li>`;
    });
    return `
      <button type="button" class="path ${classId}" data-card="${i}">
        <kbd class="number">${i + 1}</kbd>${classPortrait(classId)}
        <span class="about"><strong>${CLASS_NAMES[classId]}</strong><span>${describeClass(classId)}</span></span>
        <ul>${skills.join('')}</ul>
        <span class="points">${describePoints(w, classId)}</span>
      </button>`;
  }

  /** One item of a parcel: an improvement says from what to what, and a swap says what leaves. */
  function itemCard(w: World, { id, level = 1, replaces }: Choice, i: number): string {
    const itemId = id.split(':')[1] as ItemId;
    const { place } = ITEMS[itemId];
    const held = w.player.items[place];
    const from = held?.id === itemId ? held.level : undefined;
    const note = replaces
      ? `<em class="trade"><span class="item-art">${itemArt(replaces.id)}</span><span>Troca: <b>${ITEM_NAMES[replaces.id]} nv. ${replaces.level}</b></span></em>`
      : from
        ? `<em class="rise">Melhora: nv. ${from} <span aria-hidden="true">→</span><span class="sr">para</span> ${level}</em>`
        : '';
    return `
      <button type="button" class="card item${replaces ? ' swap' : from ? ' better' : ''}" data-card="${i}">
        <kbd>${i + 1}</kbd><span class="item-art">${itemArt(itemId)}</span>
        <small>${PLACE_NAMES[place]} <b>nv. ${level}</b></small>
        <strong>${ITEM_NAMES[itemId]}</strong><span class="does">${describeItem(itemId, level, from)}</span>${note}
      </button>`;
  }

  /** The five places, the empty ones too. */
  const kit = ({ player: { items } }: World) => `
    <ul class="kit" aria-label="Itens">${PLACES.map((place) => {
      const held = items[place];
      return held
        ? `<li class="kit-row"><span class="item-art">${itemArt(held.id)}</span><small>${PLACE_NAMES[place]}</small><strong>${ITEM_NAMES[held.id]} <b>nv. ${held.level}</b></strong><span class="does">${describeItem(held.id, held.level)}</span></li>`
        : `<li class="kit-row empty"><span class="item-art">${placeArt(place)}</span><small>${PLACE_NAMES[place]}</small><strong>Vazio</strong></li>`;
    }).join('')}</ul>`;

  const wornItems = ({ player: { items } }: World) =>
    PLACES.flatMap((place) => items[place] ?? []);
  const itemLabel = ({ id, level }: { id: ItemId; level: number }) => `${ITEM_NAMES[id]}, nível ${level}`;

  function endItems(w: World): string {
    const worn = wornItems(w);
    if (!worn.length) return '';
    return `<ul class="end-items" aria-label="Itens da partida">${worn
      .map((held) => `<li role="img" aria-label="${itemLabel(held)}" title="${itemLabel(held)}"><span class="item-art">${itemArt(held.id)}</span></li>`)
      .join('')}</ul>`;
  }

  /** The parcel on the screen has a golden ribbon: it gives more than one pick. */
  let ribbon = false;
  /** More picks to come, or the cards left after the first ones of a golden ribbon. */
  function isLucky(w: World): boolean {
    if (w.pendingKinds[0] !== 'item') return (ribbon = false);
    ribbon = w.parcelTakes[0] > 1 || (ribbon && w.pending[0].length < 3);
    return ribbon;
  }

  function cardsPanel(w: World): string {
    const { baseLevel, classId, classLevel } = w.player;
    const kind = w.pendingKinds[0];
    const takes = w.parcelTakes[0] ?? 1;
    const lucky = isLucky(w);
    let [title, subtitle] = {
      attribute: [`Base ${baseLevel}!`, 'Ganhe 1 ponto de atributo'],
      class: ['Escolha o seu caminho', 'Ele vale até o fim da partida'],
      classSkill: [`Agora você é ${CLASS_NAMES[classId]}!`, 'Escolha a primeira skill automática'],
      classLevel: [`Classe ${classLevel}!`, 'Escolha 1 reforço'],
      item: w.parcelBonus[0]
        ? ['Você abriu o embrulho do Rei!', 'Escolha 1 item, um nível acima']
        : ['Você abriu um embrulho!', 'Escolha 1 item'],
    }[kind];
    if (lucky) {
      title = 'Embrulho de sorte!';
      subtitle =
        takes >= w.pending[0].length && takes === 3 ? 'Fita dourada: os 3 são seus, um de cada vez'
        : takes > 1 ? `Fita dourada: leve ${takes} dos ${w.pending[0].length}`
        : 'Fita dourada: leve mais 1';
    }
    const more = w.pending.length - 1;
    const waiting = more > 0 ? `<p class="more">Depois desta: mais ${more}</p>` : '';
    const items = w.pending[0].map((choice, i) =>
      choice.kind === 'class' ? classCard(w, choice, i) : choice.kind === 'item' ? itemCard(w, choice, i) : `
      <button type="button" class="card ${choice.kind}" data-card="${i}">
        <kbd>${i + 1}</kbd><small>${CARD_TAGS[choice.kind]}</small>
        <strong>${choice.label}</strong><span>${describe(w, choice)}</span>
      </button>`,
    );
    const bow = lucky ? '<span class="bow" aria-hidden="true"><i></i><i></i><b></b></span>' : '';
    return `${bow}<h2 id="panel-title">${title}</h2><p>${subtitle}</p>
      <div class="${kind === 'class' ? 'paths' : 'cards'}">${items.join('')}</div>${waiting}`;
  }

  const toggles = () => `
    <div class="options">${OPTION_LABELS.map(
      ([name, label, about]) => `
      <label><input type="checkbox" name="${name}" ${options[name] ? 'checked' : ''} />
        <span><strong>${label}</strong>${about}</span></label>`,
    ).join('')}</div>
    ${soundPanel()}`;

  const pausePanel = (w: World) => `
    <h2 id="panel-title">Pausa</h2><p>A lanterna espera por você</p>
    <div class="equipped">${equipSlots(w)}</div>
    ${kit(w)}
    ${toggles()}
    <button type="button" class="main" data-action="resume">Continuar</button>`;

  const optionsPanel = () => `
    <h2 id="panel-title">Opções</h2>
    ${toggles()}
    <button type="button" class="main" data-action="back">Voltar</button>`;

  /** The line under the title: the Rei changes it, if the match met him. */
  function endLine({ status, kingStage, puppetStage }: World): string {
    if (kingStage !== 'derrotado' && puppetStage === 'derrotada') return `<p class="king-end beaten">Você derrotou ${PUPPET_NAME}!</p>`;
    if (kingStage === 'derrotado') return `<p class="king-end beaten">Você derrotou o ${KING_NAME}!</p>`;
    if (status === 'lost') return '<p>O vale guarda o que você descobriu</p>';
    if (kingStage === 'luta') return '<p class="king-end">O Rei voltou para o sótão.</p>';
    return '<p>O Vale do Sótão dorme em paz esta noite</p>';
  }

  /** The three numbers of the match, with those that beat every match kept before marked. */
  function endNumbers(w: World): string {
    const others = result ? save.ranking().filter((run) => run !== result!.run) : [];
    const beat = (value: number, of: (run: Run) => number) => others.length > 0 && value > Math.max(...others.map(of));
    const rows: [string, number, keyof typeof END_FORMATS, boolean][] = [
      ['Tempo', w.time, 'time', !!result && beat(result.run.time, (run) => run.time)],
      ['Mortes', w.stats.kills, 'number', !!result && beat(w.stats.kills, (run) => run.kills)],
      ['Maior golpe', w.stats.maxHit, 'number', !!result && beat(w.stats.maxHit, (run) => run.maxHit)],
    ];
    return `<dl>${rows
      .map(
        ([label, value, format, record]) => `
      <div${record ? ' class="beaten"' : ''}><dt>${label}</dt><dd data-count="${value}" data-format="${format}">${END_FORMATS[format](value)}</dd>${record ? '<dd class="beat">Recorde!</dd>' : ''}</div>`,
      )
      .join('')}
    </dl>`;
  }

  const endPanel = (w: World) => `
    <h2 id="panel-title">${w.status === 'won' ? 'Você resistiu!' : 'A lanterna se apagou'}</h2>
    ${endLine(w)}
    ${endNumbers(w)}${endItems(w)}${resultPart()}
    <button type="button" class="main" data-action="restart">Jogar de novo</button>
    <button type="button" class="second" data-action="village">Voltar para a vila</button>
    <button type="button" class="second" data-action="album">Álbum</button>`;

  // ------------------------------------------------------------- what is counted and opened

  /** When the count of the end screen started, and when the bow of a lucky parcel gives in. */
  let countingFrom: number | null = null;
  let openUntil: number | null = null;
  /** The count runs once for each match: coming back from the album shows the numbers. */
  let counted = false;

  function writeCount(share: number): void {
    const eased = 1 - (1 - share) ** 3;
    for (const number of panel.querySelectorAll<HTMLElement>('[data-count]')) {
      const value = Number(number.dataset.count);
      const format = END_FORMATS[number.dataset.format as keyof typeof END_FORMATS];
      number.textContent = format(share < 1 ? Math.floor(value * eased) : value);
    }
  }

  function endCount(): void {
    writeCount(1);
    countingFrom = null;
    panel.classList.remove('counting');
  }

  function openBow(): void {
    openUntil = null;
    panel.classList.remove('opening');
    // Hidden cards take no focus: with a keyboard it is given now.
    if (!window.matchMedia?.('(pointer: coarse)').matches) panel.querySelector('button')?.focus({ preventScroll: true });
  }

  function updateShows(): void {
    const now = performance.now();
    if (countingFrom !== null) {
      const share = (now - countingFrom) / COUNT_TIME;
      if (share >= 1) endCount();
      else writeCount(share);
    }
    if (openUntil !== null && now >= openUntil) openBow();
  }

  /** True when a tap or a key only hurried what was on the screen. */
  function hurry(): boolean {
    if (openUntil !== null) {
      openBow();
      armedAt = performance.now() + GUARD_MS; // the same tap must not pick a card
      return true;
    }
    if (countingFrom === null) return false;
    endCount();
    return true;
  }
  overlay.addEventListener('pointerdown', (e) => {
    // A button of the end screen does what it says, and the count ends with it.
    const onButton = screen === 'end' && (e.target as Element).closest('button');
    if (hurry() && !onButton) e.preventDefault();
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab') return;
    // The focus may be on "Jogar de novo": this key is only for skipping.
    if (hurry()) e.preventDefault();
  });

  const soundRow = (name: 'sound' | 'music', label: string, level: 'volume' | 'musicVolume') => `
      <label><input type="checkbox" name="${name}" ${options[name] ? 'checked' : ''} /><span><strong>${label}</strong></span></label>
      <label class="volume"><span>Volume</span><input type="range" name="${level}" aria-label="Volume: ${label}" min="0" max="100" step="5" value="${options[level]}" /></label>`;
  const soundPanel = () => `
    <div class="sound">${soundRow('sound', 'Sons', 'volume')}${soundRow('music', 'Música', 'musicVolume')}
    </div>`;

  const soundIsOn = () => options.sound || options.music;
  const soundLabel = () => `<span>${soundIsOn() ? 'Som ligado' : 'Som desligado'}</span>`;

  /** The one button of the title: effects and music together. */
  function toggleSound(button: HTMLElement): void {
    options.sound = options.music = !soundIsOn();
    saveOptions(options);
    applyOptions();
    button.innerHTML = soundLabel();
    button.setAttribute('aria-pressed', String(soundIsOn()));
  }

  const titlePanel = () => `
    <h1 class="game-title" id="panel-title" aria-label="Stalgame">${titleArt()}</h1>
    <p class="tagline">Mantenha a lanterna acesa no Vale do Sótão</p>
    <button type="button" class="main" data-action="play">Jogar</button>
    <button type="button" class="second" data-action="village">Vila</button>
    <button type="button" class="second" data-action="album">Álbum</button>
    <button type="button" class="second" data-action="ranking">Ranking</button>
    <p class="note">Sucata guardada: ${formatNumber(save.sucata)}${save.retalhos ? ` · Retalhos: ${formatNumber(save.retalhos)}` : ''}</p>
    <button type="button" class="mute" data-action="mute" aria-pressed="${soundIsOn()}">${soundLabel()}</button>`;

  /**
   * The lines of a ranking, the one of the match that just ended marked. A match that did not
   * make it goes below them, with no place.
   */
  function rankingTable(runs: Run[], mark?: Run): string {
    const row = (run: Run, place: number | '–') => {
      const kind = run !== mark ? '' : place === '–' ? ' class="new out" aria-current="true"' : ' class="new" aria-current="true"';
      return `
      <tr${kind}><td class="pos">${place}</td><td class="cls"><span class="portrait">${classFace(run.classId)}</span><span class="name">${CLASS_NAMES[run.classId]}</span>${run.king ? CROWN : ''}</td><td class="time">${formatTime(run.time)}</td><td class="kills">${formatNumber(run.kills)}</td><td class="hit">${formatNumber(run.maxHit)}</td><td class="date">${day.format(run.date)}</td></tr>`;
    };
    const rows = runs.map((run, i) => row(run, i + 1));
    if (mark && !runs.includes(mark)) rows.push(row(mark, '–'));
    return `<div class="board"><table class="ranking"><thead><tr><th class="pos">#</th><th class="cls">Classe</th><th class="time">Tempo</th><th class="kills">Mortes</th><th class="hit"><span class="long">Maior </span>golpe</th><th class="date">Data</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function rankingPanel(): string {
    const runs = save.ranking(tab);
    const tabs = [undefined, ...ALL_CLASSES].map(
      (id) => `<button type="button" data-tab="${id ?? ''}" aria-pressed="${id === tab}">${id ? `${classFace(id)}<span>${CLASS_NAMES[id]}</span>` : 'Geral'}</button>`,
    );
    const warning = save.persistent
      ? ''
      : '<p class="warning">Este navegador não deixa guardar nada: o ranking dura até a página ser fechada.</p>';
    return `
      <h2 id="panel-title">Ranking de tempo</h2>
      ${warning}
      <div class="tabs" role="group" aria-label="Classe">${tabs.join('')}</div>
      ${runs.length ? rankingTable(runs) : '<p class="empty">Nenhuma partida terminada ainda.</p>'}
      <button type="button" class="main" data-action="back">Voltar</button>`;
  }

  function showTab(id: ClassId | ''): void {
    tab = id || undefined;
    panel.innerHTML = rankingPanel();
    panel.querySelector<HTMLElement>(`[data-tab="${id}"]`)!.focus({ preventScroll: true });
  }

  function resultPart(): string {
    if (!result) return '';
    const { run, overall, ofClass } = result;
    const record = overall === 1 ? 'Novo recorde!' : ofClass === 1 ? `Novo recorde de ${CLASS_NAMES[run.classId]}!` : '';
    return `
      ${record ? `<p class="record">${record}</p>` : ''}
      <h3>Ranking geral</h3>
      ${rankingTable(save.ranking(), run)}`;
  }

  const copiesEquipped = (card: CardId) => save.equipped.filter((other) => other === card).length;

  function albumTile(card: CardId): string {
    const count = save.count(card);
    const equipped = copiesEquipped(card);
    const name = CARD_NAMES[card];
    const full = save.equipped.length >= save.slots;
    const action = (kind: 'equip' | 'remove', label: string, disabled = false) =>
      `<button type="button" class="equip" data-${kind}="${card}" aria-label="${label} ${name}"${disabled ? ' disabled' : ''}>${label}</button>`;
    // Another copy can only go in with a free slot; a card with none in use always says why not.
    const buttons = [
      equipped ? action('remove', 'Tirar') : '',
      count > equipped && (!full || !equipped) ? action('equip', 'Encaixar', full) : '',
    ].join('');
    const classes = ['tile', count ? 'found' : 'missing', CARDS[card].golden ? 'golden' : '', equipped ? 'equipped' : ''];
    return `
      <li class="${classes.filter(Boolean).join(' ')}" data-tile="${card}">
        <span class="art">${cardArt(card, count > 0)}</span>
        <strong>${name}</strong>
        <p class="effect">${count ? describeCard(card) : hintCard(card)}</p>
        <span class="count">${count ? `×${count}` : 'Ainda não encontrada'}</span>
        ${buttons}
      </li>`;
  }

  function albumPanel(): string {
    const have = ALL_CARDS.filter((card) => save.count(card)).length;
    const warning = save.persistent
      ? ''
      : '<p class="warning">Este navegador não deixa guardar nada: o álbum dura até a página ser fechada.</p>';
    const slots = Array.from({ length: MAX_CARD_SLOTS }, (_, i) => {
      const card = save.equipped[i];
      if (i >= save.slots) {
        return `<button type="button" class="slot empty locked" data-slot="${i}" disabled><span>${i + 1}º lugar: costure no Ateliê da vila</span></button>`;
      }
      return card
        ? `<button type="button" class="slot filled" data-slot="${i}" data-remove="${card}" aria-label="Espaço ${i + 1}: ${CARD_NAMES[card]}. Tirar">${cardArt(card, true)}<span>${CARD_NAMES[card]}</span></button>`
        : `<button type="button" class="slot empty" data-slot="${i}" disabled><span>Espaço ${i + 1} vazio</span></button>`;
    });
    return `
      <h2 id="panel-title">Álbum</h2>
      <p class="tally">${have} de ${ALL_CARDS.length} cartas. As encaixadas valem na próxima partida.</p>
      ${warning}
      <div class="slots">${slots.join('')}</div>
      <ul class="album">${ALL_CARDS.map(albumTile).join('')}</ul>
      <button type="button" class="main" data-action="back">Voltar</button>`;
  }

  function openMenu(name: Panel): void {
    fromTitle = menu === 'title';
    menu = name;
    tab = undefined;
    refresh();
  }

  function closeMenu(): void {
    menu = fromTitle && !away ? 'title' : null;
    refresh();
    if (!away) return;
    const closed = panelClosed;
    panelClosed = undefined;
    closed?.();
  }

  function changeSlot(card: CardId, put: boolean): void {
    if (put) save.equip(card);
    else save.unequip(card);
    announce.textContent = `${CARD_NAMES[card]} ${put ? 'encaixada' : 'retirada'}`;
    const top = panel.scrollTop;
    panel.innerHTML = albumPanel();
    panel.scrollTop = top;
    // The focus stays on the same card, so the keyboard does not start over.
    const same = panel.querySelector<HTMLElement>(`[data-tile="${card}"] button:not([disabled])`);
    (same ?? panel.querySelector<HTMLElement>('[data-action="back"]'))!.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------- the Rei

  const kingBar = find('.king-bar');
  const kingLife = find('.king-life');
  const kingFaceBox = find('.king-face');
  const kingName = find('.king-title strong');
  const kingState = text('.king-state');
  let kingShare = -1;
  /** Whose life the line shows: the Rei or Dona Fiapo, who are never on the field together. */
  let kingOf = '';
  const BOSSES = {
    rei: { name: KING_NAME, face: kingFace, half: KING.rage.at },
    marionete: { name: PUPPET_NAME, face: puppetFace, half: PUPPET.rage.at },
  };

  function updateKing(w: World): void {
    const puppet = w.puppetStage === 'luta' ? w.puppet : null;
    const king = w.kingStage === 'luta' ? w.king : null;
    const boss = puppet ?? king;
    const body = boss && w.enemies.find((e) => e.id === boss.enemyId);
    kingBar.hidden = !body;
    root.classList.toggle('king-fight', !!body);
    const dizzy = puppet ? puppet.move === 'tonta' : king?.move === 'tonto';
    kingBar.classList.toggle('rage', !!body && boss.rage);
    kingBar.classList.toggle('dizzy', !!body && dizzy);
    if (!body) return;
    const who = puppet ? 'marionete' : 'rei';
    if (who !== kingOf) {
      kingOf = who;
      kingShare = -1;
      const { name, face, half } = BOSSES[who];
      kingBar.classList.toggle('puppet', who === 'marionete');
      kingFaceBox.innerHTML = face();
      kingName.textContent = name;
      kingLife.setAttribute('aria-label', `Vida ${who === 'rei' ? 'do' : 'de'} ${name}`);
      kingBar.style.setProperty('--half', String(half));
    }
    kingState(dizzy ? (puppet ? 'Tonta!' : 'Tonto!') : boss.rage ? 'Em fúria' : '');
    const share = Math.round(Math.max(0, Math.min(1, body.hp / body.maxHp)) * 500) / 500;
    if (share === kingShare) return;
    kingShare = share;
    kingBar.style.setProperty('--share', String(share));
    kingLife.setAttribute('aria-valuenow', String(Math.ceil(share * 100)));
  }

  // -------------------------------------------------------------- the streak

  const streakBox = find('.streak');
  const streakCount = text('.streak b');
  const streakName = text('.streak span');
  let streakShare = -1;

  function updateStreak({ streak: { count, tier, left }, status }: World): void {
    const shown = count >= STREAK_SHOWN && left > 0 && (status === 'playing' || status === 'choosing');
    streakBox.hidden = !shown;
    if (!shown) return;
    streakCount(`×${formatNumber(count)}`);
    streakName(tier ? STREAK_NAMES[tier - 1] : '');
    if (streakBox.dataset.tier !== String(tier)) streakBox.dataset.tier = String(tier);
    const share = Math.round(Math.max(0, Math.min(1, left / STREAK.window)) * 40) / 40;
    if (share !== streakShare) streakBox.style.setProperty('--left', String((streakShare = share)));
  }

  // -------------------------------------------------------------- the card found

  const foundBox = find('.found-card');
  const finds: { card: CardId; equipped: boolean }[] = [];
  let shownFor = 0;
  let lastFrame = 0;
  const foundShown = () => foundBox.classList.contains('show');

  function fillFound(): void {
    shownFor = 0;
    const next = finds[0];
    if (!next) return foundBox.replaceChildren();
    const { card, equipped } = next;
    foundBox.classList.toggle('golden', CARDS[card].golden);
    foundBox.innerHTML = `
      <span class="art">${cardArt(card, true)}</span>
      <strong>${CARD_NAMES[card]}</strong><span class="effect">${describeCard(card)}</span>
      <span class="where">${equipped ? 'Encaixada: já está valendo' : 'Guardada no álbum'}</span>
      <button type="button" class="found-close" aria-label="Fechar">×</button>`;
  }

  function dropFound(): void {
    finds.shift();
    foundBox.classList.remove('show');
    fillFound();
  }

  foundBox.addEventListener('click', dropFound);

  /** Its time only runs while the match is on screen. */
  function updateFound(): void {
    const now = performance.now();
    const visible = finds.length > 0 && screen === 'none' && !celebrating;
    if (visible && foundShown()) shownFor += now - lastFrame;
    lastFrame = now;
    if (shownFor >= FOUND_TIME) return dropFound();
    foundBox.classList.toggle('show', visible);
  }

  /** A match won while leveling keeps entries in pending, so only status decides. */
  function currentScreen(w: World, paused: boolean): Screen {
    if (menu) return menu;
    if (away) return 'none';
    if (w.status === 'won' || w.status === 'lost') return 'end';
    if (paused) return 'pause';
    return w.status === 'choosing' && !celebrating ? 'cards' : 'none';
  }

  function updateScreen(w: World, paused: boolean): void {
    const next = currentScreen(w, paused);
    const head = next === 'cards' ? w.pending[0] : null;
    if (next === screen && head === cards) return;
    screen = next;
    cards = head;
    armedAt = performance.now() + GUARD_MS;
    root.classList.toggle('in-menu', menu !== null);
    // What is behind a screen can be neither focused nor read.
    for (const behind of [top, skills]) behind.toggleAttribute('inert', next !== 'none');
    panel.classList.toggle('wide', next === 'album' || next === 'ranking' || (next === 'end' && !!result));
    overlay.hidden = next === 'none';
    overlay.dataset.screen = next === 'end' ? w.status : next;
    overlay.classList.toggle('big', next === 'cards' && w.pendingKinds[0] === 'class');
    overlay.classList.toggle('parcel', next === 'cards' && w.pendingKinds[0] === 'item');
    overlay.classList.toggle('lucky', next === 'cards' && isLucky(w));
    countingFrom = openUntil = null;
    panel.classList.remove('counting', 'opening');
    if (next === 'none') {
      (document.activeElement as HTMLElement | null)?.blur();
      panel.replaceChildren();
      return;
    }
    const panels = {
      title: titlePanel,
      album: albumPanel,
      ranking: rankingPanel,
      options: optionsPanel,
      cards: () => cardsPanel(w),
      pause: () => pausePanel(w),
      end: () => endPanel(w),
    };
    panel.innerHTML = panels[next]();
    // Restarts the entrance, which lasts as long as the guard against early clicks.
    panel.classList.remove('enter');
    void panel.offsetWidth;
    panel.classList.add('enter');
    panel.scrollTop = 0;
    if (next === 'cards' && overlay.classList.contains('lucky') && w.pending[0].length === 3) {
      openUntil = performance.now() + OPENING_TIME;
      armedAt = openUntil + GUARD_MS;
      panel.classList.add('opening');
    }
    if (next === 'end' && !counted) {
      counted = true;
      countingFrom = performance.now();
      panel.classList.add('counting');
      writeCount(0);
    }
    // On touch a focused card would look already picked.
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const target = touch ? panel : panel.querySelector<HTMLElement>('button');
    target?.focus({ preventScroll: true });
    // The line of the match just played is the one to see.
    const own = next === 'end' ? panel.querySelector<HTMLElement>('tr.new') : null;
    const board = own?.closest<HTMLElement>('.board');
    if (own && board) board.scrollTop = own.offsetTop - board.clientHeight / 2;
  }

  // -------------------------------------------------------------- status

  /** Waits for the cards to close, so the message is not hidden behind them. */
  function showNews(): void {
    if (!news.length || screen !== 'none' || celebrating) return;
    toast.textContent = `${news.length > 1 ? 'Novas skills' : 'Nova skill'}: ${news.join(' e ')}`;
    news = [];
    replay(toast, 'show');
  }

  /** Shows the skill of the class on the button: locked, ready, recharging, or active while its effect lasts on the hero. */
  function updateSkill(w: World, button: (typeof buttons)[number], slot: number, fresh: boolean): void {
    const { player, buffs } = w;
    const { element } = button;
    const skill: ButtonSkillId | undefined = CLASSES[player.classId].buttons[slot];
    const known = skill !== undefined && player.skills[skill] !== undefined;
    const name = skill ? SKILL_NAMES[skill] : '';
    const data = known ? SKILLS[skill] : null;
    const cooldown = known ? (player.cooldowns[skill] ?? 0) : 0;
    const effect = skill === 'muralha' || skill === 'ventoAFavor' ? (buffs[skill] ?? 0) : 0;
    const state = !known ? 'locked' : effect > 0 ? 'active' : cooldown > 0 ? 'cooling' : 'ready';
    if (skill !== button.skill) {
      button.icon.innerHTML = skill ? svg(SKILL_ICONS[skill]) : '';
      button.name(name);
    }
    if (state !== button.state || skill !== button.skill) {
      if (button.state === 'locked' && known && !fresh) news.push(name);
      element.classList.remove('locked', 'active', 'cooling', 'ready');
      element.classList.add(state);
      const status = { locked: `trancada até ${button.lock}`, active: 'ativa', cooling: 'recarregando', ready: 'pronta' };
      element.setAttribute('aria-label', `${name || `Skill ${button.key}`}, ${status[state]}`);
      button.state = state;
      button.skill = skill;
    }
    const left = effect || cooldown;
    button.seconds(left > 0 ? String(Math.ceil(left)) : '');
    const whole = effect && data && 'duration' in data ? data.duration : known ? cooldownOf(player, skill) : 1;
    const sweep = Math.round((left / whole) * 120) / 120;
    if (sweep !== button.sweep) {
      element.style.setProperty('--cool', String((button.sweep = sweep)));
    }
  }

  // -------------------------------------------------------------- the status window

  /** Restarts the animation that a class starts. */
  function replay(element: HTMLElement, name: string): void {
    element.classList.remove(name);
    void element.offsetWidth;
    element.classList.add(name);
  }

  function equipSlots({ player: { cards: equipped, slots } }: World): string {
    return Array.from({ length: slots }, (_, i) => {
      const card = equipped[i];
      return card
        ? `<span class="equip-slot filled" role="img" aria-label="${CARD_NAMES[card]}" title="${CARD_NAMES[card]}: ${describeCard(card)}">${cardFace(card)}</span>`
        : '<span class="equip-slot empty" role="img" aria-label="Espaço de carta vazio"></span>';
    }).join('');
  }

  /** The small icons of what the hero wears. */
  function updateWorn(w: World): void {
    const worn = wornItems(w);
    const key = worn.map(({ id, level }) => `${id}${level}`).join();
    if (key === wornShown) return;
    wornShown = key;
    wornBox.hidden = !worn.length;
    wornBox.innerHTML = worn
      .map((held) => `<span class="worn-item" role="img" aria-label="${itemLabel(held)}" title="${ITEM_NAMES[held.id]}: ${describeItem(held.id, held.level)}">${itemArt(held.id)}<b>${held.level}</b></span>`)
      .join('');
  }

  function updateStatus(w: World): void {
    const { classId, cards: equipped } = w.player;
    const level = classId === 'aprendiz' ? 0 : w.player.weapons[classId];
    const armed = level ? `+${level}` : '';
    if (armed !== weaponLevel.textContent) {
      weaponLevel.textContent = armed;
      weaponLevel.hidden = !armed;
      if (armed) weaponLevel.title = `${WEAPON_NAMES[classId as Fighter]} ${armed}`;
    }
    if (classId !== portraitOf) {
      portraitOf = classId;
      avatar.innerHTML = classFace(classId);
      className(CLASS_NAMES[classId]);
    }
    updateWorn(w);
    const key = `${w.player.slots}:${equipped.join()}`;
    if (key === slotsShown) return;
    slotsShown = key;
    equippedBox.innerHTML = equipSlots(w);
  }

  /** A short line about what was picked up, the newest first. Lines of the same kind add up. */
  function notice(
    kind: 'sucata' | 'pocao' | 'ima' | 'carta' | 'embrulho',
    key: string,
    amount: number,
    write: (total: number) => string,
    time = NOTICE_TIME,
  ): void {
    const now = performance.now();
    let line = notices.find((other) => other.key === key);
    const again = !!line;
    if (!line) {
      line = { element: document.createElement('li'), key, amount: 0, until: 0 };
      line.element.className = kind;
      notices.push(line);
      noticeList.prepend(line.element);
      if (notices.length > MAX_NOTICES) notices.shift()!.element.remove();
    }
    line.amount += amount;
    line.until = now + time;
    line.element.innerHTML = `${noticeIcon(kind)}${write(line.amount)}`;
    line.element.classList.remove('gone');
    if (again) replay(line.element, 'bump');
  }

  function updateNotices(): void {
    const now = performance.now();
    for (const name of ['base', 'class'] as const) {
      if (lit[name] && now >= lit[name]) {
        lit[name] = 0;
        status.classList.remove(`up-${name}`);
      }
    }
    if (!notices.length) return;
    notices = notices.filter(({ element, until }) => {
      if (until - NOTICE_LEAVING <= now) element.classList.add('gone');
      if (until > now) return true;
      element.remove();
      return false;
    });
  }

  function clearStatus(): void {
    notices = [];
    noticeList.replaceChildren();
    lit.base = lit.class = 0;
    status.classList.remove('up-base', 'up-class');
  }

  /** The last match drawn, to change screens between two frames. */
  let lastPaused = false;
  const refresh = () => match && updateScreen(match, lastPaused);

  function update(w: World, paused: boolean, scene = false): void {
    const { player } = w;
    celebrating = scene;
    lastPaused = paused;
    root.classList.toggle('celebrating', celebrating);
    const fresh = w !== match;
    if (fresh) {
      match = w;
      lastHp = player.hp;
      lastSucata = player.sucata;
      news = [];
      parcelTold = false;
      toast.classList.remove('show');
      finds.length = 0;
      foundBox.classList.remove('show');
      fillFound();
      clearStatus();
      result = null;
      counted = false;
    }
    if (player.hp < lastHp) flashHit((lastHp - player.hp) / player.maxHp);
    if (player.sucata > lastSucata) {
      find('.nut').animate?.([{ transform: 'scale(1.6) rotate(60deg)' }, { transform: 'none' }], 260);
    }
    lastHp = player.hp;
    lastSucata = player.sucata;
    root.classList.toggle('danger', player.hp < player.maxHp * 0.3);

    const baseXp = baseXpToNext(player.baseLevel);
    const classXp = classXpToNext(player.classLevel);
    hpBar(player.hp, player.maxHp, `${Math.ceil(player.hp)}/${player.maxHp}`);
    baseBar(player.baseXp, baseXp, `Base ${player.baseLevel}`);
    classBar(player.classXp, classXp, `Classe ${player.classLevel}`);
    clock(formatTime(w.time));
    sucata(formatNumber(player.sucata));
    basePercent(percentOf(player.baseXp, baseXp));
    classPercent(percentOf(player.classXp, classXp));
    updateStatus(w);
    updateNotices();
    if (root.dataset.class !== player.classId) root.dataset.class = player.classId;
    buttons.forEach((button, i) => updateSkill(w, button, i, fresh));
    updateKing(w);
    updateStreak(w);
    hint.classList.toggle('gone', w.time > HINT_TIME);
    updateScreen(w, paused);
    updateShows();
    showNews();
    updateFound();
  }

  applyOptions();
  return {
    update,
    title() {
      away = false;
      root.classList.remove('in-village');
      menu = 'title';
      refresh();
    },
    enterVillage() {
      away = true;
      menu = null;
      root.classList.add('in-village');
      finds.length = 0;
      foundBox.classList.remove('show');
      fillFound();
      refresh();
    },
    leaveVillage() {
      away = false;
      menu = null;
      panelClosed = undefined;
      root.classList.remove('in-village');
    },
    open(name, closed) {
      panelClosed = closed;
      openMenu(name);
    },
    inMenu: () => menu !== null,
    events(events) {
      for (const e of events) {
        if (e.type === 'levelUp') {
          replay(status, `up-${e.track}`);
          lit[e.track] = performance.now() + LEVEL_LIGHT;
        } else if (e.type === 'cardFound') {
          notice('carta', e.card, 1, () => `<b>${CARD_NAMES[e.card]}</b>`);
        } else if (e.type === 'parcelDrop' && !parcelTold) {
          parcelTold = true;
          notice('embrulho', 'embrulho', 1, () => PARCEL_HINT, PARCEL_HINT_TIME);
        } else if (e.type === 'luckyParcel') {
          notice('embrulho', 'sorte', 0, () => '<b>Fita dourada!</b> Embrulho de sorte');
        } else if (e.type === 'magnetGold') {
          notice('ima', 'ima', 0, () => '<b>Ímã dourado!</b>');
        } else if (e.type === 'streakUp') {
          replay(streakBox, 'step');
          announce.textContent = `${STREAK_NAMES[e.tier - 1]}: ${e.count} seguidas`;
        } else if (e.type === 'echoSpawn') {
          announce.textContent = `${ECHO_NAMES[e.kind]} voltou`;
        } else if (e.type === 'championSpawn') {
          announce.textContent = `Um ${CHAMPION_NAME} apareceu`;
        } else if (e.type === 'championDown') {
          announce.textContent = `${CHAMPION_NAME} derrotado!`;
        } else if (e.type === 'puppetWarn') {
          announce.textContent = `${PUPPET_NAME} está chegando`;
        } else if (e.type === 'puppetArrive') {
          announce.textContent = `${PUPPET_NAME} chegou`;
        } else if (e.type === 'puppetRage') {
          announce.textContent = `${PUPPET_NAME} está em fúria`;
        } else if (e.type === 'puppetDefeated') {
          announce.textContent = `${PUPPET_NAME} foi derrotada!`;
        } else if (e.type === 'puppetLeaves') {
          announce.textContent = `Os fios recolheram ${PUPPET_NAME}`;
        } else if (e.type === 'kingWarning') {
          announce.textContent = `O ${KING_NAME} está chegando`;
        } else if (e.type === 'kingArrived') {
          announce.textContent = `O ${KING_NAME} chegou`;
        } else if (e.type === 'kingDefeated') {
          announce.textContent = 'Rei derrotado!';
        } else if (e.type !== 'pickup') continue;
        else if (e.kind === 'sucata') notice('sucata', 'sucata', e.value, (total) => `<b>+${total}</b> Sucata`);
        else if (e.kind === 'pocao') notice('pocao', 'pocao', 0, () => `<b>+${Math.round(e.value * 100)}%</b> Vida`);
      }
    },
    result(placing) {
      result = placing;
    },
    found(card, equipped) {
      finds.push({ card, equipped });
      if (finds.length === 1) fillFound();
    },
  };
}
