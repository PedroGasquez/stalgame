import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClassId } from '../src/sim/types';
import { HERO_ORDER } from '../src/view/sprites';
import { HeldWeapon } from '../src/view/weapons';

const FRAME = 1 / 60;
const hand = new THREE.Vector3(10, 0.8, -20);
let scene: THREE.Scene;
let held: HeldWeapon;

/** Draws for some seconds. nextAttack goes down as in the match. */
function draw(classId: ClassId, seconds = FRAME, yaw = 0, moving = false, nextAttack = 0): void {
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    held.hand.copy(hand);
    held.draw(FRAME, { classId, yaw, moving, nextAttack: Math.max(0, nextAttack - t) });
  }
}

const shown = () => scene.children.filter((child) => child.visible);
/** Where an axis of the only weapon in sight points, as a heading. */
const heading = (axis: THREE.Vector3) => {
  const { x, z } = axis.applyQuaternion(shown()[0].quaternion);
  return Math.atan2(x, z);
};
const blade = () => heading(new THREE.Vector3(0, 1, 0));
const arrow = () => heading(new THREE.Vector3(0, 0, 1));

beforeEach(() => {
  scene = new THREE.Scene();
  held = new HeldWeapon(scene, () => {});
});

describe('HeldWeapon', () => {
  it('cada classe leva a sua arma, e só o Aprendiz e o Mago a lanterna', () => {
    const carried = (['aprendiz', 'espadachim', 'mago', 'arqueiro'] as const).map((classId) => {
      draw(classId);
      return shown();
    });
    expect(carried.map((list) => list.length)).toEqual([1, 1, 2, 1]);
    const [[lantern], [sword], mago, [bow]] = carried;
    expect(mago).toContain(lantern);
    expect(new Set([lantern, sword, bow, ...mago]).size).toBe(4);
    held.hide();
    expect(shown()).toEqual([]);
  });

  it('é desenhada antes do corpo inteira e, depois dele, só onde está mais perto', () => {
    for (const { children } of scene.children) {
      expect(children.map((mesh) => mesh.renderOrder)).toEqual([HERO_ORDER - 1, HERO_ORDER + 1]);
      for (const mesh of children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
        expect([mesh.material.transparent, mesh.material.depthTest]).toEqual([true, true]);
      }
    }
  });

  it('acompanha a mão em todas as direções', () => {
    for (const classId of ['espadachim', 'arqueiro'] as const) {
      for (let direction = 0; direction < 8; direction++) {
        draw(classId, 0.5, (direction * Math.PI) / 4, direction % 2 === 1);
        expect(shown()[0].position.distanceTo(hand)).toBeCloseTo(0);
      }
    }
  });

  it('a espada varre o arco passando pelo alvo, e o golpe seguinte volta pelo outro lado', () => {
    const aim = 0.5;
    draw('espadachim', 0.2);
    const sweeps = [0, 1].map(() => {
      const side = held.attack(aim);
      const path: number[] = [];
      for (let i = 0; i < 11; i++) {
        draw('espadachim');
        path.push(blade() - aim);
      }
      expect(Math.sign(path[0])).toBe(-side);
      expect(Math.sign(path.at(-1)!)).toBe(side);
      for (const end of [path[0], path.at(-1)!]) expect(Math.abs(end)).toBeGreaterThan(1.1);
      draw('espadachim', 0.5);
      return side;
    });
    expect(sweeps[0]).toBe(-sweeps[1]);
  });

  it('o arco aponta para o alvo mesmo correndo para o outro lado', () => {
    draw('arqueiro', 0.5, Math.PI, true);
    held.attack(0.7);
    draw('arqueiro', FRAME, Math.PI, true, 0.5);
    expect(arrow()).toBeCloseTo(0.7);
  });

  it('a corda vai para trás antes de cada flecha e solta quando ela sai', () => {
    const at = () => ((shown()[0].children[0] as THREE.Mesh).geometry.getAttribute('position').array as Float32Array);
    draw('arqueiro');
    const loose = Float32Array.from(at());
    held.attack(0);
    draw('arqueiro', 0.45, 0, false, 0.5);
    const pulled = Math.min(...at().filter((_, i) => i % 3 === 2));
    expect(pulled).toBeLessThan(Math.min(...loose.filter((_, i) => i % 3 === 2)) - 0.1);
    held.attack(0);
    draw('arqueiro', FRAME, 0, false, 0.5);
    expect([...at()]).toEqual([...loose]);
  });

  it('parado, a corda anda com a mão que a puxa, e descansa quando ninguém mais aparece', () => {
    const back = () => {
      const at = (shown()[0].children[0] as THREE.Mesh).geometry.getAttribute('position').array as Float32Array;
      return Math.min(...at.filter((_, i) => i % 3 === 2));
    };
    draw('arqueiro');
    const loose = back();
    held.attack(0);
    draw('arqueiro', 0.1);
    expect(back()).toBeCloseTo(loose);
    draw('arqueiro', 0.3);
    expect(back()).toBeLessThan(loose - 0.2);
    draw('arqueiro', 1.5);
    expect(back()).toBeCloseTo(loose);
  });

  it('o arco só vai à frente da mão correndo, porque parado o braço já está esticado', () => {
    const ahead = [false, true].map((moving) => {
      held.attack(0);
      draw('arqueiro', FRAME, 0, moving, 0.5);
      return shown()[0].position.z - hand.z;
    });
    expect(ahead[0]).toBeCloseTo(0);
    expect(ahead[1]).toBeGreaterThan(0.2);
  });

  it('a brasa sai da lanterna do cajado, que se inclina para o alvo', () => {
    draw('mago', 0.5);
    const before = held.source.x;
    held.attack(Math.PI / 2);
    draw('mago', 0.1);
    expect(held.source.x).toBeGreaterThan(before + 0.2);
    expect(shown().some(({ position }) => position.distanceTo(held.source) < 1e-6)).toBe(true);
  });
});
