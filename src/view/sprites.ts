import * as THREE from 'three';
import type { Sheet } from '../../scripts/bake/layout.mjs';
import bulimSheet from '../assets/bulim.json';
import bulimPicture from '../assets/bulim.png';
import attackSheet from '../assets/heroi-atacar.json';
import attackPicture from '../assets/heroi-atacar.png';
import runSheet from '../assets/heroi-correr.json';
import runPicture from '../assets/heroi-correr.png';
import idleSheet from '../assets/heroi-parado.json';
import idlePicture from '../assets/heroi-parado.png';
import { HERO } from '../sim/data';
import type { ClassId, Vec } from '../sim/types';
import { CLASS_COLORS, TAU } from './shapes';

// Drawing from sprite sheets. What a sheet is and how it was photographed is described at the
// top of scripts/bake/layout.mjs.

/** Tilt of the camera over the ground, the same one the sheets were photographed with. */
export const TILT = (50 * Math.PI) / 180;

const DIRECTIONS = 8;
/** How far past the border between two directions a heading must go to change the picture. */
const HOLD = (6 * Math.PI) / 180;
const FPS = 10;
/** Pixels left out on each side of a frame, always empty, so that neighbours never show. */
const INSET = 2;
/** Sprites come this much closer to the camera, so that feet stay over shadows and glows. */
export const LIFT = 0.25;

/** Row of the sheet for a heading of atan2(x, z). previous is the row in use, or -1. */
export function directionIndex(heading: number, previous: number): number {
  const turns = (heading / TAU) * DIRECTIONS;
  if (previous >= 0) {
    const away = turns - previous;
    const distance = Math.abs(away - Math.round(away / DIRECTIONS) * DIRECTIONS);
    if (distance < 0.5 + (HOLD / TAU) * DIRECTIONS) return previous;
  }
  return ((Math.round(turns) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
}

/** Column of the sheet for a movement that repeats and has been going on for age seconds. */
export function frameIndex(age: number, frames: number): number {
  const frame = Math.floor(age * FPS) % frames;
  return frame >= 0 ? frame : frame + frames || 0; // || 0 is for ages that are not numbers
}

/** Art that arrives after the match began, or never. Without it, the shapes stay. */
export class SpriteSource<T> {
  /** What was loaded, even while switched off. */
  loaded: T | undefined;
  private wanted = false;
  private loading = false;
  private failed = false;

  constructor(private readonly load: () => Promise<T>) {}

  get enabled(): boolean {
    return this.wanted;
  }

  /** Switching on after a failure tries again. */
  set enabled(value: boolean) {
    this.wanted = value;
    if (!value || this.loaded || this.loading) return;
    this.loading = true;
    this.failed = false;
    this.load()
      .then((art) => (this.loaded = art))
      .catch((error) => {
        this.failed = true;
        console.warn('Sprites fora do ar, seguem as formas:', error);
      })
      .finally(() => (this.loading = false));
  }

  /** What to draw with now; undefined means the shapes. */
  get current(): T | undefined {
    return this.wanted ? this.loaded : undefined;
  }

  /** What is drawn now. While it loads and when it failed, that is the shape. */
  get state(): 'shape' | 'loading' | 'failed' | 'sprite' {
    if (!this.wanted) return 'shape';
    if (this.loaded) return 'sprite';
    return this.failed ? 'failed' : 'loading';
  }
}

export type SheetArt = { sheet: Sheet; texture: THREE.Texture };

/** prepare sends the picture to the graphics card, so that its first use does not stutter. */
async function loadSheet(url: string, sheet: unknown, prepare: (t: THREE.Texture) => void): Promise<SheetArt> {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  await (texture.image as HTMLImageElement).decode();
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // the first row of the picture is direction 0
  prepare(texture);
  return { sheet: sheet as Sheet, texture };
}

export const loadBulim = (prepare: (t: THREE.Texture) => void) => loadSheet(bulimPicture, bulimSheet, prepare);

export async function loadHero(prepare: (t: THREE.Texture) => void): Promise<Record<HeroSheet, SheetArt>> {
  const [parado, correr, atacar] = await Promise.all([
    loadSheet(idlePicture, idleSheet, prepare),
    loadSheet(runPicture, runSheet, prepare),
    loadSheet(attackPicture, attackSheet, prepare),
  ]);
  return { parado, correr, atacar };
}

const VERTEX = /* glsl */ `
  uniform float roll;
  attribute float nearer;
  attribute vec4 place; // x and z on the ground, width and height
  attribute vec3 look;  // corner of the frame in the sheet, flash
  varying vec2 vUv;
  varying float vFlash;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv + look.xy;
    vFlash = look.z;
    vec4 mvPosition = viewMatrix * vec4(place.x, 0.0, place.y, 1.0);
    vec2 corner = position.xy * place.zw;
    mvPosition.xy += mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * corner;
    gl_Position = projectionMatrix * mvPosition;
    // Flat to the camera, but with the depth of something standing on the ground.
    #ifdef HERO
      float lift = 0.0; // nothing on the ground is drawn after him, and his weapon goes around him
    #else
      float lift = ${LIFT.toFixed(2)};
    #endif
    vec4 standing = projectionMatrix * (mvPosition + vec4(0.0, 0.0, nearer * place.w + lift, 0.0));
    gl_Position.z = standing.z / standing.w * gl_Position.w;
    #include <fog_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  varying vec2 vUv;
  varying float vFlash;
  #include <common>
  #include <fog_pars_fragment>
  #ifdef HERO
    uniform vec3 cap;
    uniform vec3 scarf;
    uniform bool dressed;
    const vec3 LIGHT = vec3(0.2126, 0.7152, 0.0722);
    // Skin, coat, boots and gloves share one hue. The cap is the only thing with more green and
    // blue than red, even in its shadows, and the scarf the only one with almost no green under
    // its red.
    vec3 dress(vec3 c) {
      float shade = dot(c, LIGHT);
      float isCap = smoothstep(0.24, 0.36, (min(c.g, c.b) - c.r) / max(max(c.g, c.b), 0.0001));
      float isScarf = smoothstep(0.21, 0.13, c.g / max(c.r, 0.0001)) * smoothstep(0.004, 0.02, c.r);
      return mix(mix(c, cap * shade, isCap), scarf * shade, isScarf);
    }
  #endif
  void main() {
    vec4 texel = texture2D(map, vUv, -0.5); // a little sharper than the size asks for
    #ifdef HERO
      if (texel.a < 0.02) discard;
      if (dressed) texel.rgb = dress(texel.rgb);
    #else
      #ifdef ALPHA_TO_COVERAGE
        // The share of the pixel that is covered, for the antialiasing of the screen.
        texel.a = (texel.a - 0.5) / max(fwidth(texel.a), 0.0001) + 0.5;
        if (texel.a <= 0.0) discard;
      #else
        if (texel.a < 0.5) discard;
      #endif
    #endif
    gl_FragColor = vec4(mix(texel.rgb * tint, vec3(1.0), vFlash), min(texel.a, 1.0));
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function spriteMaterial(texture: THREE.Texture, settings: THREE.ShaderMaterialParameters): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: texture },
      tint: { value: new THREE.Color(1, 1, 1) },
      roll: { value: 0 },
    },
    fog: true,
    ...settings,
  });
}

/**
 * Creatures are cut out by alpha and write depth, so they need no sorting: whoever stands in
 * front hides the others, sprite or shape. On an antialiased screen, alpha says how much of
 * each pixel is covered and the edges are soft; otherwise they are cut in the middle.
 */
export function creatureMaterial(texture: THREE.Texture, antialiased: boolean): THREE.ShaderMaterial {
  return spriteMaterial(texture, {
    alphaToCoverage: antialiased,
    // The colour replaces what is behind, but the alpha of the screen stays: below 1, the page
    // would shine through the outline.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/**
 * The square of a frame around its ground point, facing the camera. nearer is how much closer
 * to the camera each corner would be if the picture were standing up above that point and
 * lying on the ground below it.
 */
function spriteGeometry({ frame, frames, unitsPerFrame, anchor }: Sheet, max: number): THREE.InstancedBufferGeometry {
  const inset = INSET / frame;
  const positions: number[] = [];
  const uvs: number[] = [];
  const nearer: number[] = [];
  for (const v of [inset, anchor.y, 1 - inset]) {
    for (const u of [inset, 1 - inset]) {
      const up = (anchor.y - v) * unitsPerFrame;
      positions.push((u - anchor.x) * unitsPerFrame, up, 0);
      uvs.push(u / frames, v / DIRECTIONS);
      nearer.push(up > 0 ? up * Math.tan(TILT) : -up / Math.tan(TILT));
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('nearer', new THREE.Float32BufferAttribute(nearer, 1));
  for (const [name, size] of [['place', 4], ['look', 3]] as const) {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
    geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
  }
  return geometry;
}

/** Everything drawn from one sheet, in one draw call. Emptied and filled again every frame. */
export class SpriteBatch {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;
  /** Frames of each direction. */
  readonly frames: number;
  private count = 0;

  constructor(
    scene: THREE.Scene,
    sheet: Sheet,
    private readonly max: number,
    material: THREE.ShaderMaterial,
    beforeDrawing?: () => void,
  ) {
    const geometry = spriteGeometry(sheet, max);
    this.frames = sheet.frames;
    this.place = geometry.getAttribute('place') as THREE.BufferAttribute;
    this.look = geometry.getAttribute('look') as THREE.BufferAttribute;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    if (material.transparent) this.mesh.renderOrder = HERO_ORDER;
    if (beforeDrawing) this.mesh.onBeforeRender = beforeDrawing;
    scene.add(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }

  /** flash goes from 0 (its own colours) to 1 (white). tall is the height, when it is not the same as the width. */
  add(pos: Vec, direction: number, frame: number, flash: number, scale: number, tall = scale): void {
    if (this.count >= this.max) return;
    // Seen from above, a squashed body still shows its width: this is how high a ball would look.
    const height = Math.hypot(tall * Math.cos(TILT), scale * Math.sin(TILT));
    this.place.setXYZW(this.count, pos.x, pos.z, scale, height);
    this.look.setXYZ(this.count, frame / this.frames, direction / DIRECTIONS, flash);
    this.count++;
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- hero

export type HeroSheet = 'parado' | 'correr' | 'atacar';

/** The hero is drawn after everything else, so that a crowd never hides him. */
export const HERO_ORDER = 10;
/**
 * Frames per second. The run is for the walking speed the hero starts with, and goes 1.5 times
 * as fast as it was recorded: feet that kept up with the ground would need 1.8, which looks frantic.
 */
const HERO_FPS: Record<HeroSheet, number> = { parado: 4, correr: 28, atacar: 22 };
const HERO_SHEETS: HeroSheet[] = ['parado', 'correr', 'atacar'];

/** Average brightness of the cap and of the scarf in the sheets, which the new colours replace. */
const CAP_SHADE = 0.125;
const SCARF_SHADE = 0.095;

type Triple = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);
/** Fallen, the hero lies on his side, with the middle of the body where he stood. */
const FALLEN_ROLL = 1.45;
const FALLEN_SHIFT = 0.55;

/**
 * The right hand in each frame, for a hero that faces +z with his feet on 0: the places that
 * npm run sprites prints with --joint R_Hand. New sheets of the hero need new places.
 */
const HAND_AT: Record<HeroSheet, Triple[]> = {
  parado: [[-0.34, 0.78, 0.08]],
  correr: [
    [-0.33, 0.78, 0.18],
    [-0.31, 0.87, 0.29],
    [-0.30, 1.02, 0.34],
    [-0.27, 1.11, 0.33],
    [-0.25, 1.05, 0.36],
    [-0.28, 0.93, 0.31],
    [-0.35, 0.87, 0.18],
    [-0.39, 0.91, 0.04],
    [-0.40, 0.96, -0.04],
    [-0.41, 0.98, -0.06],
    [-0.41, 0.93, -0.01],
    [-0.39, 0.87, 0.09],
  ],
  atacar: [
    [0.16, 1.02, 0.51],
    [0.16, 1.20, 0.50],
    [0.11, 1.32, 0.50],
    [0.04, 1.35, 0.53],
    [-0.05, 1.22, 0.63],
    [-0.21, 0.76, 0.59],
  ],
};
/**
 * Frames of the blow that each class shows. The whole movement ends bent over the ground, which
 * suits a lantern and a sword but not who shoots from afar. The sword lands with the blow.
 */
const ATTACK_FRAMES: Record<ClassId, number[]> = {
  aprendiz: [0, 1, 2, 3, 4, 5],
  espadachim: [3, 4, 5, 5, 4],
  mago: [1, 2, 3, 3, 2, 1],
  arqueiro: [0, 0, 0, 0, 0, 0],
};

/** Chooses the picture of the hero from what he is doing. */
export class HeroMotion {
  private sheet: HeroSheet = 'parado';
  private at = 0;
  private blow = ATTACK_FRAMES.aprendiz;

  /** frames has the number of frames of each sheet. */
  constructor(private readonly frames: Record<HeroSheet, number>) {}

  /**
   * A basic attack went out. Returns whether it shows: walking it does not, because its feet are
   * planted and would slide.
   */
  attack(speed: number, classId: ClassId): boolean {
    if (speed > 0) return false;
    this.blow = ATTACK_FRAMES[classId];
    this.start('atacar');
    return true;
  }

  get attacking(): boolean {
    return this.sheet === 'atacar';
  }

  /** speed is how fast the hero is really moving, in units per second. */
  update(dt: number, speed: number): { sheet: HeroSheet; frame: number } {
    if (speed > 0) {
      if (this.sheet !== 'correr') this.start('correr');
    } else if (this.sheet === 'correr' || (this.attacking && this.at >= this.blow.length)) {
      this.start('parado');
    }
    const frames = this.frames[this.sheet];
    const at = Math.floor(this.at);
    const shown = { sheet: this.sheet, frame: this.attacking ? this.blow[at] : at % frames };
    this.at += dt * HERO_FPS[this.sheet] * (this.sheet === 'correr' ? speed / HERO.speed : 1);
    if (!this.attacking) this.at %= frames;
    return shown;
  }

  /** Forgets the previous match. */
  reset(): void {
    this.start('parado');
  }

  private start(sheet: HeroSheet): void {
    this.sheet = sheet;
    this.at = 0;
  }
}

/**
 * Blended with soft edges over the rest of the world, whose depth is forgotten first. His own
 * depth is written, for the weapon that is drawn around him.
 */
function heroMaterial(texture: THREE.Texture, look: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  const material = spriteMaterial(texture, {
    defines: { HERO: '' }, transparent: true,
  });
  Object.assign(material.uniforms, look); // the same objects in every sheet
  return material;
}

/** The hero made of sprites, without what he carries. */
export class HeroSprite {
  /** The hand that carries, in the world. */
  readonly hand = new THREE.Vector3();
  /** Heading of the picture in use, which is one of 8. */
  yaw = 0;
  private readonly batches: Record<HeroSheet, SpriteBatch>;
  private readonly motion: HeroMotion;
  private direction = 0;
  private readonly look = {
    tint: { value: new THREE.Color() },
    roll: { value: 0 },
    dressed: { value: false },
    cap: { value: new THREE.Color() },
    scarf: { value: new THREE.Color() },
  };

  /** renderer is only asked to forget the depth of the world, so that no creature hides the hero. */
  constructor(scene: THREE.Scene, art: Record<HeroSheet, SheetArt>, renderer: { clearDepth(): void }) {
    const perSheet = <V>(make: (name: HeroSheet) => V) =>
      Object.fromEntries(HERO_SHEETS.map((name) => [name, make(name)])) as Record<HeroSheet, V>;
    this.batches = perSheet((name) => {
      const material = heroMaterial(art[name].texture, this.look);
      return new SpriteBatch(scene, art[name].sheet, 1, material, () => renderer.clearDepth());
    });
    this.motion = new HeroMotion(perSheet((name) => art[name].sheet.frames));
    this.hide();
  }

  hide(): void {
    for (const name of HERO_SHEETS) {
      this.batches[name].begin();
      this.batches[name].end();
    }
  }

  /** Forgets the previous match. */
  reset(): void {
    this.motion.reset();
    this.direction = 0;
  }

  /** A basic attack went out. Returns whether the hero will be seen giving it. */
  attack(speed: number, classId: ClassId): boolean {
    return this.motion.attack(speed, classId);
  }

  draw(
    dt: number,
    hero: { pos: Vec; yaw: number; speed: number; flash: number; classId: ClassId; fallen: boolean },
  ): void {
    this.hide();
    const { pos, flash, fallen, classId } = hero;
    this.direction = directionIndex(hero.yaw, this.direction);
    const { sheet, frame }: { sheet: HeroSheet; frame: number } = fallen
      ? { sheet: 'parado', frame: 0 }
      : this.motion.update(dt, hero.speed);
    this.look.tint.value.setRGB(1 + flash * 3, 1 - flash * 0.5, 1 - flash * 0.5);
    this.look.roll.value = fallen ? FALLEN_ROLL : 0;
    // The pictures already have the colours of the Aprendiz.
    this.look.dressed.value = classId !== 'aprendiz';
    this.look.cap.value.set(CLASS_COLORS[classId].cap).multiplyScalar(1 / CAP_SHADE);
    this.look.scarf.value.set(CLASS_COLORS[classId].scarf).multiplyScalar(1 / SCARF_SHADE);
    const batch = this.batches[sheet];
    batch.add(fallen ? { x: pos.x + FALLEN_SHIFT, z: pos.z } : pos, this.direction, frame, 0, 1);
    batch.end();

    const places = HAND_AT[sheet];
    this.yaw = (this.direction * TAU) / DIRECTIONS;
    this.hand.set(...places[frame % places.length]).applyAxisAngle(UP, this.yaw).add({ x: pos.x, y: 0, z: pos.z });
  }
}
