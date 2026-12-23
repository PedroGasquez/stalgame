import * as THREE from 'three';

// The light of a summer afternoon. The sprites are photographed under it too (scripts/bake), so
// that the world and whoever walks on it always agree.

/** Towards the sun: high, on the left, in front of whoever faces the camera. */
export const SUN = new THREE.Vector3(-7, 9, 5).normalize();

/** The air far away. It is also the background, where nothing is drawn. */
export const HAZE = 0xcfe5cf;

export function addLight(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xdff1ff, 0x8fae6a, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.copy(SUN);
  scene.add(sun);
}
