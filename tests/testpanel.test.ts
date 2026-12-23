// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { SpriteSource } from '../src/view/sprites';
import { createTestPanel } from '../src/view/testpanel';

it('mostra fps e criaturas, e o botão pede mais', () => {
  const root = document.createElement('div');
  root.innerHTML = '<div class="overlay"></div>';
  const state = { fps: 59.6, creatures: 150 };
  const addCrowd = vi.fn();
  const sprites = { heroi: new SpriteSource(() => Promise.resolve()), bulim: new SpriteSource(() => Promise.resolve()) };
  const panel = createTestPanel(root, { read: () => state, addCrowd, sprites });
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
  const panel = createTestPanel(root, { read: () => ({ fps: 60, creatures: 0 }), addCrowd: () => {}, sprites });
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
