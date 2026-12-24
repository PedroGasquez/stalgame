// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { CARDS, KING, LEVELING, PUPPET } from '../src/sim/data';
import { SAVE_KEY } from '../src/save';
import type { CardId } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';
import { SpriteSource } from '../src/view/sprites';
import { createSwitchableSave, createTestPanel, jumpToKing, jumpToPuppet } from '../src/view/testpanel';

it('mostra fps e criaturas, e o botão pede mais', () => {
  const root = document.createElement('div');
  root.innerHTML = '<div class="overlay"></div>';
  const state = { fps: 59.6, creatures: 150 };
  const addCrowd = vi.fn();
  const callKing = vi.fn();
  const sprites = { heroi: new SpriteSource(() => Promise.resolve()), bulim: new SpriteSource(() => Promise.resolve()) };
  const panel = createTestPanel(root, { read: () => state, addCrowd, callKing, sprites });
  const label = root.querySelector('output')!;

  panel.update(0);
  expect(label.textContent).toBe('60 fps, 150 criaturas');
  state.fps = 30;
  panel.update(100);
  expect(label.textContent).toBe('60 fps, 150 criaturas'); // steady enough to read
  panel.update(500);
  expect(label.textContent).toBe('30 fps, 150 criaturas');

  root.querySelector('button')!.click();
  expect(addCrowd).toHaveBeenCalledOnce();
  const king = [...root.querySelectorAll('button')].find((button) => button.textContent === 'Chamar o Rei')!;
  king.click();
  expect(callKing).toHaveBeenCalledOnce();
  expect(root.lastElementChild!.className).toBe('overlay'); // the cards stay on top
});

it('os botões trocam entre forma e sprite, e dizem o que está na tela', async () => {
  const root = document.createElement('div');
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  let online = false;
  const load = () => (online ? Promise.resolve('folha') : Promise.reject(new Error('sem rede')));
  const sprites = { heroi: new SpriteSource(load), bulim: new SpriteSource(load) };
  sprites.heroi.enabled = true;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const panel = createTestPanel(root, { read: () => ({ fps: 60, creatures: 0 }), addCrowd: () => {}, callKing: () => {}, sprites });
  const [, heroi, bulim] = root.querySelectorAll('button');
  expect([heroi.textContent, bulim.textContent]).toEqual(['Herói: forma (carregando)', 'Bulim: forma']);

  await settle();
  panel.update(16);
  expect(heroi.textContent).toBe('Herói: forma (sprite falhou)');

  online = true;
  heroi.click(); // tries again
  bulim.click();
  expect(heroi.textContent).toBe('Herói: forma (carregando)');
  await settle();
  panel.update(32);
  expect([heroi.textContent, bulim.textContent]).toEqual(['Herói: sprite', 'Bulim: sprite']);

  heroi.click();
  expect(sprites.heroi.enabled).toBe(false);
  expect([heroi.textContent, bulim.textContent]).toEqual(['Herói: forma', 'Bulim: sprite']);
  vi.restoreAllMocks();
});

it.each(['espadachim', 'mago', 'arqueiro'] as const)('salta para antes do aviso com um %s de nível 20', (classId) => {
  const w = createWorld(1);
  w.player.hp = 3;
  jumpToKing(w, classId);
  const { player } = w;
  expect([player.classId, player.baseLevel, player.classLevel, w.status]).toEqual([classId, 20, 20, 'playing']);
  expect([w.pending, w.pendingKinds, player.hp]).toEqual([[], [], player.maxHp]);
  expect(Object.keys(player.skills).length).toBeGreaterThanOrEqual(4); // both buttons and automatic ones
  expect(Object.keys(player.skills)).toContain(classId === 'mago' ? 'circuloDeVelas' : classId === 'arqueiro' ? 'ventoAFavor' : 'muralha');
  expect(player.classLevel).toBeGreaterThan(LEVELING.secondButtonAtClassLevel);
  expect(w.time).toBeGreaterThan(KING.warnAt - 2);
  expect(w.time).toBeLessThan(KING.warnAt);
  step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, 1 / 60);
  expect(w.status).toBe('playing');
  // The wait for a parcel starts at the jump: the first creature killed would leave one at once.
  expect(w.parcels.lastAt).toBeGreaterThan(KING.warnAt - 2);
});

describe('Vila rica', () => {
  const memory = () => {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept } as unknown as Storage & { kept: Map<string, string> };
  };

  it('dá sucata, retalhos e cartas numa cópia, e o que está guardado não muda', () => {
    const real = memory();
    real.setItem(SAVE_KEY, JSON.stringify({ sucata: 30, album: { novelo: 1 }, weapons: { mago: 2 } }));
    const save = createSwitchableSave(() => real);
    const before = real.getItem(SAVE_KEY);
    save.makeRich();
    expect(save.sucata).toBeGreaterThanOrEqual(20000);
    expect(save.retalhos).toBeGreaterThanOrEqual(100);
    expect(save.weapons.mago).toBe(2);
    for (const card of Object.keys(CARDS) as CardId[]) expect(save.spare(card)).toBeGreaterThan(0);
    save.forge('mago');
    save.addSucata(5);
    expect(save.weapons.mago).toBe(3);
    expect(real.getItem(SAVE_KEY)).toBe(before);
  });

  it('sem apertar o botão, tudo vai para o que é guardado', () => {
    const real = memory();
    const save = createSwitchableSave(() => real);
    save.addSucata(9);
    expect(JSON.parse(real.getItem(SAVE_KEY)!).sucata).toBe(9);
  });
});

it('na partida o painel é o de sempre, e na vila só tem a Vila rica', () => {
  const root = document.createElement('div');
  let village = false;
  const richVillage = vi.fn();
  const sprites = { heroi: new SpriteSource(() => Promise.resolve()), bulim: new SpriteSource(() => Promise.resolve()) };
  const panel = createTestPanel(root, { read: () => ({ fps: 60, creatures: 0 }), addCrowd: () => {}, callKing: () => {}, richVillage, inVillage: () => village, sprites });
  const shown = () => [...root.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => b.textContent);
  panel.update(0);
  expect(shown()).toHaveLength(4);
  expect(shown()).not.toContain('Vila rica');
  village = true;
  panel.update(1);
  expect(shown()).toEqual(['Vila rica']);
  root.querySelector<HTMLButtonElement>('.rich')!.click();
  expect(richVillage).toHaveBeenCalledOnce();
});

it('o botão "Embrulho" pede um embrulho ao lado do herói, e some na vila', () => {
  const root = document.createElement('div');
  let village = false;
  const parcel = vi.fn();
  const sprites = { heroi: new SpriteSource(() => Promise.resolve()), bulim: new SpriteSource(() => Promise.resolve()) };
  const panel = createTestPanel(root, { read: () => ({ fps: 60, creatures: 0 }), addCrowd: () => {}, callKing: () => {}, parcel, inVillage: () => village, sprites });
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Embrulho')!;
  button.click();
  expect(parcel).toHaveBeenCalledOnce();
  // In the same line as the Rei, so that the panel does not grow towards the thumb.
  expect(button.previousElementSibling!.textContent).toBe('Chamar o Rei');
  village = true;
  panel.update(0);
  expect(button.hidden).toBe(true);
});

it('"Novidades" abre os botões do que é novo, que ficam guardados até lá', () => {
  const root = document.createElement('div');
  const press = { callPuppet: vi.fn(), champion: vi.fn(), row: vi.fn(), magnet: vi.fn(), lucky: vi.fn() };
  const sprites = { heroi: new SpriteSource(() => Promise.resolve()), bulim: new SpriteSource(() => Promise.resolve()) };
  const panel = createTestPanel(root, { read: () => ({ fps: 60, creatures: 0 }), addCrowd: () => {}, callKing: () => {}, ...press, sprites });
  const button = (name: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === name)!;
  panel.update(0);
  expect(button('Campeão').hidden).toBe(true);
  button('Novidades').click();
  panel.update(1);
  for (const name of ['Dona Fiapo', 'Campeão', 'Valetes', 'Ímã', 'Sorte']) {
    expect(button(name).hidden).toBe(false);
    button(name).click();
  }
  for (const handler of Object.values(press)) expect(handler).toHaveBeenCalledOnce();
});

it('salta para antes do aviso de Dona Fiapo, com um herói que a enfrenta', () => {
  const w = createWorld(1);
  jumpToPuppet(w, 'arqueiro');
  expect([w.player.classId, w.status, w.player.hp]).toEqual(['arqueiro', 'playing', w.player.maxHp]);
  expect(w.time).toBeLessThan(PUPPET.warnAt);
  for (let i = 0; i < 90; i++) step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, 1 / 60);
  expect(w.puppetStage).toBe('aviso');
});
