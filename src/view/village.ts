import * as THREE from 'three';
import { STEP } from '../clock';
import type { Vec } from '../sim/types';
import { type PlaceId, PLACES } from '../village/map';
import type { Village } from '../village/village';
import { addLight } from './light';
import { createResidents } from './residents';
import { HeroSprite, SpriteSource, TILT } from './sprites';
import { buildPlace } from './villageplace';
import { EVENING, HOUR } from './villageshaders';
import type { VillageState } from './villagestate';
import { clothesOf } from './wardrobe';
import { HeldWeapon } from './weapons';

// Vila Retalho on the screen: its own scene and camera, drawn with the renderer of the match. It is
// built when the hero comes in, behind the curtain, and nothing of it stays when he leaves.

type Options = { shake: boolean; glow: boolean };

/** Half of the width that is seen at the hero, in units, and half of the height across the view. */
const SIGHT = { wide: 7.4, tall: 8.2 };
/** Everything to find is to the north: the hero walks a little below the middle of the screen. */
const AHEAD = 2.3;
/** Pixels around a resident where a finger still counts. */
const TOUCH = 30;
/** Milliseconds that the curtain waits for the pictures of the residents and of the hero. */
const PATIENCE = 3000;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function createVillageView(renderer: THREE.WebGLRenderer, isPhone: boolean) {
  const canvas = renderer.domElement;
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  const options: Options = { shake: true, glow: true };
  const before: Vec = { x: 0, z: 0 };
  const now: Vec = { x: 0, z: 0 };
  const focus = new THREE.Vector3();
  const seen = new THREE.Vector3();
  let distance = 23;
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
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffc93a }));
    scene.add(marker);
    return {
      scene, fog, place, residents, hero, held, marker,
      dispose() {
        place.dispose();
        residents.dispose();
        hero.loaded?.dispose();
        held.dispose();
        marker.geometry.dispose();
        marker.material.dispose();
      },
    };
  }

  function placeCamera(dt: number): void {
    const follow = 1 - Math.exp(-14 * dt);
    focus.x = lerp(focus.x, now.x, follow);
    focus.z = lerp(focus.z, now.z - AHEAD, follow);
    camera.position.set(focus.x, 0.6 + Math.sin(TILT) * distance, focus.z + Math.cos(TILT) * distance);
    camera.rotation.set(-TILT, 0, 0);
    camera.updateMatrixWorld();
  }

  function resize(): void {
    camera.aspect = (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight);
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    distance = Math.max(SIGHT.tall / spread, SIGHT.wide / (spread * camera.aspect));
    camera.updateProjectionMatrix();
    if (built) Object.assign(built.fog, { near: distance + 10, far: distance + 62 });
  }

  /** Where a point of the village is on the page, in CSS pixels. */
  function toPage(x: number, y: number, z: number): { x: number; y: number } {
    seen.set(x, y, z).project(camera);
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((seen.x + 1) / 2) * box.width, y: box.top + ((1 - seen.y) / 2) * box.height };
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
      focus.set(pos.x, 0, pos.z - AHEAD);
      yaw = 0;
      resize();
      placeCamera(1);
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
      const { scene, marker, hero, held, residents, place } = built;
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
      const someone = PLACES.find(({ id }) => id === near);
      marker.visible = !!someone && !state.talking;
      if (someone) marker.position.set(someone.pos.x, (residents.top[someone.id] || 3) + 0.5 + Math.sin(clock * 4) * 0.12, someone.pos.z);
      placeCamera(dt);
      renderer.render(scene, camera);
    },
    /** Who is drawn under a point of the page, if anyone. */
    at(clientX: number, clientY: number): PlaceId | null {
      let found: PlaceId | null = null;
      let best = Infinity;
      for (const { id, pos } of PLACES) {
        const [foot, head] = [toPage(pos.x, 0, pos.z), toPage(pos.x, 2.2, pos.z)];
        const y = Math.min(Math.max(clientY, head.y), foot.y);
        const away = Math.hypot(clientX - foot.x, clientY - y);
        if (away <= TOUCH && away < best) [found, best] = [id, away];
      }
      return found;
    },
    resize,
    setOptions: (next: Options) => void Object.assign(options, next),
  };
}
