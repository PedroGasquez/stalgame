import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Vec } from '../sim/types';
import { type Card, CARDS } from './fieldcards';
import { drawWay, EDGE_REACH, inside, LAND_SIZE, LAND_TEXELS, way } from './fieldmap';
import type { Plant } from './fieldplants';
import { cardMaterial, groundMaterial } from './fieldshaders';
import { growCarpet, heightOf, landPaints, landTexels, landTexture, landUniforms, plantShape } from './ground';
import type { Shade } from './shade';
import { TILT } from './sprites';
import { LOW_SUN } from './villageshaders';
import { insideBlanket } from './villageground';

// The grass where the blanket of Vila Retalho lies: the same of the field, later in the day. Trees
// close it in, and open behind the gate, where the road goes down to the valley.

/** From the gate to the valley, and on. */
export const ROAD = way([[5.9, -9, 1], [5.9, -12.6, 1.05], [4.7, -16.5, 1.15], [6.4, -21.5, 1.2], [11, -27, 1.3], [11.5, -35, 1.5], [6, -46, 1.7], [8, -60, 1.8]]);
/** The light of the afternoon over the pictures of the field. */
const LATE = new THREE.Color(1.12, 0.87, 0.58);

/** Where things that were lost lie in the grass of the valley: no plant grows there. */
export const VALLEY = [
  { what: 'openBook', x: -1.2, z: -22.5, size: 1.9, turn: 0.35 },
  { what: 'spool', x: 13.6, z: -20.2, size: 1.05, turn: 0.5 },
  { what: 'button', x: 1.4, z: -31, size: 1.7, turn: -0.3 },
] as const;

/** Trees, bushes and flowers around the blanket. */
export function growGarden(): Plant[] {
  const rng = createRng(204);
  const plants: Plant[] = [];
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  const around = () => rng() + rng() - 1;
  const put = (card: Card, x: number, z: number, size: number, more: Partial<Plant> = {}) => {
    const bright = 1 + around() * 0.07;
    plants.push({
      card, x, z, size, y: -0.03, flip: rng() < 0.5, sway: 0.02,
      tint: [bright * (1 + around() * 0.05), bright, bright * (1 + around() * 0.05)], lawn: 0, shade: 0, ...more,
    });
  };
  /** Free of the blanket, of the road and of what lies in the valley. */
  const free = (x: number, z: number, room: number) =>
    insideBlanket(x, z) < -room && inside(ROAD, x, z) < -room && VALLEY.every((it) => Math.hypot(it.x - x, it.z - z) > it.size * 1.5 + room && (z < it.z || z > it.z + 7 || Math.abs(x - it.x) > it.size * 1.4 + room));
  /** A tall thing in front of the blanket must not cover it, as the camera sees it. */
  const covers = (card: Card, size: number, x: number, z: number) => {
    const reach = (((card.height - card.foot) / card.scale) * size) / Math.tan(TILT);
    return z > 0 && [0.3, 0.6, 1].some((t) => [-1.5, 0, 1.5].some((side) => insideBlanket(x + side, z - reach * t) > -0.4));
  };
  const clump = (x: number, z: number, size: number) => free(x, z, 0.45) && put(pick(CARDS.clumps), x, z, size, { lawn: 1, sway: 0.05 });
  const bush = (x: number, z: number, size = 0.55 + rng() * 0.4) => {
    const card = pick(CARDS.bushes);
    if (free(x, z, 1.25) && !covers(card, size, x, z)) put(card, x, z, size, { sway: 0.018, shade: 1.1 * size, lawn: 0.25 });
  };
  const trees: Vec[] = [];
  const tree = (x: number, z: number) => {
    const luck = rng();
    const card = luck < 0.5 ? CARDS.roundTree : luck < 0.74 ? CARDS.tallTree : CARDS.blossomTree;
    const size = 0.8 + rng() * 0.4;
    if (!free(x, z, 2.1) || covers(card, size, x, z)) return;
    if (trees.some((other) => Math.hypot(other.x - x, (other.z - z) * 1.3) < 3.4)) return;
    trees.push({ x, z });
    put(card, x, z, size, { sway: 0.012, shade: 2.7 * size, lawn: 0.15 });
    for (let i = 0; i < 2; i++) clump(x + around() * 1.4, z + 0.3 + rng() * 0.4, 0.7 + rng() * 0.4);
    if (rng() < 0.5) bush(x + around() * 3.2, z + 0.8 + rng() * 1.4);
  };
  // Behind the houses the woods are close; the valley is a wide opening in them.
  for (let i = 0; i < 260; i++) {
    const [x, z] = [around() * 36, -14.4 - rng() * 32];
    const open = 5.2 + Math.max(0, -z - 17) * 0.34;
    if (Math.abs(x - 5.5) > open) tree(x, z);
  }
  // At the sides they stand farther apart, and in front there is only grass with flowers: an upright
  // phone sees a good part of it, and a wall of leaves there would say nothing.
  for (let i = 0; i < 90; i++) {
    const [side, far, z] = [rng() < 0.5 ? -1 : 1, rng() * 17, -14 + rng() * 40];
    if (z < 9 || far > 6) tree(side * (17.4 + far), z);
  }
  // Bushes and tall grass where the blanket ends.
  for (let i = 0; i < 90; i++) {
    const [x, z] = [around() * 19, -15.5 + rng() * 30];
    const out = -insideBlanket(x, z);
    if (out > 1 && out < 3.6) bush(x, z, 0.42 + rng() * 0.3);
  }
  for (let i = 0; i < 760; i++) {
    const [x, z] = [(rng() - 0.5) * 60, -30 + rng() * 56];
    const out = -insideBlanket(x, z);
    if (out > 0.5 && (out < 1.6 || i % (z > 12 ? 2 : 4) === 0)) clump(x, z, 0.55 + rng() * 0.35);
  }
  for (let i = 0; i < 52; i++) {
    const [x, z] = [(rng() - 0.5) * 50, -34 + rng() * 60];
    if (free(x, z, 0.7)) put(pick(CARDS.stones), x, z, 0.4 + rng() * 0.6, { sway: 0 });
  }
  return plants;
}

/** The grass around, its trees and its butterflies. shade is what the houses take from the sun. */
export function createLand(scene: THREE.Scene, isPhone: boolean, shade: Shade) {
  const { grass, earth, cards } = landPaints();
  const plants = growGarden();
  for (const plant of plants) if (plant.shade) shade.crown(plant.x, plant.z, heightOf(plant), plant.shade, LOW_SUN);
  const texels = landTexels(shade);
  drawWay(texels, 0, ROAD);
  // Under the blanket nothing grows, and around it the earth was trodden.
  const unit = LAND_SIZE / LAND_TEXELS;
  const [from, to] = [Math.floor((LAND_SIZE / 2 - 20) / unit), Math.ceil((LAND_SIZE / 2 + 20) / unit)];
  for (let row = from; row < to; row++) {
    for (let col = from; col < to; col++) {
      const deep = insideBlanket((col + 0.5) * unit - LAND_SIZE / 2, (row + 0.5) * unit - LAND_SIZE / 2) + 0.3;
      const at = (row * LAND_TEXELS + col) * 4;
      texels[at] = Math.max(texels[at], 128 + Math.round((127 * Math.max(-EDGE_REACH, Math.min(EDGE_REACH, deep))) / EDGE_REACH));
    }
  }
  const land = landTexture(texels);
  const shared = landUniforms(land);
  shared.daylight.value.copy(LATE);
  const { carpet, butterflies, follow } = growCarpet(shared, isPhone);
  const flat = new THREE.PlaneGeometry(130, 110, 4, 4).rotateX(-Math.PI / 2);
  flat.setAttribute('step', new THREE.Float32BufferAttribute(Array.from({ length: flat.getAttribute('position').count }, () => [-9, 0, 0]).flat(), 3));
  const ground = new THREE.Mesh(flat, groundMaterial(shared, grass.texture, earth));
  // After the blanket, that covers a good part of it.
  ground.renderOrder = -1;
  ground.frustumCulled = false;
  ground.onBeforeRender = (_renderer, _scene, camera) => follow(camera);
  const planted = new THREE.Mesh(plantShape(plants), cardMaterial(shared, cards, 0));
  planted.frustumCulled = false;
  const meshes = [ground, carpet, planted, butterflies];
  scene.add(...meshes);
  return {
    update(dt: number, hero: Vec): void {
      shared.time.value += dt;
      shared.hero.value.set(hero.x, hero.z);
    },
    /** The paints are of the field too, and stay. */
    dispose(): void {
      land.dispose();
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    },
  };
}
