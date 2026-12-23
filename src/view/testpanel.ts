/** Milliseconds between two updates of the label, slow enough to be read. */
const REFRESH = 500;

/** Anything with a switch; SpriteSource is one. */
type Switch = { enabled: boolean };

/**
 * The fps label, the crowd button and the switches between shapes and sprites, for measuring
 * on any device without developer tools. Only created with ?teste in the address.
 */
export function createTestPanel(
  root: HTMLElement,
  on: {
    read(): { fps: number; creatures: number };
    addCrowd(): void;
    sprites: { heroi: Switch; bulim: Switch };
  },
): { update(now: number): void } {
  const panel = document.createElement('div');
  panel.className = 'test-panel';
  const label = document.createElement('output');
  const addButton = (press: (button: HTMLButtonElement) => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => press(button));
    panel.append(button);
    return button;
  };
  panel.append(label);
  addButton(() => on.addCrowd()).textContent = '+150 criaturas';
  for (const [name, art] of [['Herói', on.sprites.heroi], ['Bulim', on.sprites.bulim]] as const) {
    const title = () => `${name}: ${art.enabled ? 'sprite' : 'forma'}`;
    addButton((button) => {
      art.enabled = !art.enabled;
      button.textContent = title();
    }).textContent = title();
  }
  root.prepend(panel); // first, so that the cards and the pause cover it

  let shownAt = -Infinity;
  return {
    update(now) {
      if (now - shownAt < REFRESH) return;
      shownAt = now;
      const { fps, creatures } = on.read();
      label.textContent = `${Math.round(fps)} fps, ${creatures} criaturas`;
    },
  };
}
