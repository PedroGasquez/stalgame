import * as THREE from 'three';
import { createRng } from '../sim/rng';
import type { Vec } from '../sim/types';
import { LAND_SIZE, LAND_TEXELS } from './fieldmap';
import { Shade } from './shade';
import { Build, type Lamp, warmth } from './villagebuild';
import { sewGround } from './villageground';
import { atelier, board, bookHouse, books, forge, gate, kettle, stall, well } from './villagehouses';
import { createLand } from './villageland';
import { paintWeaves, WEAVES, weaveTexture } from './villagepaint';
import { buildMaterial, createUniforms, HOUR, lightMaterial, LOW_SUN, mapSun, quiltMaterial, smokeMaterial } from './villageshaders';
import type { Chimney, Halo, Site } from './villageshapes';
import { furnish } from './villagethings';

// Everything of Vila Retalho that stays where it is, built when the hero comes in and given back
// when he leaves. The houses are one mesh, the ground is another, and so is each kind of light.

const square = (count: number) => {
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  shape.instanceCount = count;
  return shape;
};
const values = (shape: THREE.InstancedBufferGeometry, name: string, size: number, of: number[]) =>
  shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(of), size));

/** Halos, dust that shines in the sun, and embers. */
function lightShape(halos: Halo[], embers: { x: number; y: number; z: number }[]): THREE.InstancedBufferGeometry {
  const rng = createRng(33);
  const [spot, hue, luck]: number[][] = [[], [], []];
  const color = new THREE.Color();
  const add = (x: number, y: number, z: number, size: number, tint: number, strength: number, what: number, own = rng() * 0.9) => {
    color.set(tint).multiplyScalar(strength);
    spot.push(x, y, z, size);
    hue.push(color.r, color.g, color.b, what);
    luck.push(own);
  };
  for (const { x, y, z, size, color: tint, strength, fire } of halos) add(x, y, z, size, tint, strength, 0, fire ? 1 : undefined);
  for (let i = 0; i < 70; i++) add((rng() - 0.5) * 27, 0.6 + rng() * 3, -8 + rng() * 17, 0.045 + rng() * 0.05, 0xffe9b0, 0.8, 1);
  for (const { x, y, z } of embers) for (let i = 0; i < 2; i++) add(x, y, z, 0.07 + rng() * 0.05, 0xff8a2a, 1.6, 2);
  const shape = square(luck.length);
  values(shape, 'spot', 4, spot);
  values(shape, 'hue', 4, hue);
  values(shape, 'luck', 1, luck);
  return shape;
}

function smokeShape(chimneys: Chimney[]): THREE.InstancedBufferGeometry {
  const [spot, hue, luck]: number[][] = [[], [], []];
  for (const { x, y, z, size, color, strength, count } of chimneys) {
    for (let i = 0; i < count; i++) {
      spot.push(x, y, z, size);
      hue.push((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, strength);
      luck.push(i / count + (x % 1) * 0.1);
    }
  }
  const shape = square(luck.length);
  values(shape, 'spot', 4, spot);
  values(shape, 'hue', 4, hue);
  values(shape, 'luck', 1, luck);
  return shape;
}

/** Where the trees that are out of sight let the sun through in spots: x, z, and how far around. The middle stays clear. */
const LEAVES = [[-13, 7.6, 3.4], [-8.6, 9.6, 2.8], [-14.6, 1.5, 2.4], [-3.4, 10.6, 2.2], [13.6, 9.4, 3], [8.4, 10.8, 2.2], [-13.4, -3.4, 2.4], [-11, -1.2, 1.7], [14.2, -1, 1.8]];

/** Leaves high in the air, that are only seen as the shadow they leave on the square. */
function leafShape(): THREE.BufferGeometry {
  const rng = createRng(77);
  const HIGH = 9;
  const [at, index]: number[][] = [[], []];
  for (const [x, z, reach] of LEAVES) {
    for (let i = 0; i < reach * 24; i++) {
      const [a, out] = [rng() * Math.PI * 2, Math.sqrt(rng()) * reach];
      const [r, turn] = [(0.18 + 0.34 * rng()) * (1.25 - (0.7 * out) / reach), rng() * Math.PI];
      const [cx, cz] = [x + Math.cos(a) * out, z + Math.sin(a) * out * 0.8];
      const base = at.length / 3;
      for (let k = 0; k < 8; k++) {
        const [u, v] = [Math.cos((k / 8) * Math.PI * 2) * r * 1.35, Math.sin((k / 8) * Math.PI * 2) * r * 0.8];
        const [dx, dz] = [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)];
        at.push(cx + dx + (LOW_SUN.x / LOW_SUN.y) * HIGH, HIGH, cz + dz + (LOW_SUN.z / LOW_SUN.y) * HIGH);
        if (k > 1) index.push(base, base + k - 1, base + k);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setIndex(index);
  return shape;
}

/** Where the shadow of each corner of the mesh falls. */
function shadows(build: Build, shade: Shade, from: number, to: number): void {
  const { positions, index } = build;
  const [right, away] = [-LOW_SUN.x / LOW_SUN.y, -LOW_SUN.z / LOW_SUN.y];
  const corners = [0, 0, 0, 0, 0, 0];
  for (let i = from; i < to; i += 3) {
    for (let k = 0; k < 3; k++) {
      const at = index[i + k] * 3;
      const high = Math.max(0, positions[at + 1]);
      corners[k * 2] = positions[at] + right * high;
      corners[k * 2 + 1] = positions[at + 2] + away * high;
    }
    shade.triangle(corners);
  }
}

type Pause = () => unknown;

/** Every solid thing of the village. houses is how much of the mesh is houses: the small things come after. */
export async function raise(pause: Pause = () => {}): Promise<{ site: Site; houses: number }> {
  const site: Site = { build: new Build(), lamps: [], halos: [], chimneys: [], embers: [] };
  for (const house of [forge, atelier, stall, board, gate, well, kettle, books, bookHouse]) {
    house(site);
    await pause();
  }
  const houses = site.build.index.length;
  furnish(site);
  await pause();
  return { site, houses };
}

/** pause lets the page breathe between one part and the next. */
export async function buildPlace(scene: THREE.Scene, renderer: THREE.WebGLRenderer, isPhone: boolean, pause: Pause) {
  const shared = createUniforms();
  const { site, houses } = await raise(pause);
  const { build } = site;
  build.light(site.lamps);
  const solid = build.shape();
  // Houses never stand between the camera and the hero. A lamp or a string can, and opens for him.
  solid.addGroup(0, houses, 0);
  solid.addGroup(houses, build.index.length - houses, 1);
  await pause();
  const quilt = sewGround(site.lamps);
  await pause();
  // For the grass around, and for whoever walks in the square: thin things do not count for him.
  const [land, near] = [new Shade(LAND_SIZE, LAND_TEXELS), new Shade(36, 108)];
  shadows(build, land, 0, build.index.length);
  shadows(build, near, 0, houses);
  await pause();
  const texels = paintWeaves([]);
  for (const weave of WEAVES) {
    paintWeaves([weave], texels);
    await pause();
  }
  const weaves = weaveTexture(texels);
  shared.weaves.value = weaves;
  const garden = createLand(scene, isPhone, land);
  await pause();
  const leaves = leafShape();
  const sunMap = mapSun(renderer, [solid, leaves], { x: 17, z: 14 }, 6, shared);
  leaves.dispose();

  const add = (shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], order: number) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return mesh;
  };
  // What hides the most is drawn first; light and smoke come over everybody.
  const meshes = [
    add(solid, [buildMaterial(shared), buildMaterial(shared, true)], -4),
    add(quilt, quiltMaterial(shared), -3),
    add(lightShape(site.halos, site.embers), lightMaterial(shared), 12),
    add(smokeShape(site.chimneys), smokeMaterial(shared), 11),
  ];
  const lamps: Lamp[] = site.lamps;
  const fire = new THREE.Color();
  /** How much of the sun is hidden from whoever stands there, from 0 to 1. */
  const darkAt = (x: number, z: number) => {
    let dark = 0;
    for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) dark += near.at(x + dx, z + dz) / 4.25;
    return Math.min(1, dark);
  };
  return {
    shared,
    darkAt,
    update(dt: number, hero: Vec): void {
      shared.time.value += dt;
      shared.hero.value.set(hero.x, 0.85, hero.z);
      garden.update(dt * shared.wind.value, hero);
    },
    /** The light of the hour on whoever stands there. */
    lightAt(x: number, z: number, out: THREE.Color): THREE.Color {
      // He is a flat picture: a fire warms all of him, whichever side it is on.
      const warm = Math.min(1.3, 4 * warmth(lamps, x, 0.9, z, 0, 0, 0)) * (0.45 + 0.55 * shared.glow.value);
      return out.copy(HOUR.sun).lerp(HOUR.shade, darkAt(x, z)).add(fire.copy(HOUR.fire).multiplyScalar(warm));
    },
    /** Everything it had in the graphics card. */
    dispose(): void {
      garden.dispose();
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        for (const material of [mesh.material].flat()) material.dispose();
      }
      weaves.dispose();
      sunMap.depthTexture?.dispose();
      sunMap.dispose();
    },
  };
}
