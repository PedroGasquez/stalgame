/** Milliseconds between two updates of the label, slow enough to be read. */
const REFRESH = 500;

/**
 * The fps label and the crowd button, for measuring on any device without developer
 * tools. Only created with ?teste in the address.
 */
export function createTestPanel(
  root: HTMLElement,
  on: { read(): { fps: number; creatures: number }; addCrowd(): void },
): { update(now: number): void } {
  const panel = document.createElement('div');
  panel.className = 'test-panel';
  const label = document.createElement('output');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '+150 criaturas';
  button.addEventListener('click', () => on.addCrowd());
  panel.append(label, button);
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
