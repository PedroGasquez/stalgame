import * as THREE from 'three';
import { KINDS, WHITE } from './shapes';

/** A shape drawn many times. It is emptied and filled again on every frame. */
export class Batch {
  protected readonly mesh: THREE.InstancedMesh;
  protected count = 0;

  constructor(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    protected readonly max: number,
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

  /** strength multiplies the colour: 0 is black, above 1 is brighter. */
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

/** A batch whose items can each be blended towards pure white, whatever their colours. */
export class FlashBatch extends Batch {
  private readonly flashes: THREE.InstancedBufferAttribute;

  /** The material must come from flashMaterial. */
  constructor(scene: THREE.Scene, shape: THREE.BufferGeometry, material: THREE.Material, max: number) {
    super(scene, shape, material, max);
    this.flashes = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.flashes.setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('flash', this.flashes);
  }

  /** flash goes from 0 (its own colours) to 1 (white). */
  addFlashing(matrix: THREE.Matrix4, flash: number): void {
    if (this.count >= this.max) return;
    this.flashes.array[this.count] = flash;
    this.add(matrix, WHITE);
  }

  override flush(): void {
    this.flashes.needsUpdate = true;
    super.flush();
  }
}

/** Lit like the rest of the world, but the flash is added after the light, so it is even. */
export function flashMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float flash;\nvarying float vFlash;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlash = flash;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFlash;')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = mix(outgoingLight, vec3(1.0), vFlash);\n#include <opaque_fragment>',
      );
  };
  return material;
}

/** Fixed list of short-lived effects. The oldest is replaced when it is full. */
export class Pool<T extends { age: number; life: number }> {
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

export const newParticle = () => ({
  age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
  size: 0, stretch: 1, gravity: 0, color: WHITE,
});
export const newBolt = () => ({ age: 0, life: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), width: 0, color: WHITE });
export const newRing = () => ({ age: 0, life: 0, x: 0, z: 0, from: 0, to: 0, color: WHITE });
/** A burst that faces the camera. */
export const newPop = () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, size: 0, color: WHITE });
export const newGhost = () => ({ age: 0, life: 0, kind: KINDS[0], x: 0, z: 0, yaw: 0 });
