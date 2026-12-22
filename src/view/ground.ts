import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../sim/data';
import { createRng } from '../sim/rng';
import { box, COLORS, hoop, part, TAU, tube } from './shapes';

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
export function addScenery(scene: THREE.Scene, solid: THREE.Material): void {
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
