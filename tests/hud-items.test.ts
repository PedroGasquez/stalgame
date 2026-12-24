// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSave } from '../src/save';
import { cooldownOf } from '../src/sim/items';
import { ITEMS } from '../src/sim/data';
import { ITEM_NAMES } from '../src/sim/names';
import type { Choice, ItemId, World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { createHud } from '../src/view/hud';
import { describeItem } from '../src/view/itemtext';

const on = { choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn() };
let root: HTMLElement;
let hud: ReturnType<typeof createHud>;
let w: World;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  root = document.createElement('div');
  document.body.append(root);
  hud = createHud(root, on, createSave(() => localStorage));
});
afterAll(() => void vi.useRealTimers());
beforeEach(() => {
  w = createWorld(1);
  hud.update(w, false);
  vi.clearAllMocks();
});

const percent = (share: number) => `${Math.round(share * 100)}%`;
const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
const cards = () => [...root.querySelectorAll<HTMLButtonElement>('.card')];
const overlay = () => root.querySelector<HTMLElement>('.overlay')!;
const item = (id: ItemId, level: number, replaces?: Choice['replaces']): Choice =>
  ({ id: `item:${id}`, kind: 'item', label: ITEM_NAMES[id], level, replaces });
const open = (choices: Choice[], bonus = 0) => {
  w.pending = [choices];
  w.pendingKinds = ['item'];
  w.parcelBonus = [bonus];
  w.status = 'choosing';
  hud.update(w, false);
};
/** A new one, an improvement and one that takes the place of another. */
const three = () => {
  w.player.items = { cabeca: { id: 'chapeuDeDedal', level: 1 }, pes: { id: 'botasDeFeltro', level: 2 } };
  open([
    item('coleteAcolchoado', 1),
    item('chapeuDeDedal', 2),
    item('meiasGrossas', 1, { id: 'botasDeFeltro', level: 2 }),
  ]);
};

describe('a escolha do embrulho', () => {
  it('diz que um embrulho foi aberto e mostra os três itens', () => {
    three();
    expect(overlay().querySelector('h2')!.textContent).toContain('embrulho');
    expect(overlay().classList.contains('parcel')).toBe(true);
    expect(cards()).toHaveLength(3);
    const [vest] = cards();
    expect(vest.querySelector('.item-art svg')).toBeTruthy();
    expect(vest.querySelector('strong')!.textContent).toBe('Colete Acolchoado');
    expect(vest.querySelector('small')!.textContent).toBe('Corpo nv. 1');
    expect(vest.querySelector('.does')!.textContent).toBe(describeItem('coleteAcolchoado', 1));
    expect(vest.querySelector('em')).toBeNull();
  });

  it('a melhoria mostra de que valor para qual', () => {
    three();
    const hat = cards()[1];
    expect(hat.classList.contains('better')).toBe(true);
    expect(hat.querySelector('.does')!.textContent).toBe(
      `Recebe de ${percent(ITEMS.chapeuDeDedal.levels[0].guard!)} para ${percent(ITEMS.chapeuDeDedal.levels[1].guard!)} menos dano`,
    );
    expect(hat.querySelector('.rise')!.textContent).toContain('Melhora: nv. 1');
  });

  it('o que troca diz o que sai, dentro do botão, para quem só ouve também', () => {
    three();
    const socks = cards()[2];
    expect(socks.classList.contains('swap')).toBe(true);
    expect(socks.querySelector('.trade')!.textContent).toContain('Troca: Botas de Feltro nv. 2');
    expect(socks.querySelector('.trade .item-art svg')).toBeTruthy();
    expect(socks.hasAttribute('aria-label')).toBe(false);
  });

  it('tem as mesmas teclas e a mesma guarda contra cliques cedo das skills', () => {
    three();
    press('Digit3');
    cards()[2].click();
    expect(on.choose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(310);
    press('Digit3');
    expect(on.choose.mock.calls).toEqual([[2]]);
  });

  it('o embrulho do Rei é chamado pelo nome', () => {
    open([item('dedeiras', 2)], 1);
    expect(overlay().querySelector('h2')!.textContent).toContain('Rei');
  });

  it('um atributo misturado continua um cartão comum', () => {
    open([item('dedeiras', 1), { id: 'stat:vigor', kind: 'stat', label: 'Vigor +1' }]);
    expect(cards()[1].classList.contains('stat')).toBe(true);
    expect(cards()[1].textContent).toContain('vida máxima');
  });
});

describe('os itens na pausa, na partida e no fim', () => {
  const rows = () => [...root.querySelectorAll('.kit-row')];

  it('a pausa mostra os cinco lugares, os vazios também', () => {
    w.player.items = { cabeca: { id: 'chapeuDeDedal', level: 2 } };
    hud.update(w, true);
    expect(rows().map((row) => row.querySelector('small')!.textContent)).toEqual(['Cabeça', 'Corpo', 'Mãos', 'Pés', 'Amuleto']);
    expect(rows()[0].querySelector('strong')!.textContent).toBe('Chapéu de Dedal nv. 2');
    expect(rows()[0].querySelector('.does')!.textContent).toBe(describeItem('chapeuDeDedal', 2));
    expect(rows()[1].classList.contains('empty')).toBe(true);
    expect(rows()[1].querySelector('strong')!.textContent).toBe('Vazio');
    expect(rows().every((row) => row.querySelector('.item-art svg'))).toBe(true);
    hud.update(w, false);
  });

  it('na partida aparece um ícone por item usado, e nada sem item', () => {
    const worn = root.querySelector<HTMLElement>('.worn')!;
    expect(worn.hidden).toBe(true);
    w.player.items = { pes: { id: 'meiasGrossas', level: 3 }, cabeca: { id: 'toucaDeDormir', level: 1 } };
    hud.update(w, false);
    expect(worn.hidden).toBe(false);
    expect([...worn.querySelectorAll('.worn-item')].map((e) => e.getAttribute('aria-label'))).toEqual([
      'Touca de Dormir, nível 1',
      'Meias Grossas, nível 3',
    ]);
  });

  it('a tela do fim lista os itens da partida', () => {
    w.player.items = { maos: { id: 'luvaDeIma', level: 1 } };
    w.status = 'won';
    hud.update(w, false);
    expect(root.querySelector('.end-items li')!.getAttribute('aria-label')).toBe('Luva de Ímã, nível 1');
  });
});

describe('o aviso do primeiro embrulho', () => {
  const notes = () => [...root.querySelectorAll('.notices .embrulho')];
  const fall = () => hud.events([{ type: 'parcelDrop', pos: { x: 0, z: 0 } }]);

  it('é um aviso pequeno no canto, nada no meio da luta, uma vez só por partida', () => {
    fall();
    expect(notes().map((note) => note.textContent)).toEqual(['Um embrulho! Chegue perto para abrir.']);
    expect(notes()[0].querySelector('svg')).toBeTruthy();
    expect(root.querySelector('.toast')!.classList.contains('show')).toBe(false);
    vi.advanceTimersByTime(3000);
    hud.update(w, false);
    expect(notes(), 'fica tempo bastante para ser lido').toHaveLength(1);
    vi.advanceTimersByTime(2000);
    hud.update(w, false);
    expect(notes()).toHaveLength(0);
    fall();
    expect(notes()).toHaveLength(0);
    w = createWorld(2);
    hud.update(w, false);
    fall();
    expect(notes()).toHaveLength(1);
  });
});

it('todo item tem um lugar na lista', () => expect(Object.keys(ITEMS)).toHaveLength(15));

it('o anel do botão segue a espera encurtada pelo Relógio de Bolso', () => {
  Object.assign(w.player, { classId: 'mago', skills: { chuvaDeBrasas: 1 }, items: { amuleto: { id: 'relogioDeBolso', level: 3 } } });
  w.player.cooldowns.chuvaDeBrasas = cooldownOf(w.player, 'chuvaDeBrasas') / 2;
  hud.update(w, false);
  expect(root.querySelector<HTMLElement>('[data-cast="0"]')!.style.getPropertyValue('--cool')).toBe('0.5');
});
