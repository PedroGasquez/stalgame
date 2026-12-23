import { createSave, type Save } from '../save';
import { CARD_SLOTS, CARDS, CLASSES, LEVELING, MATCH_DURATION, SKILLS } from '../sim/data';
import { CARD_NAMES, CLASS_NAMES, SKILL_NAMES } from '../sim/names';
import { baseXpToNext, classXpToNext } from '../sim/progression';
import type { ButtonSkillId, CardId, Choice, World } from '../sim/types';
import { cardArt } from './cardart';
import { describe, describeCard, describeClass, describePoints, hintCard, type Path } from './cardtext';
import { classPortrait, LOCK_ICON, NUT_ICON, PAUSE_ICON, SKILL_ICONS, svg } from './icons';
import { formatNumber } from './numbers';
import { titleArt } from './titleart';

/** The checkboxes of the pause. */
type Toggle = 'fewerNumbers' | 'noShake' | 'lessGlow';
/** volume goes from 0 to 100. */
export type Options = Record<Toggle | 'sound', boolean> & { volume: number };

type Handlers = {
  choose(i: number): void;
  restart(): void;
  /** "Jogar" on the title screen. */
  play?(): void;
  /** Pauses or resumes. */
  pause(): void;
  /** Called with the saved options at once, and again whenever one changes. */
  options?(o: Options): void;
};

type Screen = 'none' | 'title' | 'album' | 'cards' | 'pause' | 'end';

export type Hud = {
  /** celebrating: the class change scene is playing, and the cards wait. */
  update(w: World, paused: boolean, celebrating?: boolean): void;
  /** Shows the title screen, until "Jogar". */
  title(): void;
  /** True on the title and in the album: there is no match being played. */
  inMenu(): boolean;
  /** Shows a card just picked up, large, without stopping the match. */
  found(card: CardId, equipped: boolean): void;
};

/** Clicks and keys are ignored for this long after a screen or new cards appear. */
const GUARD_MS = 300;
const STORAGE_KEY = 'stalgame.options';
/** Seconds of the match during which the controls are explained. */
const HINT_TIME = 7;
/** Milliseconds a found card stays up. */
const FOUND_TIME = 2600;
const DEFAULT_VOLUME = 70;
const ALL_CARDS = Object.keys(CARDS) as CardId[];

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
    <div class="bars">
      <div class="bar hp"><i></i><b></b></div>
      <div class="bar base"><i></i><b></b></div>
      <div class="bar class"><i></i><b></b></div>
    </div>
    <div class="clock"><strong></strong><span>de ${MATCH_DURATION / 60} min</span></div>
    <div class="side">
      <div class="sucata" title="Sucata">${svg(NUT_ICON, 'nut')}<b></b><span class="sr">de sucata</span></div>
      <button type="button" class="pause-button" aria-label="Pausar">${svg(PAUSE_ICON)}</button>
    </div>
  </div>
  <div class="toast" role="status"></div>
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

const CARD_TAGS: Record<Choice['kind'], string> = {
  stat: 'Atributo',
  skill: 'Skill nova',
  upgrade: 'Melhoria',
  class: 'Classe',
};

const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function loadOptions(): Options {
  const noShake = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const options: Options = { fewerNumbers: false, noShake, lessGlow: false, sound: true, volume: DEFAULT_VOLUME };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Options> | null;
    for (const name of [...OPTION_LABELS.map(([toggle]) => toggle), 'sound'] as const) {
      if (typeof saved?.[name] === 'boolean') options[name] = saved[name];
    }
    if (typeof saved?.volume === 'number') options.volume = Math.max(0, Math.min(100, saved.volume));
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
    const fill = find(`.${name} i`);
    const label = text(`.${name} b`);
    let shown = -1;
    return (value: number, max: number, caption: string) => {
      const share = Math.round(Math.max(0, Math.min(1, value / max)) * 500) / 500;
      if (share !== shown) fill.style.transform = `scaleX(${(shown = share)})`;
      label(caption);
    };
  };

  const hpBar = bar('hp');
  const baseBar = bar('base');
  const classBar = bar('class');
  const clock = text('.clock strong');
  const sucata = text('.sucata b');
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
  let menu: 'title' | 'album' | null = null;
  /** Where "Voltar" leads from the album: the title, or else the end of the match. */
  let albumFromTitle = false;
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
    if (equip) changeSlot(equip as CardId, true);
    else if (remove) changeSlot(remove as CardId, false);
    else if (action === 'resume') on.pause();
    else if (action === 'restart') on.restart();
    else if (action === 'play') {
      menu = null;
      on.play?.();
    } else if (action === 'album') openAlbum();
    else if (action === 'back') closeAlbum();
  });
  const setOption = (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (input.type === 'range') options.volume = Number(input.value);
    else options[input.name as Toggle | 'sound'] = input.checked;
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
      if (screen === 'album') closeAlbum();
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

  function cardsPanel(w: World): string {
    const { baseLevel, classId, classLevel } = w.player;
    const kind = w.pendingKinds[0];
    const [title, subtitle] = {
      attribute: [`Base ${baseLevel}!`, 'Ganhe 1 ponto de atributo'],
      class: ['Escolha o seu caminho', 'Ele vale até o fim da partida'],
      classSkill: [`Agora você é ${CLASS_NAMES[classId]}!`, 'Escolha a primeira skill automática'],
      classLevel: [`Classe ${classLevel}!`, 'Escolha 1 reforço'],
    }[kind];
    const more = w.pending.length - 1;
    const waiting = more > 0 ? `<p class="more">Depois desta: mais ${more}</p>` : '';
    const items = w.pending[0].map((choice, i) =>
      choice.kind === 'class' ? classCard(w, choice, i) : `
      <button type="button" class="card ${choice.kind}" data-card="${i}">
        <kbd>${i + 1}</kbd><small>${CARD_TAGS[choice.kind]}</small>
        <strong>${choice.label}</strong><span>${describe(w, choice)}</span>
      </button>`,
    );
    return `<h2 id="panel-title">${title}</h2><p>${subtitle}</p>
      <div class="${kind === 'class' ? 'paths' : 'cards'}">${items.join('')}</div>${waiting}`;
  }

  const pausePanel = () => `
    <h2 id="panel-title">Pausa</h2><p>A lanterna espera por você</p>
    <div class="options">${OPTION_LABELS.map(
      ([name, label, about]) => `
      <label><input type="checkbox" name="${name}" ${options[name] ? 'checked' : ''} />
        <span><strong>${label}</strong>${about}</span></label>`,
    ).join('')}</div>
    ${soundPanel()}
    <button type="button" class="main" data-action="resume">Continuar</button>`;

  const endPanel = (w: World) => `
    <h2 id="panel-title">${w.status === 'won' ? 'Você resistiu!' : 'A lanterna se apagou'}</h2>
    <p>${w.status === 'won' ? 'O Vale do Sótão dorme em paz esta noite' : 'O vale guarda o que você descobriu'}</p>
    <dl>
      <div><dt>Tempo</dt><dd>${formatTime(w.time)}</dd></div>
      <div><dt>Mortes</dt><dd>${formatNumber(w.stats.kills)}</dd></div>
      <div><dt>Maior golpe</dt><dd>${formatNumber(w.stats.maxHit)}</dd></div>
    </dl>
    <button type="button" class="main" data-action="restart">Jogar de novo</button>
    <button type="button" class="second" data-action="album">Álbum</button>`;

  const soundPanel = () => `
    <div class="sound">
      <label><input type="checkbox" name="sound" ${options.sound ? 'checked' : ''} /><span><strong>Sons</strong></span></label>
      <label class="volume"><span>Volume</span><input type="range" name="volume" min="0" max="100" step="5" value="${options.volume}" /></label>
    </div>`;

  const titlePanel = () => `
    <h1 class="game-title" id="panel-title" aria-label="Stalgame">${titleArt()}</h1>
    <p class="tagline">Mantenha a lanterna acesa no Vale do Sótão</p>
    <button type="button" class="main" data-action="play">Jogar</button>
    <button type="button" class="second" data-action="album">Álbum</button>
    <p class="note">Sucata guardada: ${formatNumber(save.sucata)}</p>`;

  const copiesEquipped = (card: CardId) => save.equipped.filter((other) => other === card).length;

  function albumTile(card: CardId): string {
    const count = save.count(card);
    const equipped = copiesEquipped(card);
    const name = CARD_NAMES[card];
    const full = save.equipped.length >= CARD_SLOTS;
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
    const slots = Array.from({ length: CARD_SLOTS }, (_, i) => {
      const card = save.equipped[i];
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

  function openAlbum(): void {
    albumFromTitle = menu === 'title';
    menu = 'album';
    refresh();
  }

  function closeAlbum(): void {
    menu = albumFromTitle ? 'title' : null;
    refresh();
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
    panel.classList.toggle('wide', next === 'album');
    overlay.hidden = next === 'none';
    overlay.dataset.screen = next === 'end' ? w.status : next;
    overlay.classList.toggle('big', next === 'cards' && w.pendingKinds[0] === 'class');
    if (next === 'none') {
      (document.activeElement as HTMLElement | null)?.blur();
      panel.replaceChildren();
      return;
    }
    const panels = {
      title: titlePanel,
      album: albumPanel,
      cards: () => cardsPanel(w),
      pause: pausePanel,
      end: () => endPanel(w),
    };
    panel.innerHTML = panels[next]();
    // Restarts the entrance, which lasts as long as the guard against early clicks.
    panel.classList.remove('enter');
    void panel.offsetWidth;
    panel.classList.add('enter');
    panel.scrollTop = 0;
    // On touch a focused card would look already picked.
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const target = touch ? panel : panel.querySelector<HTMLElement>('button');
    target?.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------- status

  /** Waits for the cards to close, so the message is not hidden behind them. */
  function showNews(): void {
    if (!news.length || screen !== 'none' || celebrating) return;
    toast.textContent = `${news.length > 1 ? 'Novas skills' : 'Nova skill'}: ${news.join(' e ')}`;
    news = [];
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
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
    const whole = effect && data && 'duration' in data ? data.duration : (data?.cooldown ?? 1);
    const sweep = Math.round((left / whole) * 120) / 120;
    if (sweep !== button.sweep) {
      element.style.setProperty('--cool', String((button.sweep = sweep)));
    }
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
      toast.classList.remove('show');
      finds.length = 0;
      foundBox.classList.remove('show');
      fillFound();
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
    if (root.dataset.class !== player.classId) root.dataset.class = player.classId;
    buttons.forEach((button, i) => updateSkill(w, button, i, fresh));
    hint.classList.toggle('gone', w.time > HINT_TIME);
    updateScreen(w, paused);
    showNews();
    updateFound();
  }

  applyOptions();
  return {
    update,
    title() {
      menu = 'title';
      refresh();
    },
    inMenu: () => menu !== null,
    found(card, equipped) {
      finds.push({ card, equipped });
      if (finds.length === 1) fillFound();
    },
  };
}
