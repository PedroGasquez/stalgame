import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import { SKILLS } from '../src/sim/data';
import type { SkillId, World, ZoneSkillId } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { LOOK, MarkBatch } from '../src/view/marks';
import { RibbonBatch } from '../src/view/ribbons';
import { createSkillFx } from '../src/view/skillfx';

const HERE = { x: 0, z: 0 };
const marked = vi.spyOn(MarkBatch.prototype, 'add');

let scene: THREE.Scene;
let world: World;
let glow: number;
let fx: ReturnType<typeof createSkillFx>;

beforeEach(() => {
  scene = new THREE.Scene();
  world = createWorld(1);
  glow = 1;
  marked.mockClear();
  const plain = new THREE.MeshBasicMaterial();
  const elsewhere = new THREE.Scene();
  const [position, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  fx = createSkillFx(scene, {
    solid: plain, marks: new MarkBatch(elsewhere, 200, 3), behind: new MarkBatch(elsewhere, 8, 8),
    over: new MarkBatch(elsewhere, 64, 13), ribbons: new RibbonBatch(elsewhere, 8), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx, pitch = 0, yaw = 0, roll = 0) =>
      new THREE.Matrix4().compose(
        position.set(x, y, z), turn.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), size.set(sx, sy, sz),
      ),
    burst: vi.fn(), ring: vi.fn(), shake: vi.fn(), shine: () => glow,
  });
});
afterEach(() => fx.clear());

const draw = (alpha = 1, dt = STEP) => {
  marked.mockClear();
  fx.draw(world, HERE, HERE, alpha, dt, dt);
};
/** Looks of the marks in the latest picture. */
const looks = () => [...new Set(marked.mock.calls.map(([, look]) => look))].sort((a, b) => a - b);
/** The batches in sight whose shape has this size, in x, y and z. */
const drawn = (...size: number[]) =>
  (scene.children as THREE.InstancedMesh[]).filter(({ geometry, visible }) => {
    geometry.computeBoundingBox();
    const real = geometry.boundingBox!.getSize(new THREE.Vector3()).toArray();
    return visible && real.every((side, i) => Math.abs(side - size[i]) < 0.12);
  });
const arrows = () => drawn(0.2, 0.2, 1);
const candles = () => drawn(0.34, 0.6, 0.34);

describe('efeitos das skills', () => {
  it('cada golpe em volta do herói tem um desenho só dele', () => {
    const seen = (['lampejo', 'redemoinho', 'pancada'] as SkillId[]).map((skill) => {
      fx.clear();
      fx.cast({ type: 'cast', skill, pos: HERE });
      draw();
      return looks().join();
    });
    expect(seen).toEqual([`${LOOK.flash}`, `${LOOK.blades}`, `${LOOK.wave},${LOOK.cracks}`]);
  });

  it('o corte do Espadachim aponta para o alvo e vai para o lado da espada', () => {
    for (const side of [1, -1]) {
      fx.clear();
      fx.attack({ type: 'attack', classId: 'espadachim', pos: HERE, targets: [{ x: 2, z: 0 }] }, new THREE.Vector3(), side);
      draw();
      const [matrix, look] = marked.mock.calls[0];
      expect(look).toBe(LOOK.slash);
      const ahead = new THREE.Vector3(0, 0, 1).transformDirection(matrix);
      expect(ahead.x).toBeCloseTo(1);
      expect(Math.sign(matrix.determinant())).toBe(side); // mirrored for the way back
    }
  });

  it('a flecha do ataque básico voa do arco ao alvo e some', () => {
    fx.attack({ type: 'attack', classId: 'arqueiro', pos: HERE, targets: [{ x: 6, z: 0 }] }, new THREE.Vector3(0, 0.6, 0), 1);
    const path: number[] = [];
    for (let i = 0; i < 30; i++) {
      draw();
      if (arrows().length) path.push(arrows()[0].instanceMatrix.array[12]);
    }
    expect(path.length).toBeGreaterThan(3);
    expect(path).toEqual([...path].sort((a, b) => a - b));
    expect(path.at(-1)).toBeLessThanOrEqual(6);
    expect(arrows()).toEqual([]);
  });

  it('o que voa é desenhado entre os dois passos, e nunca atrás de onde saiu', () => {
    const { range, speed } = SKILLS.flechaPerfurante;
    const flying = (flown: number, alpha: number) => {
      world.projectiles = [{ id: 1, skill: 'flechaPerfurante', pos: { x: flown, z: 0 }, dir: { x: 1, z: 0 }, left: range - flown, hit: [] }];
      draw(alpha);
      return arrows()[0].instanceMatrix.array[12];
    };
    expect(flying(5, 1)).toBeCloseTo(5);
    expect(flying(5, 0.5)).toBeCloseTo(5 - (speed * STEP) / 2);
    expect(flying(0.1, 0)).toBeCloseTo(0);
  });

  it('só o Círculo tem velas, e só a Tempestade tem flechas caindo', () => {
    const show = (skill: ZoneSkillId) => {
      fx.clear();
      const { duration, radius } = SKILLS[skill];
      world.zones = [{ skill, pos: HERE, radius, left: duration / 2, tick: 0.1 , castId: 1, total: 0}];
      for (let i = 0; i < 20; i++) draw();
      return [candles().length, arrows().length];
    };
    expect(show('circuloDeVelas')).toEqual([1, 0]);
    expect(show('chuvaDeBrasas')).toEqual([0, 0]);
    expect(show('tempestadeDeFlechas')).toEqual([0, 1]);
  });

  it('os panos giram enquanto a Muralha dura, e o vento enquanto dura o Vento a Favor', () => {
    draw();
    expect(looks()).toEqual([]);
    world.buffs = { muralha: 3, ventoAFavor: 3 };
    draw();
    expect(looks()).toEqual([LOOK.seam, LOOK.wind]);
    const [cloth] = drawn(1, 1, 0.2);
    expect(cloth.count).toBe(6);
    const before = Float32Array.from(cloth.instanceMatrix.array);
    draw();
    expect(cloth.instanceMatrix.array).not.toEqual(before);
    world.buffs = { muralha: 0, ventoAFavor: 0 };
    draw();
    expect(looks()).toEqual([]);
    expect(cloth.visible).toBe(false);
  });

  it('com "Menos brilho", os efeitos ficam mais fracos', () => {
    const strength = () => {
      fx.clear();
      fx.cast({ type: 'cast', skill: 'lampejo', pos: HERE });
      draw();
      return marked.mock.calls[0][4];
    };
    const full = strength();
    glow = 0.4;
    expect(strength()).toBeLessThan(full * 0.8);
  });
});
