import * as THREE from 'three';
import { ARENA_RADIUS } from '../sim/data';
import { createRng } from '../sim/rng';
import { CARDS_SIZE, paintCards } from './fieldcards';
import { drawWay, heightAt, LAND_SIZE, LAND_TEXELS, ledgeAt, PATHS, STREAM } from './fieldmap';
import { noiseField, noiseTexture, paintEarth, paintGrass, texture } from './fieldpaint';
import { growPlants, type Plant } from './fieldplants';
import { buildProps, FENCE, LOST } from './fieldprops';
import { butterflyMaterial, cardMaterial, carpetMaterial, type FieldUniforms, groundMaterial, propMaterial, waterMaterial } from './fieldshaders';
import { SUN } from './light';
import { Shade } from './shade';
import { TILT } from './sprites';

/** Flat up to the edge of the arena, then rings that follow the steps and the hills. */
function landShape(): THREE.BufferGeometry {
  const SIDES = 256; // the steps are measured in as many places, or a multiple of them
  const positions: number[] = [];
  /** Where a point is on the face of the step, from 0 at its foot to 1 at its top, how high it is there and along it. */
  const steps: number[] = [];
  const index: number[] = [];
  const RINGS = 14;
  for (let side = 0; side <= SIDES; side++) {
    const a = ((side % SIDES) / SIDES) * Math.PI * 2;
    const ledge = ledgeAt(a);
    const { away } = ledge;
    const edge = ARENA_RADIUS + 1.5;
    const rings = [
      [0, -9], [edge, -4], [(edge + away) / 2, -2], [away - 0.35, -0.5], [away - 0.1, 0], [away + 0.45, 1], [away + 0.75, 1.5],
      [away + 2.4, 4], [away + 5, 9], [away + 8, 9], [away + 12, 9], [away + 17, 9], [away + 24, 9], [100, 9],
    ];
    rings.forEach(([r, face], ring) => {
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      positions.push(x, heightAt(x, z, ledge), z);
      steps.push(face, ledge.high, (side / SIDES) * 52);
      if (!side || !ring) return;
      const [here, before] = [side * RINGS + ring, (side - 1) * RINGS + ring];
      if (ring > 1) index.push(before - 1, here - 1, before, before, here - 1, here);
      else index.push(before - 1, here, before);
    });
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('step', new THREE.Float32BufferAttribute(steps, 3));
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

/** Where the middle of the crown of a plant is, over its foot. */
export const heightOf = ({ card }: Plant) => (card.height / card.scale) * 0.5;

/** Under the things that hide the sun. */
function shadeMap(triangles: number[][], plants: Plant[]): Shade {
  const shade = new Shade(LAND_SIZE, LAND_TEXELS);
  for (const corners of triangles) shade.triangle(corners);
  for (const plant of plants) if (plant.shade) shade.crown(plant.x, plant.z, heightOf(plant), plant.shade, SUN);
  for (let a = 0; a < Math.PI * 2; a += 0.004) {
    shade.round(Math.cos(a) * FENCE + 0.4, Math.sin(a) * FENCE - 0.28, 0.6, 0.6, 0.55);
    // The step hides the sun from the land at its foot, on the side where the sun is.
    const { away, high } = ledgeAt(a);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    if (high > 0.2) shade.round(Math.cos(a) * (away - 0.3), Math.sin(a) * (away - 0.3), 1.2, 1, Math.min(0.55, high * 0.4));
    if (high > 0.3 && x * SUN.x + z * SUN.z > 0) for (const t of [0.2, 0.6, 1]) shade.round(x - (SUN.x / SUN.y) * high * t, z - (SUN.z / SUN.y) * high * t, 0.7, 0.7, 0.8);
  }
  return shade;
}

/** What each place of the land is like, for the shaders: path, stream, light and wildness. The first two are for drawWay. */
export function landTexels(shade: Shade): Uint8Array<ArrayBuffer> {
  const texels = new Uint8Array(LAND_TEXELS * LAND_TEXELS * 4);
  const wild = noiseField(LAND_TEXELS / 4, 9, 3, 91);
  for (let row = 0; row < LAND_TEXELS; row++) {
    for (let col = 0; col < LAND_TEXELS; col++) {
      const at = (row * LAND_TEXELS + col) * 4;
      const value = (wild[(row >> 2) * (LAND_TEXELS / 4) + (col >> 2)] - 0.42) * 3.2;
      texels[at] = texels[at + 1] = 1;
      texels[at + 2] = 255 * (1 - shade.soft(col, row));
      texels[at + 3] = value < 0 ? 0 : value > 1 ? 255 : value * 255;
    }
  }
  return texels;
}
export const landTexture = (texels: Uint8Array<ArrayBuffer>) => texture(texels, LAND_TEXELS, LAND_TEXELS, false, THREE.NoColorSpace);

function fieldLand(shade: Shade): THREE.DataTexture {
  const texels = landTexels(shade);
  for (const path of PATHS) drawWay(texels, 0, path);
  // Like on a path, no grass grows through the lost buttons, and more of it around them.
  drawWay(texels, 0, LOST.map(({ x, z, r }) => ({ x, z, half: r - 0.1, along: 0 })));
  drawWay(texels, 1, STREAM);
  return landTexture(texels);
}

const square = () => {
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  return shape;
};

export function plantShape(plants: Plant[]): THREE.InstancedBufferGeometry {
  const shape = square();
  shape.instanceCount = plants.length;
  const values = (name: string, of: (plant: Plant) => number[]) =>
    shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(plants.flatMap(of)), 4));
  values('place', ({ x, y, z, sway }) => [x, y, z, sway]);
  values('size', ({ card, size }) => {
    const unit = size / card.scale;
    return [(-card.width / 2) * unit, -card.foot * unit, card.width * unit, card.height * unit];
  });
  values('cell', ({ card, flip }) => {
    const [x, y, width, height] = [card.x, card.y, card.width, card.height].map((pixels) => pixels / CARDS_SIZE);
    return [flip ? x + width : x, y + height, flip ? -width : width, -height];
  });
  values('look', ({ tint, lawn }) => [...tint, lawn]);
  return shape;
}

/** What any piece of grass is painted with. It takes a good part of a second, so it is made once. */
const paint = () => ({
  noise: noiseTexture(),
  grass: paintGrass(1024, 16),
  earth: paintEarth(512, 8),
  cards: paintCards().texture(),
  spots: Float32Array.from({ length: MOST_TUFTS * 4 }, createRng(12)),
});
let paints: ReturnType<typeof paint> | undefined;
export const landPaints = () => (paints ??= paint());

/** What is built of the field, which never changes either. */
function make() {
  const props = buildProps();
  const plants = growPlants();
  return {
    land: fieldLand(shadeMap(props.shadow, plants)),
    ground: landShape(),
    water: waterShape(),
    lost: props.flat,
    around: props.sides,
    planted: plantShape(plants),
  };
}
let made: ReturnType<typeof make> | undefined;

/** Tufts in each square unit of what the camera sees. */
const TUFTS = { pc: 1.9, phone: 1.5 };
const MOST_TUFTS = 3000;
const BUTTERFLIES = 9;

/** What the shaders of the land share. */
export const landUniforms = (land: THREE.Texture): FieldUniforms => ({
  time: { value: 0 },
  noise: { value: landPaints().noise },
  land: { value: land },
  mean: { value: landPaints().grass.average },
  hero: { value: new THREE.Vector2() },
  daylight: { value: new THREE.Color(1, 1, 1) },
});

/** Tufts, flowers and butterflies, that are only where the camera looks: follow is told of it before each picture. */
export function growCarpet(shared: FieldUniforms, isPhone: boolean) {
  const { cards, spots } = landPaints();
  /** What the camera sees of the ground, with some room to spare: what follows it repeats in tiles of this size. */
  const view = { middle: { value: new THREE.Vector2() }, tile: { value: new THREE.Vector2(1, 1) } };
  const scattered = (count: number) => {
    const shape = square();
    shape.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    shape.instanceCount = count;
    return shape;
  };
  const tufts = scattered(MOST_TUFTS);
  const carpet = new THREE.Mesh(tufts, carpetMaterial(shared, cards, view));
  const butterflies = new THREE.Mesh(scattered(BUTTERFLIES), butterflyMaterial(shared, view));
  // Only the shaders know the places of these.
  carpet.frustumCulled = butterflies.frustumCulled = false;
  let shapeOfView = 0;
  const follow = (camera: THREE.Camera) => {
    const { fov, aspect, position: { x, y, z } } = camera as THREE.PerspectiveCamera;
    const half = (fov * Math.PI) / 360;
    const far = y / Math.tan(TILT - half);
    const near = y / Math.tan(TILT + half);
    const wide = 2 * (y / Math.sin(TILT - half)) * Math.sin(half) * aspect;
    const { middle: { value: middle }, tile: { value: tile } } = view;
    middle.set(x, z - (far + near) / 2);
    // Another tile would move every tuft: it stays the same while the camera comes closer or trembles.
    if (aspect === shapeOfView && wide + 1 < tile.x && far - near + 2 < tile.y) return;
    shapeOfView = aspect;
    tile.set(wide * 1.08 + 2, (far - near) * 1.08 + 3);
    tufts.instanceCount = Math.min(MOST_TUFTS, Math.round(tile.x * tile.y * (isPhone ? TUFTS.phone : TUFTS.pc)));
  };
  return { carpet, butterflies, follow };
}

/** The field and everything around it. */
export function createField(scene: THREE.Scene, isPhone: boolean) {
  made ??= make();
  const { grass, earth, cards } = landPaints();
  const shared = landUniforms(made.land);
  const { carpet, butterflies, follow } = growCarpet(shared, isPhone);
  const solid = propMaterial(shared, false);
  const planted = new THREE.Mesh(made.planted, cardMaterial(shared, cards));
  planted.frustumCulled = false;
  const ground = new THREE.Mesh(made.ground, groundMaterial(shared, grass.texture, earth));
  // The ground is the first one to be drawn, or the first ones of the others would miss the frame.
  ground.renderOrder = -1;
  ground.onBeforeRender = (_renderer, _scene, camera) => follow(camera);
  scene.add(
    ground, carpet, planted, butterflies,
    new THREE.Mesh(made.water, waterMaterial(shared, earth)),
    new THREE.Mesh(made.lost, propMaterial(shared, true)),
    ...made.around.map((shape) => new THREE.Mesh(shape, solid)),
  );

  return {
    /** Moves what moves on its own. hero is where he is in this frame, and daylight multiplies the colours. */
    update(dt: number, hero: { x: number; z: number }, daylight?: THREE.Color): void {
      shared.time.value += dt;
      shared.hero.value.set(hero.x, hero.z);
      if (daylight) shared.daylight.value.copy(daylight);
    },
  };
}
