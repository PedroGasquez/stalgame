// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, gainXp } from '../src/sim/progression';
import type { World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { createHud } from '../src/view/hud';

const on = { choose: vi.fn(), restart: vi.fn(), pause: vi.fn(), options: vi.fn() };
let root: HTMLElement;
let hud: ReturnType<typeof createHud>;
let w: World;

const cards = () => [...root.querySelectorAll<HTMLButtonElement>('.card')];
const overlay = () => root.querySelector<HTMLElement>('.overlay')!;
const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

// One HUD for the whole page, as in the game.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  root = document.createElement('div');
  document.body.append(root);
  hud = createHud(root, on);
});
afterAll(() => void vi.useRealTimers());

beforeEach(() => {
  w = createWorld(1);
  hud.update(w, false);
  vi.clearAllMocks();
});

describe('cartões de escolha', () => {
  it('ignora clique e tecla logo depois de aparecer', () => {
    gainXp(w, 25);
    hud.update(w, false);
    expect(cards()).toHaveLength(5);
    cards()[2].click();
    press('Digit3');
    expect(on.choose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(310);
    cards()[2].click();
    expect(on.choose.mock.calls).toEqual([[2]]);
  });

  it('um toque duplo escolhe uma vez só, mesmo antes do próximo quadro', () => {
    gainXp(w, 60); // two base levels: another choice is waiting behind the first
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    cards()[2].click();
    cards()[2].click();
    press('Digit4');
    expect(on.choose.mock.calls).toEqual([[2]]);
    // The next cards can be picked as usual once they have been seen.
    choose(w, 2);
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    press('Digit4');
    expect(on.choose.mock.calls).toEqual([[2], [3]]);
  });

  it('protege de novo quando chegam outros cartões', () => {
    gainXp(w, 60); // two base levels
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    choose(w, 0);
    hud.update(w, false);
    expect(cards()).toHaveLength(5);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
  });

  it('vitória com escolhas pendentes mostra o fim, não os cartões', () => {
    gainXp(w, 25);
    w.status = 'won';
    hud.update(w, false);
    vi.advanceTimersByTime(310);
    expect(cards()).toHaveLength(0);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
    expect(overlay().textContent).toContain('Jogar de novo');
  });

  it('com o jogo pausado os números não escolhem', () => {
    gainXp(w, 25);
    hud.update(w, true);
    vi.advanceTimersByTime(310);
    press('Digit1');
    expect(on.choose).not.toHaveBeenCalled();
    expect(overlay().textContent).toContain('Continuar');
  });
});

describe('textos dos cartões', () => {
  it('a troca de classe avisa que a Força vira Mente', () => {
    gainXp(w, 200);
    while (w.pendingKinds[0] !== 'class') choose(w, 0);
    hud.update(w, false);
    expect(cards()).toHaveLength(1);
    expect(cards()[0].textContent).toContain('Seus pontos de Força viram Mente');
    choose(w, 0);
    hud.update(w, false);
    expect(cards()).toHaveLength(4);
    expect(overlay().textContent).not.toContain('Força');
  });
});

describe('toque nos cartões', () => {
  const focusAfterLevelUp = (coarse: boolean) => {
    vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
    gainXp(w, 25);
    hud.update(w, false);
    vi.unstubAllGlobals();
    return document.activeElement;
  };

  it('no toque o foco vai para o painel, sem cartão pré-selecionado', () => {
    expect(focusAfterLevelUp(true)).toBe(root.querySelector('.panel'));
  });

  it('no teclado o foco vai para o primeiro cartão', () => {
    expect(focusAfterLevelUp(false)).toBe(cards()[0]);
  });
});

describe('skills e opções', () => {
  it('o botão mostra trancada, pronta e recarregando', () => {
    const button = root.querySelector('[data-cast="0"]')!;
    expect(button.classList.contains('locked')).toBe(true);
    w.player.skills.chuvaDeBrasas = 1;
    hud.update(w, false);
    expect(button.classList.contains('ready')).toBe(true);
    w.player.cooldowns.chuvaDeBrasas = 7.2;
    hud.update(w, false);
    expect(button.classList.contains('cooling')).toBe(true);
    expect(button.querySelector('b')!.textContent).toBe('8');
  });

  it('as opções valem mesmo sem armazenamento', () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    hud.update(w, true);
    root.querySelector<HTMLInputElement>('input[name="fewerNumbers"]')!.click();
    expect(on.options).toHaveBeenLastCalledWith(expect.objectContaining({ fewerNumbers: true }));
    blocked.mockRestore();
  });
});
