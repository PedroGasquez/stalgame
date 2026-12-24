import * as THREE from 'three';
import type { Vec } from '../sim/types';
import { Pool } from './batches';
import { KING_LOOK } from './kingmarks';
import type { MarkBatch } from './marks';
import { TAU } from './shapes';
import { FACING, type Kit } from './skillfx';

// What a boss raises when it steps, lands and roars: puffs of dust, circles of sound on the ground, and
// the broken ground where it fell. Each boss has its own.

export const DUST = new THREE.Color(0xdfc596);
/** Seconds that the ground takes to close where a boss fell, and how large that place is. */
const CRATER = { life: 7, size: 3.3 };

const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();
const newPuff = () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, color: DUST, seed: 0 });
const newRoar = () => ({ age: 0, life: 0, x: 0, z: 0, reach: 0, color: DUST });
const newCrater = () => ({ age: 0, life: 0, x: 0, z: 0, size: 1, seed: 0 });

export function createDust({ pose, shine }: Pick<Kit, 'pose' | 'shine'>, danger: MarkBatch) {
  const puffs = new Pool(72, newPuff);
  const roars = new Pool(6, newRoar);
  const craters = new Pool(2, newCrater);

  function puff(x: number, y: number, z: number, vx: number, vz: number, size: number, life = 0.6, tone: THREE.Color = DUST, vy = 0.6): void {
    Object.assign(puffs.take(), {
      life: life * randomBetween(0.8, 1.2), x, y, z, vx, vy, vz, size: size * randomBetween(0.8, 1.2), color: tone, seed: Math.random() * 40,
    });
  }

  return {
    puff,
    /** Dust that opens in a circle. */
    cloud(at: Vec, count: number, from: number, speed: number, size: number, life = 0.7, tone = DUST): void {
      const start = Math.random() * TAU;
      for (let i = 0; i < count; i++) {
        const angle = start + (i / count) * TAU + randomBetween(-0.2, 0.2);
        const [x, z] = [Math.sin(angle), Math.cos(angle)];
        puff(at.x + x * from, 0.3, at.z + z * from, x * speed, z * speed, size, life, tone);
      }
    },
    /** Sound that opens on the ground up to reach. wait: seconds until it starts. */
    roar(at: Vec, reach: number, life: number, color: THREE.Color, wait = 0): void {
      Object.assign(roars.take(), { life, age: -wait, x: at.x, z: at.z, reach, color });
    },
    crater(at: Vec, size = 1): void {
      Object.assign(craters.take(), { life: CRATER.life, x: at.x, z: at.z, size: CRATER.size * size, seed: Math.random() * 40 });
    },
    /** What lies under all the rest. */
    drawGround(dt: number): void {
      craters.each(dt, (c) => danger.add(pose(c.x, 0.04, c.z, c.size), KING_LOOK.crater, c.age / c.life, DUST, 1, c.seed));
    },
    drawRoars(dt: number): void {
      const strong = 0.7 + 0.3 * shine(); // it hides what is behind, so it can lose less than light
      roars.each(dt, (r) => danger.add(pose(r.x, 0.09, r.z, r.reach), KING_LOOK.roar, r.age / r.life, r.color, r.age < 0 ? 0 : strong, r.reach));
    },
    /** clear: how many units nearer the dust at a place has to be, right in front of the boss. */
    drawPuffs(dt: number, clear: (x: number, z: number) => number): void {
      puffs.each(dt, (p) => {
        const slow = Math.exp(-3 * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        danger.add(pose(p.x, p.y, p.z, p.size, 1 + clear(p.x, p.z), p.size, FACING), KING_LOOK.puff, p.age / p.life, p.color, 0.95, p.seed);
      });
    },
    clear(): void {
      for (const pool of [puffs, roars, craters]) pool.clear();
    },
  };
}
