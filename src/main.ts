import { LoopClock, STEP } from './clock';
import { createInput } from './input/input';
import { SPAWN } from './sim/data';
import { spawnEnemy } from './sim/enemies';
import { choose } from './sim/progression';
import type { ClassId, HordeKind, Intent, World } from './sim/types';
import { createWorld, step } from './sim/world';
import { createSave } from './save';
import { createSound, measureSounds } from './sound';
import { createMusic, measureMusic } from './music';
import { inside, STREAM } from './view/fieldmap';
import { createHud } from './view/hud';
import { DamageNumbers } from './view/numbers';
import { createScene } from './view/scene';
import { createTestPanel, jumpToKing } from './view/testpanel';

declare global {
  interface Window {
    /** Only exists with ?teste or #teste in the address; scripts/smoke.mjs uses it. */
    __jogo?: {
      readonly world: World;
      spawn(n: number): void;
      /** Jumps to just before the Rei. Unlike the button, the match still counts, for the smoke test. */
      callKing(classId: Exclude<ClassId, 'aprendiz'>): void;
      /** How many danger marks of the Rei the last frame drew. */
      dangers(): number;
      fps(): number;
      measureSounds: typeof measureSounds;
      measureMusic: typeof measureMusic;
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
/** The stream is heard from this many units away. */
const STREAM_HEARD = 9;
/** The hero of the title screen stands still. */
const STILL: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

function start(app: HTMLElement, canvas: HTMLCanvasElement, hudRoot: HTMLElement): void {
  const isPhone = Math.min(window.innerWidth, window.innerHeight) < PHONE_SIDE;
  const scene = createScene(canvas, isPhone);
  const input = createInput(window, app);
  const save = createSave();
  const sound = createSound();
  const music = createMusic(sound.context);
  // Before the listener that skips the class change, so that it hears every gesture.
  for (const gesture of ['keydown', 'pointerdown', 'touchend', 'click']) {
    window.addEventListener(gesture, () => sound.unlock(), true);
  }

  let world: World;
  /** The sucata of this match already saved. */
  let saved = 0;
  /** True on the title screen: the world behind it lives, and nothing happens to it. */
  let demo = false;
  /** A match measured with the test button does not go to the ranking. */
  let measuring = false;
  const maxNumbers = isPhone ? MAX_NUMBERS_PHONE : MAX_NUMBERS;
  let numberLimit = maxNumbers;
  let numbers = new DamageNumbers(numberLimit);
  const clock = new LoopClock(performance.now());

  const isOver = () => world.status === 'won' || world.status === 'lost';

  function newMatch(): void {
    world = createWorld(Math.floor(Math.random() * 2 ** 32), [...save.equipped]);
    saved = 0;
    demo = false;
    measuring = false;
    numbers = new DamageNumbers(numberLimit);
    clock.paused = document.hidden;
    clock.discard();
    scene.reset();
    input.reset();
  }

  newMatch();

  const hud = createHud(hudRoot, {
    choose: (i) => {
      // A choice is made between steps: what it brings is shown and heard here.
      choose(world, i);
      scene.afterStep(world);
      sound.events(world.events);
    },
    restart: newMatch,
    play: newMatch,
    pause: () => {
      if (!isOver()) clock.paused = !clock.paused;
    },
    options: ({ fewerNumbers, noShake, lessGlow, sound: on, volume, music: tune, musicVolume }) => {
      sound.setOptions(on, volume);
      music.setOptions(tune, musicVolume, on, volume);
      scene.setOptions({ shake: !noShake, glow: !lessGlow });
      const limit = fewerNumbers ? FEWER_NUMBERS : maxNumbers;
      if (limit !== numberLimit) numbers = new DamageNumbers((numberLimit = limit));
    },
  }, save);

  // Coming back does not resume: the player does it when ready.
  document.addEventListener('visibilitychange', () => {
    sound.setHidden(document.hidden);
    if (!document.hidden || demo) return;
    input.reset();
    if (!isOver()) clock.paused = true;
  });
  window.addEventListener('resize', scene.resize);

  /**
   * Any key or touch ends the class change, and does nothing else: it must not pick
   * the card that comes next, nor cast or walk.
   */
  function skip(e: Event): void {
    if (!scene.celebrating() || clock.paused) return;
    // A key held since before the scene keeps repeating: that is not asking to skip it.
    if (e instanceof KeyboardEvent && (e.repeat || e.ctrlKey || e.metaKey || e.altKey)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    scene.skipCelebration();
    input.reset();
  }
  window.addEventListener('keydown', skip, true);
  window.addEventListener('pointerdown', skip, true);

  function run(steps: number): void {
    if (steps === 0) return; // keeps a quick tap for the next frame
    const intent = input.read();
    for (let i = 0; i < steps && world.status === 'playing'; i++) {
      scene.beforeStep(world);
      if (demo) {
        // Nothing new arrives and the match never gets older.
        world.spawnBudget = -1e9;
        world.time = 0;
      }
      step(world, demo ? STILL : intent, STEP);
      // Every step clears the events of the previous one.
      for (const e of world.events) {
        if (e.type === 'damage') numbers.push(e);
        else if (e.type === 'cardFound') {
          // Saved at once: closing the page a moment later must not lose it.
          save.found(e.card, e.equipped);
          hud.found(e.card, e.equipped);
        }
      }
      if (world.player.sucata > saved) {
        save.addSucata(world.player.sucata - saved);
        saved = world.player.sucata;
      }
      sound.events(world.events);
      sound.warning(world.kingFall?.left ?? null);
      hud.events(world.events);
      if (isOver() && !measuring) {
        const { time, stats, player, kingStage } = world;
        const king = kingStage === 'derrotado' ? { king: true } : {};
        hud.result(save.addRun({ classId: player.classId, time, ...stats, date: Date.now(), ...king }));
      }
      scene.afterStep(world);
    }
    if (world.status !== 'playing') clock.discard();
  }

  /** When each frame of the last second was drawn, in milliseconds. Kept only for the tests. */
  const frames: number[] = [];
  let testPanel: ReturnType<typeof createTestPanel> | undefined;

  const address = new URLSearchParams(location.search);
  const testing = address.has('teste') || location.hash === '#teste';
  // A test goes straight into a match, unless it asks for the title screen.
  if (!testing || address.has('titulo')) {
    demo = true;
    clock.paused = false; // the world lives even if the page opened in the background
    world!.player.attackTimer = Infinity;
    hud.title();
  }

  if (testing) {
    const jogo = {
      get world() {
        return world; // each match has its own
      },
      /** Puts n creatures, of every kind, on the visible ground around the hero. */
      spawn(n: number) {
        const kinds: HordeKind[] = ['bulim', 'novelo', 'relojim'];
        const { x, z } = world.player.pos;
        for (let i = 0; i < n; i++) {
          const angle = Math.random() * Math.PI * 2;
          const distance = 4 + 8 * Math.random();
          const pos = { x: x + Math.cos(angle) * distance, z: z + Math.sin(angle) * distance };
          spawnEnemy(world, kinds[i % kinds.length], pos);
        }
      },
      fps: () => (frames.length < 2 ? 0 : ((frames.length - 1) * 1000) / (frames.at(-1)! - frames[0])),
      callKing: (classId: Exclude<ClassId, 'aprendiz'>) => jumpToKing(world, classId),
      sprites: scene.sprites,
      dangers: scene.dangers,
      measureSounds,
      measureMusic,
    };
    window.__jogo = jogo;
    testPanel = createTestPanel(hudRoot, {
      sprites: scene.sprites,
      read: () => ({ fps: jogo.fps(), creatures: world.enemies.length }),
      addCrowd() {
        measuring = true;
        // Neither death nor cards may stop the measurement.
        Object.assign(world.player, { hp: 1e5, maxHp: 1e5, baseXp: -1e9, classXp: -1e9 });
        jogo.spawn(Math.min(TEST_CROWD, SPAWN.maxAlive - world.enemies.length));
      },
      /** A new match, keeping the class if there is one, to try the boss at once. */
      callKing() {
        const classes = ['espadachim', 'mago', 'arqueiro'] as const;
        const { classId } = world.player;
        const next = classId === 'aprendiz' ? classes[Math.floor(Math.random() * classes.length)] : classId;
        newMatch();
        jumpToKing(world, next);
        measuring = true;
      },
    });
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (window.__jogo) {
      frames.push(now);
      while (now - frames[0] > 1000) frames.shift();
    }
    const celebrating = scene.celebrating();
    run(clock.tick(now, world.status === 'playing' && !celebrating));
    if (clock.paused || world.status !== 'playing' || celebrating || hud.inMenu()) {
      input.read(); // a tap made on another screen is forgotten
      input.releaseStick();
    }
    scene.render(world, numbers.update(clock.elapsed), clock.alpha, clock.elapsed);
    hud.update(world, clock.paused, celebrating);
    const { x, z } = world.player.pos;
    music.update({
      theme: hud.inMenu()
        ? 'title'
        : world.status === 'won'
          ? 'victory'
          : world.status === 'lost'
            ? 'defeat'
            : world.kingStage === 'luta'
              ? 'king'
              : 'field',
      creatures: world.enemies.length,
      paused: clock.paused && !hud.inMenu(),
      water: Math.max(0, 1 + Math.min(0, inside(STREAM, x, z)) / STREAM_HEARD),
    });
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
