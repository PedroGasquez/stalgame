import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS, DROPS, ENEMIES, SKILLS, SPAWN } from '../sim/data';
import { createRng } from '../sim/rng';
import { vagalumePositions } from '../sim/skills';
import type { Drop, Enemy, EnemyKind, Vec, World } from '../sim/types';
import { createNumberPainter, type NumberItem } from './numbers';

const STEP = 1 / 60;
const TAU = Math.PI * 2;
const KINDS = Object.keys(ENEMIES) as EnemyKind[];

/** Dusk in the attic valley: ambers, petrol blues and faded cloth. */
const COLORS = {
  dusk: 0x1d3640,
  petrol: 0x1f6f7c,
  petrolDark: 0x123f4b,
  cream: 0xf4e2bd,
  wine: 0x9c2f45,
  rose: 0xd8647a,
  brass: 0xd9a441,
  bark: 0x4a2c22,
  moss: 0x47583a,
  ember: 0xff8a2b,
  flame: 0xffc75a,
  turquoise: 0x3fdccb,
  steam: 0xe8e2d2,
};

const EMBER = new THREE.Color(COLORS.ember);
const FLAME = new THREE.Color(COLORS.flame);
const TURQUOISE = new THREE.Color(COLORS.turquoise);
const CREAM = new THREE.Color(COLORS.cream);
const ROSE = new THREE.Color(COLORS.rose);
const STEAM = new THREE.Color(COLORS.steam);
const WHITE = new THREE.Color(0xffffff);

/** Cloth and shell bits that fly out of each creature. */
const DEBRIS: Record<EnemyKind, THREE.Color[]> = {
  bulim: [new THREE.Color(COLORS.petrol), CREAM, STEAM],
  novelo: [new THREE.Color(COLORS.wine), ROSE, CREAM],
  relojim: [new THREE.Color(COLORS.moss), new THREE.Color(COLORS.brass), CREAM],
};

const DROP_COLOR: Record<Drop['kind'], THREE.Color> = {
  xp: TURQUOISE,
  sucata: new THREE.Color(COLORS.brass),
  pocao: ROSE,
};

// ---------------------------------------------------------------- shapes

type Triple = [number, number, number];

/** One painted primitive, ready to be merged with others into a single shape. */
function part(
  geometry: THREE.BufferGeometry,
  color: number,
  at: Triple = [0, 0, 0],
  scale: Triple = [1, 1, 1],
  turn: Triple = [0, 0, 0],
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.scale(...scale);
  g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
  g.translate(...at);
  g.computeVertexNormals(); // flat faces, like folded card
  const { r, g: green, b } = new THREE.Color(color);
  const colors = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, green, b], i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const ball = (detail = 10) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7));
const box = () => new THREE.BoxGeometry(1, 1, 1);
const tube = (top: number, bottom: number, height: number, sides = 10) =>
  new THREE.CylinderGeometry(top, bottom, height, sides);
const hoop = (radius: number, thickness: number, sides = 14) =>
  new THREE.TorusGeometry(radius, thickness, 5, sides);

const eyes = (x: number, y: number, z: number, size: number) =>
  [-x, x].flatMap((side) => [
    part(ball(8), 0xfff8e6, [side, y, z], [size, size * 1.2, size * 0.6]),
    part(ball(6), 0x20151a, [side, y, z + size * 0.45], [size * 0.5, size * 0.65, size * 0.4]),
  ]);

/** Every creature faces +z. The yarn ball is centred on its middle, because it rolls. */
const CREATURE_SHAPES: Record<EnemyKind, () => THREE.BufferGeometry[]> = {
  // A walking teapot: round enamel belly, cream lid, spout ahead and handle behind.
  bulim: () => [
    part(ball(12), COLORS.petrol, [0, 0.55, 0], [0.52, 0.44, 0.52]),
    part(hoop(0.47, 0.045, 16), COLORS.cream, [0, 0.66, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(tube(0.2, 0.36, 0.13, 12), COLORS.cream, [0, 0.98, 0]),
    part(ball(7), COLORS.ember, [0, 1.11, 0], [0.1, 0.1, 0.1]),
    part(tube(0.07, 0.15, 0.55, 8), COLORS.petrol, [0, 0.7, 0.62], [1, 1, 1], [0.85, 0, 0]),
    part(hoop(0.25, 0.06, 12), COLORS.cream, [0, 0.6, -0.55], [1, 1, 1], [0, Math.PI / 2, 0]),
    part(tube(0.09, 0.13, 0.2, 7), COLORS.bark, [-0.22, 0.1, 0.02]),
    part(tube(0.09, 0.13, 0.2, 7), COLORS.bark, [0.22, 0.1, 0.02]),
    ...eyes(0.24, 0.72, 0.4, 0.12),
  ],
  // A ball of yarn: crossed strands and a loose end.
  novelo: () => [
    part(ball(10), COLORS.wine, [0, 0, 0], [0.4, 0.4, 0.4]),
    part(hoop(0.385, 0.05), COLORS.rose, [0, 0, 0], [1, 1, 1], [0.5, 0, 0]),
    part(hoop(0.385, 0.05), COLORS.rose, [0, 0, 0], [1, 1, 1], [1.9, 0.6, 0]),
    part(hoop(0.385, 0.05), COLORS.cream, [0, 0, 0], [1, 1, 1], [0.2, 1.5, 0.5]),
    part(tube(0.03, 0.03, 0.5, 5), COLORS.rose, [0.3, 0.25, -0.3], [1, 1, 1], [0.9, 0, 0.8]),
  ],
  // A wind-up beetle: clock face on its back and a big key at the tail.
  relojim: () => [
    part(ball(12), COLORS.moss, [0, 0.45, -0.05], [0.66, 0.42, 0.76]),
    part(tube(0.5, 0.54, 0.1, 18), COLORS.brass, [0, 0.83, -0.05], [1, 1, 1], [0.12, 0, 0]),
    part(tube(0.42, 0.42, 0.06, 18), COLORS.cream, [0, 0.89, -0.04], [1, 1, 1], [0.12, 0, 0]),
    part(box(), COLORS.bark, [0, 0.94, 0.1], [0.06, 0.04, 0.32], [0.12, 0, 0]),
    part(box(), COLORS.wine, [0.11, 0.94, -0.06], [0.24, 0.04, 0.06], [0.12, 0, 0]),
    part(ball(8), COLORS.bark, [0, 0.38, 0.72], [0.3, 0.26, 0.24]),
    ...eyes(0.16, 0.5, 0.84, 0.09),
    part(tube(0.05, 0.05, 0.35, 6), COLORS.brass, [0, 0.6, -0.9], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(hoop(0.15, 0.055, 10), COLORS.brass, [-0.16, 0.6, -1.1]),
    part(hoop(0.15, 0.055, 10), COLORS.brass, [0.16, 0.6, -1.1]),
    ...[-0.4, 0, 0.4].flatMap((z) =>
      [-1, 1].map((side) =>
        part(tube(0.05, 0.04, 0.55, 5), COLORS.bark, [side * 0.66, 0.24, z], [1, 1, 1], [
          0,
          0,
          side * 0.9,
        ]),
      ),
    ),
  ],
};

/** The hero carries a lantern on a stick, always on the right hand. */
const LANTERN: Triple = [0.52, 1.02, 0.42];

/** A small figure in a patched coat. The hood and coat change with the class. */
const heroParts = (coat: number, hood: number, patch: number) => [
  part(tube(0.2, 0.46, 0.85, 9), coat, [0, 0.55, 0]),
  part(box(), patch, [-0.14, 0.45, 0.35], [0.2, 0.2, 0.08], [-0.3, 0, 0.15]),
  part(box(), patch, [0.2, 0.32, -0.36], [0.24, 0.22, 0.08], [0.3, 0, -0.1]),
  part(hoop(0.22, 0.09, 10), COLORS.wine, [0, 0.98, 0], [1, 1, 1], [Math.PI / 2, 0, 0]),
  part(box(), COLORS.wine, [-0.12, 0.85, -0.3], [0.14, 0.42, 0.06], [0.35, 0, 0]),
  part(ball(10), 0xf0c8a0, [0, 1.22, 0.04], [0.27, 0.26, 0.26]),
  part(ball(10), hood, [0, 1.3, -0.07], [0.33, 0.31, 0.31]),
  part(ball(6), hood, [0, 1.58, -0.24], [0.13, 0.13, 0.13]),
  part(ball(6), 0x20151a, [-0.1, 1.2, 0.29], [0.04, 0.055, 0.03]),
  part(ball(6), 0x20151a, [0.1, 1.2, 0.29], [0.04, 0.055, 0.03]),
  part(tube(0.09, 0.11, 0.16, 7), COLORS.bark, [-0.16, 0.08, 0.05]),
  part(tube(0.09, 0.11, 0.16, 7), COLORS.bark, [0.16, 0.08, 0.05]),
  part(tube(0.035, 0.035, 0.75, 5), COLORS.bark, [0.42, 1.1, 0.24], [1, 1, 1], [0.9, 0, 0]),
  part(tube(0.02, 0.17, 0.1, 6), COLORS.brass, [LANTERN[0], LANTERN[1] + 0.2, LANTERN[2]]),
  part(tube(0.17, 0.17, 0.06, 6), COLORS.brass, [LANTERN[0], LANTERN[1] - 0.17, LANTERN[2]]),
];

const DROP_SHAPES: Record<Drop['kind'], () => THREE.BufferGeometry[]> = {
  // A bead of memory.
  xp: () => [
    part(new THREE.OctahedronGeometry(0.17), COLORS.turquoise, [0, 0, 0], [1, 1.35, 1]),
    part(new THREE.OctahedronGeometry(0.09), 0xeafffb, [0, 0.12, 0.08]),
  ],
  // A brass nut.
  sucata: () => [
    part(new THREE.TorusGeometry(0.19, 0.095, 4, 6), COLORS.brass),
    part(new THREE.TorusGeometry(0.1, 0.03, 4, 6), COLORS.bark),
  ],
  // A little corked flask.
  pocao: () => [
    part(ball(9), COLORS.rose, [0, 0, 0], [0.3, 0.27, 0.3]),
    part(tube(0.1, 0.13, 0.22, 8), 0xffd6da, [0, 0.33, 0]),
    part(tube(0.09, 0.075, 0.14, 7), COLORS.bark, [0, 0.49, 0]),
    part(ball(6), 0xfff4ee, [-0.12, 0.1, 0.22], [0.07, 0.09, 0.04]),
  ],
};

/** A disc that fades to black at the edge, so additive blending makes it a soft glow. */
function glowDisc(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0, 1, 40, 8).rotateX(-Math.PI / 2);
  const at = g.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const fade = Math.max(0, 1 - Math.hypot(at.getX(i), at.getZ(i))) ** 2;
    colors.fill(fade, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// ---------------------------------------------------------------- ground

const AMBER_CLOTH = ['#a8703a', '#b57c42', '#9c6534', '#bd8a4e', '#a5743f', '#94602f'];
const ODD_CLOTH = ['#5f6b5c', '#8d4f45', '#4f6a6b'];

/** A quilt: patches of amber cloth, a few odd ones, stitched at the seams. */
function quiltTexture(): THREE.Texture {
  const cells = 8;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = cells * size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(11);
  const pick = <T>(list: T[]) => list[Math.floor(rng() * list.length)];
  for (let cell = 0; cell < cells * cells; cell++) {
    const x = (cell % cells) * size;
    const y = Math.floor(cell / cells) * size;
    ctx.fillStyle = pick(rng() < 0.12 ? ODD_CLOTH : AMBER_CLOTH);
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = 'rgba(255, 226, 170, 0.09)';
    const pattern = rng();
    if (pattern < 0.25) {
      for (let i = 8; i < size; i += 24) ctx.fillRect(x + i, y, 9, size);
    } else if (pattern < 0.5) {
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        ctx.arc(x + 16 + (i % 4) * 32, y + 16 + Math.floor(i / 4) * 32, 6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(58, 30, 22, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([]);
    ctx.strokeRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(250, 224, 176, 0.4)';
    ctx.setLineDash([9, 7]);
    ctx.strokeRect(x + 7, y + 7, size - 14, size - 14);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar((ARENA_RADIUS * 2) / 18);
  texture.anisotropy = 4;
  return texture;
}

/** Ground, the thread that marks its edge and the forgotten things around it. */
function addScenery(scene: THREE.Scene, solid: THREE.Material): void {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_RADIUS + 1.5, 96).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: quiltTexture(), color: 0xa39a9c }),
  );
  const below = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_RADIUS * 3, 32).rotateX(-Math.PI / 2).translate(0, -0.3, 0),
    new THREE.MeshLambertMaterial({ color: COLORS.petrolDark }),
  );
  const edge = new THREE.Mesh(
    part(hoop(ARENA_RADIUS + 1.2, 0.35, 160), COLORS.cream, [0, 0, 0], [1, 1, 1], [
      Math.PI / 2,
      0,
      0,
    ]),
    solid,
  );
  scene.add(ground, below, edge);

  const book = mergeGeometries([
    part(box(), COLORS.wine, [0, 1.6, 0], [2.2, 3.2, 0.7]),
    part(box(), COLORS.cream, [0.12, 1.6, 0], [2.2, 3, 0.5]),
  ]);
  const spool = mergeGeometries([
    part(tube(0.9, 0.9, 0.3, 14), COLORS.brass, [0, 0.15, 0]),
    part(tube(0.65, 0.65, 1.5, 14), COLORS.petrol, [0, 1, 0]),
    part(tube(0.9, 0.9, 0.3, 14), COLORS.brass, [0, 1.95, 0]),
  ]);
  const button = mergeGeometries([
    part(tube(0.8, 0.86, 0.08, 16), 0x6f7f80, [0, 0.03, 0]),
    ...[0, 1, 2, 3].map((i) =>
      part(tube(0.11, 0.11, 0.04, 8), COLORS.bark, [
        Math.cos((i * TAU) / 4) * 0.27,
        0.07,
        Math.sin((i * TAU) / 4) * 0.27,
      ]),
    ),
  ]);
  const rng = createRng(29);
  const spot = new THREE.Object3D();
  const scatter = (shape: THREE.BufferGeometry, count: number, near: number, far: number, size: number) => {
    const mesh = new THREE.InstancedMesh(shape, solid, count);
    for (let i = 0; i < count; i++) {
      const angle = rng() * TAU;
      const radius = Math.sqrt(near ** 2 + rng() * (far ** 2 - near ** 2));
      spot.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      spot.rotation.set(0, rng() * TAU, 0);
      spot.scale.setScalar(size * (0.6 + rng() * 0.8));
      spot.updateMatrix();
      mesh.setMatrixAt(i, spot.matrix);
    }
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };
  scatter(book, 46, ARENA_RADIUS + 4, ARENA_RADIUS + 16, 2);
  scatter(spool, 40, ARENA_RADIUS + 4, ARENA_RADIUS + 14, 2);
  scatter(button, 70, 4, ARENA_RADIUS - 2, 0.7); // flat, so they never look like obstacles
}

// ---------------------------------------------------------------- batches

/** A shape drawn many times. It is emptied and filled again on every frame. */
class Batch {
  private readonly mesh: THREE.InstancedMesh;
  private count = 0;

  constructor(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly max: number,
    order = 0,
  ) {
    this.mesh = new THREE.InstancedMesh(shape, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, WHITE); // creates the colour buffer
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  /** strength multiplies the colour: above 1 it burns towards white, 0 is black. */
  add(matrix: THREE.Matrix4, color: THREE.Color, strength = 1): void {
    if (this.count >= this.max) return;
    matrix.toArray(this.mesh.instanceMatrix.array, this.count * 16);
    const colors = this.mesh.instanceColor!.array;
    colors[this.count * 3] = color.r * strength;
    colors[this.count * 3 + 1] = color.g * strength;
    colors[this.count * 3 + 2] = color.b * strength;
    this.count++;
  }

  flush(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.count = 0;
  }
}

/** Fixed list of short-lived effects. The oldest is replaced when it is full. */
class Pool<T extends { age: number; life: number }> {
  private readonly items: T[];
  private next = 0;

  constructor(size: number, create: () => T) {
    this.items = Array.from({ length: size }, create);
    this.clear();
  }

  /** The item to fill in; its age is already reset. */
  take(): T {
    const item = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    item.age = 0;
    return item;
  }

  each(dt: number, draw: (item: T) => void): void {
    for (const item of this.items) {
      if (item.age >= item.life) continue;
      item.age += dt;
      if (item.age < item.life) draw(item);
    }
  }

  clear(): void {
    for (const item of this.items) item.age = item.life = 0;
  }
}

const newParticle = () => ({
  age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
  size: 0, stretch: 1, gravity: 0, color: WHITE,
});
const newBolt = () => ({ age: 0, life: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), width: 0, color: WHITE });
const newRing = () => ({ age: 0, life: 0, x: 0, z: 0, from: 0, to: 0, color: WHITE });
const newGhost = () => ({ age: 0, life: 0, kind: KINDS[0], x: 0, z: 0, yaw: 0 });

/** What the view remembers about a creature between frames. */
type EnemyView = { x: number; z: number; hp: number; flash: number; age: number };

export type SceneOptions = { shake: boolean; glow: boolean };

const GHOSTS = 32;
const SPAWN_TIME = 0.35;
const DROP_TIME = 0.35;
const FLASH_TIME = 0.13;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();

/** Overshoots a little before settling at 1. */
const popIn = (t: number) => (t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.dusk);
  const fog = new THREE.Fog(COLORS.dusk, 30, 60);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 160);
  scene.add(new THREE.HemisphereLight(0xdfe0dc, 0x2a5a68, 2));
  const sunset = new THREE.DirectionalLight(0xffb878, 2.1);
  sunset.position.set(-7, 9, 5);
  scene.add(sunset);

  const overlay = document.createElement('canvas');
  overlay.className = 'numbers';
  canvas.after(overlay);
  const overlayCtx = overlay.getContext('2d')!;
  const paintNumbers = createNumberPainter(overlayCtx);

  // Materials and shapes live as long as the page: a new match reuses them all.
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true });
  const plain = new THREE.MeshBasicMaterial();
  const light = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false };
  const softLight = new THREE.MeshBasicMaterial({ ...light, vertexColors: true });
  const hardLight = new THREE.MeshBasicMaterial(light);
  const shade = new THREE.MeshBasicMaterial({
    color: 0x1a0f14, transparent: true, opacity: 0.34, depthWrite: false,
  });
  addScenery(scene, solid);

  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const creatures = Object.fromEntries(
    KINDS.map((kind) => [
      kind,
      new Batch(scene, mergeGeometries(CREATURE_SHAPES[kind]()), solid, SPAWN.maxAlive + GHOSTS),
    ]),
  ) as Record<EnemyKind, Batch>;
  const drops = Object.fromEntries(
    (Object.keys(DROP_SHAPES) as Drop['kind'][]).map((kind) => [
      kind,
      new Batch(scene, mergeGeometries(DROP_SHAPES[kind]()), kind === 'xp' ? bright : solid, DROPS.maxOnGround),
    ]),
  ) as Record<Drop['kind'], Batch>;
  const shadows = new Batch(scene, flat(new THREE.CircleGeometry(1, 16)), shade, SPAWN.maxAlive + 1, 1);
  const glows = new Batch(scene, glowDisc(), softLight, 64, 2);
  const rings = new Batch(scene, flat(new THREE.RingGeometry(0.94, 1, 48)), hardLight, 40, 3);
  const bolts = new Batch(scene, box().translate(0, 0, 0.5), hardLight, 40, 4);
  const particles = new Batch(scene, box(), plain, 700);
  const sparks = new Batch(scene, new THREE.OctahedronGeometry(1), plain, 24);
  const candles = new Batch(scene, mergeGeometries([part(tube(0.13, 0.17, 0.6, 8), COLORS.cream, [0, 0.3, 0])]), solid, 24);

  const particlePool = new Pool(700, newParticle);
  const boltPool = new Pool(32, newBolt);
  const ringPool = new Pool(24, newRing);
  const ghostPool = new Pool(GHOSTS, newGhost);

  const heroShapes = {
    aprendiz: mergeGeometries(heroParts(COLORS.cream, COLORS.petrol, COLORS.brass)),
    acendedora: mergeGeometries(heroParts(COLORS.ember, COLORS.wine, COLORS.cream)),
  };
  // Drawn after everything else over a clean depth buffer: a crowd never hides the hero.
  const heroMaterial = solid.clone();
  heroMaterial.transparent = true;
  const heroBody = new THREE.Mesh(heroShapes.aprendiz, heroMaterial);
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.28, 6).translate(...LANTERN),
    new THREE.MeshBasicMaterial({ color: COLORS.flame, transparent: true }),
  );
  heroBody.renderOrder = 10;
  heroBody.onBeforeRender = () => renderer.clearDepth();
  lantern.renderOrder = 11;
  const hero = new THREE.Group();
  hero.add(heroBody, lantern);
  scene.add(hero);

  // View state of the match. Keyed by the simulation's own objects, so it goes away with them.
  let enemyViews = new WeakMap<Enemy, EnemyView>();
  let dropBirths = new WeakMap<Drop, number>();
  const heroBefore: Vec = { x: 0, z: 0 };
  const heroNow: Vec = { x: 0, z: 0 };
  let attackTimerBefore = 0;
  let heroYaw = 0;
  let heroFlash = 0;
  let walk = 0;
  let clock = 0;
  let emberDebt = 0;
  let steamTimer = 0;
  let trauma = 0;
  let cameraFollows = false;
  const focus = new THREE.Vector3();
  const options: SceneOptions = { shake: true, glow: true };
  let cameraDistance = 23;
  let width = 1;
  let height = 1;

  // Scratch objects, reused by every draw call below.
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const direction = new THREE.Vector3();
  const lanternAt = new THREE.Vector3();
  const screen = { x: 0, y: 0 };

  const pose = (
    x: number, y: number, z: number,
    sx: number, sy = sx, sz = sx,
    pitch = 0, yaw = 0, roll = 0,
  ) => {
    position.set(x, y, z);
    quaternion.setFromEuler(euler.set(pitch, yaw, roll));
    return matrix.compose(position, quaternion, scale.set(sx, sy, sz));
  };

  const shine = () => (options.glow ? 1 : 0.4);

  const viewOf = (e: Enemy): EnemyView => {
    let view = enemyViews.get(e);
    if (!view) {
      view = { x: e.pos.x, z: e.pos.z, hp: e.hp, flash: 0, age: 0 };
      enemyViews.set(e, view);
    }
    return view;
  };

  // -------------------------------------------------------------- effects

  function burst(at: Vec, y: number, count: number, colors: THREE.Color[], speed: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const p = particlePool.take();
      const angle = Math.random() * TAU;
      const out = speed * randomBetween(0.4, 1);
      p.life = randomBetween(0.3, 0.6);
      p.x = at.x;
      p.y = y;
      p.z = at.z;
      p.vx = Math.cos(angle) * out;
      p.vz = Math.sin(angle) * out;
      p.vy = speed * randomBetween(0.5, 1.3);
      p.size = size * randomBetween(0.6, 1.2);
      p.stretch = 1;
      p.gravity = 16;
      p.color = colors[i % colors.length];
    }
  }

  function ring(at: Vec, from: number, to: number, life: number, color: THREE.Color): void {
    Object.assign(ringPool.take(), { x: at.x, z: at.z, from, to, life, color });
  }

  /** A quick streak of light from the lantern to where the hit landed. */
  function bolt(to: Vec, color: THREE.Color, thickness: number): void {
    const b = boltPool.take();
    b.life = 0.14;
    b.width = thickness;
    b.color = color;
    b.from.copy(lanternAt);
    b.to.set(to.x, 0.6, to.z);
    ring(to, 0.2, 0.9, 0.16, color);
  }

  /** Remembers where everything was, so that a frame can fall between two steps. */
  function beforeStep(w: World): void {
    heroBefore.x = w.player.pos.x;
    heroBefore.z = w.player.pos.z;
    attackTimerBefore = w.player.attackTimer;
    for (const e of w.enemies) {
      const view = viewOf(e);
      view.x = e.pos.x;
      view.z = e.pos.z;
    }
  }

  /** Turns the events of the latest step into effects. */
  function afterStep(w: World): void {
    // The basic attack restarts its timer, and its hit is the first one of the step.
    let basicAttack = w.player.attackTimer > attackTimerBefore;
    const isMage = w.player.classId === 'acendedora';
    for (const e of w.events) {
      switch (e.type) {
        case 'damage':
          if (basicAttack) bolt(e.pos, isMage ? EMBER : CREAM, isMage ? 0.2 : 0.13);
          else if (e.total !== undefined) bolt(e.pos, TURQUOISE, 0.14);
          basicAttack = false;
          if (e.crit) burst(e.pos, 0.8, 4, [FLAME], 6, 0.13);
          break;
        case 'kill': {
          burst(e.pos, 0.6, 9, DEBRIS[e.kind], 5.5, 0.2);
          const ghost = ghostPool.take();
          ghost.life = 0.17;
          ghost.kind = e.kind;
          ghost.x = e.pos.x;
          ghost.z = e.pos.z;
          ghost.yaw = Math.atan2(w.player.pos.x - e.pos.x, w.player.pos.z - e.pos.z);
          break;
        }
        case 'levelUp': {
          const color = e.track === 'base' ? FLAME : TURQUOISE;
          ring(w.player.pos, 0.4, 5, 0.7, color);
          ring(w.player.pos, 0.2, 2.6, 0.55, color);
          burst(w.player.pos, 0.4, 22, [color, CREAM], 8, 0.16);
          break;
        }
        case 'pickup':
          if (e.kind === 'xp') break; // hundreds of these: the bar tells the story
          burst(w.player.pos, 1.1, e.kind === 'pocao' ? 14 : 3, [DROP_COLOR[e.kind]], 4, 0.12);
          if (e.kind === 'pocao') ring(w.player.pos, 0.3, 2.2, 0.5, ROSE);
          break;
        case 'playerHit':
          heroFlash = 1;
          trauma = Math.min(1, trauma + 0.3);
          break;
        case 'cast': {
          const { radius } = SKILLS[e.skill as keyof typeof SKILLS] as { radius?: number };
          const reach = radius ?? 3;
          ring(e.pos, reach * 0.3, reach * 1.5, 0.45, FLAME);
          ring(e.pos, 0.1, reach, 0.3, CREAM);
          burst(e.pos, 0.3, 26, [EMBER, FLAME, CREAM], 9, 0.18);
          trauma = Math.min(1, trauma + 0.55);
          break;
        }
      }
    }
    // Lost HP makes the creature flash, whatever hurt it.
    for (const e of w.enemies) {
      const view = viewOf(e);
      if (e.hp < view.hp) view.flash = 1;
      view.hp = e.hp;
    }
  }

  // -------------------------------------------------------------- drawing

  function drawCreature(e: Enemy, alpha: number, dt: number): void {
    const view = viewOf(e);
    view.age += dt;
    view.flash = Math.max(0, view.flash - dt / FLASH_TIME);
    const { rest, dash, speed, radius } = ENEMIES[e.kind];
    const awayX = view.x - heroNow.x;
    const awayZ = view.z - heroNow.z;
    const away = Math.hypot(awayX, awayZ) || 1;
    const yaw = Math.atan2(-awayX, -awayZ);
    // A hit squashes the creature and throws it back for a moment (only on screen).
    const f = view.flash;
    const recoil = (0.22 * f) / away;
    const x = lerp(view.x, e.pos.x, alpha) + awayX * recoil;
    const z = lerp(view.z, e.pos.z, alpha) + awayZ * recoil;
    const grow = popIn(view.age / SPAWN_TIME);
    const t = e.timer - (1 - alpha) * STEP;
    let wide = grow * (1 + 0.3 * f);
    let tall = grow * (1 - 0.3 * f);
    let long = wide;
    let y = 0;
    let pitch = 0;
    let roll = 0;
    if (e.kind === 'bulim') {
      const beat = t * 7 + e.id * 1.7;
      const hop = Math.abs(Math.sin(beat));
      y = hop * 0.16;
      roll = Math.sin(beat) * 0.16;
      tall *= 0.92 + hop * 0.16;
      wide *= 1.04 - hop * 0.08;
      long = wide;
    } else if (e.kind === 'novelo') {
      y = radius * grow + Math.abs(Math.sin(t * 9 + e.id)) * 0.14;
      pitch = (t * speed) / radius;
    } else {
      const cycle = t % (rest + dash);
      if (cycle < rest) {
        const wound = cycle / rest; // winding up: crouches and shakes harder and harder
        tall *= 1 - 0.16 * wound;
        roll = Math.sin(t * 55) * 0.09 * wound;
      } else {
        long *= 1.22;
        wide *= 0.9;
        y = Math.abs(Math.sin(t * 24)) * 0.1;
      }
    }
    // Overbright white: every colour of the creature burns out at once.
    const strength = 1 + f * (options.glow ? 9 : 2.5);
    creatures[e.kind].add(pose(x, y, z, wide, tall, long, pitch, yaw, roll), WHITE, strength);
    shadows.add(pose(x, 0.05, z, radius * 1.15 * grow * (1 - y * 0.25)), WHITE);
  }

  function drawDrop(d: Drop, alpha: number): void {
    let born = dropBirths.get(d);
    if (born === undefined) {
      born = clock;
      dropBirths.set(d, born);
    }
    const age = clock - born;
    const jump = Math.min(1, age / DROP_TIME);
    let { x, z } = d.pos;
    if (d.pulled) {
      // Caught items fly straight to the hero, so the frame in between is known.
      const dx = x - heroNow.x;
      const dz = z - heroNow.z;
      const back = ((1 - alpha) * DROPS.magnetSpeed * STEP) / (Math.hypot(dx, dz) || 1);
      x += dx * back;
      z += dz * back;
    }
    const bob = Math.sin(clock * 3.5 + d.id) * 0.06;
    const y = 0.32 + bob + Math.sin(jump * Math.PI) * 1.1;
    const size = popIn(jump) * (d.kind === 'pocao' ? 1.15 : 1);
    const tilt = d.kind === 'sucata' ? -0.5 : 0;
    const spin = d.kind === 'pocao' ? Math.sin(clock * 2) * 0.4 : clock * 2.2 + d.id;
    drops[d.kind].add(pose(x, y, z, size, size, size, tilt, spin), WHITE);
    if (d.kind === 'pocao') glows.add(pose(x, 0.07, z, 1), ROSE, 0.6 * shine());
  }

  function drawHero(w: World, dt: number): void {
    const { player } = w;
    const dx = player.pos.x - heroBefore.x;
    const dz = player.pos.z - heroBefore.z;
    const moving = w.status === 'playing' && Math.hypot(dx, dz) > 0.005;
    if (moving) {
      const turn = Math.atan2(dx, dz) - heroYaw;
      heroYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
      walk += dt * 11;
    }
    heroFlash = Math.max(0, heroFlash - dt / 0.22);
    const hop = moving ? Math.abs(Math.sin(walk)) : 0;
    const breath = moving ? 0 : Math.sin(clock * 3) * 0.02;
    const fallen = w.status === 'lost';
    hero.position.set(heroNow.x, hop * 0.14, heroNow.z);
    hero.rotation.set(fallen ? -1.35 : 0, heroYaw, moving ? Math.sin(walk) * 0.09 : 0, 'YXZ');
    hero.scale.set(1.12 - breath, 1.12 + breath + hop * 0.06, 1.12 - breath);
    heroBody.geometry = heroShapes[player.classId];
    heroMaterial.color.setRGB(1 + heroFlash * 3, 1 - heroFlash * 0.5, 1 - heroFlash * 0.5);
    lantern.visible = !fallen;
    hero.updateMatrixWorld();
    lanternAt.set(...LANTERN).applyMatrix4(hero.matrixWorld);

    shadows.add(pose(heroNow.x, 0.05, heroNow.z, 0.55), WHITE);
    if (!fallen) {
      const flicker = 1 + Math.sin(clock * 11) * 0.03 + Math.sin(clock * 17) * 0.02;
      glows.add(pose(heroNow.x, 0.06, heroNow.z, 6.5 * flicker), EMBER, 0.55 * shine());
      glows.add(pose(lanternAt.x, 0.08, lanternAt.z, 1.8 * flicker), FLAME, 0.45 * shine());
    }
  }

  function drawFireflies(w: World, alpha: number): void {
    const late = -(1 - alpha) * SKILLS.vagalumes.turnSpeed * STEP;
    const cos = Math.cos(late);
    const sin = Math.sin(late);
    for (const at of vagalumePositions(w)) {
      const ox = at.x - w.player.pos.x;
      const oz = at.z - w.player.pos.z;
      const x = heroNow.x + ox * cos - oz * sin;
      const z = heroNow.z + ox * sin + oz * cos;
      const beat = 1 + Math.sin(clock * 14 + ox) * 0.15;
      sparks.add(pose(x, 0.85, z, 0.2 * beat, 0.26 * beat, 0.2 * beat, 0, clock * 5), FLAME, 1.6);
      glows.add(pose(x, 0.09, z, 1.1 * beat), FLAME, 0.5 * shine());
    }
  }

  function drawZones(w: World, dt: number): void {
    for (const zone of w.zones) {
      const { duration, interval } = SKILLS[zone.skill];
      const { x, z } = zone.pos;
      const presence = Math.min(1, (duration - zone.left) / 0.15, zone.left / 0.3);
      const pulse = Math.max(0, zone.tick / interval); // 1 right after it hurts
      glows.add(pose(x, 0.1, z, zone.radius * 1.5), EMBER, presence * (0.8 + 0.6 * pulse) * shine());
      rings.add(pose(x, 0.12, z, zone.radius), FLAME, presence * (0.35 + 0.5 * pulse) * shine());
      if (zone.skill === 'chuvaDeBrasas') {
        emberDebt += dt * 110;
        for (; emberDebt >= 1; emberDebt--) {
          const p = particlePool.take();
          const angle = Math.random() * TAU;
          const radius = zone.radius * Math.sqrt(Math.random());
          p.life = randomBetween(0.34, 0.42);
          p.x = x + Math.cos(angle) * radius + 1.2;
          p.y = 8;
          p.z = z + Math.sin(angle) * radius;
          p.vx = -3;
          p.vy = -20;
          p.vz = 0;
          p.size = randomBetween(0.06, 0.11);
          p.stretch = 9;
          p.gravity = 0;
          p.color = Math.random() < 0.5 ? EMBER : FLAME;
        }
        continue;
      }
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * TAU;
        const cx = x + Math.cos(angle) * zone.radius;
        const cz = z + Math.sin(angle) * zone.radius;
        const flicker = 1 + Math.sin(clock * 16 + i * 2.1) * 0.2 + pulse * 0.6;
        candles.add(pose(cx, 0, cz, 1.2 * presence, presence * (1 + (i % 3) * 0.25), 1.2 * presence), WHITE);
        const top = (0.6 * (1 + (i % 3) * 0.25) + 0.2) * presence;
        sparks.add(pose(cx, top, cz, 0.11 * presence, 0.24 * flicker * presence, 0.11 * presence), FLAME, 1.5);
      }
    }
  }

  /** Now and then a teapot lets off steam. */
  function puffSteam(w: World, dt: number): void {
    steamTimer -= dt;
    if (steamTimer > 0 || !w.enemies.length) return;
    steamTimer = 0.12;
    const e = w.enemies[Math.floor(Math.random() * w.enemies.length)];
    if (e.kind !== 'bulim') return;
    const p = particlePool.take();
    p.life = 0.7;
    p.x = e.pos.x;
    p.y = 1.2;
    p.z = e.pos.z;
    p.vx = randomBetween(-0.3, 0.3);
    p.vy = 1.5;
    p.vz = 0;
    p.size = 0.2;
    p.stretch = 1;
    p.gravity = 0;
    p.color = STEAM;
  }

  function drawEffects(dt: number): void {
    particlePool.each(dt, (p) => {
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.06, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const size = p.size * Math.min(1, (1 - p.age / p.life) * 2);
      const spin = p.stretch > 1 ? 0 : p.age * 9;
      particles.add(pose(p.x, p.y, p.z, size, size * p.stretch, size, spin, spin), p.color);
    });
    ringPool.each(dt, (r) => {
      const t = r.age / r.life;
      const radius = lerp(r.from, r.to, 1 - (1 - t) ** 2);
      rings.add(pose(r.x, 0.14, r.z, radius), r.color, (1 - t) * shine());
    });
    boltPool.each(dt, (b) => {
      const t = b.age / b.life;
      direction.subVectors(b.to, b.from);
      const length = direction.length() || 1;
      quaternion.setFromUnitVectors(forward, direction.divideScalar(length));
      // The tail runs after the head, so a still picture reads as something thrown.
      const tail = t * 0.75;
      position.copy(b.from).addScaledVector(direction, length * tail);
      const thickness = b.width * (1 - t * 0.6);
      matrix.compose(position, quaternion, scale.set(thickness, thickness, length * (1 - tail)));
      bolts.add(matrix, b.color, (1.5 - t) * shine());
    });
    ghostPool.each(dt, (g) => {
      const t = g.age / g.life;
      const wide = 1 + 0.6 * t;
      const y = g.kind === 'novelo' ? ENEMIES.novelo.radius * (1 - t) : 0;
      creatures[g.kind].add(pose(g.x, y, g.z, wide, 1 - 0.85 * t, wide, 0, g.yaw), WHITE, options.glow ? 9 : 3);
    });
  }

  function placeCamera(dt: number): void {
    if (!cameraFollows) focus.set(heroNow.x, 0.6, heroNow.z);
    cameraFollows = true;
    const follow = 1 - Math.exp(-14 * dt);
    focus.x = lerp(focus.x, heroNow.x, follow);
    focus.z = lerp(focus.z, heroNow.z, follow);
    trauma = Math.max(0, trauma - dt * 2.4);
    const shake = options.shake ? 0.4 * trauma * trauma : 0;
    const tilt = (50 * Math.PI) / 180;
    camera.position.set(
      focus.x + randomBetween(-shake, shake),
      focus.y + Math.sin(tilt) * cameraDistance + randomBetween(-shake, shake),
      focus.z + Math.cos(tilt) * cameraDistance,
    );
    camera.rotation.set(-tilt, 0, 0);
    camera.updateMatrixWorld();
  }

  const placeNumber = (n: NumberItem) => {
    position.set(n.pos.x, 1.3, n.pos.z).project(camera);
    screen.x = ((position.x + 1) / 2) * width;
    screen.y = ((1 - position.y) / 2) * height;
    return screen;
  };

  /**
   * Draws the match. alpha says how far this frame is between the last two
   * steps (0 to 1); dt is the time to advance the effects, 0 while paused.
   */
  function render(w: World, numbers: NumberItem[], alpha = 1, dt = STEP): void {
    clock += dt;
    heroNow.x = lerp(heroBefore.x, w.player.pos.x, alpha);
    heroNow.z = lerp(heroBefore.z, w.player.pos.z, alpha);
    drawHero(w, dt);
    for (const e of w.enemies) drawCreature(e, alpha, dt);
    for (const d of w.drops) drawDrop(d, alpha);
    drawFireflies(w, alpha);
    drawZones(w, w.status === 'playing' ? dt : 0);
    puffSteam(w, dt);
    drawEffects(dt);
    for (const kind of KINDS) creatures[kind].flush();
    drops.xp.flush();
    drops.sucata.flush();
    drops.pocao.flush();
    for (const batch of [shadows, glows, rings, bolts, particles, sparks, candles]) batch.flush();
    placeCamera(dt);
    renderer.render(scene, camera);

    overlayCtx.clearRect(0, 0, width, height);
    paintNumbers(numbers, placeNumber);
  }

  function resize(): void {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    overlay.width = Math.round(width * ratio);
    overlay.height = Math.round(height * ratio);
    overlayCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    camera.aspect = width / height;
    // Far enough to see the reach of the attack on narrow screens too.
    const spread = Math.tan((camera.fov * Math.PI) / 360);
    cameraDistance = Math.max(8.2 / spread, 6.2 / (spread * camera.aspect));
    fog.near = cameraDistance + 7;
    fog.far = cameraDistance + 34;
    camera.updateProjectionMatrix();
  }

  /** Forgets the previous match, keeping every shape and material. */
  function reset(): void {
    enemyViews = new WeakMap();
    dropBirths = new WeakMap();
    for (const pool of [particlePool, boltPool, ringPool, ghostPool]) pool.clear();
    heroBefore.x = heroBefore.z = 0;
    attackTimerBefore = heroYaw = heroFlash = walk = emberDebt = trauma = 0;
    cameraFollows = false;
  }

  resize();
  return {
    render,
    resize,
    beforeStep,
    afterStep,
    reset,
    setOptions: (next: SceneOptions) => void Object.assign(options, next),
  };
}
