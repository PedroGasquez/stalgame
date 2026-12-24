import * as THREE from 'three';
import type { Sheet } from '../../scripts/bake/layout.mjs';
import apprenticeAttack from '../assets/aprendiz-atacar.json';
import apprenticeAttackPicture from '../assets/aprendiz-atacar.webp';
import apprenticeRun from '../assets/aprendiz-correr.json';
import apprenticeRunPicture from '../assets/aprendiz-correr.webp';
import apprenticeIdle from '../assets/aprendiz-parado.json';
import apprenticeIdlePicture from '../assets/aprendiz-parado.webp';
import archerAttack from '../assets/arqueiro-atacar.json';
import archerAttackPicture from '../assets/arqueiro-atacar.webp';
import archerRun from '../assets/arqueiro-correr.json';
import archerRunPicture from '../assets/arqueiro-correr.webp';
import archerIdle from '../assets/arqueiro-parado.json';
import archerIdlePicture from '../assets/arqueiro-parado.webp';
import bulimSheet from '../assets/bulim.json';
import bulimPicture from '../assets/bulim.webp';
import swordsmanAttack from '../assets/espadachim-atacar.json';
import swordsmanAttackPicture from '../assets/espadachim-atacar.webp';
import swordsmanRun from '../assets/espadachim-correr.json';
import swordsmanRunPicture from '../assets/espadachim-correr.webp';
import swordsmanIdle from '../assets/espadachim-parado.json';
import swordsmanIdlePicture from '../assets/espadachim-parado.webp';
import mageAttack from '../assets/mago-atacar.json';
import mageAttackPicture from '../assets/mago-atacar.webp';
import mageRun from '../assets/mago-correr.json';
import mageRunPicture from '../assets/mago-correr.webp';
import mageIdle from '../assets/mago-parado.json';
import mageIdlePicture from '../assets/mago-parado.webp';
import noveloSheet from '../assets/novelo.json';
import noveloPicture from '../assets/novelo.webp';
import relojimSheet from '../assets/relojim.json';
import relojimPicture from '../assets/relojim.webp';
import lebreSheet from '../assets/lebre.json';
import lebrePicture from '../assets/lebre.webp';
import lebreLeapSheet from '../assets/lebre-salto.json';
import lebreLeapPicture from '../assets/lebre-salto.webp';
import sopeiraSheet from '../assets/sopeira.json';
import sopeiraPicture from '../assets/sopeira.webp';
import valeteSheet from '../assets/valete.json';
import valetePicture from '../assets/valete.webp';
import valeteBlowSheet from '../assets/valete-golpe.json';
import valeteBlowPicture from '../assets/valete-golpe.webp';
import { ENEMIES } from '../sim/data';
import type { ClassId, Enemy, HordeKind, Vec } from '../sim/types';
import { CLASS_COLORS, TAU } from './shapes';

// Drawing from sprite sheets. What a sheet is and how it was photographed is described at the
// top of scripts/bake/layout.mjs.

/** Tilt of the camera over the ground, the same one the sheets were photographed with. */
export const TILT = (50 * Math.PI) / 180;

export const DIRECTIONS = 8;
/** How far past the border between two directions a heading must go to change the picture. */
const HOLD = (6 * Math.PI) / 180;
/** Pixels left out on each side of a frame, always empty, so that neighbours never show. */
export const INSET = 2;
/** Sprites come this much closer to the camera, so that feet stay over shadows and glows. */
export const LIFT = 0.25;
/** But this one stands on legs far from its middle, and what is drawn on the ground (WADE in marks.ts) would cut it in half. */
export const liftOf = (kind: HordeKind) => (kind === 'sopeira' ? 0.82 : LIFT);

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

type Upload = (texture: THREE.Texture) => void;

/** Unpacks a picture away from the thread that draws. Unpacked, it takes far more memory. */
export const unpack = (texture: THREE.Texture) => (texture.image as HTMLImageElement | null)?.decode();

/**
 * Downloads a picture. upload also sends it to the graphics card, so that its first use does not
 * stutter; without it, the picture stays packed.
 */
export async function loadSheet([url, sheet]: Picture, upload?: Upload): Promise<SheetArt> {
  const texture = await new THREE.TextureLoader().loadAsync(url);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // the first row of the picture is direction 0
  if (upload) {
    await unpack(texture);
    upload(texture);
  }
  return { sheet: sheet as Sheet, texture };
}

/** Address of a picture and what the bake wrote about it. */
export type Picture = [url: string, sheet: unknown];

/** A line of light around a creature: of gold for the crowned ones, violet for those that Dona Fiapo pulls. */
export const RIM = { none: 0, gold: 1, thread: 2 } as const;
/** How wide it is, in pixels of the sheet. Every frame has room for it, but at its widest. */
const RIM_WIDTH = 2.4;

const VERTEX = /* glsl */ `
  uniform float roll;
  uniform float lift;
  attribute float nearer;
  attribute vec4 place; // x and z on the ground, width and height
  attribute vec3 look;  // corner of the frame in the sheet, flash
  attribute vec2 more;  // units above the ground, rim
  varying vec2 vUv;
  varying float vFlash;
  flat varying float vRim;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv + look.xy;
    vFlash = look.z;
    vRim = more.y;
    vec4 mvPosition = viewMatrix * vec4(place.x, more.x, place.y, 1.0);
    vec2 corner = position.xy * place.zw;
    mvPosition.xy += mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * corner;
    gl_Position = projectionMatrix * mvPosition;
    // Flat to the camera, but with the depth of something standing on the ground.
    #ifdef HERO
      float closer = 0.0; // nothing on the ground is drawn after him, and his weapon goes around him
    #else
      float closer = lift;
    #endif
    vec4 standing = projectionMatrix * (mvPosition + vec4(0.0, 0.0, nearer * place.w + closer, 0.0));
    gl_Position.z = standing.z / standing.w * gl_Position.w;
    #include <fog_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  uniform vec2 rim;
  varying vec2 vUv;
  varying float vFlash;
  flat varying float vRim;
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
      if (vRim > 0.5) {
        float around = 0.0;
        for (int i = 0; i < 8; i++) {
          float angle = float(i) * 0.7853982;
          around = max(around, texture2D(map, vUv + rim * vec2(cos(angle), sin(angle)), -0.5).a);
        }
        vec3 light = vRim > 1.5 ? vec3(0.56, 0.16, 0.95) : vec3(1.0, 0.62, 0.08);
        texel = vec4(mix(light, texel.rgb, smoothstep(0.4, 0.7, texel.a)), max(texel.a, around));
      }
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
      lift: { value: LIFT },
      rim: { value: new THREE.Vector2() },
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
export function creatureMaterial(texture: THREE.Texture, antialiased: boolean, lift = LIFT): THREE.ShaderMaterial {
  const material = spriteMaterial(texture, {
    alphaToCoverage: antialiased,
    side: THREE.DoubleSide, // some are in a mirror
    // The colour replaces what is behind, but the alpha of the screen stays: below 1, the page
    // would shine through the outline.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  material.uniforms.lift.value = lift;
  return material;
}

/**
 * The square of a frame around its ground point, facing the camera. nearer is how much closer
 * to the camera each corner would be if the picture were standing up above that point and
 * lying on the ground below it.
 */
function spriteGeometry({ frame, frames, directions, unitsPerFrame, anchor }: Sheet, max: number): THREE.InstancedBufferGeometry {
  const inset = INSET / frame;
  const positions: number[] = [];
  const uvs: number[] = [];
  const nearer: number[] = [];
  for (const v of [inset, anchor.y, 1 - inset]) {
    for (const u of [inset, 1 - inset]) {
      const up = (anchor.y - v) * unitsPerFrame;
      positions.push((u - anchor.x) * unitsPerFrame, up, 0);
      uvs.push(u / frames, v / directions);
      nearer.push(up > 0 ? up * Math.tan(TILT) : -up / Math.tan(TILT));
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('nearer', new THREE.Float32BufferAttribute(nearer, 1));
  for (const [name, size] of [['place', 4], ['look', 3], ['more', 2]] as const) {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
    geometry.setAttribute(name, attribute.setUsage(THREE.DynamicDrawUsage));
  }
  return geometry;
}

/** Everything drawn from one sheet, in one draw call. Emptied and filled again every frame. direction is its row. */
export class SpriteBatch {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;
  private readonly more: THREE.BufferAttribute;
  private readonly frames: number;
  private readonly rows: number;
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
    this.rows = sheet.directions;
    this.place = geometry.getAttribute('place') as THREE.BufferAttribute;
    this.look = geometry.getAttribute('look') as THREE.BufferAttribute;
    this.more = geometry.getAttribute('more') as THREE.BufferAttribute;
    const wide = RIM_WIDTH / sheet.frame;
    material.uniforms.rim.value.set(wide / sheet.frames, wide / sheet.directions);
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

  /** Radians that everything in it leans on the screen, to the left, around the point on the ground. */
  set roll(value: number) {
    this.mesh.material.uniforms.roll.value = value;
  }

  /**
   * A sheet that ends at the direction that looks away is of somebody with two equal sides: those of the other one are
   * in a mirror. flash goes from 0 (its own colours) to 1 (white). tall is the height, when it is not the same as the width,
   * high how far it is above the ground and rim one of RIM.
   */
  add(pos: Vec, direction: number, frame: number, flash: number, scale: number, tall = scale, high = 0, rim: number = RIM.none): void {
    if (this.count >= this.max) return;
    // Seen from above, a squashed body still shows its width: this is how high a ball would look.
    const height = Math.hypot(tall * Math.cos(TILT), scale * Math.sin(TILT));
    const mirrored = direction >= this.rows;
    this.place.setXYZW(this.count, pos.x, pos.z, mirrored ? -scale : scale, height);
    this.look.setXYZ(this.count, frame / this.frames, (mirrored ? DIRECTIONS - direction : direction) / this.rows, flash);
    this.more.setXY(this.count, high, rim);
    this.count++;
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
    this.more.needsUpdate = true;
  }

  /** Leaves the scene and gives back what it has in the graphics card, but the picture is of who brought it. */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ---------------------------------------------------------------- creatures

/** Those of the torn deck may have two: the walk and the blow. */
const CREATURES: Record<HordeKind, Picture[]> = {
  bulim: [[bulimPicture, bulimSheet]],
  novelo: [[noveloPicture, noveloSheet]],
  relojim: [[relojimPicture, relojimSheet]],
  valete: [[valetePicture, valeteSheet], [valeteBlowPicture, valeteBlowSheet]],
  lebre: [[lebrePicture, lebreSheet], [lebreLeapPicture, lebreLeapSheet]],
  sopeira: [[sopeiraPicture, sopeiraSheet]],
};

export const loadCreature = (kind: HordeKind, upload?: Upload): Promise<SheetArt[]> =>
  Promise.all(CREATURES[kind].map((picture) => loadSheet(picture, upload)));

/**
 * A walk in a sheet: its columns, from the first one, and how many it shows per second. The
 * columns in blink exist again, with closed eyes, from the column closed on.
 */
type Walk = { from: number; frames: number; fps: number; blink?: { at: number; frames: number; closed: number } };

const MARCH: Walk = { from: 0, frames: 8, fps: 16 };
const STROLL: Walk = { from: 8, frames: 8, fps: 9, blink: { at: 3, frames: 3, closed: 16 } };
const HOP: Walk = { from: 0, frames: 8, fps: 24, blink: { at: 3, frames: 3, closed: 8 } };
/** The Relojim winds itself up in the first columns, shakes in two of them and then runs. */
const WIND = { frames: 6, shaking: 0.3, shake: 6, shakeFps: 20 };
const DASH: Walk = { from: 8, frames: 6, fps: 30 };

function walkFrame({ from, frames, fps, blink }: Walk, id: number, t: number): number {
  // Each creature is at a moment of its own, and blinks at some turns of the walk.
  const at = Math.floor(t * fps + id * 3.7);
  const frame = at % frames;
  const turn = Math.floor(at / frames);
  if (blink && (turn * 5 + id * 3) % 7 === 0 && frame >= blink.at && frame < blink.at + blink.frames) {
    return blink.closed + frame - blink.at;
  }
  return from + frame;
}

/** Column of its sheet for a creature that has lived age seconds. */
export function creatureFrame({ kind, id, calm }: Pick<Enemy, 'kind' | 'id' | 'calm'>, age: number): number {
  const t = age > 0 && age < Infinity ? age : 0;
  if (kind === 'bulim') return walkFrame(calm ? STROLL : MARCH, id, t);
  if (kind === 'novelo') return walkFrame(HOP, id, t);
  const { rest, dash } = ENEMIES[kind];
  const cycle = t % (rest + dash);
  if (cycle >= rest) return DASH.from + (Math.floor((cycle - rest) * DASH.fps) % DASH.frames);
  const calmly = rest - WIND.shaking;
  if (cycle < calmly) return Math.floor((cycle / calmly) * WIND.frames);
  return WIND.shake + (Math.floor((cycle - calmly) * WIND.shakeFps) % 2);
}

// ---------------------------------------------------------------- hero

export type HeroSheet = 'parado' | 'correr' | 'atacar';
type Triple = [number, number, number];
/** hands has the right hand in each frame, for a hero that faces +z with his feet on 0. */
export type HeroPage = Sheet & { hands: Triple[]; top: number };
export type HeroArt = Record<HeroSheet, { sheet: HeroPage; texture: THREE.Texture }>;

const HERO_SHEETS: HeroSheet[] = ['parado', 'correr', 'atacar'];
const HERO_PICTURES: Record<ClassId, Record<HeroSheet, Picture>> = {
  aprendiz: {
    parado: [apprenticeIdlePicture, apprenticeIdle],
    correr: [apprenticeRunPicture, apprenticeRun],
    atacar: [apprenticeAttackPicture, apprenticeAttack],
  },
  espadachim: {
    parado: [swordsmanIdlePicture, swordsmanIdle],
    correr: [swordsmanRunPicture, swordsmanRun],
    atacar: [swordsmanAttackPicture, swordsmanAttack],
  },
  mago: {
    parado: [mageIdlePicture, mageIdle],
    correr: [mageRunPicture, mageRun],
    atacar: [mageAttackPicture, mageAttack],
  },
  arqueiro: {
    parado: [archerIdlePicture, archerIdle],
    correr: [archerRunPicture, archerRun],
    atacar: [archerAttackPicture, archerAttack],
  },
};

/** How high something must be to stay over the head of each class. */
export const HERO_TOP: Record<ClassId, number> = {
  aprendiz: apprenticeIdle.top, espadachim: swordsmanIdle.top, mago: mageIdle.top, arqueiro: archerIdle.top,
};

export async function loadHero(upload?: Upload, classId: ClassId = 'aprendiz'): Promise<HeroArt> {
  const pictures = HERO_PICTURES[classId];
  const [parado, correr, atacar] = await Promise.all(HERO_SHEETS.map((name) => loadSheet(pictures[name], upload)));
  return { parado, correr, atacar } as HeroArt;
}

/** The hero is drawn after everything else, so that a crowd never hides him. */
export const HERO_ORDER = 10;
/** Frames per second. The run has none: it follows the ground that goes by. */
const HERO_FPS: Record<Exclude<HeroSheet, 'correr'>, number> = { parado: 4, atacar: 22 };
/** What a whole turn of the run covers (STRIDE in scripts/bake/poses.mjs), so that feet do not slide. */
const STRIDE = 2.14;
/** Columns of the breathing, and those that exist again with closed eyes. */
const BREATHS = 6;
const CLOSED: Record<number, number> = { 2: 6, 5: 7 };
/** Part of the time of a column that a blink takes. */
const BLINK = 0.45;

/** Average brightness of the cap and of the scarf in the sheets, which the new colours replace. */
const CAP_SHADE = 0.125;
const SCARF_SHADE = 0.095;

const UP = new THREE.Vector3(0, 1, 0);
/** Fallen, the hero lies on his side, with the middle of the body where he stood. */
const FALLEN_ROLL = 1.45;
const FALLEN_SHIFT = 0.55;

const BLOW = [0, 1, 2, 3, 4, 5];
/** Seconds that the end of a blow stays. The Arqueiro keeps aiming until the next arrow. */
const STAY: Record<ClassId, number> = { aprendiz: 0, espadachim: 0.1, mago: 0, arqueiro: 0.9 };
/** Seconds that a standing Arqueiro aims after an arrow, and when his hand takes the string and ends pulling it. */
export const AIMING = BLOW.length / HERO_FPS.atacar + STAY.arqueiro;
export const STRING_TAKEN = [3 / HERO_FPS.atacar, 5 / HERO_FPS.atacar];

/** Chooses the picture of the hero from what he is doing. */
export class HeroMotion {
  private sheet: HeroSheet = 'parado';
  private at = 0;
  private blow = BLOW;
  private stay = 0;

  /**
   * A basic attack went out. side is 1, or -1 for a blow that comes back. Returns whether it
   * shows: walking it does not, because its feet are planted and would slide.
   */
  attack(speed: number, classId: ClassId, side: number): boolean {
    if (speed > 0) return false;
    this.blow = classId === 'espadachim' && side < 0 ? [...BLOW].reverse() : BLOW;
    this.stay = STAY[classId] * HERO_FPS.atacar;
    this.start('atacar');
    return true;
  }

  get attacking(): boolean {
    return this.sheet === 'atacar';
  }

  /** speed is how fast the hero is really moving, in units per second. */
  update(dt: number, speed: number, runFrames: number): { sheet: HeroSheet; frame: number } {
    if (speed > 0) {
      if (this.sheet !== 'correr') this.start('correr');
    } else if (this.sheet === 'correr' || (this.attacking && this.at >= this.blow.length + this.stay)) {
      this.start('parado');
    }
    const shown = { sheet: this.sheet, frame: this.frame(runFrames) };
    this.at += dt * (this.sheet === 'correr' ? (speed / STRIDE) * runFrames : HERO_FPS[this.sheet]);
    return shown;
  }

  /** Forgets the previous match. */
  reset(): void {
    this.start('parado');
  }

  private frame(runFrames: number): number {
    const at = Math.floor(this.at);
    if (this.attacking) return this.blow[Math.min(at, this.blow.length - 1)];
    if (this.sheet === 'correr') return at % runFrames;
    const frame = at % BREATHS;
    const breath = Math.floor(at / BREATHS);
    // One blink at every second breath, and now and then another one soon after.
    const blinks = frame === 2 ? breath % 2 === 1 : breath % 5 === 1;
    return blinks && frame in CLOSED && this.at % 1 < BLINK ? CLOSED[frame] : frame;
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

/** What the hero needs from the renderer: to forget the depth of the world and to receive pictures. */
type HeroRenderer = { clearDepth(): void; initTexture(texture: THREE.Texture): void };
type Clothes = { art: HeroArt; batches: Record<HeroSheet, SpriteBatch> };
const PATIENCE = 3;

/** The hero made of sprites, without what he carries. */
export class HeroSprite {
  /** The hand that carries, in the world. */
  readonly hand = new THREE.Vector3();
  /** Heading of the picture in use, which is one of 8. */
  yaw = 0;
  /** The light of the hour over his picture, multiplied. */
  readonly light = new THREE.Color(1, 1, 1);
  /** What was already brought. A class that is not here yet wears the Aprendiz's, dyed. */
  private readonly clothes: Partial<Record<ClassId, Clothes>> = {};
  private readonly coming = new Set<ClassId>();
  private wearing: ClassId = 'aprendiz';
  private chosen: ClassId | undefined;
  /** Seconds to wait before asking again for clothes that did not arrive. */
  private patience = 0;
  /** Pictures on their way to the graphics card, one in each drawing. */
  private readonly uploads: THREE.Texture[] = [];
  private readonly motion = new HeroMotion();
  private direction = 0;
  private readonly look = {
    tint: { value: new THREE.Color() },
    roll: { value: 0 },
    dressed: { value: false },
    cap: { value: new THREE.Color() },
    scarf: { value: new THREE.Color() },
  };

  /** art is of the Aprendiz. load brings the pictures of the other classes when they are asked for. */
  constructor(
    private readonly scene: THREE.Scene,
    art: HeroArt,
    private readonly renderer: HeroRenderer,
    private readonly load: (classId: ClassId) => Promise<HeroArt> = (classId) => loadHero(undefined, classId),
  ) {
    this.keep('aprendiz', art);
  }

  /**
   * Downloads the clothes of the other classes before the class change, so that it does not
   * stutter. Those of the class that was chosen also go to the graphics card.
   */
  prepare(chosen?: ClassId): void {
    this.chosen = chosen ?? this.chosen;
    for (const classId of chosen ? [chosen] : (Object.keys(HERO_PICTURES) as ClassId[])) {
      const ready = this.clothes[classId];
      if (ready) {
        if (chosen) void this.upload(ready.art);
        continue;
      }
      if (this.coming.has(classId)) continue;
      this.coming.add(classId);
      this.load(classId)
        .then((art) => {
          this.keep(classId, art);
          if (classId === this.chosen) void this.upload(art);
        })
        .catch((error) => {
          this.patience = PATIENCE;
          console.warn('Roupa fora do ar, segue a do Aprendiz:', error);
        })
        .finally(() => this.coming.delete(classId));
    }
  }

  hide(): void {
    for (const { batches } of Object.values(this.clothes)) {
      for (const name of HERO_SHEETS) {
        batches[name].begin();
        batches[name].end();
      }
    }
  }

  /** Forgets the previous match. */
  reset(): void {
    this.motion.reset();
    this.direction = 0;
    this.chosen = undefined;
  }

  /** Leaves the scene. The pictures are of who brought them. */
  dispose(): void {
    for (const { batches } of Object.values(this.clothes)) {
      for (const name of HERO_SHEETS) batches[name].dispose();
    }
  }

  /** A basic attack went out, to the side the weapon says. Returns whether the hero will be seen giving it. */
  attack(speed: number, classId: ClassId, side = 1): boolean {
    return this.motion.attack(speed, classId, side);
  }

  draw(
    dt: number,
    hero: { pos: Vec; yaw: number; speed: number; flash: number; classId: ClassId; fallen: boolean },
  ): void {
    this.hide();
    const { pos, flash, fallen, classId } = hero;
    this.patience -= dt;
    if (!this.clothes[classId] && this.patience <= 0) this.prepare(classId);
    const next = this.uploads.shift();
    if (next) this.renderer.initTexture(next);
    const worn = this.clothes[classId] ? classId : 'aprendiz';
    const { art, batches } = this.clothes[worn]!;
    this.change(worn);

    this.direction = directionIndex(hero.yaw, this.direction);
    const { sheet, frame }: { sheet: HeroSheet; frame: number } = fallen
      ? { sheet: 'parado', frame: CLOSED[2] }
      : this.motion.update(dt, hero.speed, art.correr.sheet.frames);
    this.look.tint.value.setRGB(1 + flash * 3, 1 - flash * 0.5, 1 - flash * 0.5).multiply(this.light);
    this.look.roll.value = fallen ? FALLEN_ROLL : 0;
    this.look.dressed.value = worn !== classId;
    this.look.cap.value.set(CLASS_COLORS[classId].cap).multiplyScalar(1 / CAP_SHADE);
    this.look.scarf.value.set(CLASS_COLORS[classId].scarf).multiplyScalar(1 / SCARF_SHADE);
    batches[sheet].add(fallen ? { x: pos.x + FALLEN_SHIFT, z: pos.z } : pos, this.direction, frame, 0, 1);
    batches[sheet].end();

    this.yaw = (this.direction * TAU) / DIRECTIONS;
    this.hand.set(...art[sheet].sheet.hands[frame]).applyAxisAngle(UP, this.yaw).add({ x: pos.x, y: 0, z: pos.z });
  }

  private keep(classId: ClassId, art: HeroArt): void {
    const batches = Object.fromEntries(
      HERO_SHEETS.map((name) => {
        const material = heroMaterial(art[name].texture, this.look);
        return [name, new SpriteBatch(this.scene, art[name].sheet, 1, material, () => this.renderer.clearDepth())];
      }),
    ) as Record<HeroSheet, SpriteBatch>;
    this.clothes[classId] = { art, batches };
  }

  private async upload(art: HeroArt): Promise<void> {
    for (const name of HERO_SHEETS) {
      const { texture } = art[name];
      await unpack(texture)?.catch(() => {}); // the graphics card will unpack it
      this.uploads.push(texture);
    }
  }

  /** Only the clothes in use stay in the graphics card: they are large. */
  private change(classId: ClassId): void {
    if (classId === this.wearing) return;
    for (const { texture } of Object.values(this.clothes[this.wearing]!.art)) texture.dispose();
    this.wearing = classId;
    void this.upload(this.clothes[classId]!.art);
  }
}
