import type { Intent } from '../sim/types';

/** Unit direction of each movement key. */
const MOVE_KEYS: Record<string, { x: number; z: number }> = {
  KeyW: { x: 0, z: -1 },
  ArrowUp: { x: 0, z: -1 },
  KeyS: { x: 0, z: 1 },
  ArrowDown: { x: 0, z: 1 },
  KeyA: { x: -1, z: 0 },
  ArrowLeft: { x: -1, z: 0 },
  KeyD: { x: 1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
};
const CAST_KEYS = ['KeyQ', 'KeyE'];

/** Finger travel, in pixels, that means full speed. */
const STICK_RADIUS = 56;
/** Below this fraction of the travel the finger counts as resting. */
const STICK_DEAD_ZONE = 0.12;

/**
 * Turns keys and touch into the player's intent.
 * Skill buttons are any elements inside touchRoot with data-cast="0" or "1".
 */
export function createInput(
  target: Window,
  touchRoot: HTMLElement,
): { read(): Intent; reset(): void; releaseStick(): void } {
  const held = new Set<string>();
  /** Pressed since the last read, so a tap shorter than a frame still counts. */
  const tapped: [boolean, boolean] = [false, false];
  /** Fingers (or the mouse) on a skill button: pointer id to slot. */
  const castPointers = new Map<number, number>();
  const stick = { pointer: -1, startX: 0, startY: 0, x: 0, z: 0 };

  const base = touchRoot.ownerDocument.createElement('div');
  base.className = 'stick';
  base.hidden = true;
  const knob = touchRoot.ownerDocument.createElement('div');
  knob.className = 'stick-knob';
  base.append(knob);
  touchRoot.append(base);

  const moveStick = (clientX: number, clientY: number) => {
    const dx = clientX - stick.startX;
    const dy = clientY - stick.startY;
    const reach = Math.max(STICK_RADIUS, Math.hypot(dx, dy));
    const x = dx / reach;
    const z = dy / reach;
    const resting = Math.hypot(x, z) < STICK_DEAD_ZONE;
    stick.x = resting ? 0 : x;
    stick.z = resting ? 0 : z;
    knob.style.transform = `translate(${x * STICK_RADIUS}px, ${z * STICK_RADIUS}px)`;
  };

  const releaseStick = () => {
    stick.pointer = -1;
    stick.x = 0;
    stick.z = 0;
    base.hidden = true;
  };

  const reset = () => {
    held.clear();
    castPointers.clear();
    tapped[0] = tapped[1] = false;
    releaseStick();
  };

  target.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // browser shortcuts
    const slot = CAST_KEYS.indexOf(e.code);
    if (slot < 0 && !(e.code in MOVE_KEYS)) return;
    held.add(e.code);
    if (slot >= 0 && !e.repeat) tapped[slot] = true;
  });
  target.addEventListener('keyup', (e) => {
    // macOS sends no keyup for keys released while Cmd is down.
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') held.clear();
    else held.delete(e.code);
  });
  target.addEventListener('blur', reset);

  touchRoot.addEventListener('pointerdown', (e) => {
    const element = e.target as Element;
    const button = element.closest<HTMLElement>('[data-cast]');
    if (button) {
      const slot = Number(button.dataset.cast);
      castPointers.set(e.pointerId, slot);
      tapped[slot] = true;
      return;
    }
    if (e.pointerType === 'mouse' || stick.pointer >= 0) return;
    if (e.clientX > target.innerWidth / 2 || element.closest('button, .overlay, .found-card, .v-layer')) return;
    stick.pointer = e.pointerId;
    stick.startX = e.clientX;
    stick.startY = e.clientY;
    base.style.left = `${e.clientX}px`;
    base.style.top = `${e.clientY}px`;
    base.hidden = false;
    moveStick(e.clientX, e.clientY);
  });
  target.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.pointer) moveStick(e.clientX, e.clientY);
  });
  const release = (e: PointerEvent) => {
    castPointers.delete(e.pointerId);
    if (e.pointerId === stick.pointer) releaseStick();
  };
  target.addEventListener('pointerup', release);
  target.addEventListener('pointercancel', release);
  // A long press on a phone must not open a menu over the game.
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  /** The same object is returned every time. */
  const intent: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

  const read = () => {
    let { x, z } = stick;
    for (const code of held) {
      x += MOVE_KEYS[code]?.x ?? 0;
      z += MOVE_KEYS[code]?.z ?? 0;
    }
    intent.move.x = Math.max(-1, Math.min(1, x));
    intent.move.z = Math.max(-1, Math.min(1, z));
    for (const slot of [0, 1] as const) {
      intent.cast[slot] = tapped[slot] || held.has(CAST_KEYS[slot]);
      tapped[slot] = false;
    }
    for (const slot of castPointers.values()) intent.cast[slot as 0 | 1] = true;
    return intent;
  };

  return { read, reset, releaseStick };
}
