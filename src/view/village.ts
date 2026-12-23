import * as THREE from 'three';
import { STEP } from '../clock';
import type { Vec } from '../sim/types';
import { OBSTACLES, type PlaceId, PLACES, VILLAGE } from '../village/map';
import type { Village } from '../village/village';
import { addLight } from './light';
import { createResidents } from './residents';
import { HeroSprite, SpriteSource, TILT } from './sprites';
import type { VillageState } from './villagestate';
import { clothesOf } from './wardrobe';
import { HeldWeapon } from './weapons';

// Vila Retalho on the screen: its own scene and camera, drawn with the renderer of the match.

type Options = { shake: boolean; glow: boolean };

/** Half of the width that is seen at the hero, in units, and half of the height across the view. */
const SIGHT = { wide: 7.4, tall: 8.2 };
/** Pixels around a resident where a finger still counts. */
const TOUCH = 30;
/** Milliseconds that the curtain waits for the pictures of the residents. */
const PATIENCE = 3000;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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
  let built: ReturnType<typeof build> | undefined;
  void isPhone;

  function build() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd9cfa6);
    addLight(scene);
    const made: { dispose(): void }[] = [];
    const add = (shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      const paint = new THREE.MeshLambertMaterial({ color });
      const mesh = new THREE.Mesh(shape, paint);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      made.push(shape, paint);
      return mesh;
    };
    add(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), 0x9fb45a, 0, -0.02, 0);
    add(new THREE.PlaneGeometry(VILLAGE.half.x * 2, VILLAGE.half.z * 2).rotateX(-Math.PI / 2), 0xd8b98a, 0, 0, 0);
    for (const { pos, radius, id } of OBSTACLES) {
      if (id === 'bigorna') continue; // it comes with its smith
      const tall = id === 'poco' ? 1 : 2.6;
      add(new THREE.CylinderGeometry(radius * 0.9, radius, tall, 12), 0xb06a4a, pos.x, tall / 2, pos.z);
    }
    const residents = createResidents(scene, renderer);
    const marker = add(new THREE.ConeGeometry(0.35, 0.6, 4).rotateX(Math.PI), 0xffd24a, 0, 3, 0);
    // Houses are solid here: nothing has to forget their depth for the hero.
    const free = { clearDepth() {}, initTexture: (texture: THREE.Texture) => renderer.initTexture(texture) };
    const hero = new SpriteSource(async () => new HeroSprite(scene, await clothesOf('aprendiz'), free, clothesOf));
    hero.enabled = true;
    const held = new HeldWeapon(scene, () => {});
    return {
      scene, marker, hero, held, residents,
      dispose() {
        made.forEach((it) => it.dispose());
        hero.current?.dispose();
        held.dispose();
        residents.dispose();
      },
    };
  }

  function placeCamera(dt: number): void {
    const follow = 1 - Math.exp(-14 * dt);
    focus.x = lerp(focus.x, now.x, follow);
    focus.z = lerp(focus.z, now.z, follow);
    camera.position.set(focus.x, 0.6 + Math.sin(TILT) * distance, focus.z + Math.cos(TILT) * distance);
    camera.rotation.set(-TILT, 0, 0);
    camera.updateMatrixWorld();
  }

  function resize(): void {
    camera.aspect = (canvas.clientWidth || window.innerWidth) / (canvas.clientHeight || window.innerHeight);
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    distance = Math.max(SIGHT.tall / spread, SIGHT.wide / (spread * camera.aspect));
    camera.updateProjectionMatrix();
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
      built ??= build();
      Object.assign(before, pos);
      Object.assign(now, pos);
      focus.set(pos.x, 0, pos.z);
      yaw = 0;
      resize();
      placeCamera(1);
      await Promise.race([built.residents.ready, new Promise((done) => setTimeout(done, PATIENCE))]);
      if (built) renderer.compile(built.scene, camera);
    },
    /** Gives back what it had in the graphics card. */
    leave(): void {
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
      const { scene, marker, hero, held, residents } = built;
      now.x = lerp(before.x, pos.x, alpha);
      now.z = lerp(before.z, pos.z, alpha);
      const moved = Math.hypot(pos.x - before.x, pos.z - before.z);
      const speed = dt > 0 && moved > 0.005 ? moved / STEP : 0;
      if (speed) {
        const turn = Math.atan2(pos.x - before.x, pos.z - before.z) - yaw;
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
      }
      const { classId } = state;
      const sprite = hero.current;
      if (sprite) {
        sprite.draw(dt, { pos: now, yaw, speed, flash: 0, classId, fallen: false });
        held.hand.copy(sprite.hand);
        held.draw(dt, { classId, yaw: sprite.yaw, moving: speed > 0, nextAttack: 0, level: state.weaponLevel, dim: !options.glow });
      }
      residents.draw(state, dt, now);
      const place = PLACES.find(({ id }) => id === near);
      marker.visible = !!place && !state.talking;
      if (place) marker.position.set(place.pos.x, (residents.top[place.id] || 3) + 0.5 + Math.sin(clock * 4) * 0.12, place.pos.z);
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
