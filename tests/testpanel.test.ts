// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createTestPanel } from '../src/view/testpanel';

it('mostra fps e criaturas, e o botão pede mais', () => {
  const root = document.createElement('div');
  root.innerHTML = '<div class="overlay"></div>';
  const state = { fps: 59.6, creatures: 150 };
  const addCrowd = vi.fn();
  const panel = createTestPanel(root, { read: () => state, addCrowd });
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
