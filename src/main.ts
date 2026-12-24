import { LoopClock, STEP } from './clock';
import { createInput } from './input/input';
import { SPAWN } from './sim/data';
import { dropMagnet } from './sim/drops';
import { spawnChampion, spawnEcho, spawnEnemy, spawnRow } from './sim/enemies';
import { dropParcel } from './sim/items';
import { choose } from './sim/progression';
import type { ClassId, EchoKind, HordeKind, Intent, World } from './sim/types';
import { createWorld, step } from './sim/world';
import { createSound, measureSounds } from './sound';
import { createMusic, measureMusic } from './music';
import { inside, STREAM } from './view/fieldmap';
import { createHud } from './view/hud';
import { DamageNumbers } from './view/numbers';
import { createScene } from './view/scene';
import { createSwitchableSave, createTestPanel, jumpToKing, jumpToPuppet } from './view/testpanel';
import { createVillageView } from './view/village';
import { createVillageHud } from './view/villagehud';
import type { Facts } from './village/talk';
import { PLACES, type PlaceId } from './village/map';
import { createVillage, stepVillage, walkTo, type Village } from './village/village';

declare global {
  interface Window {
    /** Only exists with ?teste or #teste in the address; scripts/smoke.mjs uses it. */
    __jogo?: {
      readonly world: World;
      spawn(n: number): void;
      /** Drops a parcel beside the hero at the next step. Unlike the button, the match still counts. */
      parcel(): void;
      /** Jumps to just before the Rei. Unlike the button, the match still counts, for the smoke test. */
      callKing(classId: Exclude<ClassId, 'aprendiz'>): void;
      /** The same for Dona Fiapo. */
      callPuppet(classId: Exclude<ClassId, 'aprendiz'>): void;
      /** At the next step: a crowned creature, a row of Valetes, a golden magnet, a lucky parcel. */
      echo(kind: EchoKind): void;
      champion(kind?: HordeKind): void;
      row(): void;
      magnet(): void;
      lucky(takes?: 2 | 3): void;
      /** 'village' while Vila Retalho is on the screen. */
      readonly screen: 'match' | 'village';
      readonly village: Village | null;
      /** Puts the hero beside someone of the village, without the walk. */
      stand(id: PlaceId): void;
      /** Who of the village is drawn under this point of the page. */
      at(x: number, y: number): PlaceId | null;
      /** The next blows of the forge roll this, from 0 to 1. Null: luck. */
      roll: number | null;
      /** How many danger marks of the Rei the last frame drew. */
      dangers(): number;
      fps(): number;
      measureSounds: typeof measureSounds;
      measureMusic: typeof measureMusic;
      sprites: ReturnType<typeof createScene>['sprites'];
    };
  }
}

/** How far to the side of the hero the test parcel falls: seen falling, a few steps to walk. */
const TEST_PARCEL_AT = 2.5;
/** How far the champion and the row of Valetes of the test buttons come from the hero. */
const TEST_CHAMPION_AT = 6;
const TEST_ROW_AT = 8.5;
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
/** Milliseconds the curtain takes to close or open (village.css). */
const CURTAIN = 320;
/** A finger or the mouse that moves less than this, in pixels, and lifts soon, touched someone. */
const TAP = { move: 12, time: 500 };
/** The hero of the title screen stands still. */
const STILL: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

function start(app: HTMLElement, canvas: HTMLCanvasElement, hudRoot: HTMLElement, villageRoot: HTMLElement): void {
  const isPhone = Math.min(window.innerWidth, window.innerHeight) < PHONE_SIDE;
  const scene = createScene(canvas, isPhone);
  const input = createInput(window, app);
  const save = createSwitchableSave();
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
  /** Which of the two places is on the screen. Only that one runs and is drawn. */
  let place: 'match' | 'village' = 'match';
  /** Null while there is no village. */
  let village: Village | null = null;
  /** The curtain is moving: nothing else is asked for meanwhile. */
  let curtaining = false;
  /** The curtain is closed and the places are being traded. */
  let between = false;
  let lastMatch: Facts['last'] = null;
  let lastClass: ClassId = 'aprendiz';
  let roll: number | null = null;
  /** What the tests asked for, done at the next step, and how many parcels: their ids are below those of the match. */
  let asked: ((w: World) => void)[] = [];
  let testParcels = 0;

  const isOver = () => world.status === 'won' || world.status === 'lost';

  function newMatch(): void {
    world = createWorld(Math.floor(Math.random() * 2 ** 32), [...save.equipped], save);
    saved = 0;
    demo = false;
    measuring = false;
    asked = [];
    numbers = new DamageNumbers(numberLimit);
    clock.paused = document.hidden;
    clock.discard();
    scene.reset();
    input.reset();
  }

  newMatch();

  /** The title screen, with a match behind it where nothing happens. */
  function showTitle(): void {
    newMatch();
    demo = true;
    clock.paused = false; // the world lives even if the page opened in the background
    world.player.attackTimer = Infinity;
    hud.title();
  }

  /** Closes the curtain, trades one place for the other behind it and opens it again. */
  async function curtain(trade: () => void | Promise<void>): Promise<void> {
    if (curtaining) return;
    curtaining = true;
    villageRoot.hidden = false;
    void villageRoot.offsetWidth; // shown first, or there is nothing to fade from
    villageHud.curtain(true);
    try {
      await wait(CURTAIN);
      between = true;
      await trade();
      between = false;
      await nextFrame(); // the new place is drawn before it is seen
      await nextFrame();
    } finally {
      between = false;
      villageHud.curtain(false);
    }
    await wait(CURTAIN);
    villageRoot.hidden = place === 'match';
    curtaining = false;
  }

  const enterVillage = () =>
    curtain(async () => {
      hud.enterVillage();
      village = createVillage();
      villageHud.enter(lastMatch, lastClass);
      input.reset();
      await villageView.enter(village);
      clock.discard();
      clock.paused = document.hidden;
      place = 'village';
    });

  /** Back to the match side: what is heavy in the village is let go first. */
  const leaveVillage = (then: () => void) =>
    curtain(() => {
      villageHud.leave();
      villageView.leave();
      hud.leaveVillage();
      village = null;
      place = 'match';
      then();
    });

  const villageView = createVillageView(scene.renderer, isPhone, () => scene.keepPace('vila'));
  const villageHud = createVillageHud(
    villageRoot,
    save,
    {
      play() {
        if (curtaining) return;
        sound.play('portao');
        void leaveVillage(newMatch);
      },
      title: () => void leaveVillage(showTitle),
      open: (panel, closed) => hud.open(panel, closed),
      walk: (pos) => village && walkTo(village, pos),
      stop: () => village && (village.path = []),
      sound: (name, tune) => void sound.play(name, tune),
    },
    { roll: () => roll ?? Math.random() },
  );

  const hud = createHud(hudRoot, {
    choose: (i) => {
      // A choice is made between steps: what it brings is shown and heard here.
      choose(world, i);
      scene.afterStep(world);
      sound.events(world.events);
      hud.events(world.events);
    },
    restart: () => void (curtaining || newMatch()),
    play: () => void (curtaining || newMatch()),
    village: () => void enterVillage(),
    pause: () => {
      if (place === 'match' && !isOver()) clock.paused = !clock.paused;
    },
    options: ({ fewerNumbers, noShake, lessGlow, sound: on, volume, music: tune, musicVolume }) => {
      sound.setOptions(on, volume);
      music.setOptions(tune, musicVolume, on, volume);
      scene.setOptions({ shake: !noShake, glow: !lessGlow });
      villageView.setOptions({ shake: !noShake, glow: !lessGlow });
      const limit = fewerNumbers ? FEWER_NUMBERS : maxNumbers;
      if (limit !== numberLimit) numbers = new DamageNumbers((numberLimit = limit));
    },
  }, save);

  // Coming back does not resume: the player does it when ready.
  document.addEventListener('visibilitychange', () => {
    sound.setHidden(document.hidden);
    if (place === 'village') {
      // Nothing is at stake there: it goes on when the page is seen again.
      clock.paused = document.hidden;
      input.reset();
      return;
    }
    if (!document.hidden || demo) return;
    input.reset();
    if (!isOver()) clock.paused = true;
  });
  window.addEventListener('resize', () => {
    scene.resize();
    villageView.resize();
  });

  /** Where a finger or the mouse came down on the village itself. */
  let down: { id: number; x: number; y: number; at: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp };
  });
  window.addEventListener('pointerup', (e) => {
    const from = down;
    down = null;
    if (!village || curtaining || villageHud.busy() || from?.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > TAP.move || e.timeStamp - from.at > TAP.time) return;
    const touched = villageView.at(e.clientX, e.clientY);
    if (touched) villageHud.tap(touched, village);
  });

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
      // Among the events of this step, so that it is seen and heard like any other.
      for (const ask of asked.splice(0)) ask(world);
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
      sound.warning(world.kingFall?.left ?? null, world.puppetFall?.left ?? null);
      hud.events(world.events);
      if (isOver() && !measuring) {
        const { time, stats, player, kingStage } = world;
        const king = kingStage === 'derrotado' ? { king: true } : {};
        hud.result(save.addRun({ classId: player.classId, time, ...stats, date: Date.now(), ...king }));
        lastMatch = player.hp > 0 ? 'won' : 'lost';
        lastClass = player.classId;
      }
      scene.afterStep(world);
    }
    if (world.status !== 'playing') clock.discard();
  }

  /** A point to the side of the hero, on the screen of a PC and of a phone. */
  const beside = ({ player: { pos } }: World, far: number) => ({ x: pos.x + far, z: pos.z });

  /** When each frame of the last second was drawn, in milliseconds. Kept only for the tests. */
  const frames: number[] = [];
  let testPanel: ReturnType<typeof createTestPanel> | undefined;

  const address = new URLSearchParams(location.search);
  const testing = address.has('teste') || location.hash === '#teste';
  // A test goes straight into a match, unless it asks for the title screen.
  if (!testing || address.has('titulo')) {
    showTitle();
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
      get screen() {
        return place;
      },
      get village() {
        return village;
      },
      get roll() {
        return roll;
      },
      set roll(value: number | null) {
        roll = value;
      },
      stand(id: PlaceId) {
        const spot = PLACES.find((p) => p.id === id)!.pos;
        if (village) Object.assign(village, createVillage(spot));
      },
      at: (x: number, y: number) => villageView.at(x, y),
      fps: () => (frames.length < 2 ? 0 : ((frames.length - 1) * 1000) / (frames.at(-1)! - frames[0])),
      callKing: (classId: Exclude<ClassId, 'aprendiz'>) => jumpToKing(world, classId),
      parcel: () => void asked.push((w) => dropParcel(w, beside(w, TEST_PARCEL_AT), 0, -100 - ++testParcels, 1)),
      callPuppet: (classId: Exclude<ClassId, 'aprendiz'>) => jumpToPuppet(world, classId),
      champion: (kind: HordeKind = 'bulim') => void asked.push((w) => spawnChampion(w, kind, beside(w, TEST_CHAMPION_AT))),
      echo: (kind: EchoKind) =>
        void asked.push((w) => {
          // One of each at a time, as in the rules.
          if (!w.enemies.some((e) => e.kind === kind)) spawnEcho(w, kind, beside(w, TEST_ROW_AT));
        }),
      row: () => void asked.push((w) => spawnRow(w, beside(w, TEST_ROW_AT))),
      magnet: () => void asked.push((w) => dropMagnet(w, beside(w, TEST_PARCEL_AT))),
      lucky: (takes: 2 | 3 = 2) =>
        void asked.push((w) => dropParcel(w, beside(w, TEST_PARCEL_AT), 0, -100 - ++testParcels, takes)),
      sprites: scene.sprites,
      dangers: scene.dangers,
      measureSounds,
      measureMusic,
    };
    window.__jogo = jogo;
    /** A new match, keeping the class if there is one, to try a boss at once. */
    function faceBoss(jump: typeof jumpToKing): void {
      if (place === 'village') return;
      const classes = ['espadachim', 'mago', 'arqueiro'] as const;
      const { classId } = world.player;
      const next = classId === 'aprendiz' ? classes[Math.floor(Math.random() * classes.length)] : classId;
      newMatch();
      jump(world, next);
      measuring = true;
    }
    /** A test thing beside the hero: from then on the match does not count. */
    const tryOut = (act: () => void) => () => {
      if (place === 'village') return;
      measuring = true;
      act();
    };
    /** Each press of its button brings the next one. */
    let champions = 0;
    let ribbons = 0;
    const crowned: HordeKind[] = ['valete', 'lebre', 'sopeira', 'bulim'];
    testPanel = createTestPanel(hudRoot, {
      sprites: scene.sprites,
      read: () => ({ fps: jogo.fps(), creatures: world.enemies.length }),
      addCrowd() {
        measuring = true;
        // Neither death nor cards may stop the measurement.
        Object.assign(world.player, { hp: 1e5, maxHp: 1e5, baseXp: -1e9, classXp: -1e9 });
        jogo.spawn(Math.min(TEST_CROWD, SPAWN.maxAlive - world.enemies.length));
      },
      parcel: tryOut(() => jogo.parcel()),
      champion: tryOut(() => jogo.champion(crowned[champions++ % crowned.length])),
      echoes: tryOut(() => {
        jogo.echo('fiapoDesfiada');
        jogo.echo('reiDesmontado');
      }),
      row: tryOut(() => jogo.row()),
      magnet: tryOut(() => jogo.magnet()),
      lucky: tryOut(() => jogo.lucky(ribbons++ % 2 ? 3 : 2)),
      richVillage: () => save.makeRich(),
      inVillage: () => place === 'village',
      callKing: () => faceBoss(jumpToKing),
      callPuppet: () => faceBoss(jumpToPuppet),
    });
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (window.__jogo) {
      frames.push(now);
      while (now - frames[0] > 1000) frames.shift();
    }
    if (between) return void clock.tick(now, false);
    if (place === 'village') villageFrame(now, village!);
    else matchFrame(now);
    testPanel?.update(now);
  }

  function villageFrame(now: number, here: Village): void {
    const busy = villageHud.busy() || curtaining;
    const steps = clock.tick(now, !busy);
    if (busy) {
      input.read(); // a tap made over a window is forgotten
      input.releaseStick();
    } else if (steps) {
      const { move } = input.read();
      for (let i = 0; i < steps; i++) {
        villageView.beforeStep(here);
        stepVillage(here, move, STEP);
      }
    }
    villageHud.update(here, clock.elapsed);
    villageView.render(here, villageHud.state(), clock.elapsed, clock.alpha);
    music.update({ theme: 'village', creatures: 0, paused: false, water: 0 });
  }

  function matchFrame(now: number): void {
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
              : world.puppetStage === 'luta'
                ? 'puppet'
                : 'field',
      creatures: world.enemies.length,
      paused: clock.paused && !hud.inMenu(),
      water: Math.max(0, 1 + Math.min(0, inside(STREAM, x, z)) / STREAM_HEARD),
    });
  }
  requestAnimationFrame(frame);
}

const app = document.querySelector<HTMLElement>('#app')!;
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const hudRoot = document.querySelector<HTMLElement>('#hud')!;
const villageRoot = document.querySelector<HTMLElement>('#village')!;
try {
  start(app, canvas, hudRoot, villageRoot);
} catch (error) {
  console.error(error);
  hudRoot.innerHTML =
    '<p class="fatal">Não foi possível abrir o jogo. Seu navegador precisa de WebGL 2 ligado.</p>';
}
