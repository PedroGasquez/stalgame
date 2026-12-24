import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FolkSheet, Sheet } from '../../scripts/bake/layout.mjs';
import alfineteSheet from '../assets/morador-alfinete.json';
import alfineteUrl from '../assets/morador-alfinete.webp';
import botaoSheet from '../assets/morador-botao.json';
import botaoUrl from '../assets/morador-botao.webp';
import bulimSheet from '../assets/morador-bulim.json';
import bulimUrl from '../assets/morador-bulim.webp';
import dedalSheet from '../assets/morador-dedal.json';
import dedalUrl from '../assets/morador-dedal.webp';
import fitaSheet from '../assets/morador-fita.json';
import fitaUrl from '../assets/morador-fita.webp';
import retrosSheet from '../assets/morador-retros.json';
import retrosUrl from '../assets/morador-retros.webp';
import type { Fighter, Vec } from '../sim/types';
import { PLACES, type PlaceId } from '../village/map';
import { type Act, actOf, type Facing, facingTo, type ResidentId, RESIDENTS } from './residentacts';
import { box, COLORS, CREATURE_SHAPES, hoop, part, TAU, tube } from './shapes';
import { creatureMaterial, LIFT, loadSheet, type Picture, type SheetArt, SpriteBatch, TILT } from './sprites';
import { LOW_SUN } from './villageshaders';
import { BLOWS, type VillageState } from './villagestate';
import { weaponShape } from './weapons';

// The people of Vila Retalho, their shadows and what lies on the anvil. residentacts.ts says what
// each one does. Their pictures come when the village opens; until then, or if they never come,
// there are plain shapes here.

export type { ResidentId } from './residentacts';

const PLACE = Object.fromEntries(PLACES.map(({ id, pos }) => [id, pos])) as Record<PlaceId, Vec>;

/** Where the hammer of Mestre Dedal lands, from his feet. The same in scripts/bake/dedal.mjs. */
export const BESIDE = { x: -0.95, y: 0.78, z: 0.45 };
/** The same in the world: the sparks come from there. */
export const ANVIL = { x: PLACE.dedal.x + BESIDE.x, y: BESIDE.y, z: PLACE.dedal.z + BESIDE.z };

const PICTURES: Record<ResidentId, [string, FolkSheet]> = {
  dedal: [dedalUrl, dedalSheet],
  alfinete: [alfineteUrl, alfineteSheet],
  retros: [retrosUrl, retrosSheet],
  botao: [botaoUrl, botaoSheet],
  fita: [fitaUrl, fitaSheet],
  bulim: [bulimUrl, bulimSheet],
};

// ---------------------------------------------------------------- shapes

const ball = (detail = 10) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7));
const SKIN = 0xf0c8a0;
const INK = 0x20151a;
const eyes = (y: number, z: number, apart = 0.11) =>
  [-apart, apart].map((x) => part(ball(6), INK, [x, y, z], [0.04, 0.055, 0.03]));

/** The anvil, an old flat iron on a spool, with the point the hammer hits over 0. */
const anvilShape = () => [
  part(tube(0.24, 0.27, 0.4, 12), 0xb98a52, [0, 0.2, 0]),
  part(box(), 0x5c6b75, [0, 0.62, 0], [0.66, 0.24, 0.4]),
  part(tube(0, 0.2, 0.34, 4), 0x5c6b75, [-0.48, 0.66, 0], [1, 1, 1], [0, Math.PI / 4, Math.PI / 2]),
];

const SHAPES: Record<ResidentId, () => THREE.BufferGeometry[]> = {
  dedal: () => [
    part(tube(0.5, 0.58, 0.95, 12), COLORS.petrol, [0, 0.62, 0]),
    part(box(), 0x6b3d26, [0, 0.55, 0.42], [0.72, 0.8, 0.3]),
    part(ball(12), SKIN, [0, 1.35, 0.05], [0.36, 0.33, 0.34]),
    part(ball(10), 0xb0522a, [0, 1.14, 0.2], [0.34, 0.26, 0.26]),
    part(tube(0.3, 0.4, 0.42, 14), COLORS.brass, [0, 1.68, 0]),
    part(tube(0.05, 0.05, 0.7, 6), 0x8a5a34, [-0.68, 0.9, 0.3], [1, 1, 1], [0.5, 0, 0.3]),
    part(box(), 0x8fa3ad, [-0.79, 1.2, 0.46], [0.36, 0.24, 0.24]),
    ...eyes(1.4, 0.38),
  ],
  alfinete: () => [
    part(tube(0.12, 0.42, 1.5, 12), 0x5f66b8, [0, 0.75, 0]),
    part(hoop(0.17, 0.035), 0xffdc62, [0, 1.42, 0.02], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(box(), 0xffdc62, [0.13, 1.05, 0.24], [0.08, 0.75, 0.03], [-0.16, 0, 0]),
    part(ball(12), SKIN, [0, 1.75, 0.03], [0.27, 0.29, 0.26]),
    part(ball(10), 0x3a2630, [0, 1.85, -0.07], [0.29, 0.27, 0.26]),
    part(ball(12), 0xd8344a, [0, 2.25, -0.08], [0.24, 0.24, 0.24]),
    ...eyes(1.76, 0.28, 0.09),
  ],
  retros: () => [
    part(tube(0.4, 0.4, 0.85, 14), 0x2f8f63, [0, 0.72, 0]),
    ...[0.3, 1.16].map((y) => part(tube(0.56, 0.56, 0.1, 16), 0xd9a668, [0, y, 0])),
    part(ball(12), SKIN, [0, 1.52, 0.04], [0.33, 0.32, 0.32]),
    part(tube(0.24, 0.26, 0.3, 14), 0xd9a668, [0, 1.92, -0.04]),
    part(tube(0.42, 0.42, 0.06, 16), 0xd9a668, [0, 1.78, -0.04]),
    ...eyes(1.55, 0.34),
  ],
  botao: () => [
    part(tube(0.2, 0.34, 0.55, 10), 0x3aa7a3, [0, 0.42, 0]),
    part(ball(12), SKIN, [0, 0.98, 0.03], [0.34, 0.32, 0.32]),
    part(tube(0.44, 0.4, 0.1, 18), 0xd84a3a, [0, 1.3, -0.08], [1, 1, 1], [-0.25, 0, 0]),
    ...[[-0.1, 0.02], [0.1, 0.02], [-0.1, -0.18], [0.1, -0.18]].map(([x, z]) => part(tube(0.04, 0.04, 0.04, 8), INK, [x, 1.36, z], [1, 1, 1], [-0.25, 0, 0])),
    ...eyes(1.0, 0.34),
  ],
  fita: () => [
    part(tube(0.22, 0.5, 0.95, 12), 0xc4607f, [0, 0.52, 0]),
    part(hoop(0.3, 0.1), 0x8d6fb0, [0, 0.98, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(ball(12), SKIN, [0, 1.24, 0.06], [0.3, 0.29, 0.29]),
    part(ball(10), 0xd9d0e6, [0, 1.38, -0.06], [0.33, 0.28, 0.3]),
    ...[-1, 1].map((x) => part(ball(8), 0xe0607c, [x * 0.24, 1.72, -0.1], [0.22, 0.14, 0.09], [0, 0, x * 0.4])),
    ...eyes(1.24, 0.34, 0.1),
  ],
  bulim: () => [...CREATURE_SHAPES.bulim(), part(hoop(0.5, 0.09, 18), COLORS.wine, [0, 0.42, 0], [1, 1, 1], [Math.PI / 2, 0, 0])],
};

// ---------------------------------------------------------------- shadows

/** What the low sun sees of somebody, in units: how high he is, and half of his width from the feet to the top. */
type Outline = [high: number, wide: number[]];
const OUTLINES: Record<ResidentId, Outline> = {
  dedal: [1.9, [0.4, 0.55, 0.62, 0.58, 0.4, 0.43, 0.38, 0.2]],
  alfinete: [2.5, [0.44, 0.36, 0.22, 0.32, 0.18, 0.36, 0.3, 0.27, 0.25, 0.08]],
  retros: [2.1, [0.24, 0.6, 0.44, 0.46, 0.6, 0.34, 0.48, 0.3, 0.26]],
  botao: [1.4, [0.3, 0.36, 0.34, 0.28, 0.38, 0.56, 0.4]],
  fita: [1.8, [0.62, 0.56, 0.55, 0.46, 0.36, 0.36, 0.24]],
  bulim: [1, [0.36, 0.56, 0.62, 0.52, 0.32, 0.1]],
};
const ANVIL_OUTLINE: Outline = [BESIDE.y, [0.3, 0.25, 0.27, 0.46]];
/** How far a shadow goes for each unit of height. The one of a house goes farther: these would cross the square. */
const LONG = 1.3;

/** The shadow of each one on the blanket, longer than he is, and the dark at his feet. Nobody walks, so they are a single shape. */
function shadowShape(): THREE.BufferGeometry {
  const low = Math.hypot(LOW_SUN.x, LOW_SUN.z);
  const [right, back] = [-LOW_SUN.x / low, -LOW_SUN.z / low];
  const [at, colour, index]: number[][] = [[], [], []];
  /** A corner that far from the feet, away from the sun and across. left is how much of the light of the sky gets there. */
  const corner = (from: Vec, along: number, across: number, dark: number, left = 1) => {
    at.push(from.x + right * along - back * across, 0.05, from.z + back * along + right * across);
    colour.push(left, left, left, dark);
  };
  /** Rows of corners, joined. */
  const join = (first: number, rows: number, wide: number) => {
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < wide; i++) {
        const a = first + row * (wide + 1) + i;
        index.push(a, a + 1, a + wide + 1, a + 1, a + wide + 2, a + wide + 1);
      }
    }
  };
  const cast = (from: Vec, [high, outline]: Outline) => {
    const last = outline.length - 1;
    const rows = last * 4;
    join(at.length / 3, rows + 2, 3);
    for (let row = -1; row <= rows + 1; row++) {
      const t = Math.min(1, Math.max(0, row / rows));
      const i = Math.min(last - 1, Math.floor(t * last));
      const wide = THREE.MathUtils.lerp(outline[i], outline[i + 1], THREE.MathUtils.smoothstep(t * last - i, 0, 1));
      // The farther from the feet, the softer.
      const soft = 0.04 + 0.1 * t;
      const beyond = row < 0 ? -soft : row > rows ? soft : 0;
      const dark = beyond ? 0 : 1 - 0.25 * t;
      for (const [side, edge] of [[-1, 1], [-1, -1], [1, -1], [1, 1]]) {
        corner(from, t * high * LONG + beyond, side * Math.max(0, wide + edge * soft), edge > 0 ? 0 : dark);
      }
    }
    // Under him it is dark all around, whatever the sun does.
    const under = Math.max(...outline.slice(0, 3)) * 1.3;
    const rings = [[0, 0.8], [0.55, 0.7], [0.8, 0.28], [1, 0]];
    join(at.length / 3, rings.length - 1, 20);
    for (const [r, dark] of rings) {
      for (let k = 0; k <= 20; k++) corner(from, Math.cos((k / 20) * TAU) * r * under, Math.sin((k / 20) * TAU) * r * under, dark, 0.4);
    }
  };
  for (const id of RESIDENTS) cast(PLACE[id], OUTLINES[id]);
  cast(ANVIL, ANVIL_OUTLINE);
  const shape = new THREE.BufferGeometry();
  shape.setIndex(index);
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  return shape;
}

// ---------------------------------------------------------------- what is on the anvil

const HOT = new THREE.Color(0xff5208);
const GOLDEN = new THREE.Color(0xffc75a);
const TO_CAMERA = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));

/**
 * Mestre Dedal is drawn as if he stood this much ahead of the anvil, so that the hammer is seen
 * over it. Pictures have the depth of something that stands up straight, so the weapon, which is
 * solid, goes back this much to be between the two.
 */
const AHEAD = 0.25;
const BETWEEN = 0.5 - LIFT;

/** The weapon being forged: it lies with its flat to the camera and gets hotter with each blow. */
class OnTheAnvil {
  /** The anvil and the hammer are pictures, with the depth of one. */
  flat = false;
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private readonly shapes: Partial<Record<Fighter, THREE.BufferGeometry>> = {};
  private readonly basis = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  draw({ forge, classId }: VillageState, time: number): void {
    const weapon = forge?.weapon ?? (classId === 'aprendiz' ? undefined : classId);
    this.mesh.visible = forge !== null && weapon !== undefined;
    if (!forge || !weapon) return;
    this.mesh.geometry = this.shapes[weapon] ??= weaponShape(weapon);
    const { act, progress } = forge;
    const { mesh, material } = this;
    // How far up it goes, how much it is turned on the screen, and how it glows.
    let [high, turn, heat] = [0, 0, 0];
    material.emissive.copy(HOT);
    if (act === 'martela') {
      const blows = BLOWS.filter((at) => at <= progress);
      const since = progress - (blows.at(-1) ?? -1);
      heat = 0.16 * blows.length + 0.5 * Math.exp(-since * 30) + (blows.length === BLOWS.length ? 0.06 * Math.sin(time * 9) : 0);
      high = 0.05 * Math.exp(-since * 40) * Math.abs(Math.sin(since * 90));
    } else if (act === 'sucesso') {
      const up = 1 - (1 - Math.min(1, progress / 0.3)) ** 3;
      high = 1.15 * up + 0.04 * Math.sin(time * 5);
      turn = up * (Math.PI / 2) + 0.06 * Math.sin(time * 3);
      material.emissive.copy(GOLDEN);
      heat = 0.3 + 0.25 * Math.sin(time * 8) ** 2;
    } else {
      // It jumps, cold, and falls back askew.
      const t = Math.min(1, progress / 0.22);
      high = 4 * 0.35 * t * (1 - t);
      turn = -0.28 * t;
      heat = 0.45 * Math.max(0, 1 - progress * 6);
    }
    material.emissiveIntensity = heat;
    // Hot steel loses its own colour: added to it, the red would be pink.
    const own = act === 'falha' ? 1 - 0.35 * Math.min(1, progress * 4) : 1;
    if (act === 'sucesso') material.color.setScalar(1);
    else material.color.setRGB(own, own * (1 - 0.9 * heat), own * (1 - Math.min(1, 2.4 * heat)));
    const length = new THREE.Vector3(Math.cos(turn), Math.sin(turn) * TO_CAMERA.z, -Math.sin(turn) * TO_CAMERA.y);
    const front = new THREE.Vector3().crossVectors(length, TO_CAMERA);
    mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(new THREE.Vector3().crossVectors(length, front), length, front));
    mesh.position.set(ANVIL.x, ANVIL.y + 0.05 + high, ANVIL.z).addScaledVector(length, -MIDDLE[weapon]);
    if (act === 'sucesso') mesh.position.addScaledVector(TO_CAMERA, 1); // for everybody to see
    else if (this.flat && act === 'martela') mesh.position.addScaledVector(TO_CAMERA, -BETWEEN);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.material.dispose();
    for (const shape of Object.values(this.shapes)) shape.dispose();
  }
}
/** What of each weapon lies on the anvil, from where it is held. */
const MIDDLE: Record<Fighter, number> = { espadachim: 0.72, mago: 0.4, arqueiro: 0 };

// ---------------------------------------------------------------- everybody

/** Somebody made of shapes until his pictures arrive. ahead is how much nearer to the camera he seems to stand. */
type Resident = { id: ResidentId; pos: Vec; facing: Facing; shape: THREE.Mesh; ahead: number; tint: THREE.Color; art?: { batches: SpriteBatch[]; texture: THREE.Texture } };

/** The same pictures in the same place, for somebody who stands that much nearer to the camera. */
const nearer = (sheet: Sheet, ahead: number): Sheet => ({
  ...sheet, anchor: { x: sheet.anchor.x, y: sheet.anchor.y + (ahead * Math.sin(TILT)) / sheet.unitsPerFrame },
});

export function createResidents(
  scene: THREE.Scene,
  renderer: Pick<THREE.WebGLRenderer, 'initTexture' | 'getContext'>,
  load: (picture: Picture, upload: (texture: THREE.Texture) => void) => Promise<SheetArt> = loadSheet,
) {
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  // It takes from the blanket what the shadows of the houses take, and leaves its pattern.
  const shade = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.33, 0.43, 0.77), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.MultiplyBlending, premultipliedAlpha: true,
  });
  const shadows = new THREE.Mesh(shadowShape(), shade);
  shadows.renderOrder = 1;
  shadows.frustumCulled = false;
  const block = new THREE.Mesh(mergeGeometries(anvilShape()), solid);
  block.position.set(ANVIL.x, 0, ANVIL.z);
  scene.add(shadows, block);
  const forged = new OnTheAnvil(scene);
  const people: Resident[] = RESIDENTS.map((id) => {
    const shape = new THREE.Mesh(mergeGeometries(SHAPES[id]()), solid);
    scene.add(shape);
    return { id, pos: PLACE[id], facing: 0, shape, ahead: id === 'dedal' ? AHEAD : 0, tint: new THREE.Color(1, 1, 1) };
  });
  const spot: Vec = { x: 0, z: 0 };
  let time = 0;
  let speaker: PlaceId | null = null;
  let spokeAt = 0;
  let gone = false;

  async function dress(person: Resident): Promise<void> {
    const { sheet, texture } = await load(PICTURES[person.id], (ready) => gone || renderer.initTexture(ready));
    if (gone) {
      texture.dispose();
      return;
    }
    const batchOf = (ahead: number) => {
      const material = creatureMaterial(texture, renderer.getContext().getContextAttributes()?.antialias ?? false);
      material.uniforms.tint.value = person.tint;
      return new SpriteBatch(scene, nearer(sheet, ahead), 1, material);
    };
    person.art = { batches: [batchOf(person.ahead)], texture };
    person.shape.visible = false;
    if (person.id !== 'dedal') return;
    // The anvil has a picture of its own in his sheet, and never moves.
    const anvil = batchOf(0);
    const [picture] = PICTURES.dedal[1].acts.bigorna;
    anvil.begin();
    anvil.add(person.pos, Math.floor(picture / sheet.frames), picture % sheet.frames, 0, 1);
    anvil.end();
    person.art.batches.push(anvil);
    block.visible = false;
    forged.flat = true;
  }

  /** With the pictures of everybody, or with what arrived. */
  const ready = Promise.allSettled(people.map(dress)).then((results) => {
    const failed = results.filter((result) => result.status === 'rejected');
    if (failed.length) console.warn('Moradores fora do ar, seguem as formas:', failed[0].reason);
  });

  function show({ shape, art, ahead, facing, id, pos }: Resident, { strip, frame, tall, roll, hop }: Act): void {
    const wide = 1 / Math.sqrt(tall);
    if (art) {
      const [, { frames, acts }] = PICTURES[id];
      const picture = (acts[strip]?.[0] ?? 0) + frame;
      // Flat to the camera, going up is the same as going away.
      spot.x = pos.x;
      spot.z = pos.z + ahead - hop / Math.tan(TILT);
      const [batch] = art.batches;
      batch.roll = roll;
      batch.begin();
      batch.add(spot, Math.floor(picture / frames), picture % frames, 0, wide, tall);
      batch.end();
      return;
    }
    shape.position.set(pos.x, hop, pos.z);
    shape.rotation.set(0, facing === 7 ? -TAU / 8 : (facing * TAU) / 8, -roll, 'YXZ');
    shape.scale.set(wide, tall, wide);
  }

  return {
    ready,
    /** How high something must be to stay over the head of each one. */
    top: Object.fromEntries(PLACES.map(({ id }) => [id, PICTURES[id as ResidentId]?.[1].top ?? 0])) as Record<PlaceId, number>,
    /** The light over their pictures, multiplied: the same for everybody, or what reaches the place of each one. */
    tint(light: THREE.Color | ((x: number, z: number, out: THREE.Color) => void)): void {
      for (const { pos, tint } of people) {
        if (light instanceof THREE.Color) tint.copy(light);
        else light(pos.x, pos.z, tint);
      }
    },
    /** Once in each picture of the village. */
    draw(state: VillageState, dt: number, hero: Vec): void {
      time += dt;
      if (state.talking !== speaker) {
        speaker = state.talking;
        spokeAt = time;
      }
      for (const person of people) {
        const { id, pos } = person;
        // Every eye is on the anvil while there is a weapon on it.
        if (!state.forge) person.facing = facingTo(pos, hero, person.facing);
        else person.facing = id === 'dedal' ? 0 : ANVIL.x > pos.x ? 1 : 7;
        show(person, actOf(id, person.facing, time, speaker === id ? time - spokeAt : null, state, PICTURES[id][1].acts));
      }
      forged.draw(state, time);
    },
    /** Leaves the scene with everything it has in the graphics card. */
    dispose(): void {
      gone = true;
      for (const { shape, art } of people) {
        shape.removeFromParent();
        shape.geometry.dispose();
        for (const batch of art?.batches ?? []) batch.dispose();
        art?.texture.dispose();
      }
      for (const mesh of [shadows, block]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      forged.dispose();
      solid.dispose();
      shade.dispose();
    },
  };
}
