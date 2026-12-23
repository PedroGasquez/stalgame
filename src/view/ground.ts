import * as THREE from 'three';
import { ARENA_RADIUS } from '../sim/data';
import { createRng } from '../sim/rng';
import { paintCards } from './fieldcards';
import { drawWay, heightAt, LAND_SIZE, LAND_TEXELS, PATHS, STREAM } from './fieldmap';
import { noiseField, noiseTexture, paintEarth, paintGrass, texture } from './fieldpaint';
import { cardMaterial, carpetMaterial, type FieldUniforms, groundMaterial, waterMaterial } from './fieldshaders';
import { TILT } from './sprites';

/** Flat up to the edge of the arena, then rings that follow the hills. */
function landShape(): THREE.BufferGeometry {
  const SIDES = 144;
  const rings = [ARENA_RADIUS + 1.5, 63, 65, 67.5, 70, 73, 76, 80, 85, 91, 98];
  const positions = [0, 0, 0];
  const index: number[] = [];
  rings.forEach((r, ring) => {
    for (let side = 0; side < SIDES; side++) {
      const a = (side / SIDES) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      positions.push(x, heightAt(x, z), z);
      const next = (side + 1) % SIDES;
      const here = 1 + ring * SIDES;
      if (ring === 0) index.push(0, 1 + next, 1 + side);
      else index.push(here - SIDES + side, here - SIDES + next, here + side, here + side, here - SIDES + next, here + next);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/** A ribbon along the stream, a little wider than the water, whose edge is up to the shader. */
function waterShape(): THREE.BufferGeometry {
  const positions: number[] = [];
  const flow: number[] = [];
  const index: number[] = [];
  STREAM.forEach(({ x, z, half, along }, i) => {
    const [before, after] = [STREAM[Math.max(0, i - 1)], STREAM[Math.min(STREAM.length - 1, i + 1)]];
    const [dx, dz] = [after.x - before.x, after.z - before.z];
    const length = Math.hypot(dx, dz);
    for (const side of [-1, 1]) {
      const out = side * (half + 0.6);
      // Positive is on the right of whoever goes with the water, which is the near side.
      positions.push(x - (dz / length) * out, 0.02, z + (dx / length) * out);
      flow.push(out, half, along);
    }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3));
  shape.setIndex(index);
  return shape;
}

/** What each place of the land is like, for the shaders: path, stream, light and wildness. */
function landTexture(): THREE.DataTexture {
  const texels = new Uint8Array(LAND_TEXELS * LAND_TEXELS * 4);
  const wild = noiseField(LAND_TEXELS / 2, 9, 3, 91);
  for (let row = 0; row < LAND_TEXELS; row++) {
    for (let col = 0; col < LAND_TEXELS; col++) {
      const at = (row * LAND_TEXELS + col) * 4;
      const value = wild[(row >> 1) * (LAND_TEXELS / 2) + (col >> 1)];
      texels[at] = texels[at + 1] = 1;
      texels[at + 2] = 255;
      texels[at + 3] = 255 * Math.min(1, Math.max(0, (value - 0.42) * 3.2));
    }
  }
  for (const path of PATHS) drawWay(texels, 0, path);
  drawWay(texels, 1, STREAM);
  return texture(texels, LAND_TEXELS, LAND_TEXELS, false, THREE.NoColorSpace);
}

const square = () => {
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  return shape;
};

/** Tufts in each square unit of what the camera sees. */
const TUFTS = { pc: 1.9, phone: 1.5 };
const MOST_TUFTS = 3000;

/** The field and everything around it. */
export function createField(scene: THREE.Scene, isPhone: boolean) {
  const grass = paintGrass(1024, 16);
  const earth = paintEarth(512, 8).texture;
  const cards = paintCards().texture();
  const shared: FieldUniforms = {
    time: { value: 0 },
    noise: { value: noiseTexture() },
    land: { value: landTexture() },
    mean: { value: grass.average },
    hero: { value: new THREE.Vector2() },
  };
  const ground = new THREE.Mesh(landShape(), groundMaterial(shared, grass.texture, earth));
  const water = new THREE.Mesh(waterShape(), waterMaterial(shared, earth));

  const view = { middle: { value: new THREE.Vector2() }, tile: { value: new THREE.Vector2(1, 1) } };
  const tuft = square();
  const rng = createRng(12);
  tuft.setAttribute('spot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: MOST_TUFTS * 4 }, rng), 4));
  const carpet = new THREE.Mesh(tuft, carpetMaterial(shared, cards, view));
  carpet.frustumCulled = false; // its place is only known by the shader
  carpet.onBeforeRender = (_renderer, _scene, camera) => {
    // The part of the ground that the camera sees, with some room to spare.
    const { fov, aspect, position: { x, y, z } } = camera as THREE.PerspectiveCamera;
    const half = (fov * Math.PI) / 360;
    const far = y / Math.tan(TILT - half) + 1;
    const near = y / Math.tan(TILT + half) - 1.5;
    const wide = 2 * (y / Math.sin(TILT - half)) * Math.sin(half) * aspect + 2;
    view.middle.value.set(x, z - (far + near) / 2);
    view.tile.value.set(wide, far - near);
    tuft.instanceCount = Math.min(MOST_TUFTS, Math.round(wide * (far - near) * (isPhone ? TUFTS.phone : TUFTS.pc)));
  };

  scene.add(ground, water, carpet);
  void cardMaterial;
  void LAND_SIZE;

  return {
    /** Moves what moves on its own. hero is where he is in this frame. */
    update(dt: number, hero: { x: number; z: number }): void {
      shared.time.value += dt;
      shared.hero.value.set(hero.x, hero.z);
    },
  };
}
