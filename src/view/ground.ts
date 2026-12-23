import * as THREE from 'three';
import { ARENA_RADIUS } from '../sim/data';

/** The field and everything around it. */
export function createField(scene: THREE.Scene, _isPhone: boolean) {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_RADIUS * 2, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x86b452 }),
  );
  scene.add(ground);
  return {
    /** Moves what moves on its own. hero is where he is in this frame. */
    update(_dt: number, _hero: { x: number; z: number }): void {},
  };
}
