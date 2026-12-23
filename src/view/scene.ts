import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STEP } from '../clock';
import { DROPS, ENEMIES, SKILLS, SPAWN } from '../sim/data';
import { vagalumePositions } from '../sim/skills';
import type { Drop, Enemy, EnemyKind, Player, Vec, World } from '../sim/types';
import { Batch, FlashBatch, flashMaterial, newBolt, newGhost, newParticle, newRing, Pool } from './batches';
import { addScenery } from './ground';
import { createNumberPainter, type NumberItem } from './numbers';
import {
  box,
  COLORS,
  CREAM,
  CREATURE_SHAPES,
  DEBRIS,
  DROP_COLOR,
  DROP_SHAPES,
  EMBER,
  FLAME,
  glowDisc,
  heroParts,
  KINDS,
  LANTERN,
  part,
  ROSE,
  STEAM,
  TAU,
  tube,
  TURQUOISE,
  WHITE,
} from './shapes';
import {
  creatureMaterial, directionIndex, frameIndex, HERO_ORDER, HeroSprite, loadBulim, loadHero, SpriteBatch, SpriteSource,
  TILT,
} from './sprites';

/** What the view remembers about a creature between frames. direction is the row of its sprite. */
type EnemyView = { x: number; z: number; hp: number; flash: number; age: number; direction: number };

export type SceneOptions = { shake: boolean; glow: boolean };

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
/** Middle of the hero's body, above the ground. */
const HERO_MIDDLE = 0.9;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();

/** Overshoots a little before settling at 1. */
const popIn = (t: number) => (t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

export function createScene(canvas: HTMLCanvasElement, isPhone: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.dusk);
  const fog = new THREE.Fog(COLORS.dusk, 30, 60);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  scene.add(new THREE.HemisphereLight(0xdfe0dc, 0x2a5a68, 2));
  const sunset = new THREE.DirectionalLight(0xffb878, 2.1);
  sunset.position.set(-7, 9, 5);
  scene.add(sunset);

  const overlay = document.createElement('canvas');
  overlay.className = 'numbers';
  canvas.after(overlay);
  const overlayCtx = overlay.getContext('2d')!;
  const paintNumbers = createNumberPainter(overlayCtx);

  // Materials and shapes live as long as the page: a new match reuses them all.
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
  const plain = new THREE.MeshBasicMaterial();
  const light = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false };
  const softLight = new THREE.MeshBasicMaterial({ ...light, vertexColors: true });
  const hardLight = new THREE.MeshBasicMaterial(light);
  const shade = new THREE.MeshBasicMaterial({
    color: 0x1a0f14, transparent: true, opacity: 0.34, depthWrite: false,
  });
  addScenery(scene, solid);

  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const flashing = flashMaterial();
  const creatures = Object.fromEntries(
    KINDS.map((kind) => [
      kind,
      new FlashBatch(scene, mergeGeometries(CREATURE_SHAPES[kind]()), flashing, SPAWN.maxAlive + GHOSTS),
    ]),
  ) as Record<EnemyKind, FlashBatch>;
  const drops = Object.fromEntries(
    (Object.keys(DROP_SHAPES) as Drop['kind'][]).map((kind) => [
      kind,
      new Batch(scene, mergeGeometries(DROP_SHAPES[kind]()), kind === 'xp' ? bright : solid, DROPS.maxOnGround),
    ]),
  ) as Record<Drop['kind'], Batch>;
  const shadows = new Batch(scene, flat(new THREE.CircleGeometry(1, 16)), shade, SPAWN.maxAlive + 1, 1);
  const glows = new Batch(scene, glowDisc(), softLight, 64, 2);
  const rings = new Batch(scene, flat(new THREE.RingGeometry(0.94, 1, 48)), hardLight, 40, 3);
  const bolts = new Batch(scene, box().translate(0, 0, 0.5), hardLight, 40, 4);
  const particles = new Batch(scene, box(), plain, 700);
  const sparks = new Batch(scene, new THREE.OctahedronGeometry(1), plain, 24);
  const candles = new Batch(scene, mergeGeometries([part(tube(0.13, 0.17, 0.6, 8), COLORS.cream, [0, 0.3, 0])]), solid, 24);

  const particlePool = new Pool(700, newParticle);
  const boltPool = new Pool(32, newBolt);
  const ringPool = new Pool(24, newRing);
  const ghostPool = new Pool(GHOSTS, newGhost);

  // Sprites arrive while the match runs. Until then, or switched off, the shapes stay.
  const upload = (texture: THREE.Texture) => renderer.initTexture(texture);
  const heroArt = new SpriteSource(async () => new HeroSprite(scene, await loadHero(upload), renderer));
  // Asked is not given: the browser has the last word on antialiasing.
  const antialiased = renderer.getContext().getContextAttributes()?.antialias ?? false;
  const creatureArt: Partial<Record<EnemyKind, SpriteSource<SpriteBatch>>> = {
    bulim: new SpriteSource(async () => {
      const { sheet, texture } = await loadBulim(upload);
      return new SpriteBatch(scene, sheet, SPAWN.maxAlive + GHOSTS, creatureMaterial(texture, antialiased));
    }),
  };
  heroArt.enabled = true;
  creatureArt.bulim!.enabled = true;

  const heroShapes: Record<Player['classId'], THREE.BufferGeometry> = {
    aprendiz: mergeGeometries(heroParts(COLORS.cream, COLORS.petrol, COLORS.brass)),
    espadachim: mergeGeometries(heroParts(COLORS.cream, COLORS.wine, COLORS.brass)),
    mago: mergeGeometries(heroParts(COLORS.ember, COLORS.wine, COLORS.cream)),
    arqueiro: mergeGeometries(heroParts(COLORS.cream, COLORS.moss, COLORS.brass)),
  };
  // Drawn after everything else over a clean depth buffer: a crowd never hides the hero.
  const heroMaterial = solid.clone();
  heroMaterial.transparent = true;
  const heroBody = new THREE.Mesh(heroShapes.aprendiz, heroMaterial);
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.28, 6).translate(...LANTERN),
    new THREE.MeshBasicMaterial({ color: COLORS.flame, transparent: true }),
  );
  heroBody.renderOrder = HERO_ORDER;
  heroBody.onBeforeRender = () => renderer.clearDepth();
  lantern.renderOrder = HERO_ORDER + 1;
  const hero = new THREE.Group();
  hero.add(heroBody, lantern);
  scene.add(hero);

  // View state of the match. Keyed by the simulation's own objects, so it goes away with them.
  let enemyViews = new WeakMap<Enemy, EnemyView>();
  let dropBirths = new WeakMap<Drop, number>();
  const heroBefore: Vec = { x: 0, z: 0 };
  const heroNow: Vec = { x: 0, z: 0 };
  let attackTimerBefore = 0;
  let heroYaw = 0;
  let heroFlash = 0;
  let walk = 0;
  let clock = 0;
  let emberDebt = 0;
  let steamTimer = 0;
  let trauma = 0;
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
  const lanternAt = new THREE.Vector3();
  const numberAt = { x: 0, y: 0 };
  const heroAt = { x: 0, y: 0 };
  const spot: Vec = { x: 0, z: 0 };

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
  const flashLimit = () => (!options.glow ? SOFT_FLASH : isPhone ? PHONE_FLASH : 1);

  const viewOf = (e: Enemy): EnemyView => {
    let view = enemyViews.get(e);
    if (!view) {
      view = { x: e.pos.x, z: e.pos.z, hp: e.hp, flash: 0, age: 0, direction: -1 };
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

  /** A quick streak of light from the lantern to where the hit landed. */
  function bolt(to: Vec, color: THREE.Color, thickness: number): void {
    const b = boltPool.take();
    b.life = 0.14;
    b.width = thickness;
    b.color = color;
    b.from.copy(lanternAt);
    b.to.set(to.x, 0.6, to.z);
    ring(to, 0.2, 0.9, 0.16, color);
  }

  /** Remembers where everything was, so that a frame can fall between two steps. */
  function beforeStep(w: World): void {
    heroBefore.x = w.player.pos.x;
    heroBefore.z = w.player.pos.z;
    attackTimerBefore = w.player.attackTimer;
    for (const e of w.enemies) {
      const view = viewOf(e);
      view.x = e.pos.x;
      view.z = e.pos.z;
    }
  }

  /** Turns the events of the latest step into effects. */
  function afterStep(w: World): void {
    // The basic attack restarts its timer, and its hit is the first one of the step.
    let basicAttack = w.player.attackTimer > attackTimerBefore;
    const isMage = w.player.classId === 'mago';
    for (const e of w.events) {
      switch (e.type) {
        case 'damage':
          if (basicAttack) {
            bolt(e.pos, isMage ? EMBER : CREAM, isMage ? 0.2 : 0.13);
            if (heroArt.current?.attack(heroSpeed(w))) {
              heroYaw = Math.atan2(e.pos.x - w.player.pos.x, e.pos.z - w.player.pos.z);
            }
          } else if (e.total !== undefined) bolt(e.pos, TURQUOISE, 0.14);
          basicAttack = false;
          if (e.crit) burst(e.pos, 0.8, 4, [FLAME], 6, 0.13);
          break;
        case 'kill': {
          burst(e.pos, 0.6, 9, DEBRIS[e.kind], 5.5, 0.2);
          const ghost = ghostPool.take();
          ghost.life = 0.17;
          ghost.kind = e.kind;
          ghost.x = e.pos.x;
          ghost.z = e.pos.z;
          ghost.yaw = Math.atan2(w.player.pos.x - e.pos.x, w.player.pos.z - e.pos.z);
          break;
        }
        case 'levelUp': {
          const color = e.track === 'base' ? FLAME : TURQUOISE;
          ring(w.player.pos, 0.4, 5, 0.7, color);
          ring(w.player.pos, 0.2, 2.6, 0.55, color);
          burst(w.player.pos, 0.4, 22, [color, CREAM], 8, 0.16);
          break;
        }
        case 'pickup':
          if (e.kind === 'xp') break; // hundreds of these: the bar tells the story
          burst(w.player.pos, 1.1, e.kind === 'pocao' ? 14 : 3, [DROP_COLOR[e.kind]], 4, 0.12);
          if (e.kind === 'pocao') ring(w.player.pos, 0.3, 2.2, 0.5, ROSE);
          break;
        case 'playerHit':
          heroFlash = 1;
          trauma = Math.min(1, trauma + 0.3);
          break;
        case 'cast': {
          const { radius } = SKILLS[e.skill as keyof typeof SKILLS] as { radius?: number };
          const reach = radius ?? 3;
          ring(e.pos, reach * 0.3, reach * 1.5, 0.45, FLAME);
          ring(e.pos, 0.1, reach, 0.3, CREAM);
          burst(e.pos, 0.3, 26, [EMBER, FLAME, CREAM], 9, 0.18);
          trauma = Math.min(1, trauma + 0.55);
          break;
        }
      }
    }
    // Lost HP makes the creature flash, whatever hurt it.
    for (const e of w.enemies) {
      const view = viewOf(e);
      if (e.hp < view.hp) view.flash = 1;
      view.hp = e.hp;
    }
  }

  // -------------------------------------------------------------- drawing

  function drawCreature(e: Enemy, alpha: number, dt: number): void {
    const view = viewOf(e);
    view.age += dt;
    view.flash = Math.max(0, view.flash - dt / FLASH_TIME);
    const { rest, dash, speed, radius } = ENEMIES[e.kind];
    const awayX = view.x - heroNow.x;
    const awayZ = view.z - heroNow.z;
    const away = Math.hypot(awayX, awayZ) || 1;
    const yaw = Math.atan2(-awayX, -awayZ);
    // A hit squashes the creature and throws it back for a moment (only on screen).
    const f = view.flash;
    const recoil = (0.22 * f) / away;
    const x = lerp(view.x, e.pos.x, alpha) + awayX * recoil;
    const z = lerp(view.z, e.pos.z, alpha) + awayZ * recoil;
    const grow = popIn(view.age / SPAWN_TIME);
    const t = e.timer - (1 - alpha) * STEP;
    let wide = grow * (1 + 0.3 * f);
    let tall = grow * (1 - 0.3 * f);
    const sprites = creatureArt[e.kind]?.current;
    if (sprites) {
      spot.x = x;
      spot.z = z;
      view.direction = directionIndex(yaw, view.direction);
      // The walk itself is in the pictures; each creature is at a moment of its own.
      sprites.add(spot, view.direction, frameIndex(t + e.id * 0.37, sprites.frames), f * flashLimit(), wide, tall);
      shadows.add(pose(x, 0.05, z, radius * 1.15 * grow), WHITE);
      return;
    }
    let long = wide;
    let y = 0;
    let pitch = 0;
    let roll = 0;
    if (e.kind === 'bulim') {
      const beat = t * 7 + e.id * 1.7;
      const hop = Math.abs(Math.sin(beat));
      y = hop * 0.16;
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
    creatures[e.kind].addFlashing(pose(x, y, z, wide, tall, long, pitch, yaw, roll), f * flashLimit());
    shadows.add(pose(x, 0.05, z, radius * 1.15 * grow * (1 - y * 0.25)), WHITE);
  }

  function drawDrop(d: Drop, alpha: number): void {
    let born = dropBirths.get(d);
    if (born === undefined) {
      born = clock;
      dropBirths.set(d, born);
    }
    const age = clock - born;
    const jump = Math.min(1, age / DROP_TIME);
    let { x, z } = d.pos;
    if (d.pulled) {
      // Caught items fly straight to the hero, so the frame in between is known.
      const dx = x - heroNow.x;
      const dz = z - heroNow.z;
      const back = ((1 - alpha) * DROPS.magnetSpeed * STEP) / (Math.hypot(dx, dz) || 1);
      x += dx * back;
      z += dz * back;
    }
    const bob = Math.sin(clock * 3.5 + d.id) * 0.06;
    const y = 0.32 + bob + Math.sin(jump * Math.PI) * 1.1;
    const size = popIn(jump) * (d.kind === 'pocao' ? 1.15 : 1);
    const tilt = d.kind === 'sucata' ? -0.5 : 0;
    const spin = d.kind === 'pocao' ? Math.sin(clock * 2) * 0.4 : clock * 2.2 + d.id;
    drops[d.kind].add(pose(x, y, z, size, size, size, tilt, spin), WHITE);
    if (d.kind === 'pocao') glows.add(pose(x, 0.07, z, 1), ROSE, 0.6 * shine());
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
    const sprite = heroArt.current;
    heroArt.loaded?.hide();
    hero.visible = !sprite;
    if (sprite) {
      sprite.draw(dt, { pos: heroNow, yaw: heroYaw, speed, flash: heroFlash, classId: player.classId, fallen });
      lanternAt.copy(sprite.lanternAt);
    } else {
      drawHeroShape(player.classId, moving, fallen);
    }

    shadows.add(pose(heroNow.x, 0.05, heroNow.z, 0.55), WHITE);
    if (!fallen) {
      const flicker = 1 + Math.sin(clock * 11) * 0.03 + Math.sin(clock * 17) * 0.02;
      glows.add(pose(heroNow.x, 0.06, heroNow.z, 6.5 * flicker), EMBER, 0.55 * shine());
      glows.add(pose(lanternAt.x, 0.08, lanternAt.z, 1.8 * flicker), FLAME, 0.45 * shine());
    }
  }

  function drawHeroShape(classId: Player['classId'], moving: boolean, fallen: boolean): void {
    const hop = moving ? Math.abs(Math.sin(walk)) : 0;
    const breath = moving ? 0 : Math.sin(clock * 3) * 0.02;
    hero.position.set(heroNow.x, hop * 0.14, heroNow.z);
    hero.rotation.set(fallen ? -1.35 : 0, heroYaw, moving ? Math.sin(walk) * 0.09 : 0, 'YXZ');
    hero.scale.set(1.12 - breath, 1.12 + breath + hop * 0.06, 1.12 - breath);
    heroBody.geometry = heroShapes[classId];
    heroMaterial.color.setRGB(1 + heroFlash * 3, 1 - heroFlash * 0.5, 1 - heroFlash * 0.5);
    lantern.visible = !fallen;
    hero.updateMatrixWorld();
    lanternAt.set(...LANTERN).applyMatrix4(hero.matrixWorld);
  }

  function drawFireflies(w: World, alpha: number): void {
    const late = -(1 - alpha) * SKILLS.vagalumes.turnSpeed * STEP;
    const cos = Math.cos(late);
    const sin = Math.sin(late);
    for (const at of vagalumePositions(w)) {
      const ox = at.x - w.player.pos.x;
      const oz = at.z - w.player.pos.z;
      const x = heroNow.x + ox * cos - oz * sin;
      const z = heroNow.z + ox * sin + oz * cos;
      const beat = 1 + Math.sin(clock * 14 + ox) * 0.15;
      sparks.add(pose(x, 0.85, z, 0.2 * beat, 0.26 * beat, 0.2 * beat, 0, clock * 5), FLAME, 1.6);
      glows.add(pose(x, 0.09, z, SKILLS.vagalumes.contactRadius * beat), FLAME, 0.5 * shine());
    }
  }

  function drawZones(w: World, dt: number): void {
    for (const zone of w.zones) {
      const { duration, interval } = SKILLS[zone.skill];
      const { x, z } = zone.pos;
      const presence = Math.min(1, (duration - zone.left) / 0.15, zone.left / 0.3);
      const pulse = Math.max(0, zone.tick / interval); // 1 right after it hurts
      glows.add(pose(x, 0.1, z, zone.radius * 1.5), EMBER, presence * (0.8 + 0.6 * pulse) * shine());
      rings.add(pose(x, 0.12, z, zone.radius), FLAME, presence * (0.35 + 0.5 * pulse) * shine());
      if (zone.skill === 'chuvaDeBrasas') {
        emberDebt += dt * 110;
        for (; emberDebt >= 1; emberDebt--) {
          const p = particlePool.take();
          const angle = Math.random() * TAU;
          const radius = zone.radius * Math.sqrt(Math.random());
          p.life = randomBetween(0.34, 0.42);
          p.x = x + Math.cos(angle) * radius + 1.2;
          p.y = 8;
          p.z = z + Math.sin(angle) * radius;
          p.vx = -3;
          p.vy = -20;
          p.vz = 0;
          p.size = randomBetween(0.06, 0.11);
          p.stretch = 9;
          p.gravity = 0;
          p.color = Math.random() < 0.5 ? EMBER : FLAME;
        }
        continue;
      }
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * TAU;
        const cx = x + Math.cos(angle) * zone.radius;
        const cz = z + Math.sin(angle) * zone.radius;
        const flicker = 1 + Math.sin(clock * 16 + i * 2.1) * 0.2 + pulse * 0.6;
        candles.add(pose(cx, 0, cz, 1.2 * presence, presence * (1 + (i % 3) * 0.25), 1.2 * presence), WHITE);
        const top = (0.6 * (1 + (i % 3) * 0.25) + 0.2) * presence;
        sparks.add(pose(cx, top, cz, 0.11 * presence, 0.24 * flicker * presence, 0.11 * presence), FLAME, 1.5);
      }
    }
  }

  /** Now and then a teapot lets off steam. */
  function puffSteam(w: World, dt: number): void {
    steamTimer -= dt;
    if (steamTimer > 0 || !w.enemies.length) return;
    steamTimer = 0.12;
    const e = w.enemies[Math.floor(Math.random() * w.enemies.length)];
    if (e.kind !== 'bulim') return;
    const p = particlePool.take();
    p.life = 0.7;
    p.x = e.pos.x;
    p.y = 1.2;
    p.z = e.pos.z;
    p.vx = randomBetween(-0.3, 0.3);
    p.vy = 1.5;
    p.vz = 0;
    p.size = 0.2;
    p.stretch = 1;
    p.gravity = 0;
    p.color = STEAM;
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
      rings.add(pose(r.x, 0.14, r.z, radius), r.color, (1 - t) * shine());
    });
    boltPool.each(dt, (b) => {
      const t = b.age / b.life;
      direction.subVectors(b.to, b.from);
      const length = direction.length() || 1;
      quaternion.setFromUnitVectors(forward, direction.divideScalar(length));
      // The tail runs after the head, so a still picture reads as something thrown.
      const tail = t * 0.75;
      position.copy(b.from).addScaledVector(direction, length * tail);
      const thickness = b.width * (1 - t * 0.6);
      matrix.compose(position, quaternion, scale.set(thickness, thickness, length * (1 - tail)));
      bolts.add(matrix, b.color, (1.5 - t) * shine());
    });
    ghostPool.each(dt, (g) => {
      const t = g.age / g.life;
      const wide = 1 + 0.6 * t;
      const sprites = creatureArt[g.kind]?.current;
      if (sprites) {
        sprites.add(g, directionIndex(g.yaw, -1), 0, flashLimit(), wide, 1 - 0.85 * t);
        return;
      }
      const y = g.kind === 'novelo' ? ENEMIES.novelo.radius * (1 - t) : 0;
      creatures[g.kind].addFlashing(pose(g.x, y, g.z, wide, 1 - 0.85 * t, wide, 0, g.yaw), flashLimit());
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
    camera.position.set(
      focus.x + randomBetween(-shake, shake),
      focus.y + Math.sin(TILT) * cameraDistance + randomBetween(-shake, shake),
      focus.z + Math.cos(TILT) * cameraDistance,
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

  /**
   * Draws the match. alpha says how far this frame is between the last two
   * steps (0 to 1); dt is the time to advance the effects, 0 while paused.
   */
  function render(w: World, numbers: NumberItem[], alpha = 1, dt = STEP): void {
    clock += dt;
    for (const kind of KINDS) creatureArt[kind]?.loaded?.begin();
    heroNow.x = lerp(heroBefore.x, w.player.pos.x, alpha);
    heroNow.z = lerp(heroBefore.z, w.player.pos.z, alpha);
    drawHero(w, dt);
    for (const e of w.enemies) drawCreature(e, alpha, dt);
    for (const d of w.drops) drawDrop(d, alpha);
    drawFireflies(w, alpha);
    drawZones(w, w.status === 'playing' ? dt : 0);
    puffSteam(w, dt);
    drawEffects(dt);
    for (const kind of KINDS) {
      creatures[kind].flush();
      creatureArt[kind]?.loaded?.end();
    }
    drops.xp.flush();
    drops.sucata.flush();
    drops.pocao.flush();
    for (const batch of [shadows, glows, rings, bolts, particles, sparks, candles]) batch.flush();
    placeCamera(dt);
    renderer.render(scene, camera);

    overlayCtx.clearRect(0, 0, width, height);
    paintNumbers(numbers, placeNumber, toScreen(heroNow.x, HERO_MIDDLE, heroNow.z, heroAt));
  }

  function resize(): void {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
    renderer.setPixelRatio(isPhone ? Math.min(MAX_WORLD_RATIO_PHONE, ratio) : ratio);
    renderer.setSize(width, height, false);
    overlay.width = Math.round(width * ratio);
    overlay.height = Math.round(height * ratio);
    overlayCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    camera.aspect = width / height;
    // Far enough to see the reach of the attack on narrow screens too.
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    cameraDistance = Math.max(8.2 / spread, 6.2 / (spread * camera.aspect));
    fog.near = cameraDistance + 7;
    fog.far = cameraDistance + 34;
    camera.updateProjectionMatrix();
  }

  /** Forgets the previous match, keeping every shape and material. */
  function reset(): void {
    enemyViews = new WeakMap();
    dropBirths = new WeakMap();
    for (const pool of [particlePool, boltPool, ringPool, ghostPool]) pool.clear();
    heroBefore.x = heroBefore.z = 0;
    attackTimerBefore = heroYaw = heroFlash = walk = emberDebt = trauma = 0;
    cameraFollows = false;
    heroArt.loaded?.reset();
  }

  resize();
  return {
    render,
    resize,
    beforeStep,
    afterStep,
    reset,
    /** Art that can be switched off, to compare it with the shapes. */
    sprites: { heroi: heroArt, bulim: creatureArt.bulim! },
    setOptions: (next: SceneOptions) => void Object.assign(options, next),
  };
}
