import type { SpriteSource } from './sprites';

/** Milliseconds between two updates of the label, slow enough to be read. */
const REFRESH = 500;

const DRAWN: Record<SpriteSource<unknown>['state'], string> = {
  shape: 'forma',
  loading: 'forma (carregando)',
  failed: 'forma (sprite falhou)',
  sprite: 'sprite',
};

/**
 * The fps label, the crowd button and the switches between shapes and sprites, for measuring
 * on any device without developer tools. Only created with ?teste in the address.
 */
export function createTestPanel(
  root: HTMLElement,
  on: {
    read(): { fps: number; creatures: number };
    addCrowd(): void;
    sprites: { heroi: SpriteSource<unknown>; bulim: SpriteSource<unknown> };
  },
): { update(now: number): void } {
  const panel = document.createElement('div');
  panel.className = 'test-panel';
  const label = document.createElement('output');
  const addButton = (press: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', press);
    panel.append(button);
    return button;
  };
  panel.append(label);
  addButton(() => on.addCrowd()).textContent = '+150 criaturas';
  const switches = ([['Herói', on.sprites.heroi], ['Bulim', on.sprites.bulim]] as const).map(([name, art]) => {
    const button = addButton(() => {
      art.enabled = !art.enabled || art.state === 'failed'; // after a failure, tries again
      tell();
    });
    /** Pictures arrive, or fail, at any moment. */
    const tell = () => {
      const text = `${name}: ${DRAWN[art.state]}`;
      if (button.textContent !== text) button.textContent = text;
    };
    tell();
    return tell;
  });
  root.prepend(panel); // first, so that the cards and the pause cover it

  let shownAt = -Infinity;
  return {
    update(now) {
      for (const tell of switches) tell();
      if (now - shownAt < REFRESH) return;
      shownAt = now;
      const { fps, creatures } = on.read();
      label.textContent = `${Math.round(fps)} fps, ${creatures} criaturas`;
    },
  };
}
