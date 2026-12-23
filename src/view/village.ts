import * as THREE from 'three';
import { STEP } from '../clock';
import type { Vec } from '../sim/types';
import { type PlaceId, PLACES } from '../village/map';
import type { Village } from '../village/village';
import { addLight } from './light';
import { ANVIL, createResidents } from './residents';
import { HeroSprite, SpriteSource, TILT } from './sprites';
import { createVillageFx } from './villagefx';
import { buildPlace } from './villageplace';
import { EVENING, HOUR } from './villageshaders';
import { createSigns } from './villagesigns';
import type { VillageState } from './villagestate';
import { clothesOf } from './wardrobe';
import { HeldWeapon } from './weapons';

// Vila Retalho on the screen: its own scene and camera, drawn with the renderer of the match. It is
// built when the hero comes in, behind the curtain, and nothing of it stays when he leaves.

type Options = { shake: boolean; glow: boolean };

/** Half of the width that is seen at the hero, in units, and half of the height across the view. */
const SIGHT = { wide: 7.4, tall: 8.7 };
/** Everything to find is to the north: the hero walks below the middle of the screen, more so on a tall one. */
const AHEAD = { wide: 3, tall: 5 };
/** Pixels around a resident where a finger still counts. */
const TOUCH = 30;
/** A finger on a house is for who works there: the middle of each one, and how far around. */
const HOUSES: { id: PlaceId; x: number; y: number; z: number; reach: number }[] = [
  { id: 'dedal', x: -10.6, y: 2, z: -4.6, reach: 2.3 },
  { id: 'dedal', x: -7.3, y: 2, z: -5.6, reach: 2.3 },
  { id: 'alfinete', x: -1.75, y: 2.2, z: -9.8, reach: 2.7 },
  { id: 'retros', x: 11, y: 2, z: -4.8, reach: 2.7 },
  { id: 'mural', x: 2.4, y: 1.6, z: -8.8, reach: 1.5 },
  { id: 'portao', x: 5.9, y: 2.4, z: -10, reach: 2.5 },
];
/** Milliseconds that the curtain waits for the pictures of the residents and of the hero. */
const PATIENCE = 3000;
/**
 * While somebody is talked to, the camera frames them in what the windows leave free: where they
 * go, from -1 to 1 on the screen, and how close the camera comes. The windows are on the right of
 * a wide screen, on the lower part of a tall one, and take half of a phone that lies.
 */
const TALKING = { wide: { x: -0.3, y: 0.16, close: 0.74 }, tall: { x: 0, y: 0.5, close: 0.78 }, low: { x: 0, y: 0.5, close: 0.66 } };
const FORGING = { wide: { x: 0, y: 0.2, close: 0.56 }, tall: { x: 0, y: 0.36, close: 0.6 }, low: { x: 0, y: 0.44, close: 0.56 } };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** keepPace is told of each frame before it is drawn, like in the match. */
export function createVillageView(renderer: THREE.WebGLRenderer, isPhone: boolean, keepPace: () => void = () => {}) {
  const canvas = renderer.domElement;
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  const options: Options = { shake: true, glow: true };
  const before: Vec = { x: 0, z: 0 };
  const now: Vec = { x: 0, z: 0 };
  const focus = new THREE.Vector3();
  const seen = new THREE.Vector3();
  let distance = 23;
  let ahead = AHEAD.wide;
  /** What is left of the distance while the camera is close to somebody. */
  let closer = 1;
  let yaw = 0;
  let clock = 0;
  /** Changes each time the hero comes in or leaves: what was still on its way belongs to another visit. */
  let visit = 0;
  let built: Awaited<ReturnType<typeof build>> | undefined;

  async function build() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(EVENING);
    const fog = new THREE.Fog(EVENING, 30, 80);
    scene.fog = fog;
    addLight(scene); // for the shapes of who has no picture yet, and the weapons
    const place = await buildPlace(scene, renderer, isPhone, () => wait(0));
    const residents = createResidents(scene, renderer);
    residents.tint(HOUR.sun);
    // Houses are solid here: nothing has to forget their depth for the hero.
    const free = { clearDepth() {}, initTexture: (texture: THREE.Texture) => renderer.initTexture(texture) };
    const hero = new SpriteSource(async () => new HeroSprite(scene, await clothesOf('aprendiz'), free, clothesOf));
    hero.enabled = true;
    const held = new HeldWeapon(scene, () => {});
    const signs = createSigns(scene);
    const fx = createVillageFx(scene);
    return {
      scene, fog, place, residents, hero, held, signs, fx,
      dispose() {
        for (const part of [place, residents, hero.loaded, held, signs, fx]) part?.dispose();
      },
    };
  }

  /** shake is how much a blow moves the camera, from 0 to 1. */
  function placeCamera(dt: number, state: VillageState | null, shake: number): void {
    const someone = state?.forge ? ANVIL : PLACES.find(({ id }) => id === state?.talking)?.pos;
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    let [x, z, near] = [now.x, now.z - ahead, 1];
    if (someone) {
      const frame = (state!.forge ? FORGING : TALKING)[camera.aspect <= 1.1 ? 'tall' : box.height < 500 ? 'low' : 'wide'];
      // For who asked for a calm screen it only looks at them.
      near = options.shake ? frame.close : 1;
      x = someone.x - frame.x * spread * camera.aspect * distance * near;
      z = someone.z - 0.8 + (frame.y * spread * distance * near) / Math.sin(TILT);
    }
    // Quick behind the hero, slow from one framing to the other.
    const eased = 1 - Math.exp(-(someone || Math.abs(closer - near) > 0.02 ? 5 : 14) * dt);
    closer = lerp(closer, near, eased);
    focus.x = lerp(focus.x, x, eased);
    focus.z = lerp(focus.z, z, eased);
    const far = distance * closer;
    const [sx, sy] = [Math.sin(clock * 71) * shake * 0.16, Math.cos(clock * 83) * shake * 0.2];
    camera.position.set(focus.x + sx, 0.6 + Math.sin(TILT) * far + sy, focus.z + Math.cos(TILT) * far);
    camera.rotation.set(-TILT, 0, 0);
    camera.updateMatrixWorld();
  }

  function resize(): void {
    camera.aspect = (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight);
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    distance = Math.max(SIGHT.tall / spread, SIGHT.wide / (spread * camera.aspect));
    ahead = camera.aspect > 1.1 ? AHEAD.wide : AHEAD.tall;
    camera.updateProjectionMatrix();
    const style = getComputedStyle(document.documentElement);
    const inset = (side: string) => parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
    safe = { left: inset('left'), right: inset('right'), top: inset('top'), bottom: inset('bottom') };
    if (built) Object.assign(built.fog, { near: distance + 10, far: distance + 62 });
  }

  /** The canvas on the page, in CSS pixels, measured once in each picture, and what a notch takes from it. */
  let box = { left: 0, top: 0, width: 1, height: 1 };
  let safe = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Where a point of the village is on the canvas. */
  function toCanvas(x: number, y: number, z: number): { x: number; y: number } {
    seen.set(x, y, z).project(camera);
    return { x: ((seen.x + 1) / 2) * box.width, y: ((1 - seen.y) / 2) * box.height };
  }

  return {
    /** Builds the village. The first frame after it is drawn without a stall. */
    async enter({ pos }: Village): Promise<void> {
      const mine = ++visit;
      const made = built ?? (await build());
      if (mine !== visit) {
        if (made !== built) made.dispose();
        return;
      }
      built = made;
      Object.assign(before, pos);
      Object.assign(now, pos);
      yaw = 0;
      closer = 1;
      resize();
      focus.set(pos.x, 0, pos.z - ahead);
      placeCamera(1, null, 0);
      await Promise.race([Promise.all([made.residents.ready, clothesOf('aprendiz')]).catch(() => {}), wait(PATIENCE)]);
      if (mine !== visit) return;
      // Where the browser can tell when the shaders are ready, the page does not stop for them.
      if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(made.scene, camera);
      else renderer.compile(made.scene, camera);
    },
    /** Gives back what it had in the graphics card. */
    leave(): void {
      visit++;
      built?.dispose();
      built = undefined;
    },
    /** Remembers where the hero was, so that a frame can fall between two steps. */
    beforeStep({ pos }: Village): void {
      Object.assign(before, pos);
    },
    render({ pos, near }: Village, state: VillageState, dt: number, alpha = 1): void {
      if (!built) return;
      clock += dt;
      const { scene, hero, held, residents, place, signs, fx } = built;
      now.x = lerp(before.x, pos.x, alpha);
      now.z = lerp(before.z, pos.z, alpha);
      const moved = Math.hypot(pos.x - before.x, pos.z - before.z);
      const speed = dt > 0 && moved > 0.005 ? moved / STEP : 0;
      if (speed) {
        const turn = Math.atan2(pos.x - before.x, pos.z - before.z) - yaw;
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
      }
      place.shared.glow.value = options.glow ? 1 : 0.35;
      place.shared.wind.value = options.shake ? 1 : 0.4;
      place.update(dt, now);
      const { classId } = state;
      const sprite = hero.current;
      if (sprite) {
        place.lightAt(now.x, now.z, sprite.light);
        sprite.draw(dt, { pos: now, yaw, speed, flash: 0, classId, fallen: false });
        held.hand.copy(sprite.hand);
        held.draw(dt, { classId, yaw: sprite.yaw, moving: speed > 0, nextAttack: 0, level: state.weaponLevel, dim: !options.glow });
      }
      residents.draw(state, dt, now);
      const spot = near && !state.talking && !state.forge ? PLACES.find(({ id }) => id === near)!.pos : null;
      const { shake, fire } = fx.draw(dt, now, place.darkAt(now.x, now.z), spot, state.forge, options);
      place.shared.forge.value = fire;
      placeCamera(dt, state, shake);
      box = canvas.getBoundingClientRect();
      signs.draw(dt, residents.top, toCanvas, { width: box.width, height: box.height, safe }, near, !!state.talking || !!state.forge, !options.shake);
      keepPace();
      renderer.render(scene, camera);
    },
    /** Who is under a point of the page, or whose badge or house, if anyone. */
    at(clientX: number, clientY: number): PlaceId | null {
      const [x, y] = [clientX - box.left, clientY - box.top];
      let found: PlaceId | null = built?.signs.at(x, y) ?? null;
      let best = found ? 0 : Infinity;
      for (const { id, pos } of PLACES) {
        const [foot, head] = [toCanvas(pos.x, 0, pos.z), toCanvas(pos.x, 2.2, pos.z)];
        const away = Math.hypot(x - foot.x, y - Math.min(Math.max(y, head.y), foot.y));
        if (away <= TOUCH && away < best) [found, best] = [id, away];
      }
      if (found) return found;
      for (const { id, reach, ...middle } of HOUSES) {
        const [at, side] = [toCanvas(middle.x, middle.y, middle.z), toCanvas(middle.x + reach, middle.y, middle.z)];
        const away = Math.hypot(x - at.x, y - at.y) / (side.x - at.x);
        if (away <= 1 && away < best) [found, best] = [id, away];
      }
      return found;
    },
    resize,
    setOptions: (next: Options) => void Object.assign(options, next),
  };
}
