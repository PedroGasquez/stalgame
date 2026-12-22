import { createInput } from './input/input';
import { choose } from './sim/progression';
import type { World } from './sim/types';
import { createWorld, step } from './sim/world';
import { createHud } from './view/hud';
import { DamageNumbers } from './view/numbers';
import { createScene } from './view/scene';

/** Seconds of each simulation step. */
const STEP = 1 / 60;
/** A slower frame loses time instead of piling up steps. */
const MAX_STEPS = 5;
const MAX_NUMBERS = 80;
const FEWER_NUMBERS = 24;

function start(app: HTMLElement, canvas: HTMLCanvasElement, hudRoot: HTMLElement): void {
  const scene = createScene(canvas);
  const input = createInput(window, app);

  let world: World;
  let numberLimit = MAX_NUMBERS;
  let numbers = new DamageNumbers(numberLimit);
  let paused = false;
  let accumulator = 0;
  let last = performance.now();

  const isOver = () => world.status === 'won' || world.status === 'lost';

  function newMatch(): void {
    world = createWorld(Math.floor(Math.random() * 2 ** 32));
    numbers = new DamageNumbers(numberLimit);
    paused = document.hidden;
    accumulator = 0;
    scene.reset();
    input.reset();
  }

  newMatch();

  const hud = createHud(hudRoot, {
    choose: (i) => choose(world, i),
    restart: newMatch,
    pause: () => {
      if (!isOver()) paused = !paused;
    },
    options: ({ fewerNumbers, noShake, lessGlow }) => {
      scene.setOptions({ shake: !noShake, glow: !lessGlow });
      const limit = fewerNumbers ? FEWER_NUMBERS : MAX_NUMBERS;
      if (limit !== numberLimit) numbers = new DamageNumbers((numberLimit = limit));
    },
  });

  // Coming back does not resume: the player does it when ready.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    input.reset();
    if (!isOver()) paused = true;
  });
  window.addEventListener('resize', scene.resize);

  /** Runs the steps that fit in the elapsed time. */
  function advance(elapsed: number): void {
    accumulator += elapsed;
    if (accumulator < STEP) return; // keeps a quick tap for the next frame
    const intent = input.read();
    while (accumulator >= STEP && world.status === 'playing') {
      scene.beforeStep(world);
      step(world, intent, STEP);
      // Every step clears the events of the previous one.
      for (const e of world.events) if (e.type === 'damage') numbers.push(e);
      scene.afterStep(world);
      accumulator -= STEP;
    }
    // Time left over when a choice opens is not owed to the player afterwards.
    if (world.status !== 'playing') accumulator = 0;
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, Math.min((now - last) / 1000, MAX_STEPS * STEP));
    last = now;
    if (!paused && world.status === 'playing') advance(elapsed);
    else input.read(); // a tap made on another screen is forgotten
    const alpha = world.status === 'playing' ? accumulator / STEP : 1;
    const effectsTime = paused ? 0 : elapsed;
    scene.render(world, numbers.update(effectsTime), alpha, effectsTime);
    hud.update(world, paused);
  }
  requestAnimationFrame(frame);
}

const app = document.querySelector<HTMLElement>('#app')!;
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const hudRoot = document.querySelector<HTMLElement>('#hud')!;
try {
  start(app, canvas, hudRoot);
} catch (error) {
  console.error(error);
  hudRoot.innerHTML =
    '<p class="fatal">Não foi possível abrir o jogo. Seu navegador precisa de WebGL 2 ligado.</p>';
}
