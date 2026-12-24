import * as THREE from 'three';
import { CARDS } from '../sim/data';
import type { CardId, EnemyKind, Vec } from '../sim/types';
import { cardArt } from './cardart';
import { parcelArt } from './itemart';
import { LOOK } from './marks';
import { CREAM, DROP_COLOR, TAU } from './shapes';
import { FACING, type Kit, UPRIGHT } from './skillfx';
import { HERO_ORDER, TILT } from './sprites';

// What the hero has to go for, instead of it coming to him: the crowd never hides it. A card, the
// rarest thing in the field, jumps out of the creature with a burst and a column of light, and then
// stands on its doily, calm. A parcel never is: what is inside wants to come out, and it hops, with a
// light of two colours that opens like a fan. Both are in one picture and one draw call.

const IDS = Object.keys(CARDS) as CardId[];
const COLUMNS = 3;
/** After the cards, the parcel of the horde and the one of the Rei. */
const PARCEL = IDS.length;
const ROWS = Math.ceil((PARCEL + 2) / COLUMNS);
/** Pixels of a card in the picture that has them all. */
const CELL = { width: 128, height: 180 };
/** A card is this high for a width of 1. */
const TALL = 1.4;
/** The most cards and parcels drawn at the same time. */
const MAX = 14;

/** Seconds in the air, and seconds until everything is calm. */
const JUMP = 0.6;
const CALM = 2.2;
/** Seconds between two passes of the light over a card. */
const SHEEN = 2.6;

/** Seconds of the leap of a parcel out of the creature and of the bounce after it, and how high they go. */
const LEAP = { time: 0.5, high: 2.1 };
const BOUNCE = { time: 0.26, high: 0.55 };
/** Once it lies there: seconds from one hop to the next, and in it to crouch, to fly and to settle. */
const HOP = { every: 2.1, crouch: 0.16, time: 0.34, high: 0.62 };
/** How large a parcel is, next to a card of width 1. */
const PARCEL_SIZE = { horde: 1.3, rei: 1.55 };
/** How high its light goes when it lies there. */
const FAN = { horde: 6, rei: 8 };

const color = (hex: number) => new THREE.Color(hex);
const TONES: Record<EnemyKind, THREE.Color> = { bulim: color(0x37bcc0), novelo: color(0xf0708a), relojim: color(0x8c90ee), rei: color(0xc98aff), valete: color(0x8c90ee), lebre: color(0xf0708a), sopeira: color(0x37bcc0), marionete: color(0xc98aff) };
const GOLD = color(0xffbe2e);
const GOLDS = [GOLD, CREAM, color(0xff8f4a)];
/** The two colours of the light of a parcel, and those of what flies out of it. */
const ORANGE = DROP_COLOR.embrulho;
const AQUA = color(0x35c9d2);
const WINE = color(0xe0475a);
const SCRAPS = [ORANGE, AQUA, CREAM, color(0xffd75e)];
const ROYAL_SCRAPS = [GOLD, WINE, CREAM];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How high a parcel is at this age, and how pressed it is: below 0 it stretches. still: it does not hop once it lies there. */
export function hopping(age: number, seed: number, still: boolean): { y: number; press: number; hop: number } {
  const arc = (t: number, high: number) => Math.sin(Math.PI * t) * high;
  if (age < LEAP.time) return { y: arc(age / LEAP.time, LEAP.high), press: -0.24 * Math.abs(Math.cos((Math.PI * age) / LEAP.time)), hop: 0 };
  if (still) return { y: 0, press: 0, hop: 0 };
  let t = age - LEAP.time;
  if (t < BOUNCE.time) return { y: arc(t / BOUNCE.time, BOUNCE.high), press: 0.34 * Math.exp(-t * 16) - 0.08, hop: 0 };
  t += seed * 0.29 - BOUNCE.time;
  const hop = Math.floor(t / HOP.every);
  t %= HOP.every;
  if (t < HOP.crouch) return { y: 0, press: 0.24 * Math.sin((Math.PI * t) / HOP.crouch), hop };
  t -= HOP.crouch;
  if (t < HOP.time) return { y: arc(t / HOP.time, HOP.high), press: -0.16 * Math.abs(Math.cos((Math.PI * t) / HOP.time)), hop };
  t -= HOP.time;
  return { y: 0, press: 0.3 * Math.exp(-8 * t) * Math.cos(t * 24), hop };
}

const VERTEX = /* glsl */ `
  attribute vec3 tone;
  attribute vec2 card; // which one, and where the light that crosses it is
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec2 vCard;
  void main() {
    vAt = uv;
    vTone = tone;
    vCard = card;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D map;
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec2 vCard;
  void main() {
    vec4 art;
    if (gl_FrontFacing) {
      // A card fills its cell to the edge, and a line of it would show around a parcel.
      if (vCard.x >= ${PARCEL}.0 && max(abs(vAt.x - 0.5), vAt.y - 0.5) > 0.47) discard;
      vec2 cell = vec2(mod(vCard.x, ${COLUMNS}.0), floor(vCard.x / ${COLUMNS}.0));
      art = texture2D(map, (cell + vec2(vAt.x, 1.0 - vAt.y)) / vec2(${COLUMNS}.0, ${ROWS}.0));
      float band = vAt.x * 0.6 + vAt.y - vCard.y;
      art.rgb += art.a * vec3(1.0, 0.97, 0.85) * (0.6 * (1.0 - smoothstep(0.0, 0.12, abs(band))) + 0.3 * (1.0 - smoothstep(0.0, 0.05, abs(band - 0.2))));
    } else {
      // The back: cloth with a seam and a star.
      vec2 q = (vAt - 0.5) * vec2(2.0, ${(TALL * 2).toFixed(1)});
      float d = length(max(abs(q) - vec2(0.82, ${(TALL - 0.18).toFixed(2)}), 0.0)) - 0.16;
      vec3 cloth = linearToOutputTexel(vec4(vTone, 1.0)).rgb;
      vec3 thread = vec3(1.0, 0.95, 0.82);
      float star = pow(abs(q.x) / 0.6, 0.6) + pow(abs(q.y) / 0.8, 0.6);
      vec3 paint = mix(cloth * 0.72, thread, max(1.0 - smoothstep(0.9, 1.0, star), 1.0 - smoothstep(0.025, 0.045, abs(d + 0.16))));
      paint = mix(paint, vec3(0.27, 0.13, 0.06), smoothstep(-0.07, -0.05, d));
      art = vec4(paint, 1.0) * (1.0 - smoothstep(-0.02, 0.0, d));
    }
    if (art.a < 0.01) discard;
    gl_FragColor = art;
  }
`;

/** Paints the cards and the parcels one by one, so that no frame waits for all of them. */
async function paintCards(paper: CanvasRenderingContext2D): Promise<void> {
  const drawings = [...IDS.map((id) => () => cardArt(id, true)), () => parcelArt(false), () => parcelArt(true)];
  for (const [i, draw] of drawings.entries()) {
    const picture = new Image();
    const painted = new Promise((resolve, reject) => {
      picture.onload = resolve;
      picture.onerror = reject;
    });
    // Without a size of its own, some browsers paint nothing.
    const art = draw().replace('<svg ', '<svg width="200" height="280" ');
    picture.src = `data:image/svg+xml,${encodeURIComponent(art)}`;
    await painted;
    paper.drawImage(picture, (i % COLUMNS) * CELL.width, Math.floor(i / COLUMNS) * CELL.height, CELL.width, CELL.height);
  }
}

export function createCardDrops(scene: THREE.Scene, kit: Kit, upload: (texture: THREE.Texture) => void) {
  const { pose, marks, behind, over, particles, burst, ring, shine, shake } = kit;
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * CELL.width;
  canvas.height = ROWS * CELL.height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.premultiplyAlpha = true;
  texture.anisotropy = 4;
  let ready = false;
  void paintCards(canvas.getContext('2d')!).then(() => {
    texture.needsUpdate = true;
    upload(texture);
    ready = true;
  });

  const shape = new THREE.PlaneGeometry(1, TALL).translate(0, TALL / 2, 0);
  shape.deleteAttribute('normal');
  const tones = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const cards = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('tone', tones);
  shape.setAttribute('card', cards);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { map: { value: texture } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.InstancedMesh(shape, material, MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = HERO_ORDER - 1; // over its own light
  scene.add(mesh);
  let count = 0;
  /** The parcel that was just opened, and where the one of the Rei was last seen: an opening does not say whose it is. */
  let opened: (Vec & { age: number }) | null = null;
  let royalAt: Vec | null = null;

  const toneOf = (card: CardId) => (CARDS[card].golden ? GOLD : TONES[CARDS[card].from]);
  const strong = () => 0.65 + 0.35 * shine();

  /** The light that says where it is: a feast at first, a thread afterwards. */
  function light(card: CardId, x: number, z: number, age: number, size: number): void {
    const { golden } = CARDS[card];
    const tone = toneOf(card);
    const calm = clamp01((age - JUMP) / (CALM - JUMP));
    const grown = easeOut(clamp01(age / 0.35));
    const wide = size * lerp(1.7, golden ? 0.95 : 0.75, calm) * (1 + 0.05 * Math.sin(age * 3));
    const high = (golden ? 13 : 10) * lerp(1, 0.85, calm);
    const strength = strong() * lerp(1, golden ? 0.95 : 0.8, calm);
    // The foot of the column is under the card, on the ground.
    const low = -wide * 0.55 * Math.tan(TILT);
    behind.add(pose(x, low + high / 2, z, wide, 1, high / 2, UPRIGHT), LOOK.beam, grown, tone, strength, age * lerp(1.4, 0.5, calm));
    if (golden || calm < 1) {
      const reach = size * (golden ? 2.1 : 1.9) * grown;
      const fade = golden ? lerp(1, 0.5, calm) : 1 - calm;
      behind.add(pose(x, 0.75 * size, z, reach, 1, reach, FACING), LOOK.rays, 1, tone, strong() * fade, age * 0.5);
      // The one of the Rei has a second wheel of light, of his colour, that turns the other way.
      if (CARDS[card].from === 'rei') behind.add(pose(x, 0.75 * size, z, reach * 1.45, 1, reach * 1.45, FACING), LOOK.rays, 1, TONES.rei, strong() * fade, -age * 0.35);
    }
    const open = easeOut(clamp01((age - JUMP * 0.7) / 0.35));
    marks.add(pose(x, 0.07, z, size * 0.95), LOOK.lace, open, tone, strong(), age * 0.25);
  }

  /** One more thing of the picture. cell: which one. sheen: where the light that crosses it is. */
  function put(matrix: THREE.Matrix4, cell: number, tone: THREE.Color, sheen: number): void {
    matrix.toArray(mesh.instanceMatrix.array, count * 16);
    tones.setXYZ(count, tone.r, tone.g, tone.b);
    cards.setXY(count, cell, sheen);
    count++;
  }

  /** Bits of cloth that a parcel throws up. */
  function scraps(at: Vec, count: number, colors: THREE.Color[], speed: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const p = particles.take();
      const angle = (i / count) * TAU + Math.random();
      const out = speed * (0.35 + 0.5 * Math.random());
      p.life = 0.6 + 0.45 * Math.random();
      [p.x, p.y, p.z] = [at.x, 0.7, at.z];
      [p.vx, p.vy, p.vz] = [Math.cos(angle) * out, speed * (0.8 + 0.6 * Math.random()), Math.sin(angle) * out];
      p.size = size * (0.7 + 0.6 * Math.random());
      p.stretch = 1;
      p.gravity = 13;
      p.color = colors[i % colors.length];
    }
  }

  /** Its light: two colours that turn into each other, from a thin foot to an open top. */
  function fan(x: number, z: number, age: number, size: number, royal: boolean): void {
    const grown = easeOut(clamp01(age / 0.4));
    const calm = clamp01((age - 0.8) / 1.4);
    const high = (royal ? FAN.rei : FAN.horde) * lerp(1.35, 1, calm);
    const wide = size * 1.9 * (1 + 0.04 * Math.sin(age * 2.6));
    const low = -0.18 * size;
    const strength = strong() * lerp(1, 0.78, calm);
    const [one, other] = royal ? [GOLD, WINE] : [ORANGE, AQUA];
    behind.add(pose(x, low + high / 2, z, wide, 1, high / 2, UPRIGHT), LOOK.fan, grown, one, strength, age * 0.22);
    behind.add(pose(x, low + high / 2, z, wide, 1, high / 2, UPRIGHT), LOOK.fan, grown, other, strength, age * 0.22 + 0.5);
    marks.add(pose(x, 0.07, z, size * 1.5 * grown), LOOK.glow, 0, one, 0.75 * strength);
  }

  return {
    /** One fell just now. */
    drop(card: CardId, at: Vec): void {
      const { golden } = CARDS[card];
      const tone = toneOf(card);
      burst(at, 0.5, golden ? 30 : 16, golden ? GOLDS : [tone, CREAM], golden ? 9 : 7, golden ? 0.2 : 0.16);
      ring(at, 0.4, golden ? 4.6 : 3, 0.5, tone);
      if (CARDS[card].from === 'rei') ring(at, 0.4, 7, 0.8, TONES.rei);
      if (golden) shake(0.25);
    },
    /** The hero took one. */
    take(card: CardId, hero: Vec): void {
      const { golden } = CARDS[card];
      burst(hero, 1.1, golden ? 26 : 14, golden ? GOLDS : [toneOf(card), CREAM], 7, 0.16);
      ring(hero, 0.4, golden ? 3.4 : 2.4, 0.45, toneOf(card));
    },
    /** age is how long ago it fell; seed makes each one move at its own time. */
    draw(card: CardId, x: number, z: number, age: number, seed: number): void {
      const { golden } = CARDS[card];
      const size = golden ? 1.3 : 1.08;
      light(card, x, z, age, size);
      const flash = age / 0.42;
      const reach = golden ? 2.9 : 1.9;
      if (flash < 1) over.add(pose(x, 0.8, z, reach, 1, reach, FACING), LOOK.flash, flash, toneOf(card), strong(), seed);
      if (!ready || count >= MAX) return;
      const jump = clamp01(age / JUMP);
      const landed = age - JUMP;
      const press = landed > 0 ? 0.22 * Math.exp(-7 * landed) * Math.cos(landed * 22) : 0;
      const y = 0.16 + Math.sin(jump * Math.PI) * 1.7 + 0.06 * (1 + Math.sin(age * 2.2 + seed)) * clamp01(landed);
      const grown = size * lerp(0.35, 1, easeOut(jump));
      const yaw = (1 - easeOut(jump)) * TAU * 1.5 + 0.34 * Math.sin(age * 1.5 + seed) * clamp01(landed);
      const matrix = pose(x, y, z, grown * (1 + press * 0.7), grown * (1 - press), 1, -TILT * 0.72, yaw);
      put(matrix, IDS.indexOf(card), toneOf(card), ((age + seed) % SHEEN) * 1.9 - 0.4);
      // Sparks around it, one at a time; a golden one has more.
      for (let i = 0; i < (golden ? 4 : 2); i++) {
        const t = (age * 0.8 + i * 0.27 + seed) % 1;
        const side = Math.sin((Math.floor(age * 0.8 + i * 0.27 + seed) * 7 + i * 3 + seed) * 12.9898);
        const spark = 0.24 * size * Math.sin(Math.PI * t);
        over.add(
          pose(x + side * 0.72 * size, 0.35 + (0.2 + Math.abs(side * 7) % 1) * size + t * 0.35, z + 0.1, spark, 1, spark, FACING),
          LOOK.star, 0, toneOf(card), strong(),
        );
      }
    },
    /** A parcel fell just now. */
    parcelDrop(at: Vec): void {
      burst(at, 0.6, 14, SCRAPS, 6, 0.17);
      ring(at, 0.3, 3.2, 0.5, AQUA);
    },
    /** One was opened: it goes to pieces. */
    parcelOpen(at: Vec): void {
      const royal = !!royalAt && Math.hypot(royalAt.x - at.x, royalAt.z - at.z) < 0.5;
      scraps(at, royal ? 48 : 34, royal ? ROYAL_SCRAPS : SCRAPS, 8.5, 0.24);
      ring(at, 0.4, 3.6, 0.5, ORANGE);
      ring(at, 0.2, 2.2, 0.4, AQUA);
      opened = { x: at.x, z: at.z, age: 0 };
    },
    /** royal: it is the one of the Rei. */
    drawParcel(x: number, z: number, age: number, seed: number, royal: boolean, still: boolean): void {
      const size = royal ? PARCEL_SIZE.rei : PARCEL_SIZE.horde;
      if (royal) royalAt = { x, z };
      fan(x, z, age, size, royal);
      const flash = age / 0.4;
      if (flash < 1) over.add(pose(x, 0.9, z, 2.3, 1, 2.3, FACING), LOOK.flash, flash, royal ? GOLD : ORANGE, strong(), seed);
      if (!ready || count >= MAX) return;
      const { y, press, hop } = hopping(age, seed, still);
      const grown = size * lerp(0.3, 1, easeOut(clamp01(age / 0.3)));
      // It leans to the side it hops to, and the other way next time.
      const lean = age < LEAP.time ? (1 - age / LEAP.time) * -1.1 : 0.2 * (hop % 2 ? 1 : -1) * clamp01(y / 0.4);
      put(
        pose(x, 0.05 + y, z, grown * (1 + press * 0.8), grown * (1 - press), 1, -TILT * 0.72, 0, lean),
        royal ? PARCEL + 1 : PARCEL, royal ? GOLD : ORANGE, ((age + seed) % SHEEN) * 1.9 - 0.4,
      );
      for (let i = 0; i < 4; i++) {
        const beat = age * 0.9 + i * 0.25 + seed;
        const side = Math.sin((Math.floor(beat) * 7 + i * 3 + seed) * 12.9898);
        const spark = 0.26 * size * Math.sin(Math.PI * (beat % 1));
        over.add(
          pose(x + side * 0.95 * size, 0.5 + (Math.abs(side * 7) % 1) * 1.5 * size + (beat % 1) * 0.6, z + 0.1, spark, 1, spark, FACING),
          LOOK.star, 0, i % 2 ? AQUA : royal ? WINE : ORANGE, strong(),
        );
      }
    },
    clear(): void {
      opened = royalAt = null;
    },
    flush(dt: number): void {
      if (opened) {
        opened.age += dt;
        const t = opened.age / 0.42;
        if (t < 1) over.add(pose(opened.x, 0.9, opened.z, 2.6, 1, 2.6, FACING), LOOK.flash, t, GOLD, strong(), 1);
        else opened = null;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = tones.needsUpdate = cards.needsUpdate = true;
      count = 0;
    },
  };
}
