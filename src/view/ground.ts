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

const UNIT = LAND_TEXELS / LAND_SIZE;
const texelAt = (value: number) => (value + LAND_SIZE / 2) * UNIT - 0.5;

/** How dark each place of the land is, from 0 to 1, under the things that hide the sun. */
function shadeMap(triangles: number[][], plants: Plant[]): Float32Array {
  const map = new Float32Array(LAND_TEXELS * LAND_TEXELS);
  const darken = (col: number, row: number, dark: number) => {
    if (col < 0 || row < 0 || col >= LAND_TEXELS || row >= LAND_TEXELS) return;
    const at = row * LAND_TEXELS + col;
    map[at] = Math.max(map[at], dark);
  };
  for (const corners of triangles) {
    const [ax, ay, bx, by, cx, cy] = corners.map(texelAt);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    for (let row = Math.ceil(Math.min(ay, by, cy)); row <= Math.max(ay, by, cy); row++) {
      for (let col = Math.ceil(Math.min(ax, bx, cx)); col <= Math.max(ax, bx, cx); col++) {
        const u = ((col - ax) * (cy - ay) - (row - ay) * (cx - ax)) / area;
        const v = ((bx - ax) * (row - ay) - (by - ay) * (col - ax)) / area;
        if (u >= 0 && v >= 0 && u + v <= 1) darken(col, row, 0.85);
      }
    }
  }
  const round = (x: number, z: number, rx: number, rz: number, dark: number) => {
    const [cx, cy, wide, high] = [texelAt(x), texelAt(z), rx * UNIT, rz * UNIT];
    for (let row = Math.ceil(cy - high); row <= cy + high; row++) {
      for (let col = Math.ceil(cx - wide); col <= cx + wide; col++) {
        const away = Math.hypot((col - cx) / wide, (row - cy) / high);
        darken(col, row, dark * Math.min(1, Math.max(0, (1 - away) * 3)));
      }
    }
  };
  for (const { x, z, shade, card } of plants) {
    if (!shade) continue;
    // The shadow of a crown falls away from the sun, as far as the crown is high.
    const high = ((card.height / card.scale) * 0.5) / SUN.y;
    round(x - SUN.x * high, z - SUN.z * high, shade * 1.15, shade, 1);
    round(x + 0.3, z - 0.15, shade * 0.6, shade * 0.36, 0.8);
  }
  for (let a = 0; a < Math.PI * 2; a += 0.004) {
    round(Math.cos(a) * FENCE + 0.4, Math.sin(a) * FENCE - 0.28, 0.6, 0.6, 0.55);
    // The step hides the sun from the land at its foot, on the side where the sun is.
    const { away, high } = ledgeAt(a);
    const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
    if (high > 0.2) round(Math.cos(a) * (away - 0.3), Math.sin(a) * (away - 0.3), 1.2, 1, Math.min(0.55, high * 0.4));
    if (high > 0.3 && x * SUN.x + z * SUN.z > 0) for (const t of [0.2, 0.6, 1]) round(x - (SUN.x / SUN.y) * high * t, z - (SUN.z / SUN.y) * high * t, 0.7, 0.7, 0.8);
  }
  return map;
}

/** What each place of the land is like, for the shaders: path, stream, light and wildness. */
function landTexture(shade: Float32Array): THREE.DataTexture {
  const texels = new Uint8Array(LAND_TEXELS * LAND_TEXELS * 4);
  const wild = noiseField(LAND_TEXELS / 4, 9, 3, 91);
  const last = LAND_TEXELS - 1;
  for (let row = 0; row < LAND_TEXELS; row++) {
    const up = (row ? -1 : 0) * LAND_TEXELS;
    const down = (row < last ? 1 : 0) * LAND_TEXELS;
    for (let col = 0; col < LAND_TEXELS; col++) {
      const at = row * LAND_TEXELS + col;
      // The edges of the shadows are soft.
      const dark = (shade[at] * 2 + shade[col ? at - 1 : at] + shade[col < last ? at + 1 : at] + shade[at + up] + shade[at + down]) / 6;
      const value = (wild[(row >> 2) * (LAND_TEXELS / 4) + (col >> 2)] - 0.42) * 3.2;
      texels[at * 4] = texels[at * 4 + 1] = 1;
      texels[at * 4 + 2] = 255 * (1 - dark);
      texels[at * 4 + 3] = value < 0 ? 0 : value > 1 ? 255 : value * 255;
    }
  }
  for (const path of PATHS) drawWay(texels, 0, path);
  // Like on a path, no grass grows through the lost buttons, and more of it around them.
  drawWay(texels, 0, LOST.map(({ x, z, r }) => ({ x, z, half: r - 0.1, along: 0 })));
  drawWay(texels, 1, STREAM);
  return texture(texels, LAND_TEXELS, LAND_TEXELS, false, THREE.NoColorSpace);
}

const square = () => {
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  return shape;
};

function plantShape(plants: Plant[]): THREE.InstancedBufferGeometry {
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

/** Everything that is painted or built. It takes a good part of a second and never changes, so it is made once. */
function make() {
  const grass = paintGrass(1024, 16);
  const props = buildProps();
  const plants = growPlants();
  const rng = createRng(12);
  return {
    noise: noiseTexture(),
    land: landTexture(shadeMap(props.shadow, plants)),
    grass,
    earth: paintEarth(512, 8),
    cards: paintCards().texture(),
    ground: landShape(),
    water: waterShape(),
    lost: props.flat,
    around: props.sides,
    planted: plantShape(plants),
    spots: Float32Array.from({ length: MOST_TUFTS * 4 }, rng),
  };
}
let made: ReturnType<typeof make> | undefined;

/** Tufts in each square unit of what the camera sees. */
const TUFTS = { pc: 1.9, phone: 1.5 };
const MOST_TUFTS = 3000;
const BUTTERFLIES = 9;

/** The field and everything around it. */
export function createField(scene: THREE.Scene, isPhone: boolean) {
  made ??= make();
  const { noise, land, grass, earth, cards, spots } = made;
  const shared: FieldUniforms = {
    time: { value: 0 },
    noise: { value: noise },
    land: { value: land },
    mean: { value: grass.average },
    hero: { value: new THREE.Vector2() },
    daylight: { value: new THREE.Color(1, 1, 1) },
  };
  /** What the camera sees of the ground, with some room to spare: what follows it repeats in tiles of this size. */
  const view = { middle: { value: new THREE.Vector2() }, tile: { value: new THREE.Vector2(1, 1) } };
  const scattered = (count: number) => {
    const shape = square();
    shape.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4));
    shape.instanceCount = count;
    return shape;
  };
  const solid = propMaterial(shared, false);
  const tufts = scattered(MOST_TUFTS);
  const carpet = new THREE.Mesh(tufts, carpetMaterial(shared, cards, view));
  const planted = new THREE.Mesh(made.planted, cardMaterial(shared, cards));
  const butterflies = new THREE.Mesh(scattered(BUTTERFLIES), butterflyMaterial(shared, view));
  // Only the shaders know the places of these.
  for (const mesh of [carpet, planted, butterflies]) mesh.frustumCulled = false;
  const ground = new THREE.Mesh(made.ground, groundMaterial(shared, grass.texture, earth));
  // The ground is the first one to be drawn, or the first ones of the others would miss the frame.
  ground.renderOrder = -1;
  let shapeOfView = 0;
  ground.onBeforeRender = (_renderer, _scene, camera) => {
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
