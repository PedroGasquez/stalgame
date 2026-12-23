import * as THREE from 'three';

// The light of a summer afternoon. The sprites are photographed under it too (scripts/bake), so
// that the world and whoever walks on it always agree.

/** Towards the sun: high, on the left, in front of whoever faces the camera. */
export const SUN = new THREE.Vector3(-7, 9, 5).normalize();

/** The air far away. It is also the background, where nothing is drawn. */
export const HAZE = 0xcfe5cf;

/** What is left of the light of the field, and of the air, when the Rei is coming. */
export const DUSK = new THREE.Color(0.5, 0.47, 0.7);

const SUN_LIGHT = { color: 0xfff1d6, strength: 2.4 };
const SKY_LIGHT = { color: 0xdff1ff, below: 0x8fae6a, strength: 1.7 };

/**
 * The same light, for what has it painted in its colours: what a white wall gives back when it
 * faces the sun, the sky or the ground.
 */
export const SUNLIGHT = new THREE.Color(SUN_LIGHT.color).multiplyScalar(SUN_LIGHT.strength / Math.PI);
export const SKY = new THREE.Color(SKY_LIGHT.color).multiplyScalar(SKY_LIGHT.strength / Math.PI);
export const SOIL = new THREE.Color(SKY_LIGHT.below).multiplyScalar(SKY_LIGHT.strength / Math.PI);

export function addLight(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(SKY_LIGHT.color, SKY_LIGHT.below, SKY_LIGHT.strength));
  const sun = new THREE.DirectionalLight(SUN_LIGHT.color, SUN_LIGHT.strength);
  sun.position.copy(SUN);
  scene.add(sun);
}
