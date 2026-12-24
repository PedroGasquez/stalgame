// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createInput } from '../src/input/input';

let input: ReturnType<typeof createInput>;
let root: HTMLElement;

const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { code, ...init }));

const pointer = (type: string, target: Element, id: number, x = 0, y = 0, pointerType = 'touch') =>
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: id,
      pointerType,
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
    }),
  );

beforeEach(() => {
  document.body.innerHTML =
    '<div id="app"><canvas></canvas><button data-cast="0"></button><button data-cast="1"></button></div>';
  root = document.querySelector<HTMLElement>('#app')!;
  input = createInput(window, root);
  input.reset();
});

describe('teclado', () => {
  it('perder o foco solta as teclas', () => {
    key('keydown', 'KeyW');
    expect(input.read().move).toEqual({ x: 0, z: -1 });
    window.dispatchEvent(new Event('blur'));
    expect(input.read().move).toEqual({ x: 0, z: 0 });
  });

  it('setas e WASD opostas se anulam', () => {
    key('keydown', 'KeyA');
    key('keydown', 'ArrowRight');
    expect(input.read().move).toEqual({ x: 0, z: 0 });
    key('keyup', 'KeyA');
    expect(input.read().move).toEqual({ x: 1, z: 0 });
  });

  it('a mesma direção em duas teclas não dobra', () => {
    key('keydown', 'KeyS');
    key('keydown', 'ArrowDown');
    expect(input.read().move).toEqual({ x: 0, z: 1 });
  });

  it('Q e E valem enquanto seguradas', () => {
    key('keydown', 'KeyQ');
    expect(input.read().cast).toEqual([true, false]);
    expect(input.read().cast).toEqual([true, false]);
    key('keyup', 'KeyQ');
    expect(input.read().cast).toEqual([false, false]);
  });

  it('um toque rápido entre duas leituras vale uma vez', () => {
    key('keydown', 'KeyE');
    key('keyup', 'KeyE');
    expect(input.read().cast).toEqual([false, true]);
    expect(input.read().cast).toEqual([false, false]);
  });

  it('atalhos do navegador não movem o herói', () => {
    key('keydown', 'KeyS', { ctrlKey: true });
    expect(input.read().move).toEqual({ x: 0, z: 0 });
  });

  it.each(['MetaLeft', 'MetaRight'])('soltar %s solta as teclas presas pelo macOS', (meta) => {
    key('keydown', 'KeyW');
    key('keydown', meta, { metaKey: true });
    key('keyup', meta); // the keyup of W never comes
    expect(input.read().move).toEqual({ x: 0, z: 0 });
  });
});

describe('toque', () => {
  it('o direcional nasce onde o dedo pousa e satura em 1', () => {
    const canvas = root.querySelector('canvas')!;
    pointer('pointerdown', canvas, 1, 100, 500);
    expect(input.read().move).toEqual({ x: 0, z: 0 });
    pointer('pointermove', canvas, 1, 400, 500);
    expect(input.read().move.x).toBeCloseTo(1);
    pointer('pointerup', canvas, 1, 400, 500);
    expect(input.read().move).toEqual({ x: 0, z: 0 });
  });

  it('andar e usar uma skill ao mesmo tempo', () => {
    const canvas = root.querySelector('canvas')!;
    const button = root.querySelector('[data-cast="1"]')!;
    pointer('pointerdown', canvas, 1, 100, 500);
    pointer('pointermove', canvas, 1, 100, 300);
    pointer('pointerdown', button, 2);
    const { move, cast } = input.read();
    expect(move.z).toBeCloseTo(-1);
    expect(cast).toEqual([false, true]);
    pointer('pointerup', button, 2);
    expect(input.read().cast).toEqual([false, false]);
    expect(input.read().move.z).toBeCloseTo(-1);
  });

  it('mouse e metade direita da tela não criam o direcional', () => {
    const canvas = root.querySelector('canvas')!;
    pointer('pointerdown', canvas, 1, 100, 500, 'mouse');
    pointer('pointermove', canvas, 1, 300, 500, 'mouse');
    expect(input.read().move).toEqual({ x: 0, z: 0 });
    pointer('pointerdown', canvas, 2, window.innerWidth - 10, 500);
    pointer('pointermove', canvas, 2, window.innerWidth - 200, 500);
    expect(input.read().move).toEqual({ x: 0, z: 0 });
  });

  it('perder o foco solta o direcional e os botões', () => {
    const canvas = root.querySelector('canvas')!;
    pointer('pointerdown', canvas, 1, 100, 500);
    pointer('pointermove', canvas, 1, 400, 500);
    pointer('pointerdown', root.querySelector('[data-cast="0"]')!, 2);
    window.dispatchEvent(new Event('blur'));
    expect(input.read()).toEqual({ move: { x: 0, z: 0 }, cast: [false, false] });
  });

  it('releaseStick solta o polegar sem soltar as teclas', () => {
    const canvas = root.querySelector('canvas')!;
    key('keydown', 'KeyW');
    pointer('pointerdown', canvas, 1, 100, 500);
    pointer('pointermove', canvas, 1, 400, 500);
    input.releaseStick();
    expect(root.querySelector<HTMLElement>('.stick')!.hidden).toBe(true);
    pointer('pointermove', canvas, 1, 420, 500);
    expect(input.read().move).toEqual({ x: 0, z: -1 });
  });
});
