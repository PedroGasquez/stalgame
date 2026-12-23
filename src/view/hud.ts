import { DAMAGE, HERO, LEVELING, MATCH_DURATION, SKILLS } from '../sim/data';
import { baseXpToNext, classXpToNext } from '../sim/progression';
import type { Choice, Stat, World, ZoneSkillId } from '../sim/types';
import { formatNumber } from './numbers';

export type Options = { fewerNumbers: boolean; noShake: boolean; lessGlow: boolean };

type Handlers = {
  choose(i: number): void;
  restart(): void;
  /** Pauses or resumes. */
  pause(): void;
  /** Called with the saved options at once, and again whenever one changes. */
  options?(o: Options): void;
};

type Screen = 'none' | 'cards' | 'pause' | 'end';

/** Clicks and keys are ignored for this long after a screen or new cards appear. */
const GUARD_MS = 300;
const STORAGE_KEY = 'stalgame.options';
/** Seconds of the match during which the controls are explained. */
const HINT_TIME = 7;

/** The hit flash: milliseconds, weakest opacity and how much the share of life lost adds. */
const HIT_FLASH = { time: 380, base: 0.1, perShare: 3 };

const OPTION_LABELS: [keyof Options, string, string][] = [
  ['fewerNumbers', 'Menos números', 'Mostra só os mais recentes e soma os do mesmo alvo'],
  ['noShake', 'Sem tremor', 'A câmera não treme'],
  ['lessGlow', 'Menos brilho', 'Clarões e luzes mais fracos'],
];

const SKILL_BUTTONS: { skill: ZoneSkillId; name: string; key: string; lock: string; icon: string }[] = [
  {
    skill: 'chuvaDeBrasas',
    name: 'Chuva de Brasas',
    key: 'Q',
    lock: `Classe ${LEVELING.changeAtClassLevel}`,
    icon: '<path d="M10 4c4 6 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11zM27 2c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-5 4-9zM24 19c4 6 6 9 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z"/>',
  },
  {
    skill: 'circuloDeVelas',
    name: 'Círculo de Velas',
    key: 'E',
    lock: `Classe ${LEVELING.secondButtonAtClassLevel}`,
    icon: '<path d="M18 2c3 3 3 6 0 8-3-2-3-5 0-8zM16 12h4v9h-4zM6 11c3 3 3 6 0 8-3-2-3-5 0-8zM4 21h4v9H4zM30 11c3 3 3 6 0 8-3-2-3-5 0-8zM28 21h4v9h-4zM18 22c3 3 3 5 0 7-3-2-3-4 0-7zM16 30h4v5h-4z"/>',
  },
];
const LOCK_ICON =
  '<path d="M10 16v-4a8 8 0 0 1 16 0v4h2v16H8V16zm4 0h8v-4a4 4 0 0 0-8 0z" fill-rule="evenodd"/>';

const svg = (paths: string, name: string) =>
  `<svg class="${name}" viewBox="0 0 36 36" aria-hidden="true">${paths}</svg>`;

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
      <div class="sucata" title="Sucata">${svg('<path d="M18 3l13 7.5v15L18 33 5 25.5v-15zm0 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" fill-rule="evenodd"/>', 'nut')}<b></b><span class="sr">de sucata</span></div>
      <button type="button" class="pause-button" aria-label="Pausar">${svg('<path d="M9 6h7v24H9zM20 6h7v24h-7z"/>', '')}</button>
    </div>
  </div>
  <div class="toast" role="status"></div>
  <p class="hint">
    <span class="for-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ou setas para andar. O ataque é automático.</span>
    <span class="for-touch">Arraste o polegar na metade esquerda para andar. O ataque é automático.</span>
  </p>
  <div class="skills">
    ${SKILL_BUTTONS.map(
      ({ name, key, lock, icon }, i) => `
      <button type="button" class="cast locked" data-cast="${i}" tabindex="-1">
        <span class="face">${svg(icon, 'icon')}${svg(LOCK_ICON, 'lock')}<span class="cool"></span><b></b><kbd>${key}</kbd></span>
        <span class="name">${name}</span><span class="needs">${lock}</span>
      </button>`,
    ).join('')}
  </div>
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="panel-title" hidden>
    <div class="panel" tabindex="-1"></div>
  </div>`;

const formatPercent = (share: number) =>
  `${Number((share * 100).toFixed(2)).toLocaleString('pt-BR')}%`;

/** "+1 golpe", "+2 golpes". */
const plus = (count: number, noun: string) => `+${count} ${noun}${count === 1 ? '' : 's'}`;

/** What each point does now, for the current class and level. */
function describeStat(w: World, stat: Stat): string {
  const mage = w.player.classId === 'mago';
  const effect: Record<Stat, string> = {
    forca: 'Seu ataque básico bate mais forte',
    agilidade: 'Anda e ataca mais rápido',
    vigor: `+${HERO.hpPerVigor} de vida máxima`,
    mente: mage ? 'Ataque e skills batem mais forte' : 'Skills do Mago batem mais forte',
    sorte: `+${formatPercent(DAMAGE.critPerSorte)} de chance de crítico`,
  };
  return `${effect[stat]}. Agora:\u00a0${w.player.stats[stat]}`;
}

const SKILL_TEXT: Record<string, [learn: string, upgrade: string]> = {
  fagulhas: ['Rajada automática de golpes no alvo mais próximo', `${plus(SKILLS.fagulhas.hitsPerLevel, 'golpe')} por rajada`],
  vagalumes: ['Luzes giram à sua volta e queimam quem encosta', plus(SKILLS.vagalumes.countPerLevel, 'vagalume')],
  chuvaDeBrasas: ['', 'Cada brasa bate mais forte'],
  circuloDeVelas: ['', 'As velas queimam mais forte'],
};

function describe(w: World, { id, kind }: Choice): string {
  const key = id.split(':')[1];
  if (kind === 'stat') return describeStat(w, key as Stat);
  if (kind === 'class') return 'Magia de lanterna. Libera a Chuva de Brasas no botão. Seus pontos de Força viram Mente';
  return SKILL_TEXT[key]?.[kind === 'skill' ? 0 : 1] ?? '';
}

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
  const options: Options = { fewerNumbers: false, noShake, lessGlow: false };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Options> | null;
    for (const [name] of OPTION_LABELS) {
      if (typeof saved?.[name] === 'boolean') options[name] = saved[name];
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
export function createHud(
  root: HTMLElement,
  on: Handlers,
): { update(w: World, paused: boolean): void } {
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
  const panel = find('.panel');
  const buttons = SKILL_BUTTONS.map((info, i) => {
    const element = find(`[data-cast="${i}"]`);
    const seconds = element.querySelector('b')!;
    return { ...info, element, seconds, state: '', shown: '', sweep: -1 };
  });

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
  /** Message waiting to be shown. */
  let news = '';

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
    if (button.dataset.card) pickCard(Number(button.dataset.card));
    else if (armed() && button.dataset.action === 'resume') on.pause();
    else if (armed() && button.dataset.action === 'restart') on.restart();
  });
  panel.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    options[input.name as keyof Options] = input.checked;
    saveOptions(options);
    applyOptions();
  });
  find('.pause-button').addEventListener('click', () => on.pause());
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat) {
      // A held Enter would otherwise click through one screen after another.
      if (screen !== 'none' && e.code === 'Enter') e.preventDefault();
      return;
    }
    if (e.code === 'Escape' && screen !== 'end') on.pause();
    const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
    if (digit) pickCard(Number(digit[1]) - 1);
  });

  // ------------------------------------------------------------- screens

  function cardsPanel(w: World): string {
    const { baseLevel, classLevel } = w.player;
    const [title, subtitle] = {
      attribute: [`Base ${baseLevel}!`, 'Ganhe 1 ponto de atributo'],
      class: ['Chegou a sua hora', 'O Aprendiz encontra um caminho'],
      classSkill: ['Primeira skill', 'Escolha 1'],
      classLevel: [`Classe ${classLevel}!`, 'Escolha 1 reforço'],
    }[w.pendingKinds[0]];
    const more = w.pending.length - 1;
    const waiting = more > 0 ? `<p class="more">Depois desta: mais ${more}</p>` : '';
    const items = w.pending[0].map(
      (choice, i) => `
      <button type="button" class="card ${choice.kind}" data-card="${i}">
        <kbd>${i + 1}</kbd><small>${CARD_TAGS[choice.kind]}</small>
        <strong>${choice.label}</strong><span>${describe(w, choice)}</span>
      </button>`,
    );
    return `<h2 id="panel-title">${title}</h2><p>${subtitle}</p>
      <div class="cards">${items.join('')}</div>${waiting}`;
  }

  const pausePanel = () => `
    <h2 id="panel-title">Pausa</h2><p>A lanterna espera por você</p>
    <div class="options">${OPTION_LABELS.map(
      ([name, label, about]) => `
      <label><input type="checkbox" name="${name}" ${options[name] ? 'checked' : ''} />
        <span><strong>${label}</strong>${about}</span></label>`,
    ).join('')}</div>
    <button type="button" class="main" data-action="resume">Continuar</button>`;

  const endPanel = (w: World) => `
    <h2 id="panel-title">${w.status === 'won' ? 'Você resistiu!' : 'A lanterna se apagou'}</h2>
    <p>${w.status === 'won' ? 'O Vale do Sótão dorme em paz esta noite' : 'O vale guarda o que você descobriu'}</p>
    <dl>
      <div><dt>Tempo</dt><dd>${formatTime(w.time)}</dd></div>
      <div><dt>Mortes</dt><dd>${formatNumber(w.stats.kills)}</dd></div>
      <div><dt>Maior golpe</dt><dd>${formatNumber(w.stats.maxHit)}</dd></div>
    </dl>
    <button type="button" class="main" data-action="restart">Jogar de novo</button>`;

  /** A match won while leveling keeps entries in pending, so only status decides. */
  function currentScreen(w: World, paused: boolean): Screen {
    if (w.status === 'won' || w.status === 'lost') return 'end';
    if (paused) return 'pause';
    return w.status === 'choosing' ? 'cards' : 'none';
  }

  function updateScreen(w: World, paused: boolean): void {
    const next = currentScreen(w, paused);
    const head = next === 'cards' ? w.pending[0] : null;
    if (next === screen && head === cards) return;
    screen = next;
    cards = head;
    armedAt = performance.now() + GUARD_MS;
    overlay.hidden = next === 'none';
    overlay.dataset.screen = next === 'end' ? w.status : next;
    if (next === 'none') {
      (document.activeElement as HTMLElement | null)?.blur();
      panel.replaceChildren();
      return;
    }
    panel.innerHTML =
      next === 'cards' ? cardsPanel(w) : next === 'pause' ? pausePanel() : endPanel(w);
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
    if (!news || screen !== 'none') return;
    toast.textContent = news;
    news = '';
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
  }

  function updateSkill(w: World, button: (typeof buttons)[number], fresh: boolean): void {
    const { element, skill } = button;
    const left = w.player.cooldowns[skill] ?? 0;
    const state = w.player.skills[skill] === undefined ? 'locked' : left > 0 ? 'cooling' : 'ready';
    if (state !== button.state) {
      if (button.state === 'locked' && !fresh) news = `Nova skill: ${button.name}`;
      element.classList.remove('locked', 'cooling', 'ready');
      element.classList.add(state);
      const status = { locked: `trancada até ${button.lock}`, cooling: 'recarregando', ready: 'pronta' };
      element.setAttribute('aria-label', `${button.name}, ${status[state]}`);
      button.state = state;
    }
    const seconds = state === 'cooling' ? String(Math.ceil(left)) : '';
    if (seconds !== button.shown) button.seconds.textContent = button.shown = seconds;
    const sweep = Math.round((left / SKILLS[skill].cooldown) * 120) / 120;
    if (sweep !== button.sweep) {
      element.style.setProperty('--cool', String((button.sweep = sweep)));
    }
  }

  function update(w: World, paused: boolean): void {
    const { player } = w;
    const fresh = w !== match;
    if (fresh) {
      match = w;
      lastHp = player.hp;
      lastSucata = player.sucata;
      news = '';
      toast.classList.remove('show');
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
    for (const button of buttons) updateSkill(w, button, fresh);
    hint.classList.toggle('gone', w.time > HINT_TIME);
    updateScreen(w, paused);
    showNews();
  }

  applyOptions();
  return { update };
}
