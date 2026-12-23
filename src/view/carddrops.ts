import * as THREE from 'three';
import { CARDS } from '../sim/data';
import type { CardId, EnemyKind, Vec } from '../sim/types';
import { cardArt } from './cardart';
import { LOOK } from './marks';
import { CREAM, TAU } from './shapes';
import { FACING, type Kit, UPRIGHT } from './skillfx';
import { HERO_ORDER, TILT } from './sprites';

// Cards on the ground: the rarest thing in the field. One jumps out of the creature with a burst
// and a column of light, and then stands on its doily, calm, until the hero comes for it. The
// crowd never hides it.

const IDS = Object.keys(CARDS) as CardId[];
const COLUMNS = 3;
const ROWS = Math.ceil(IDS.length / COLUMNS);
/** Pixels of a card in the picture that has them all. */
const CELL = { width: 128, height: 180 };
/** A card is this high for a width of 1. */
const TALL = 1.4;
/** The most cards drawn at the same time. */
const MAX = 12;

/** Seconds in the air, and seconds until everything is calm. */
const JUMP = 0.6;
const CALM = 2.2;
/** Seconds between two passes of the light over a card. */
const SHEEN = 2.6;

const color = (hex: number) => new THREE.Color(hex);
const TONES: Record<EnemyKind, THREE.Color> = { bulim: color(0x37bcc0), novelo: color(0xf0708a), relojim: color(0x8c90ee), rei: color(0xc98aff) };
const GOLD = color(0xffbe2e);
const GOLDS = [GOLD, CREAM, color(0xff8f4a)];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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

/** Paints the cards one by one, so that no frame waits for all of them. */
async function paintCards(paper: CanvasRenderingContext2D): Promise<void> {
  for (const [i, id] of IDS.entries()) {
    const picture = new Image();
    const painted = new Promise((resolve, reject) => {
      picture.onload = resolve;
      picture.onerror = reject;
    });
    // Without a size of its own, some browsers paint nothing.
    const art = cardArt(id, true).replace('<svg ', '<svg width="200" height="280" ');
    picture.src = `data:image/svg+xml,${encodeURIComponent(art)}`;
    await painted;
    paper.drawImage(picture, (i % COLUMNS) * CELL.width, Math.floor(i / COLUMNS) * CELL.height, CELL.width, CELL.height);
  }
}

export function createCardDrops(scene: THREE.Scene, kit: Kit, upload: (texture: THREE.Texture) => void) {
  const { pose, marks, behind, over, burst, ring, shine, shake } = kit;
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
      pose(x, y, z, grown * (1 + press * 0.7), grown * (1 - press), 1, -TILT * 0.72, yaw).toArray(mesh.instanceMatrix.array, count * 16);
      const tone = toneOf(card);
      tones.setXYZ(count, tone.r, tone.g, tone.b);
      cards.setXY(count, IDS.indexOf(card), ((age + seed) % SHEEN) * 1.9 - 0.4);
      count++;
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
    flush(): void {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = tones.needsUpdate = cards.needsUpdate = true;
      count = 0;
    },
  };
}
