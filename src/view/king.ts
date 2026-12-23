import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { KingMove } from '../sim/types';
import { COLORS, box, part } from './shapes';

/** How the Rei is on this frame. cai: falling from the sky, before the fight. fim: its defeat. */
export type KingPose = {
  x: number;
  z: number;
  /** Units above the ground. */
  high: number;
  /** atan2(x, z) of where it faces. */
  yaw: number;
  move: KingMove | 'cai' | 'fim';
  /** How far into the move, from 0 to 1. */
  progress: number;
  /** Seconds it has been walking, for the steps. */
  walk: number;
  rage: boolean;
  /** 1 when it was just hit, down to 0. */
  flash: number;
};

/** Provisional: a wardrobe made of boxes, that faces +z. */
const kingShape = () =>
  mergeGeometries([
    part(box(), COLORS.bark, [0, 2.1, 0], [2.6, 3.8, 1.5]),
    part(box(), COLORS.wine, [-0.62, 2.1, 0.78], [1.1, 3.2, 0.1]),
    part(box(), COLORS.wine, [0.62, 2.1, 0.78], [1.1, 3.2, 0.1]),
    part(box(), COLORS.brass, [0, 4.2, 0], [2, 0.5, 1]),
  ]);

/** Draws the Rei. draw(null) hides it. */
export function createKing(scene: THREE.Scene, _renderer: THREE.WebGLRenderer) {
  const mesh = new THREE.Mesh(kingShape(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.visible = false;
  scene.add(mesh);
  return {
    draw(pose: KingPose | null): void {
      mesh.visible = pose !== null;
      if (!pose) return;
      mesh.position.set(pose.x, pose.high, pose.z);
      mesh.rotation.y = pose.yaw;
    },
  };
}
