import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Look, WHOLE } from './bosspicture';
import { actOf, type KingPicture, type KingPose } from './kingacts';
import { KingSprite } from './kingsprite';
import { box, COLORS, hoop, part, tube } from './shapes';

// The Rei Guarda-Roupa. kingacts.ts says how he acts and kingsprite.ts draws him with his
// pictures. Until they arrive there is a shape here, made of boxes, that opens its doors too.

export { KING_BEAT, KING_END, KING_LANDS, KING_STEP, type KingPose } from './kingacts';

/** Height of the top of its crown, and the middle of its doors: how high and how far ahead of its centre. */
export const KING_TOP = 4.9;
export const KING_MOUTH = { up: 1.7, ahead: 1.2 };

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

/** How far the doors of the shape are open in each picture that has them open, in radians. */
const AJAR: Partial<Record<KingPicture, number>> = { cabides: 0.7, abre: 2, tonto: 1.9, tontinho: 1.9, furia: 2.1, cede: 2.2, monte: 2.2, acena: 2.2 };

function createShape(scene: THREE.Scene) {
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
  scene.add(whole);
  return { whole, doors, material };
}

/** Draws the Rei. draw(null) hides it. */
export function createKing(scene: THREE.Scene, renderer: ConstructorParameters<typeof KingSprite>[1], load?: ConstructorParameters<typeof KingSprite>[2], look: Look = WHOLE) {
  const shape = createShape(scene);
  const sprite = new KingSprite(scene, renderer, load, look);
  const frame = new THREE.Object3D();
  /** The top of the crown and the middle of the doors, in the world. */
  const crown = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  /** Seconds of the game, for what trembles and blinks. */
  let time = 0;
  let wanted = false;
  let leaving = false;
  shape.whole.visible = false;

  function rest(): void {
    wanted = leaving = false;
    shape.whole.visible = false;
    sprite.release();
  }

  return {
    crown,
    mouth,
    /** Brings its pictures before the fight. */
    prepare(): void {
      wanted = true;
    },
    /** Forgets the previous match. */
    reset: rest,
    /** dt is the time that passed, 0 while paused. */
    draw(pose: KingPose | null, dt = 0): void {
      time += dt;
      if (wanted || pose) sprite.bring(dt);
      if (!pose) {
        shape.whole.visible = false;
        // Defeated, he does not come back in this match.
        if (leaving) rest();
        sprite.hide();
        return;
      }
      leaving = pose.move === 'fim';
      const act = actOf(pose, time);
      const drawn = sprite.draw(pose, act, dt);
      const yaw = drawn ? sprite.yaw : act.front ? 0 : pose.yaw;
      frame.position.set(pose.x, pose.high + act.hop, pose.z);
      frame.rotation.set(THREE.MathUtils.degToRad(act.lean), yaw + THREE.MathUtils.degToRad(act.twist), THREE.MathUtils.degToRad(act.roll), 'YXZ');
      frame.scale.set(1 / Math.sqrt(act.tall), act.tall, 1 / Math.sqrt(act.tall)).multiplyScalar(look.size);
      frame.updateMatrix();
      mouth.set(0, KING_MOUTH.up, KING_MOUTH.ahead).applyMatrix4(frame.matrix);
      shape.whole.visible = !drawn;
      if (drawn) {
        crown.copy(sprite.top);
        return;
      }
      crown.set(0, KING_TOP, 0).applyMatrix4(frame.matrix);
      frame.matrix.decompose(shape.whole.position, shape.whole.quaternion, shape.whole.scale);
      for (const { door, side } of shape.doors) door.rotation.y = side * (AJAR[act.picture] ?? 0);
      shape.material.color.setRGB(1 + pose.flash * 2 + (pose.rage ? 0.25 : 0), 1 + pose.flash * 2, 1 + pose.flash * 2).multiply(look.tint);
    },
  };
}
