import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { KingMove } from '../sim/types';
import { box, COLORS, hoop, part, tube } from './shapes';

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
  /** Seconds it has been walking, which go by faster when it walks faster. */
  walk: number;
  rage: boolean;
  /** 1 when it was just hit, down to 0. */
  flash: number;
};

/** Seconds of KingPose.walk between a foot that lands and the next one. */
export const KING_STEP = 0.5;
/** Height of the top of its crown, and the middle of its doors: how high and how far ahead of its centre. */
export const KING_TOP = 4.9;
export const KING_MOUTH = { up: 1.7, ahead: 1.2 };
/** Progress at which its doors burst open in the moves that spit something out. */
export const KING_BEAT = { invoca: 0.5, cabides: 0.2, furia: 0.25, fim: 0.3 };
/** Progress of cai at which it reaches the ground. The rest is the squash. */
export const KING_LANDS = 0.7;
/** Seconds that its defeat takes. */
export const KING_END = 2.8;

const { clamp, smoothstep } = THREE.MathUtils;

/** The wardrobe without its doors: dark inside, with clothes on a rod. It faces +z. */
const bodyShape = () =>
  mergeGeometries([
    part(box(), 0x5a2a1a, [0, 1.95, -0.88], [3, 3.1, 0.14]),
    part(box(), 0x5a2a1a, [-1.46, 1.95, 0], [0.16, 3.1, 1.9]),
    part(box(), 0x5a2a1a, [1.46, 1.95, 0], [0.16, 3.1, 1.9]),
    part(box(), 0x1c0d10, [0, 1.95, -0.78], [2.8, 3, 0.06]),
    part(box(), 0x6b331e, [0, 0.46, 0], [3.1, 0.2, 2]),
    part(box(), 0x6b331e, [0, 3.2, 0.3], [3.1, 0.75, 1.3], [-0.5, 0, 0]),
    part(box(), COLORS.brass, [0, 3.62, -0.2], [3.3, 0.16, 1.6]),
    ...[-0.8, -0.1, 0.65].map((x, i) => part(box(), [COLORS.petrol, COLORS.rose, COLORS.cream][i], [x, 1.7, -0.4], [0.6, 1.7, 0.2])),
    ...[-0.62, 0.62].flatMap((x) => [
      part(tube(0.36, 0.36, 0.1, 16), 0xfff3dc, [x, 3.26, 0.98], [1, 1, 1.12], [Math.PI / 2 - 0.5, 0, 0]),
      part(tube(0.17, 0.17, 0.14, 12), 0x20151a, [x * 0.94, 3.24, 1.0], [1, 1, 1.12], [Math.PI / 2 - 0.5, 0, 0]),
    ]),
    ...[-1, 1].flatMap((x) => [-0.7, 0.75].map((z) => part(tube(0.3, 0.2, 0.42, 9), COLORS.bark, [x * 1.1, 0.21, z]))),
  ]);

/** The door of one side, with its hinge on 0. */
const doorShape = (side: number) =>
  mergeGeometries([
    part(box(), 0xb5652f, [-side * 0.7, 0, 0], [1.38, 2.3, 0.14]),
    part(box(), 0x8a4520, [-side * 0.72, 0, 0.06], [0.9, 1.8, 0.1]),
    part(hoop(0.2, 0.07, 10), COLORS.brass, [-side * 1.12, 0.25, 0.16]),
  ]);

const crownShape = () =>
  mergeGeometries([
    part(tube(1, 0.9, 0.42, 16), COLORS.brass, [0, 0.2, 0], [1.05, 1, 0.68]),
    part(new THREE.SphereGeometry(0.85, 12, 7), COLORS.wine, [0, 0.35, 0], [1.05, 0.6, 0.68]),
    ...Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * Math.PI * 2;
      return part(hoop(0.16, 0.05, 8), COLORS.brass, [Math.sin(angle), 0.72, Math.cos(angle) * 0.65]);
    }),
  ]);

/** What the shape needs to know of a pose: angles in radians, sizes around 1. */
function shapeOf({ move, progress: t, walk, rage }: KingPose) {
  const step = Math.sin((walk / KING_STEP) * Math.PI);
  const still = { lean: 0, roll: 0, tall: 1, doors: 0, shake: 0, yaw: undefined as number | undefined };
  const burst = (at: number) => smoothstep(t, at, at + 0.12);
  switch (move) {
    case 'anda': return { ...still, roll: step * 0.12, tall: 1 - 0.05 * (1 - Math.abs(step)), shake: rage ? 0.02 : 0 };
    case 'mira': return { ...still, lean: -0.3 * smoothstep(t, 0, 0.35), shake: 0.03 * t };
    case 'investe': return { ...still, lean: 0.42 };
    case 'tonto': return { ...still, yaw: 0, doors: 1.9 * burst(0), roll: 0.14 * Math.sin(t * 16), lean: 0.1 * Math.cos(t * 16) };
    case 'cabides': return { ...still, doors: 0.6 * burst(0), shake: 0.04 };
    case 'invoca': return { ...still, doors: 2 * burst(KING_BEAT.invoca), shake: 0.05, tall: 1 + 0.08 * burst(KING_BEAT.invoca) };
    case 'furia': return { ...still, yaw: 0, doors: 2.1 * burst(KING_BEAT.furia), tall: 0.85 + 0.3 * burst(KING_BEAT.furia), shake: 0.07 };
    case 'cai': return { ...still, yaw: 0, tall: t < KING_LANDS ? 1.15 : 1 - 0.35 * Math.sin(Math.PI * Math.min(1, (t - KING_LANDS) / 0.25)) };
    case 'fim': return { ...still, yaw: 0, doors: 2 * burst(KING_BEAT.fim), lean: -1.35 * smoothstep(t, 0.35, 0.6), shake: t < KING_BEAT.fim ? 0.08 : 0 };
  }
}

/** Draws the Rei. draw(null) hides it. */
export function createKing(scene: THREE.Scene, _renderer: { initTexture(texture: THREE.Texture): void }) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const whole = new THREE.Group();
  const doors = [-1, 1].map((side) => {
    const door = new THREE.Mesh(doorShape(side), material);
    door.position.set(side * 1.42, 1.72, 0.94);
    return { door, side };
  });
  const top = new THREE.Mesh(crownShape(), material);
  top.position.set(0, 3.7, -0.2);
  whole.add(new THREE.Mesh(bodyShape(), material), top, ...doors.map(({ door }) => door));
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x16382c, transparent: true, opacity: 0.38, depthWrite: false }),
  );
  shade.renderOrder = 1;
  scene.add(whole, shade);
  whole.visible = shade.visible = false;
  /** The top of the crown and the middle of the doors, in the world. */
  const crown = new THREE.Vector3();
  const mouth = new THREE.Vector3();

  return {
    crown,
    mouth,
    /** Brings its pictures before the fight. */
    prepare(): void {},
    /** Forgets the previous match. */
    reset(): void {
      whole.visible = shade.visible = false;
    },
    /** dt is the time that passed, 0 while paused. */
    draw(pose: KingPose | null, _dt = 0): void {
      whole.visible = shade.visible = pose !== null;
      if (!pose) return;
      const { lean, roll, tall, doors: open, shake, yaw } = shapeOf(pose);
      const turn = yaw ?? pose.yaw;
      const trembling = Math.sin(pose.progress * 160) * shake;
      const wide = 1 / Math.sqrt(tall);
      whole.position.set(pose.x + trembling, pose.high, pose.z);
      whole.rotation.set(lean, turn, roll, 'YXZ');
      whole.scale.set(wide, tall, wide);
      for (const { door, side } of doors) door.rotation.y = side * open;
      material.color.setRGB(1 + pose.flash * 2 + (pose.rage ? 0.25 : 0), 1 + pose.flash * 2, 1 + pose.flash * 2);
      const near = clamp(1 - pose.high / 16, 0.25, 1);
      shade.position.set(pose.x + 0.3, 0.05, pose.z - 0.2);
      shade.rotation.y = turn;
      shade.scale.set(3.6 * near, 1, 2.6 * near);
      whole.updateMatrixWorld();
      crown.set(0, KING_TOP, 0).applyMatrix4(whole.matrixWorld);
      mouth.set(0, KING_MOUTH.up, KING_MOUTH.ahead).applyMatrix4(whole.matrixWorld);
    },
  };
}
