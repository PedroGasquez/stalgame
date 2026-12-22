import * as THREE from 'three';
import { KINDS, WHITE } from './shapes';

/** A shape drawn many times. It is emptied and filled again on every frame. */
export class Batch {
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
export const newGhost = () => ({ age: 0, life: 0, kind: KINDS[0], x: 0, z: 0, yaw: 0 });
