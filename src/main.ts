import { LoopClock, STEP } from './clock';
import { createInput } from './input/input';
import { ENEMIES, SPAWN } from './sim/data';
import { spawnEnemy } from './sim/enemies';
import { choose } from './sim/progression';
import type { EnemyKind, World } from './sim/types';
import { createWorld, step } from './sim/world';
import { createHud } from './view/hud';
import { DamageNumbers } from './view/numbers';
import { createScene } from './view/scene';
import { createTestPanel } from './view/testpanel';

declare global {
  interface Window {
    /** Only exists with ?teste or #teste in the address; scripts/smoke.mjs uses it. */
    __jogo?: {
      readonly world: World;
      spawn(n: number): void;
      fps(): number;
      sprites: ReturnType<typeof createScene>['sprites'];
    };
  }
}

const MAX_NUMBERS = 80;
/** On a phone more than this would bury the hero. */
const MAX_NUMBERS_PHONE = 32;
const FEWER_NUMBERS = 16;
/** Creatures added by the button that ?teste shows. */
const TEST_CROWD = 150;
/** A screen whose shorter side has fewer CSS pixels than this is a phone. */
const PHONE_SIDE = 500;

function start(app: HTMLElement, canvas: HTMLCanvasElement, hudRoot: HTMLElement): void {
  const isPhone = Math.min(window.innerWidth, window.innerHeight) < PHONE_SIDE;
  const scene = createScene(canvas, isPhone);
  const input = createInput(window, app);

  let world: World;
  const maxNumbers = isPhone ? MAX_NUMBERS_PHONE : MAX_NUMBERS;
  let numberLimit = maxNumbers;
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
      const limit = fewerNumbers ? FEWER_NUMBERS : maxNumbers;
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

  /** When each frame of the last second was drawn, in milliseconds. Kept only for the tests. */
  const frames: number[] = [];
  let testPanel: ReturnType<typeof createTestPanel> | undefined;

  if (new URLSearchParams(location.search).has('teste') || location.hash === '#teste') {
    const jogo = {
      get world() {
        return world; // each match has its own
      },
      /** Puts n creatures, of every kind, on the visible ground around the hero. */
      spawn(n: number) {
        const kinds = Object.keys(ENEMIES) as EnemyKind[];
        const { x, z } = world.player.pos;
        for (let i = 0; i < n; i++) {
          const angle = Math.random() * Math.PI * 2;
          const distance = 4 + 8 * Math.random();
          const pos = { x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance };
          spawnEnemy(world, kinds[i % kinds.length], pos);
        }
      },
      fps: () => (frames.length < 2 ? 0 : ((frames.length - 1) * 1000) / (frames.at(-1)! - frames[0])),
      sprites: scene.sprites,
    };
    window.__jogo = jogo;
    testPanel = createTestPanel(hudRoot, {
      sprites: scene.sprites,
      read: () => ({ fps: jogo.fps(), creatures: world.enemies.length }),
      addCrowd() {
        // Neither death nor cards may stop the measurement.
        Object.assign(world.player, { hp: 1e5, maxHp: 1e5, baseXp: -1e9, classXp: -1e9 });
        jogo.spawn(Math.min(TEST_CROWD, SPAWN.maxAlive - world.enemies.length));
      },
    });
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (window.__jogo) {
      frames.push(now);
      while (now - frames[0] > 1000) frames.shift();
    }
    run(clock.tick(now, world.status === 'playing'));
    if (clock.paused || world.status !== 'playing') {
      input.read(); // a tap made on another screen is forgotten
      input.releaseStick();
    }
    scene.render(world, numbers.update(clock.elapsed), clock.alpha, clock.elapsed);
    hud.update(world, clock.paused);
    testPanel?.update(now);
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
