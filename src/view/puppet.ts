import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec } from '../sim/types';
import { type Look, WHOLE } from './bosspicture';
import { PUPPET_TALL, type PuppetAct, puppetAct, type PuppetPose, UNSEEN } from './puppetacts';
import { onPicture, PuppetSprite } from './puppetsprite';
import { box, COLORS, part, tube } from './shapes';

// Dona Fiapo. puppetacts.ts says how she acts and puppetsprite.ts draws her with her pictures. Until
// they arrive there is a shape here: a doll of wood and porcelain on her threads.

/** Height of the top of her head as she walks, and as she sits on the ground, tangled. */
export const PUPPET_TOP = { up: 5.9, down: 3.9 };
const PORCELAIN = 0xdfe6ee;

/** Units of the shape below for each one of the game. */
const SCALE = PUPPET_TALL / 4.3;
/** She faces +z, with her arms half open. */
const bodyShape = () =>
  mergeGeometries([
    part(new THREE.SphereGeometry(0.62, 16, 12), PORCELAIN, [0, 3.5, 0.1], [1, 1.1, 0.95]),
    part(new THREE.SphereGeometry(0.64, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 0x2c2436, [0, 3.62, 0], [1.02, 1.05, 1.02], [-0.35, 0, 0]),
    part(new THREE.SphereGeometry(0.36, 10, 8), 0x2c2436, [0, 4.3, -0.15]),
    part(new THREE.SphereGeometry(0.3, 10, 8), 0x120b10, [0.24, 3.58, 0.5], [1, 1.1, 0.6]),
    part(new THREE.SphereGeometry(0.13, 10, 8), 0xffb33a, [0.24, 3.6, 0.72]),
    part(new THREE.SphereGeometry(0.1, 10, 8), 0x120b10, [-0.24, 3.56, 0.63]),
    part(box(), 0x120b10, [0, 3.16, 0.6], [0.44, 0.12, 0.14]),
    part(tube(0.2, 0.42, 1, 12), COLORS.wine, [0, 2.5, 0]),
    part(tube(0.4, 1.02, 0.95, 14), COLORS.wine, [0, 1.65, 0]),
    part(tube(1, 1.06, 0.16, 14), 0xcfc0a0, [0, 1.16, 0]),
    ...[-1, 1].flatMap((side) => [
      part(tube(0.1, 0.1, 1.15, 8), 0x4a2a1a, [side * 0.78, 2.62, 0.1], [1, 1, 1], [0, 0, side * 1.15]),
      part(tube(0.1, 0.13, 1.2, 8), PORCELAIN, [side * 1.32, 1.95, 0.25], [1, 1, 1], [0.15, 0, side * 0.12]),
      part(box(), PORCELAIN, [side * 1.4, 1.15, 0.34], [0.3, 0.6, 0.12]),
      part(tube(0.12, 0.1, 1, 8), PORCELAIN, [side * 0.34, 0.65, 0.05]),
      part(new THREE.SphereGeometry(0.2, 10, 8), 0x241c22, [side * 0.34, 0.14, 0.16], [0.9, 0.7, 1.4]),
    ]),
  ]).scale(SCALE, SCALE, SCALE);

/** Where her threads are tied on the shape, in the order of THREADS, and her ember: to the right and up on the screen. */
const scaled = ([right, up]: [number, number]): [number, number] => [right * SCALE, up * SCALE];
const SHAPE_TIES = ([[-1.35, 1.2], [1.35, 1.2], [-0.34, 0.8], [0.34, 0.8], [0, 2.95], [-0.4, 1.9], [0.4, 1.9]] as [number, number][]).map(scaled);
const SHAPE_EMBER = scaled([0.24, 1.75]);
const SITTING = new Set(['tonta', 'tonta2', 'tonta3', 'tonta4', 'bate', 'desaba', 'monte', 'monte2']);

/** Draws Dona Fiapo. draw(null) hides her. */
export function createPuppet(scene: THREE.Scene, renderer: ConstructorParameters<typeof PuppetSprite>[1], load?: ConstructorParameters<typeof PuppetSprite>[2], look: Look = WHOLE) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shape = new THREE.Mesh(bodyShape(), material);
  shape.visible = false;
  scene.add(shape);
  const sprite = new PuppetSprite(scene, renderer, load, look);
  const small = ([right, up]: [number, number]): [number, number] => [right * look.size, up * look.size];
  const [shapeTies, shapeEmber] = [SHAPE_TIES.map(small), small(SHAPE_EMBER)];
  let wanted = false;
  let leaving = false;
  /** What she shows on this frame. */
  let act: PuppetAct | null = null;
  let drawn = false;

  function rest(): void {
    wanted = leaving = shape.visible = false;
    act = null;
    sprite.release();
  }

  return {
    get act() {
      return act;
    },
    /** Where a thread of hers is tied, in the plane of her picture. */
    tie: (i: number): readonly [number, number] => (drawn ? sprite.ties[i] : shapeTies[i]),
    get ember(): readonly [number, number] {
      return drawn ? sprite.ember : shapeEmber;
    },
    /** A point of that plane in the world, when she stands there. */
    place: (where: Vec, at: readonly [number, number], out: THREE.Vector3) => onPicture(where, act?.high ?? 0, at, out),
    /** Brings her pictures before the fight. */
    prepare(): void {
      wanted = true;
    },
    /** Forgets the previous match. */
    reset: rest,
    /** dt is the time that passed, 0 while paused. */
    draw(pose: PuppetPose | null, dt = 0): PuppetAct | null {
      if (wanted || pose) sprite.bring(dt);
      if (!pose) {
        // She comes only once in a match.
        if (leaving) rest();
        act = null;
        shape.visible = false;
        sprite.hide();
        return null;
      }
      leaving = pose.move === 'fim' || pose.move === 'leva';
      act = puppetAct(pose);
      drawn = sprite.draw(pose, act, dt);
      shape.visible = !drawn && act.high < UNSEEN && act.shown > 0.3;
      if (!shape.visible) return act;
      const low = act.picture && SITTING.has(act.picture) ? 0.55 : 1;
      shape.position.set(pose.x + act.aside * 0.5, act.high, pose.z);
      shape.rotation.set(0, act.walk ? pose.yaw : 0, act.swing + (act.walk ? 0.08 * Math.sin((act.walk.frame / 8) * Math.PI * 2) : 0));
      shape.scale.set(1 / Math.sqrt(act.tall * low), act.tall * low, 1 / Math.sqrt(act.tall * low)).multiplyScalar(look.size);
      material.color.setRGB(1 + pose.flash * 2 + (pose.rage ? 0.25 : 0), 1 + pose.flash * 2, 1 + pose.flash * 2).multiply(look.tint);
      return act;
    },
  };
}
