import type { Save } from '../save';
import { CARDS, FORGE, MAX_CARD_SLOTS, SCRAP, SLOT_PRICES } from '../sim/data';
import { CARD_NAMES, CLASS_NAMES, WEAPON_NAMES } from '../sim/names';
import type { CardId, ClassId, Fighter, Vec } from '../sim/types';
import type { SoundName } from '../sound';
import { PLACES, type PlaceId, type Service } from '../village/map';
import { createTalk, NAMES, type Facts } from '../village/talk';
import type { Village } from '../village/village';
import { cardArt } from './cardart';
import { NUT_ICON, PAUSE_ICON, RETALHO_ICON, svg } from './icons';
import { formatNumber } from './numbers';
import { loadPortraits, portrait } from './portraits';
import { BLOWS, FORGE_TIME, type ForgeAct, type VillageState } from './villagestate';

// Everything written over Vila Retalho: who is near, what they say and the windows of their services.

export type VillageHandlers = {
  play(): void;
  title(): void;
  /** A panel of the match HUD, over the village. closed: it was shut. */
  open(screen: 'album' | 'ranking' | 'options', closed: () => void): void;
  /** Leads the hero somewhere. */
  walk(pos: Vec): void;
  stop(): void;
  sound(name: SoundName, tune?: number): void;
};

type Window = 'conversa' | 'forja' | 'atelie' | 'banca' | 'menu';
type Price = { sucata: number; retalhos: number };

/** Clicks and keys are ignored for this long after a window changes, so that nothing is spent twice. */
const GUARD_MS = 300;
const FIGHTERS = Object.keys(WEAPON_NAMES) as Fighter[];
const ALL_CARDS = Object.keys(CARDS) as CardId[];
/** The pitch of each voice. */
const TUNE: Partial<Record<PlaceId, number>> = { dedal: 0.7, alfinete: 1.35, retros: 1, botao: 1.7, fita: 1.15, bulim: 0.55 };
/** What the button near them says. */
const VERBS: Partial<Record<Service, string>> = { mural: 'Ler', portao: 'Partir' };
const SERVICE_BUTTON: Partial<Record<Service, string>> = { forja: 'Forjar', atelie: 'Ver o ateliê', banca: 'Trocar cartas' };

const MARKUP = `
  <div class="v-ui">
    <div class="v-top">
      <div class="v-purse">
        <span class="v-sucata" title="Sucata">${svg(NUT_ICON, 'nut')}<b></b><span class="sr">de sucata</span></span>
        <span class="v-retalhos" title="Retalhos">${svg(RETALHO_ICON, 'patch')}<b></b><span class="sr">retalhos</span></span>
      </div>
      <button type="button" class="v-menu-button" aria-label="Menu da vila">${svg(PAUSE_ICON)}</button>
    </div>
    <p class="v-hint">
      <span class="for-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> ou setas para andar. <kbd>E</kbd> para falar.</span>
      <span class="for-touch">Arraste o polegar na metade esquerda, ou toque em alguém.</span>
    </p>
    <div class="v-prompt" hidden><strong class="v-name"></strong><button type="button" class="v-talk"><span></span> <kbd>E</kbd></button></div>
    <div class="v-layer" role="dialog" aria-modal="true" aria-labelledby="v-title" hidden><div class="v-window" tabindex="-1"></div></div>
    <p class="sr" role="status"></p>
  </div>
  <div class="v-curtain" aria-hidden="true"></div>`;

const sucataText = (n: number) => `${formatNumber(n)} de sucata`;
const retalhosText = (n: number) => `${formatNumber(n)} ${n === 1 ? 'retalho' : 'retalhos'}`;
const priceText = ({ sucata, retalhos }: Price) =>
  retalhos ? `${sucataText(sucata)} e ${retalhosText(retalhos)}` : sucataText(sucata);
const bonus = (level: number) => `+${Math.round(level * FORGE.damagePerLevel * 100)}%`;
const scrapValue = (card: CardId) => (card === 'rei' || card === 'marionete' ? SCRAP[card] : CARDS[card].golden ? SCRAP.golden : SCRAP.common);

export function createVillageHud(
  root: HTMLElement,
  save: Save,
  on: VillageHandlers,
  { random = Math.random, roll = Math.random }: { random?: () => number; roll?: () => number } = {},
) {
  root.innerHTML = MARKUP;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const ui = find('.v-ui');
  const layer = find('.v-layer');
  const box = find('.v-window');
  const prompt = find('.v-prompt');
  const talkButton = find<HTMLButtonElement>('.v-talk');
  const menuButton = find<HTMLButtonElement>('.v-menu-button');
  const live = find('[role="status"]');
  const curtain = find('.v-curtain');

  const talk = createTalk(random);
  let there = false;
  /** A panel of the match HUD is over the village. */
  let covered = false;
  let shown: Window | null = null;
  let near: PlaceId | null = null;
  /** Touched from far: the conversation opens on arrival. */
  let wanted: PlaceId | null = null;
  let speaker: PlaceId | null = null;
  let lines: string[] = [];
  let lineAt = 0;
  let classId: Fighter = 'espadachim';
  let lastClass: ClassId = 'aprendiz';
  let lastMatch: Facts['last'] = null;
  /** The scene of the forge: the act, the seconds in it and what the blow gave. */
  let forge: { act: ForgeAct; time: number; ok: boolean; from: number; level: number } | null = null;
  let armedAt = 0;
  const armed = () => performance.now() >= armedAt;

  const say = (text: string) => {
    live.textContent = '';
    live.textContent = text;
  };

  // ------------------------------------------------------------- the purse and who is near

  let purse = '';
  function updatePurse(): void {
    const next = `${save.sucata} ${save.retalhos}`;
    if (next === purse) return;
    purse = next;
    find('.v-sucata b').textContent = formatNumber(save.sucata);
    find('.v-retalhos b').textContent = formatNumber(save.retalhos);
  }

  function updatePrompt(): void {
    prompt.hidden = !near || !!shown;
    if (!near) return;
    const { service } = PLACES.find((p) => p.id === near)!;
    find('.v-name').textContent = NAMES[near];
    talkButton.firstElementChild!.textContent = VERBS[service] ?? 'Falar';
  }

  // ------------------------------------------------------------- the windows

  const facts = (): Facts => ({
    visits: save.visits,
    kingBeaten: save.count('rei') > 0 || save.ranking().some((run) => run.king),
    maxed: FIGHTERS.some((id) => save.weapons[id] >= FORGE.maxLevel),
    last: lastMatch,
    canForge: FIGHTERS.some((id) => {
      const level = save.weapons[id];
      return level < FORGE.maxLevel && affords({ sucata: FORGE.sucata[level], retalhos: FORGE.retalhos[level] });
    }),
    canSew: save.slots < MAX_CARD_SLOTS && affords(SLOT_PRICES[save.slots - 2]),
    spare: ALL_CARDS.some((card) => save.spare(card) > 0),
  });
  const affords = (price: Price) => save.sucata >= price.sucata && save.retalhos >= price.retalhos;
  function missing(price: Price): string {
    const sucata = Math.max(0, price.sucata - save.sucata);
    const retalhos = Math.max(0, price.retalhos - save.retalhos);
    if (!sucata && !retalhos) return '';
    const parts = [sucata ? sucataText(sucata) : '', retalhos ? retalhosText(retalhos) : ''].filter(Boolean);
    return `${sucata === 1 || (!sucata && retalhos === 1) ? 'Falta' : 'Faltam'} ${parts.join(' e ')}.`;
  }

  const head = (title: string) => `
    <h2 class="v-title" id="v-title">${title}</h2>
    <button type="button" class="v-close" data-action="close" aria-label="Fechar">×</button>`;
  const actions = (...buttons: string[]) => `<div class="v-actions">${buttons.join('')}</div>`;
  const button = (action: string, label: string, kind = 'v-second', more = '') =>
    `<button type="button" class="${kind}" data-action="${action}"${more}>${label}</button>`;

  function talkWindow(): string {
    const { service } = PLACES.find((p) => p.id === speaker)!;
    const more = lineAt < lines.length - 1;
    const main = more
      ? button('next', 'Continuar', 'v-main')
      : SERVICE_BUTTON[service]
        ? button('serve', SERVICE_BUTTON[service], 'v-main')
        : button('close', 'Tchau', 'v-main');
    const bye = more || SERVICE_BUTTON[service] ? button('close', 'Tchau') : '';
    return `${head(NAMES[speaker!])}
      <div class="v-speech"><span class="v-face" aria-hidden="true">${portrait(speaker!)}</span><p class="v-line">${lines[lineAt]}</p></div>
      ${actions(main, bye)}`;
  }

  function outcome(): string {
    const { ok, from, level } = forge!;
    const weapon = WEAPON_NAMES[classId];
    const text = ok
      ? `Deu certo! ${weapon} agora é +${level}.`
      : level < from
        ? `Falhou. ${weapon} voltou para +${level}, inteira.`
        : `Falhou. ${weapon} continua em +${level}, inteira.`;
    return `${head('Forja')}
      <div class="v-speech">
        <span class="v-face" aria-hidden="true">${portrait('dedal', ok ? 'alegre' : 'triste')}</span>
        <p class="v-outcome ${ok ? 'success' : 'failure'}">${text}</p>
      </div>
      ${actions(button('again', 'Continuar', 'v-main'))}`;
  }

  function forgeWindow(): string {
    if (forge?.act === 'martela') {
      return `<h2 class="v-title sr" id="v-title">Forja</h2>
        <div class="v-strikes" aria-hidden="true"><i></i><i></i><i></i></div>
        <p class="v-skip">Toque ou aperte uma tecla para pular</p>`;
    }
    if (forge) return outcome();
    const level = save.weapons[classId];
    const tabs = FIGHTERS.map(
      (id) => `<button type="button" data-class="${id}" aria-pressed="${id === classId}">${CLASS_NAMES[id]}</button>`,
    ).join('');
    const top = `${head('Forja')}
      <div class="v-tabs" role="group" aria-label="Classe">${tabs}</div>
      <p class="v-weapon">${WEAPON_NAMES[classId]} <span class="sr">do ${CLASS_NAMES[classId]}</span></p>`;
    if (level >= FORGE.maxLevel) {
      return `${top}
        <div class="v-levels"><span class="v-now">+${level}</span></div>
        <p class="v-gain">${bonus(level)} de dano. Está no máximo!</p>
        ${actions(button('close', 'Tchau', 'v-main'))}`;
    }
    const price = { sucata: FORGE.sucata[level], retalhos: FORGE.retalhos[level] };
    const chance = FORGE.chance[level];
    const fallen = Math.max(Math.min(level, FORGE.safeLevel), level - 1);
    const risk =
      chance >= 1
        ? `Até o +${FORGE.safeLevel} a martelada nunca falha.`
        : `Se falhar, a arma ${fallen < level ? `volta para +${fallen}` : `continua em +${level}`}. Ela não quebra, mas o preço é gasto.`;
    const lack = missing(price);
    return `${top}
      <div class="v-levels"><span class="v-now">+${level}</span> <span aria-label="para">→</span> <span class="v-next">+${level + 1}</span></div>
      <p class="v-gain">Dano da arma: de ${bonus(level)} para ${bonus(level + 1)}</p>
      <dl class="v-price">
        <div class="v-cost"><dt>Preço</dt><dd>${priceText(price)}</dd></div>
        <div class="v-have"><dt>Você tem</dt><dd>${sucataText(save.sucata)} e ${retalhosText(save.retalhos)}</dd></div>
      </dl>
      <p class="v-chance" style="--chance: ${Math.round(chance * 100)}%">${chance >= 1 ? 'Não falha.' : `Chance de dar certo: ${Math.round(chance * 100)}%`}</p>
      <p class="v-risk">${risk}</p>
      ${lack ? `<p class="v-missing">${lack}</p>` : ''}
      ${actions(button('blow', 'Martelar', 'v-main v-blow', lack ? ' disabled' : ''))}`;
  }

  function atelierWindow(): string {
    const places = Array.from(
      { length: MAX_CARD_SLOTS },
      (_, i) => `<span class="v-place ${i < save.slots ? 'sewn' : 'unsewn'}" role="img" aria-label="${i + 1}º lugar: ${i < save.slots ? 'costurado' : 'por costurar'}">${i + 1}</span>`,
    ).join('');
    let sewing = '<p class="v-price-line">Os 4 lugares estão costurados. Obra-prima!</p>';
    let sew = '';
    if (save.slots < MAX_CARD_SLOTS) {
      const price = SLOT_PRICES[save.slots - 2];
      const lack = missing(price);
      sewing = `<p class="v-price-line">${save.slots + 1}º lugar de carta: ${priceText(price)}.<br />Você tem ${sucataText(save.sucata)} e ${retalhosText(save.retalhos)}.</p>
        ${lack ? `<p class="v-missing">${lack}</p>` : ''}`;
      sew = button('sew', 'Costurar', 'v-main', lack ? ' disabled' : '');
    }
    return `${head('Ateliê')}
      <div class="v-places">${places}</div>
      ${sewing}
      ${actions(sew, button('album', 'Álbum'))}`;
  }

  let confirming = false;
  const spares = () => ALL_CARDS.map((card) => ({ card, count: save.spare(card) })).filter(({ count }) => count > 0);

  function stallWindow(): string {
    const list = spares();
    const count = list.reduce((sum, s) => sum + s.count, 0);
    const value = list.reduce((sum, s) => sum + s.count * scrapValue(s.card), 0);
    const all = `${count} ${count === 1 ? 'carta' : 'cartas'} por ${retalhosText(value)}`;
    if (confirming) {
      return `${head('Banca')}
        <p class="v-total">Trocar ${all}? As encaixadas e a última de cada ficam.</p>
        ${actions(button('confirm', 'Confirmar', 'v-main'), button('again', 'Cancelar'))}`;
    }
    if (!list.length) {
      return `${head('Banca')}
        <p class="v-total">Nenhuma carta sobrando. As encaixadas e a última cópia ficam com você.</p>
        <p class="v-have">Você tem ${retalhosText(save.retalhos)}.</p>
        ${actions(button('close', 'Tchau', 'v-main'))}`;
    }
    const items = list.map(
      ({ card, count }) => `
      <li class="v-card${CARDS[card].golden ? ' golden' : ''}" data-card="${card}">
        <span class="art">${cardArt(card, true)}</span>
        <strong>${CARD_NAMES[card]}</strong>
        <span class="v-count">${count} sobrando, ${retalhosText(scrapValue(card))} cada</span>
        <button type="button" class="v-one" data-one="${card}" aria-label="Trocar uma ${CARD_NAMES[card]}">Trocar 1</button>
      </li>`,
    );
    return `${head('Banca')}
      <p class="v-have">Você tem ${retalhosText(save.retalhos)}.</p>
      <ul class="v-cards">${items.join('')}</ul>
      <p class="v-total">Todas as que sobram: ${all}</p>
      ${actions(button('all', 'Trocar todas', 'v-main v-all'))}`;
  }

  const menuWindow = () => `${head('Vila Retalho')}
    ${actions(button('close', 'Continuar', 'v-main'), button('title', 'Tela inicial'), button('options', 'Opções'))}`;

  const WINDOWS: Record<Window, () => string> = {
    conversa: talkWindow,
    forja: forgeWindow,
    atelie: atelierWindow,
    banca: stallWindow,
    menu: menuWindow,
  };

  /** Writes the window again and puts the focus in it: on the button asked for, or the main one. */
  function draw(focus?: string): void {
    box.innerHTML = WINDOWS[shown!]();
    layer.dataset.window = shown!;
    box.dataset.who = speaker ?? '';
    layer.classList.toggle('striking', forge?.act === 'martela');
    box.classList.toggle('wide', shown === 'forja' || shown === 'banca');
    box.classList.toggle('confirming', confirming);
    armedAt = performance.now() + GUARD_MS;
    updatePurse();
    // On touch a focused button would look already pressed.
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const target = touch
      ? null
      : (focus ? box.querySelector<HTMLElement>(focus) : null) ??
        box.querySelector<HTMLElement>('.v-main:not([disabled])') ??
        box.querySelector<HTMLElement>('button');
    (target ?? box).focus({ preventScroll: true });
  }

  /** Where the focus was before the window. */
  let opener: HTMLElement | null = null;

  function open(name: Window): void {
    if (!shown) opener = document.activeElement as HTMLElement | null;
    shown = name;
    confirming = false;
    layer.hidden = false;
    // What is behind a window can be neither focused nor read.
    for (const behind of [find('.v-top'), prompt]) behind.setAttribute('inert', '');
    updatePrompt();
    draw();
  }

  function close(): void {
    if (!shown) return;
    shown = null;
    speaker = null;
    forge = null;
    layer.hidden = true;
    box.replaceChildren();
    for (const behind of [find('.v-top'), prompt]) behind.removeAttribute('inert');
    updatePrompt();
    armedAt = performance.now() + GUARD_MS;
    const back = opener && opener !== document.body && root.contains(opener) ? opener : null;
    if (back) back.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  /** A panel of the match HUD takes the place of the village windows, and gives it back. */
  function cover(screen: 'album' | 'ranking' | 'options', focus: string): void {
    covered = true;
    ui.hidden = true;
    on.open(screen, () => {
      covered = false;
      ui.hidden = false;
      if (shown) draw(focus);
      else talkButton.focus({ preventScroll: true });
    });
  }

  function speak(): void {
    say(`${NAMES[speaker!]}: ${lines[lineAt]}`);
    on.sound('fala', TUNE[speaker!]);
  }

  /** What the button near them does. */
  function interact(id: PlaceId): void {
    const { service } = PLACES.find((p) => p.id === id)!;
    wanted = null;
    if (service === 'portao') return on.play();
    if (service === 'mural') return cover('ranking', '');
    speaker = id;
    lines = talk.say(id, facts());
    lineAt = 0;
    open('conversa');
    speak();
  }

  // ------------------------------------------------------------- the forge

  function blow(): void {
    const from = save.weapons[classId];
    // Saved before anything is seen: closing the page now changes nothing.
    const result = save.forge(classId, roll);
    if (!result) return draw();
    forge = { act: 'martela', time: 0, ok: result.ok, from, level: result.level };
    say('Martelando.');
    draw();
  }

  function reveal(): void {
    forge = { ...forge!, act: forge!.ok ? 'sucesso' : 'falha', time: 0 };
    on.sound(forge.act as 'sucesso' | 'falha');
    draw();
    say(box.querySelector('.v-outcome')!.textContent!);
  }

  function advanceForge(dt: number): void {
    if (!forge) return;
    const length = FORGE_TIME[forge.act];
    const before = forge.time / length;
    forge.time = Math.min(length, forge.time + dt);
    if (forge.act !== 'martela') return;
    const after = forge.time / length;
    BLOWS.forEach((at, i) => {
      if (before >= at || after < at) return;
      on.sound('martelo');
      box.querySelectorAll('.v-strikes i')[i]?.classList.add('on');
    });
    if (after >= 1) reveal();
  }

  // ------------------------------------------------------------- input

  const actionsOf: Record<string, () => void> = {
    next: () => {
      lineAt++;
      draw();
      speak();
    },
    serve: () => {
      const { service } = PLACES.find((p) => p.id === speaker)!;
      open(service as Window);
    },
    close,
    blow,
    again: () => {
      forge = null;
      confirming = false;
      draw();
    },
    sew: () => {
      if (!save.sewSlot()) return draw();
      on.sound('costura');
      draw();
      say(`${save.slots}º lugar de carta costurado!`);
    },
    album: () => cover('album', '[data-action="album"]'),
    all: () => {
      confirming = true;
      draw();
    },
    confirm: () => {
      const got = spares().reduce((sum, { card, count }) => sum + save.scrap(card, count), 0);
      confirming = false;
      on.sound('troca');
      draw();
      say(`Troca feita: mais ${retalhosText(got)}.`);
    },
    title: () => on.title(),
    options: () => cover('options', '[data-action="options"]'),
  };

  box.addEventListener('click', (e) => {
    const target = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!target || !armed()) return;
    const { action, one } = target.dataset;
    const picked = target.dataset.class as Fighter | undefined;
    if (picked) {
      classId = picked;
      draw(`[data-class="${picked}"]`);
    } else if (one) {
      const got = save.scrap(one as CardId, 1);
      on.sound('troca');
      draw(`[data-one="${one}"]`);
      say(`Troca feita: mais ${retalhosText(got)}.`);
    } else if (action) actionsOf[action]?.();
  });
  talkButton.addEventListener('click', () => near && !shown && armed() && interact(near));
  menuButton.addEventListener('click', () => !shown && armed() && open('menu'));

  /** Any key or touch ends the hammering, and does nothing else. */
  function skip(e: Event): void {
    if (!there || covered || forge?.act !== 'martela') return;
    if (e instanceof KeyboardEvent && (e.repeat || e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    reveal();
  }
  window.addEventListener('keydown', skip, true);
  window.addEventListener('pointerdown', skip, true);

  window.addEventListener('keydown', (e) => {
    if (!there || covered || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.repeat) {
      // A held Enter would otherwise click through one window after another.
      if (e.code === 'Enter' || e.code === 'Space') e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (shown) close();
      else open('menu');
      return;
    }
    if (shown || !near) return;
    const onButton = (e.target as Element).closest?.('button, input');
    // On a button, Enter and Space already press it.
    if (e.code === 'KeyE' || (!onButton && (e.code === 'Enter' || e.code === 'Space'))) {
      e.preventDefault();
      interact(near);
    }
  });

  return {
    /** A new visit. last: how the last match of this page ended. played: the class it had. */
    enter(last: Facts['last'], played: ClassId = 'aprendiz'): void {
      there = true;
      covered = false;
      lastMatch = last;
      lastClass = played;
      if (played !== 'aprendiz') classId = played;
      near = wanted = null;
      purse = '';
      loadPortraits(); // before the first window asks for a face
      ui.hidden = false;
      close();
      save.visit();
      updatePurse();
      updatePrompt();
    },
    leave(): void {
      close();
      there = false;
      ui.hidden = true;
    },
    /** On every frame. dt: seconds since the one before. */
    update(village: Village, dt: number): void {
      if (!there) return;
      updatePurse();
      if (village.near !== near) {
        near = village.near;
        updatePrompt();
        if (near && !shown) say(`${NAMES[near]} por perto.`);
      }
      if (wanted) {
        if (wanted === village.near) {
          on.stop();
          interact(wanted);
        } else if (!village.path.length) wanted = null;
      }
      advanceForge(dt);
    },
    /** A touch on a resident: talks, or walks there first. The gate only leads the hero to it. */
    tap(id: PlaceId, village: Village): void {
      if (shown || covered) return;
      if (village.near === id) return interact(id);
      const { pos } = PLACES.find((p) => p.id === id)!;
      wanted = id === 'portao' ? null : id;
      on.walk(pos);
    },
    /** A window is open: the hero stays put. */
    busy: () => !!shown || covered,
    state(): VillageState {
      const hero = shown === 'forja' ? classId : lastClass;
      const scene = forge && { act: forge.act, progress: forge.time / FORGE_TIME[forge.act], weapon: classId };
      return {
        classId: hero,
        weaponLevel: hero === 'aprendiz' ? 0 : save.weapons[hero],
        talking: shown === 'menu' ? null : speaker,
        forge: scene,
      };
    },
    curtain(closed: boolean): void {
      curtain.classList.toggle('closed', closed);
    },
  };
}
