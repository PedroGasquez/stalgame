import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STEP } from '../clock';
import { CHAMPION, DROPS, ENEMIES, isBoss, isEcho, LEVELING, MAGNET, SPAWN } from '../sim/data';
import { CLASS_NAMES, SKILL_NAMES } from '../sim/names';
import type { ClassId, Drop, Enemy, HordeKind, Vec, World } from '../sim/types';
import { Batch, FlashBatch, flashMaterial, newBolt, newGhost, newParticle, newPop, newRing, Pool } from './batches';
import { createCardDrops } from './carddrops';
import { castProgress, createCastFx, THREAD } from './castfx';
import { CLASS_CHANGE, createCeremony, NAME_AT } from './ceremony';
import { createEchoes } from './echoes';
import { createField } from './ground';
import { createItemFx } from './itemfx';
import { createKing, KING_TOP } from './king';
import { createKingFx } from './kingfx';
import { createKingSigns, placeLabel, underTheBar } from './kingsigns';
import { Pace } from './pace';
import { addLight, DUSK, HAZE } from './light';
import { createMagnetFx } from './magnetfx';
import { LOOK, MarkBatch } from './marks';
import { CastTotals, createNumberPainter, type NumberItem, type TotalItem } from './numbers';
import { createOverlay, type Point, TOTAL_LIFE } from './overlay';
import { createParcelSigns } from './parcelsigns';
import { createPuppet, PUPPET_TOP } from './puppet';
import { createPuppetFx, isTied } from './puppetfx';
import { FIGHT_PICTURES } from './puppetmarks';
import { RibbonBatch } from './ribbons';
import {
  box,
  CLASS_COLORS,
  CREATURE_SHAPES,
  DEBRIS,
  DROP_COLOR,
  DROP_SHAPES,
  EMBER,
  FLAME,
  heroParts,
  KINDS,
  ROSE,
  SHAPE_HAND,
  STEAM,
  TAU,
  TURQUOISE,
  WHITE,
} from './shapes';
import { createSkillFx, FACING, type Kit } from './skillfx';
import {
  creatureFrame, creatureMaterial, directionIndex, HERO_ORDER, HERO_TOP, HeroSprite, liftOf, loadCreature, RIM, SpriteBatch,
  SpriteSource, TILT,
} from './sprites';
import { isTorn, tornAct } from './tornacts';
import { createTornFx } from './tornfx';
import { clothesOf } from './wardrobe';
import { HeldWeapon } from './weapons';

/**
 * What the view remembers about a creature between frames. direction is the row of its sprite,
 * yaw is where it was last seen going, flash goes from 1 to 0 after a hit and glare is how white
 * it gets. walked is the ground it covered, and stepped how much of it in the latest step.
 */
type EnemyView = {
  x: number; z: number; hp: number; flash: number; glare: number; age: number; direction: number; yaw: number;
  walked: number; stepped: number;
};

export type SceneOptions = { shake: boolean; glow: boolean };

const DROP_KINDS = Object.keys(DROP_SHAPES) as (keyof typeof DROP_SHAPES)[];
const GHOSTS = 32;
const SPAWN_TIME = 0.35;
const DROP_TIME = 0.35;
const FLASH_TIME = 0.13;
/** Strongest blend towards white with "Menos brilho" on. */
const SOFT_FLASH = 0.4;
/** The same on a phone, where the creatures hit at once would merge into one white area. */
const PHONE_FLASH = 0.6;

/** Most pixels drawn per CSS pixel: the world costs far more than the numbers. */
const MAX_RATIO = 2;
const MAX_WORLD_RATIO_PHONE = 1.5;
/** With more creatures than this hit at once, each one gets less white, down to LEAST_GLARE. */
const FEW_HITS = 10;
/** The same for those defeated together, which lie over one another as they flatten. */
const FEW_GHOSTS = 3;
const LEAST_GLARE = 0.4;
/** Middle of the hero's body, above the ground. */
const HERO_MIDDLE = 0.9;
/** The clothes of the classes are fetched this many class levels before they are worn. */
const DRESSING_ROOM = 2;
/** Pixels that the bars at the top of the screen may take. */
const TOP_BARS = 64;
/** Of the Rei, above the ground, and how many pixels inside the screen it has to be for him to be in sight. */
const KING_MIDDLE = 2;
const KING_HALF = 2.1;
const PUPPET_HALF = 1.6;
const IN_SIGHT = { sides: 14, top: 44 };
/** Of a parcel and of the magnet, above the ground. */
const PARCEL_MIDDLE = 0.8;
/** How much nearer the camera comes in the class change. */
const ZOOM = 0.24;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();

/** Turns to a heading by the shortest way, share of it at a time. */
function turnTo(view: { yaw: number }, heading: number, share: number): void {
  const turn = heading - view.yaw;
  view.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, share);
}

/** Overshoots a little before settling at 1. */
const popIn = (t: number) => (t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

export function createScene(canvas: HTMLCanvasElement, isPhone: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const fog = new THREE.Fog(HAZE, 30, 60);
  scene.fog = fog;
  scene.background = fog.color;
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  addLight(scene);

  const overlay = document.createElement('canvas');
  overlay.className = 'numbers';
  canvas.after(overlay);
  const overlayCtx = overlay.getContext('2d')!;
  const paintNumbers = createNumberPainter(overlayCtx);
  const written = createOverlay(overlayCtx);
  const kingSigns = createKingSigns(overlayCtx, written);
  const parcelSigns = createParcelSigns(overlayCtx);
  const totals = new CastTotals(TOTAL_LIFE);

  // Materials and shapes live as long as the page: a new match reuses them all.
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
  const plain = new THREE.MeshBasicMaterial();
  const shade = new THREE.MeshBasicMaterial({
    color: 0x16382c, transparent: true, opacity: 0.38, depthWrite: false,
  });
  const field = createField(scene, isPhone);
  const pace = new Pace();

  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const flashing = flashMaterial();
  const creatures = Object.fromEntries(
    KINDS.map((kind) => [
      kind,
      new FlashBatch(scene, mergeGeometries(CREATURE_SHAPES[kind]()), flashing, SPAWN.maxAlive + GHOSTS),
    ]),
  ) as Record<HordeKind, FlashBatch>;
  const drops = Object.fromEntries(
    DROP_KINDS.map((kind) => [
      kind,
      new Batch(scene, mergeGeometries(DROP_SHAPES[kind]()), kind === 'xp' ? bright : solid, DROPS.maxOnGround),
    ]),
  ) as Record<(typeof DROP_KINDS)[number], Batch>;
  const shadows = new Batch(scene, flat(new THREE.CircleGeometry(1, 16)), shade, SPAWN.maxAlive + 1, 1);
  const marks = new MarkBatch(scene, 360, 3);
  const behind = new MarkBatch(scene, 32, HERO_ORDER - 2, false);
  const over = new MarkBatch(scene, 140, HERO_ORDER + 3);
  /** Where the creatures and the bosses are about to hit, over the other marks, and what flies out of them. */
  const danger = new MarkBatch(scene, 560, 4, true, FIGHT_PICTURES);
  const ribbons = new RibbonBatch(scene, 24);
  const particles = new Batch(scene, box(), plain, 700);

  const particlePool = new Pool(700, newParticle);
  const boltPool = new Pool(32, newBolt);
  const ringPool = new Pool(24, newRing);
  const popPool = new Pool(12, newPop);
  const ghostPool = new Pool(GHOSTS, newGhost);

  // Sprites arrive while the match runs. Until then, or switched off, the shapes stay.
  const upload = (texture: THREE.Texture) => renderer.initTexture(texture);
  const heroArt = new SpriteSource(async () => new HeroSprite(scene, await clothesOf('aprendiz', upload), renderer, clothesOf));
  // Asked is not given: the browser has the last word on antialiasing.
  const antialiased = renderer.getContext().getContextAttributes()?.antialias ?? false;
  const creatureArt = Object.fromEntries(
    KINDS.map((kind) => [
      kind,
      new SpriteSource(async () => {
        const sheets = await loadCreature(kind, upload);
        return sheets.map(({ sheet, texture }) => new SpriteBatch(scene, sheet, SPAWN.maxAlive + GHOSTS, creatureMaterial(texture, antialiased, liftOf(kind))));
      }),
    ]),
  ) as Record<HordeKind, SpriteSource<SpriteBatch[]>>;
  for (const art of [heroArt, ...Object.values(creatureArt)]) art.enabled = true;

  const heroShapes = Object.fromEntries(
    Object.entries(CLASS_COLORS).map(([id, { cap, scarf }]) => [id, mergeGeometries(heroParts(cap, scarf))]),
  ) as Record<ClassId, THREE.BufferGeometry>;
  // Drawn after everything else over a clean depth buffer: a crowd never hides the hero.
  const heroMaterial = solid.clone();
  heroMaterial.transparent = true;
  const heroBody = new THREE.Mesh(heroShapes.aprendiz, heroMaterial);
  heroBody.renderOrder = HERO_ORDER;
  heroBody.onBeforeRender = () => renderer.clearDepth();
  const hero = new THREE.Group();
  hero.add(heroBody);
  scene.add(hero);
  const held = new HeldWeapon(scene, () => renderer.clearDepth());

  // View state of the match. Keyed by the simulation's own objects, so it goes away with them.
  let enemyViews = new WeakMap<Enemy, EnemyView>();
  let dropBirths = new WeakMap<Drop, number>();
  const heroBefore: Vec = { x: 0, z: 0 };
  const heroNow: Vec = { x: 0, z: 0 };
  /** How fast he is going, in units per second. */
  const heroMoved: Vec = { x: 0, z: 0 };
  let heroYaw = 0;
  /** The class he was last drawn with. */
  let wearing: ClassId = 'aprendiz';
  let heroFlash = 0;
  let walk = 0;
  let clock = 0;
  let steamTimer = 0;
  let trauma = 0;
  /** Seconds since the skill in preparation started. */
  let preparing = 0;
  /** 0 is the usual distance of the camera, 1 the nearest. */
  let nearness = 0;
  let cameraFollows = false;
  const focus = new THREE.Vector3();
  const options: SceneOptions = { shake: true, glow: true };
  let cameraDistance = 23;
  let width = 1;
  let height = 1;

  // Scratch objects, reused by every draw call below.
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const direction = new THREE.Vector3();
  const numberAt = { x: 0, y: 0 };
  const heroAt = { x: 0, y: 0 };
  const headAt = { x: 0, y: 0 };
  const totalAt = { x: 0, y: 0 };
  const kingAt = { x: 0, y: 0 };
  const pointAt = { x: 0, y: 0 };
  const heroBox = { x: 0, head: 0, feet: 0, half: 0 };
  const screen = { width: 1, height: 1 };
  const kingView = { screen, hero: heroBox, crown: { x: 0, y: 0 }, half: 0, towards: { x: 0, y: 0 }, inSight: false, still: false };
  const spot: Vec = { x: 0, z: 0 };
  const daylight = new THREE.Color();

  const pose = (
    x: number, y: number, z: number,
    sx: number, sy = sx, sz = sx,
    pitch = 0, yaw = 0, roll = 0,
  ) => {
    position.set(x, y, z);
    quaternion.setFromEuler(euler.set(pitch, yaw, roll));
    return matrix.compose(position, quaternion, scale.set(sx, sy, sz));
  };

  const shine = () => (options.glow ? 1 : 0.4);
  /** The same for a picture that also hides what is behind: it can lose less. */
  const strong = () => (options.glow ? 1 : 0.65);
  const flashLimit = () => (!options.glow ? SOFT_FLASH : isPhone ? PHONE_FLASH : 1);

  /** The sun is on the left and in front, so shadows fall to the right and away. */
  const shadow = (x: number, z: number, radius: number) =>
    shadows.add(pose(x + radius * 0.18, 0.05, z - radius * 0.12, radius * 1.08, 1, radius * 0.95), WHITE);

  const viewOf = (e: Enemy): EnemyView => {
    let view = enemyViews.get(e);
    if (!view) {
      const yaw = Math.random() * TAU;
      view = { x: e.pos.x, z: e.pos.z, hp: e.hp, flash: 0, glare: 1, age: 0, direction: -1, yaw, walked: 0, stepped: 0 };
      enemyViews.set(e, view);
    }
    return view;
  };

  /** How fast the hero moved in the latest step, in units per second. */
  function heroSpeed({ player }: World): number {
    const moved = Math.hypot(player.pos.x - heroBefore.x, player.pos.z - heroBefore.z);
    return moved > 0.005 ? moved / STEP : 0;
  }

  // -------------------------------------------------------------- effects

  function burst(at: Vec, y: number, count: number, colors: THREE.Color[], speed: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const p = particlePool.take();
      const angle = Math.random() * TAU;
      const out = speed * randomBetween(0.4, 1);
      p.life = randomBetween(0.3, 0.6);
      p.x = at.x;
      p.y = y;
      p.z = at.z;
      p.vx = Math.cos(angle) * out;
      p.vz = Math.sin(angle) * out;
      p.vy = speed * randomBetween(0.5, 1.3);
      p.size = size * randomBetween(0.6, 1.2);
      p.stretch = 1;
      p.gravity = 16;
      p.color = colors[i % colors.length];
    }
  }

  function ring(at: Vec, from: number, to: number, life: number, color: THREE.Color): void {
    Object.assign(ringPool.take(), { x: at.x, z: at.z, from, to, life, color });
  }

  const kit: Kit = {
    solid, marks, behind, over, ribbons, particles: particlePool, pose, burst, ring, shine,
    shake: (amount) => (trauma = Math.min(1, trauma + amount)),
  };
  const fx = createSkillFx(scene, kit);
  const castFx = createCastFx(kit);
  const ceremony = createCeremony(kit);
  const kingFx = createKingFx(kit, danger, createKing(scene, renderer));
  const cards = createCardDrops(scene, kit, upload);
  const itemFx = createItemFx(kit);
  const tornFx = createTornFx(kit, danger);
  const magnetFx = createMagnetFx(kit);
  const puppetFx = createPuppetFx(kit, danger, createPuppet(scene, renderer), tornFx.scatter);
  const echoes = createEchoes(scene, renderer, kit, tornFx.scatter, puppetFx.drawThreads);

  /** A quick streak of light from the lantern to where the hit landed. */
  function bolt(to: Vec, color: THREE.Color, thickness: number): void {
    const b = boltPool.take();
    b.life = 0.14;
    b.width = thickness;
    b.color = color;
    b.from.copy(held.source);
    b.to.set(to.x, 0.6, to.z);
    ring(to, 0.2, 0.9, 0.16, color);
  }

  /** Steam whistles out of a calm creature that was just hit. */
  function anger(at: Vec): void {
    Object.assign(popPool.take(), { x: at.x, y: 1.7, z: at.z, size: 1, life: 0.42, color: EMBER });
    for (let i = 0; i < 8; i++) puff(at, 1.15, i % 2 ? 2.6 : -2.6, 0.24);
  }

  /** A puff of steam. aside is how fast it goes to one side. */
  function puff(at: Vec, y: number, aside: number, size: number): void {
    const p = particlePool.take();
    p.life = randomBetween(0.45, 0.75);
    p.x = at.x + Math.sign(aside) * 0.2;
    p.y = y;
    p.z = at.z;
    p.vx = aside * randomBetween(0.5, 1);
    p.vy = randomBetween(0.9, 1.7);
    p.vz = randomBetween(-0.4, 0.4);
    p.size = size * randomBetween(0.7, 1.1);
    p.stretch = 1;
    p.gravity = 0;
    p.color = STEAM;
  }

  /** Remembers where everything was, so that a frame can fall between two steps. */
  function beforeStep(w: World): void {
    kingFx.beforeStep(w);
    puppetFx.beforeStep(w);
    heroBefore.x = w.player.pos.x;
    heroBefore.z = w.player.pos.z;
    for (const e of w.enemies) {
      const view = viewOf(e);
      view.x = e.pos.x;
      view.z = e.pos.z;
    }
  }

  /** Turns the events of the latest step into effects. */
  function afterStep(w: World): void {
    kingFx.afterStep(w);
    puppetFx.afterStep(w);
    tornFx.afterStep(w);
    echoes.afterStep(w);
    magnetFx.afterStep(w);
    for (const e of w.events) {
      switch (e.type) {
        case 'attack': {
          const [target] = e.targets;
          if (!target) break;
          const aim = Math.atan2(target.x - w.player.pos.x, target.z - w.player.pos.z);
          const side = held.attack(aim);
          if (heroArt.current?.attack(heroSpeed(w), e.classId, side)) heroYaw = aim;
          if (e.classId === 'aprendiz') bolt(target, FLAME, 0.24);
          else fx.attack(e, held.source, side);
          break;
        }
        case 'damage':
          if (e.total !== undefined) bolt(e.pos, TURQUOISE, 0.22); // only Fagulhas adds up
          if (e.crit) burst(e.pos, 0.8, 4, [FLAME], 6, 0.13);
          break;
        case 'kill': {
          burst(e.pos, 0.6, 9, DEBRIS[e.kind], 5.5, 0.2);
          if (isBoss(e.kind) || isEcho(e.kind)) break; // they fall to pieces in their own way
          const ghost = ghostPool.take();
          ghost.life = 0.17;
          ghost.kind = e.kind;
          ghost.x = e.pos.x;
          ghost.z = e.pos.z;
          ghost.yaw = Math.atan2(w.player.pos.x - e.pos.x, w.player.pos.z - e.pos.z);
          break;
        }
        case 'levelUp':
          ceremony.levelUp(e.track, w.player.pos);
          if (w.player.classLevel >= LEVELING.changeAtClassLevel - DRESSING_ROOM) heroArt.loaded?.prepare();
          break;
        case 'levelPush':
          ceremony.push(e.radius, e.time);
          break;
        case 'cardDrop':
          cards.drop(e.card, e.pos);
          break;
        case 'cardFound':
          cards.take(e.card, w.player.pos);
          break;
        case 'parcelDrop':
          cards.parcelDrop(e.pos);
          break;
        case 'luckyParcel':
          cards.lucky(e.pos, e.takes);
          break;
        case 'parcelOpened':
          cards.parcelOpen(e.pos, e.takes);
          break;
        case 'lupa':
        case 'agulha':
        case 'bolsos':
        case 'itemEquipped':
          itemFx.event(e, w.player.pos);
          if (e.type === 'itemEquipped') parcelSigns.equip(e.id);
          break;
        case 'angered':
          anger(e.pos);
          break;
        case 'pickup':
          if (e.kind === 'xp') break; // hundreds of these: the bar tells the story
          burst(w.player.pos, 1.1, e.kind === 'pocao' ? 14 : 3, [DROP_COLOR[e.kind]], 4, 0.12);
          if (e.kind === 'pocao') ring(w.player.pos, 0.3, 2.2, 0.5, ROSE);
          break;
        case 'playerHit':
          heroFlash = 1;
          trauma = Math.min(1, trauma + 0.3);
          break;
        case 'cast':
          fx.cast(e);
          castFx.cast(e, w);
          break;
        case 'castTotal':
          totals.push(e);
          break;
        case 'classChange':
          ceremony.classChange(wearing, e.classId);
          heroArt.loaded?.prepare(e.classId);
          heroYaw = 0; // towards the camera
          break;
      }
    }
    // Lost HP makes the creature flash, whatever hurt it. A zone hurts dozens again and again,
    // and all of them white would be a blinking wall.
    let hits = 0;
    for (const e of w.enemies) if (e.hp < viewOf(e).hp) hits++;
    const glare = Math.min(1, Math.max(LEAST_GLARE, FEW_HITS / hits));
    for (const e of w.enemies) {
      const view = viewOf(e);
      if (e.hp < view.hp) {
        view.flash = 1;
        view.glare = glare;
      }
      view.hp = e.hp;
      // Only the ground it covered on its own feet: a push does not make it walk.
      view.stepped = Math.max(0, (e.pos.x - view.x) * Math.sin(view.yaw) + (e.pos.z - view.z) * Math.cos(view.yaw));
      view.walked += view.stepped;
    }
  }

  // -------------------------------------------------------------- drawing

  /** Turns a creature to where it looks. */
  function look({ kind, calm, phase, pos, aim, from }: Enemy, view: EnemyView, dt: number): void {
    const goX = pos.x - view.x;
    const goZ = pos.z - view.z;
    if (phase === 'descansa') return; // to where it leapt
    if (phase === 'salta') view.yaw = Math.atan2(aim.x - from.x, aim.z - from.z);
    else if (phase !== 'anda') view.yaw = Math.atan2(aim.x, aim.z);
    else if (kind === 'valete') {
      // A row looks ahead, and does not turn with each small step that keeps it straight.
      if (Math.hypot(goX, goZ) > 0.01) turnTo(view, Math.atan2(goX, goZ), dt * 9);
    }
    // Calm ones look where they stroll; the others only have eyes for the hero.
    else if (!calm) view.yaw = Math.atan2(heroNow.x - view.x, heroNow.z - view.z);
    else if (Math.abs(goX) + Math.abs(goZ) > 1e-4) view.yaw = Math.atan2(goX, goZ);
  }

  function drawCreature(e: Enemy, alpha: number, dt: number): void {
    if (isBoss(e.kind) || isEcho(e.kind) || kingFx.isFlying(e)) return; // kingfx.ts, puppetfx.ts and echoes.ts draw these
    const view = viewOf(e);
    view.age += dt;
    view.flash = Math.max(0, view.flash - dt / FLASH_TIME);
    const { rest, dash, speed, radius } = ENEMIES[e.kind];
    const awayX = view.x - heroNow.x;
    const awayZ = view.z - heroNow.z;
    const away = Math.hypot(awayX, awayZ) || 1;
    look(e, view, dt);
    const { yaw } = view;
    // A hit squashes the creature and throws it back for a moment (only on screen).
    const f = view.flash;
    const recoil = (0.22 * f) / away;
    const x = lerp(view.x, e.pos.x, alpha) + awayX * recoil;
    const z = lerp(view.z, e.pos.z, alpha) + awayZ * recoil;
    const size = e.champion ? CHAMPION.size : 1;
    const grow = popIn(view.age / SPAWN_TIME) * size;
    const t = e.timer - (1 - alpha) * STEP;
    let wide = grow * (1 + 0.3 * f);
    let tall = grow * (1 - 0.3 * f);
    const act = isTorn(e.kind) ? tornAct(e, view.walked - (1 - alpha) * view.stepped, !options.shake, alpha) : null;
    if (e.phase === 'avanca') tornFx.lunge(e, x, z);
    const sprites = creatureArt[e.kind].current;
    if (e.champion) tornFx.crown(e.kind, e.id, x, z, yaw, (tall / size) * (act?.tall ?? 1), (act?.high ?? 0) * size);
    if (sprites) {
      spot.x = x + Math.cos(yaw) * (act?.aside ?? 0);
      spot.z = z - Math.sin(yaw) * (act?.aside ?? 0);
      view.direction = directionIndex(yaw, view.direction);
      const high = (act?.high ?? 0) * size;
      sprites[act?.sheet ?? 0].add(
        spot, view.direction, act?.frame ?? creatureFrame(e, t), f * view.glare * flashLimit(), wide * (act?.wide ?? 1), tall * (act?.tall ?? 1),
        high, e.champion ? RIM.gold : isTied(e) ? RIM.thread : RIM.none,
      );
      shadow(x, z, radius * 1.15 * grow * (1 - 0.12 * Math.min(4, high)));
      return;
    }
    let long = wide;
    let y = 0;
    let pitch = 0;
    let roll = 0;
    if (e.kind === 'bulim' || act) {
      const beat = t * 7 + e.id * 1.7;
      const hop = Math.abs(Math.sin(beat));
      y = hop * 0.16 + (act?.high ?? 0) * size;
      roll = Math.sin(beat) * 0.16;
      tall *= 0.92 + hop * 0.16;
      wide *= 1.04 - hop * 0.08;
      long = wide;
    } else if (e.kind === 'novelo') {
      y = radius * grow + Math.abs(Math.sin(t * 9 + e.id)) * 0.14;
      pitch = (t * speed) / radius;
    } else {
      const cycle = t % (rest + dash);
      if (cycle < rest) {
        const wound = cycle / rest; // winding up: crouches and shakes harder and harder
        tall *= 1 - 0.16 * wound;
        roll = Math.sin(t * 55) * 0.09 * wound;
      } else {
        long *= 1.22;
        wide *= 0.9;
        y = Math.abs(Math.sin(t * 24)) * 0.1;
      }
    }
    creatures[e.kind].addFlashing(pose(x, y, z, wide, tall, long, pitch, yaw, roll), f * view.glare * flashLimit());
    shadow(x, z, radius * 1.15 * grow * (1 - y * 0.25));
  }

  function drawDrop(d: Drop, alpha: number): void {
    let born = dropBirths.get(d);
    if (born === undefined) {
      born = clock;
      dropBirths.set(d, born);
    }
    const age = clock - born;
    if (d.kind === 'carta') {
      cards.draw(d.card!, d.pos.x, d.pos.z, age, d.id % 7);
      return;
    }
    if (d.kind === 'embrulho') {
      cards.drawParcel(d, age, !options.shake);
      return;
    }
    if (d.kind === 'imaDourado') {
      cards.drawMagnet(d, age, !options.shake);
      return;
    }
    const jump = Math.min(1, age / DROP_TIME);
    let { x, z } = d.pos;
    if (d.pulled) {
      // Caught items fly straight to the hero, so the frame in between is known.
      const dx = x - heroNow.x;
      const dz = z - heroNow.z;
      const back = ((1 - alpha) * (d.rushed ? MAGNET.speed : DROPS.magnetSpeed) * STEP) / (Math.hypot(dx, dz) || 1);
      x += dx * back;
      z += dz * back;
    }
    if (d.rushed) {
      spot.x = x - heroNow.x;
      spot.z = z - heroNow.z;
      const seen = magnetFx.crystal(d, spot, heroNow, !options.shake);
      drops.xp.add(pose(heroNow.x + seen.x, 0.35 + seen.up, heroNow.z + seen.z, 1, 1, 1.9, 0, seen.heading), WHITE);
      return;
    }
    const bob = Math.sin(clock * 3.5 + d.id) * 0.06;
    const y = 0.32 + bob + Math.sin(jump * Math.PI) * 1.1;
    const size = popIn(jump) * (d.kind === 'pocao' ? 1.15 : 1);
    const tilt = d.kind === 'sucata' ? -0.5 : 0;
    const spin = d.kind === 'pocao' ? Math.sin(clock * 2) * 0.4 : clock * 2.2 + d.id;
    drops[d.kind].add(pose(x, y, z, size, size, size, tilt, spin), WHITE);
    if (d.kind === 'pocao') marks.add(pose(x, 0.07, z, 0.95), LOOK.glow, 0, ROSE, 0.7 * strong());
  }

  function drawHero(w: World, dt: number): void {
    const { player } = w;
    const speed = w.status === 'playing' ? heroSpeed(w) : 0; // no steps, no walking
    const moving = speed > 0;
    if (moving) {
      const turn = Math.atan2(player.pos.x - heroBefore.x, player.pos.z - heroBefore.z) - heroYaw;
      heroYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
      walk += dt * 11;
    }
    heroFlash = Math.max(0, heroFlash - dt / 0.22);
    const fallen = w.status === 'lost';
    const classId = (wearing = ceremony.outfit(player.classId));
    const sprite = heroArt.current;
    heroArt.loaded?.hide();
    hero.visible = !sprite;
    if (sprite) {
      sprite.draw(dt, { pos: heroNow, yaw: heroYaw, speed, flash: heroFlash, classId, fallen });
      held.hand.copy(sprite.hand);
    } else {
      drawHeroShape(classId, moving, fallen);
    }
    if (fallen) held.hide();
    else {
      held.draw(dt, {
        classId, yaw: sprite?.yaw ?? heroYaw, moving, nextAttack: player.attackTimer,
        level: classId === 'aprendiz' ? 0 : player.weapons[classId], dim: !options.glow,
      });
    }

    shadow(heroNow.x, heroNow.z, 0.55);
    if (!fallen && (classId === 'aprendiz' || classId === 'mago')) {
      const flicker = 1 + Math.sin(clock * 11) * 0.03 + Math.sin(clock * 17) * 0.02;
      marks.add(pose(held.source.x, 0.08, held.source.z, 1.5 * flicker), LOOK.glow, 0, FLAME, 0.4 * shine());
    }
  }

  function drawHeroShape(classId: ClassId, moving: boolean, fallen: boolean): void {
    const hop = moving ? Math.abs(Math.sin(walk)) : 0;
    const breath = moving ? 0 : Math.sin(clock * 3) * 0.02;
    hero.position.set(heroNow.x, hop * 0.14, heroNow.z);
    hero.rotation.set(fallen ? -1.35 : 0, heroYaw, moving ? Math.sin(walk) * 0.09 : 0, 'YXZ');
    hero.scale.set(1.12 - breath, 1.12 + breath + hop * 0.06, 1.12 - breath);
    heroBody.geometry = heroShapes[classId];
    heroMaterial.color.setRGB(1 + heroFlash * 3, 1 - heroFlash * 0.5, 1 - heroFlash * 0.5);
    hero.updateMatrixWorld();
    held.hand.set(...SHAPE_HAND).applyMatrix4(hero.matrixWorld);
  }

  /** Now and then a teapot lets off steam. */
  function puffSteam(w: World, dt: number): void {
    steamTimer -= dt;
    if (steamTimer > 0 || !w.enemies.length) return;
    steamTimer = 0.12;
    const e = w.enemies[Math.floor(Math.random() * w.enemies.length)];
    if (e.kind !== 'bulim') return;
    puff(e.pos, 1.2, randomBetween(-0.4, 0.4), 0.2);
  }

  function drawEffects(dt: number): void {
    particlePool.each(dt, (p) => {
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.06, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const size = p.size * Math.min(1, (1 - p.age / p.life) * 2);
      const spin = p.stretch > 1 ? 0 : p.age * 9;
      particles.add(pose(p.x, p.y, p.z, size, size * p.stretch, size, spin, spin), p.color);
    });
    ringPool.each(dt, (r) => {
      const t = r.age / r.life;
      const radius = lerp(r.from, r.to, 1 - (1 - t) ** 2);
      marks.add(pose(r.x, 0.14, r.z, radius), LOOK.ring, 0, r.color, (1 - t * t) * strong());
    });
    popPool.each(dt, (p) => over.add(pose(p.x, p.y, p.z, p.size, 1, p.size, FACING), LOOK.flash, p.age / p.life, p.color, strong()));
    boltPool.each(dt, (b) => {
      const t = b.age / b.life;
      direction.subVectors(b.to, b.from);
      const length = direction.length() || 1;
      quaternion.setFromUnitVectors(forward, direction.divideScalar(length));
      // The tail runs after the head, so a still picture reads as something thrown.
      const head = length * Math.min(1, 0.35 + t * 1.6);
      const long = head - length * Math.max(0, t * 1.5 - 0.5);
      position.copy(b.from).addScaledVector(direction, head - long / 2);
      matrix.compose(position, quaternion, scale.set(b.width, 1, long / 2));
      over.add(matrix, LOOK.streak, 0, b.color, strong());
      const size = 0.75 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.9));
      over.add(pose(b.to.x, b.to.y, b.to.z, size, 1, size, FACING), LOOK.star, 0, b.color, strong());
    });
    let falling = 0;
    ghostPool.each(0, () => { falling++; });
    const white = flashLimit() * Math.min(1, Math.max(LEAST_GLARE, FEW_GHOSTS / falling));
    ghostPool.each(dt, (g) => {
      const t = g.age / g.life;
      const wide = 1 + 0.6 * t;
      const sprites = creatureArt[g.kind].current;
      if (sprites) {
        sprites[0].add(g, directionIndex(g.yaw, -1), 0, white, wide, 1 - 0.85 * t);
        return;
      }
      const y = g.kind === 'novelo' ? ENEMIES.novelo.radius * (1 - t) : 0;
      creatures[g.kind].addFlashing(pose(g.x, y, g.z, wide, 1 - 0.85 * t, wide, 0, g.yaw), white);
    });
  }

  function placeCamera(dt: number): void {
    if (!cameraFollows) focus.set(heroNow.x, 0.6, heroNow.z);
    cameraFollows = true;
    const follow = 1 - Math.exp(-14 * dt);
    focus.x = lerp(focus.x, heroNow.x, follow);
    focus.z = lerp(focus.z, heroNow.z, follow);
    trauma = Math.max(0, trauma - dt * 2.4);
    const shake = options.shake && dt > 0 ? 0.4 * trauma * trauma : 0; // still while paused
    const wanted = options.shake && ceremony.celebrating() ? 1 : 0;
    nearness = lerp(nearness, wanted, 1 - Math.exp(-5 * dt));
    const distance = cameraDistance * (1 - ZOOM * nearness);
    camera.position.set(
      focus.x + randomBetween(-shake, shake),
      focus.y + Math.sin(TILT) * distance + randomBetween(-shake, shake),
      focus.z + Math.cos(TILT) * distance,
    );
    camera.rotation.set(-TILT, 0, 0);
    camera.updateMatrixWorld();
  }

  /** Writes in out where a point of the world is on the screen, in CSS pixels. */
  function toScreen(x: number, y: number, z: number, out: { x: number; y: number }) {
    position.set(x, y, z).project(camera);
    out.x = ((position.x + 1) / 2) * width;
    out.y = ((1 - position.y) / 2) * height;
    return out;
  }

  const placeNumber = (n: NumberItem) => toScreen(n.pos.x, 1.3, n.pos.z, numberAt);
  const placeTotal = (n: TotalItem) => {
    toScreen(n.pos.x, 1.3, n.pos.z, totalAt);
    totalAt.y -= 34;
    return totalAt;
  };

  /** Whether a point of the world is on the screen, away from its edges and from the bars at the top. */
  function inSight(x: number, y: number, z: number): boolean {
    const { sides, top } = IN_SIGHT;
    toScreen(x, y, z, pointAt);
    // Behind the camera a point ends up beyond 1.
    return position.z < 1 && pointAt.x > sides && pointAt.x < width - sides && pointAt.y > top && pointAt.y < height - sides;
  }
  /** From the hero to a place on the ground, as seen on the screen. */
  const towards = (x: number, z: number): Point => ({ x: x - heroNow.x, y: (z - heroNow.z) * Math.sin(TILT) });

  /** What is written about a boss and about the parcels, and the arrows that point to them. */
  function writeKing(w: World, alpha: number, dt: number): void {
    // Dona Fiapo has gone when the Rei comes.
    const signs = puppetFx.signs(w, alpha) ?? kingFx.signs(w, alpha);
    const { x, z } = signs.place;
    const isKing = signs.boss === 'rei';
    const [top, half] = isKing ? [KING_TOP, KING_HALF] : [signs.mood === 'dizzy' ? PUPPET_TOP.down : PUPPET_TOP.up, PUPPET_HALF];
    kingView.inSight = inSight(x, KING_MIDDLE, z);
    kingView.towards = towards(x, z);
    // Not of the crown itself, which jumps on his head.
    kingView.half = toScreen(x + half, top, z, kingAt).x - toScreen(x, top, z, kingView.crown).x;
    kingView.still = !options.shake;
    kingSigns.draw(signs, kingView, dt);
    writeParcels(w, signs.mood && !kingView.inSight ? placeLabel(heroBox, kingView.towards, screen) : undefined, dt);
  }

  /** The tag that points to the nearest thing out of sight that he has to fetch, away from the label of a boss. */
  function writeParcels(w: World, king: Point | undefined, dt: number): void {
    let nearest = Infinity;
    let far: Drop | undefined;
    for (const d of w.drops) {
      if ((d.kind !== 'embrulho' && d.kind !== 'imaDourado') || inSight(d.pos.x, PARCEL_MIDDLE, d.pos.z)) continue;
      const away = Math.hypot(d.pos.x - heroNow.x, d.pos.z - heroNow.z);
      if (away >= nearest) continue;
      nearest = away;
      far = d;
    }
    parcelSigns.draw({
      screen, hero: heroBox, king, drop: far, still: !options.shake,
      towards: far && towards(far.pos.x, far.pos.z),
    }, dt);
  }

  /** Numbers, names and bars, over the world. */
  function write(w: World, numbers: NumberItem[], alpha: number, dt: number): void {
    const { player } = w;
    overlayCtx.clearRect(0, 0, width, height);
    paintNumbers(numbers, placeNumber, toScreen(heroNow.x, HERO_MIDDLE, heroNow.z, heroAt));
    toScreen(heroNow.x, HERO_TOP[wearing], heroNow.z, headAt);
    heroBox.x = heroAt.x;
    heroBox.head = headAt.y;
    heroBox.feet = heroAt.y + (heroAt.y - headAt.y) * 0.9;
    heroBox.half = (heroBox.feet - heroBox.head) * 0.42;
    if (!ceremony.celebrating()) writeKing(w, alpha, dt);

    preparing = player.casting ? preparing + dt : 0;
    if (player.casting && player.classId !== 'aprendiz' && w.status === 'playing') {
      const { skill } = player.casting;
      written.castBar(headAt, SKILL_NAMES[skill], castProgress(w, alpha), THREAD[player.classId], preparing / 0.08);
      heroBox.head -= 44;
    }
    written.totals(totals.update(dt), placeTotal, heroBox, screen, w.king || w.puppet ? underTheBar(screen) : TOP_BARS);
    if (ceremony.celebrating()) {
      const age = ceremony.changeAge();
      const { classId } = player;
      written.className(classId, CLASS_NAMES[classId].toUpperCase(), headAt, age - NAME_AT, CLASS_CHANGE - age, screen);
    }
  }

  /**
   * Draws the match. alpha says how far this frame is between the last two
   * steps (0 to 1); dt is the time to advance the effects, 0 while paused.
   */
  function render(w: World, numbers: NumberItem[], alpha = 1, dt = STEP): void {
    clock += dt;
    for (const kind of KINDS) for (const batch of creatureArt[kind].loaded ?? []) batch.begin();
    heroNow.x = lerp(heroBefore.x, w.player.pos.x, alpha);
    heroNow.z = lerp(heroBefore.z, w.player.pos.z, alpha);
    drawHero(w, dt);
    for (const e of w.enemies) drawCreature(e, alpha, dt);
    for (const d of w.drops) drawDrop(d, alpha);
    magnetFx.draw(heroNow, dt, !options.shake);
    heroMoved.x = (w.player.pos.x - heroBefore.x) / STEP;
    heroMoved.z = (w.player.pos.z - heroBefore.z) / STEP;
    fx.draw(w, heroNow, heroMoved, alpha, dt, w.status === 'playing' ? dt : 0);
    castFx.draw(w, heroNow, alpha, dt);
    itemFx.draw(w, heroNow, dt);
    ceremony.draw(heroNow, dt);
    kingFx.draw(w, alpha, dt, flashLimit());
    puppetFx.draw(w, alpha, dt, flashLimit(), !options.shake);
    tornFx.draw(w, alpha, dt);
    echoes.draw(w, alpha, dt, flashLimit(), !options.shake);
    puffSteam(w, dt);
    drawEffects(dt);
    for (const kind of KINDS) {
      creatures[kind].flush();
      for (const batch of creatureArt[kind].loaded ?? []) batch.end();
    }
    for (const kind of DROP_KINDS) drops[kind].flush();
    cards.flush(dt);
    for (const batch of [shadows, marks, danger, behind, over, ribbons, particles]) batch.flush();
    placeCamera(dt);
    daylight.copy(WHITE).lerp(DUSK, Math.max(kingFx.dusk(), puppetFx.dusk()));
    fog.color.set(HAZE).multiply(daylight);
    field.update(dt, heroNow, daylight);
    keepPace('vale');
    renderer.render(scene, camera);
    write(w, numbers, alpha, dt);
  }

  /** Told of each frame before it is drawn, wherever it is: a slow device gets fewer points. */
  function keepPace(place: 'vale' | 'vila'): void {
    if (pace.frame(performance.now(), place)) resize();
  }

  function resize(): void {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    screen.width = width;
    screen.height = height;
    const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
    // Only the world loses points on a slow device: numbers and texts stay sharp.
    renderer.setPixelRatio((isPhone ? Math.min(MAX_WORLD_RATIO_PHONE, ratio) : ratio) * pace.sharpness);
    renderer.setSize(width, height, false);
    overlay.width = Math.round(width * ratio);
    overlay.height = Math.round(height * ratio);
    overlayCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    camera.aspect = width / height;
    // Far enough to see the reach of the attack on narrow screens too.
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    cameraDistance = Math.max(8.2 / spread, 6.2 / (spread * camera.aspect));
    fog.near = cameraDistance + 9;
    fog.far = cameraDistance + 48;
    camera.updateProjectionMatrix();
  }

  /** Forgets the previous match, keeping every shape and material. */
  function reset(): void {
    enemyViews = new WeakMap();
    dropBirths = new WeakMap();
    for (const pool of [particlePool, boltPool, ringPool, popPool, ghostPool]) pool.clear();
    heroBefore.x = heroBefore.z = 0;
    heroYaw = heroFlash = walk = trauma = nearness = preparing = 0;
    wearing = 'aprendiz';
    cameraFollows = false;
    heroArt.loaded?.reset();
    held.reset();
    for (const part of [fx, castFx, ceremony, kingFx, puppetFx, kingSigns, totals, cards, itemFx, parcelSigns, tornFx, magnetFx, echoes]) part.clear();
  }

  resize();
  return {
    /** The village draws with it too: a page has one graphics context, and one sharpness. */
    renderer,
    keepPace,
    render,
    resize,
    beforeStep,
    afterStep,
    reset,
    /** Art that can be switched off, to compare it with the shapes. */
    sprites: { heroi: heroArt, ...creatureArt },
    setOptions: (next: SceneOptions) => void Object.assign(options, next),
    /** The scene of the class change is on: the match waits for it. It runs with the dt of render. */
    celebrating: ceremony.celebrating,
    /** Ends it at once. */
    skipCelebration: ceremony.skip,
    /** How many marks of danger of the bosses the last frame drew, for the tests. */
    dangers: () => kingFx.dangers() + puppetFx.dangers(),
  };
}
