import { LoopClock, STEP } from './clock';
import { createInput } from './input/input';
import { choose } from './sim/progression';
import type { World } from './sim/types';
import { createWorld, step } from './sim/world';
import { createHud } from './view/hud';
import { DamageNumbers } from './view/numbers';
import { createScene } from './view/scene';

const MAX_NUMBERS = 80;
const FEWER_NUMBERS = 24;

function start(app: HTMLElement, canvas: HTMLCanvasElement, hudRoot: HTMLElement): void {
  const scene = createScene(canvas);
  const input = createInput(window, app);

  let world: World;
  let numberLimit = MAX_NUMBERS;
  let numbers = new DamageNumbers(numberLimit);
  const clock = new LoopClock(performance.now());

  const isOver = () => world.status === 'won' || world.status === 'lost';

  function newMatch(): void {
    world = createWorld(Math.floor(Math.random() * 2 ** 32));
    numbers = new DamageNumbers(numberLimit);
    clock.paused = document.hidden;
    clock.discard();
    scene.reset();
    input.reset();
  }

  newMatch();

  const hud = createHud(hudRoot, {
    choose: (i) => choose(world, i),
    restart: newMatch,
    pause: () => {
      if (!isOver()) clock.paused = !clock.paused;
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
    if (!isOver()) clock.paused = true;
  });
  window.addEventListener('resize', scene.resize);

  function run(steps: number): void {
    if (steps === 0) return; // keeps a quick tap for the next frame
    const intent = input.read();
    for (let i = 0; i < steps && world.status === 'playing'; i++) {
      scene.beforeStep(world);
      step(world, intent, STEP);
      // Every step clears the events of the previous one.
      for (const e of world.events) if (e.type === 'damage') numbers.push(e);
      scene.afterStep(world);
    }
    if (world.status !== 'playing') clock.discard();
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    run(clock.tick(now, world.status === 'playing'));
    if (clock.paused || world.status !== 'playing') {
      input.read(); // a tap made on another screen is forgotten
      input.releaseStick();
    }
    scene.render(world, numbers.update(clock.elapsed), clock.alpha, clock.elapsed);
    hud.update(world, clock.paused);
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
