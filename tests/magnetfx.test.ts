import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Drop } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { createMagnetFx, spiral } from '../src/view/magnetfx';
import { LOOK, MarkBatch } from '../src/view/marks';
import { RibbonBatch } from '../src/view/ribbons';
import type { Kit } from '../src/view/skillfx';

const HERO = { x: 2, z: 1 };
const marked = vi.spyOn(MarkBatch.prototype, 'add');
const threads = () => marked.mock.calls.filter(([, look]) => look === LOOK.streak);

let kit: Kit;
let glow: number;
let fx: ReturnType<typeof createMagnetFx>;

beforeEach(() => {
  const scene = new THREE.Scene();
  glow = 1;
  kit = {
    solid: new THREE.MeshBasicMaterial(), marks: new MarkBatch(scene, 64, 3), behind: new MarkBatch(scene, 64, 8),
    over: new MarkBatch(scene, 140, 13), ribbons: new RibbonBatch(scene, 24), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z),
    burst: vi.fn(), ring: vi.fn(), shake: vi.fn(), shine: () => glow,
  };
  fx = createMagnetFx(kit);
  marked.mockClear();
});

const crystal = (id: number): Drop => ({ id, kind: 'xp', value: 1, pos: { x: 0, z: 0 }, pulled: true, rushed: true });

describe('caminho de um cristal chamado pelo ímã', () => {
  it('sai de onde está, dá mais de meia volta no herói e chega na hora em que a regra o recolhe', () => {
    const FAR = 12;
    const start = spiral({ x: FAR, z: 0 }, FAR);
    expect(start.x).toBeCloseTo(FAR);
    expect(start.z).toBeCloseTo(0);
    expect(start.up).toBeCloseTo(0);
    let turned = 0;
    let before = Math.atan2(start.x, start.z);
    for (let left = FAR; left > 0.6; left -= 0.5) {
      const { x, z, up } = spiral({ x: left, z: 0 }, FAR);
      expect(Math.hypot(x, z)).toBeCloseTo(left); // as near as the rules say
      expect(up).toBeGreaterThanOrEqual(0);
      const yaw = Math.atan2(x, z);
      turned += Math.atan2(Math.sin(yaw - before), Math.cos(yaw - before));
      before = yaw;
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI);
    const end = spiral({ x: 0, z: 0 }, FAR);
    expect(Math.hypot(end.x, end.z, end.up)).toBeCloseTo(0);
  });

  it('aponta para onde vai', () => {
    for (const left of [11, 8, 5, 2]) {
      const now = spiral({ x: left, z: 0 }, 12);
      const next = spiral({ x: left - 0.01, z: 0 }, 12);
      const goes = Math.atan2(next.x - now.x, next.z - now.z);
      expect(Math.cos(goes - now.heading)).toBeGreaterThan(0.999);
    }
  });

  it('com "Sem tremor" vem reto', () => {
    const d = crystal(1);
    fx.crystal(d, { x: 10, z: 0 }, HERO, true);
    expect(fx.crystal(d, { x: 5, z: 0 }, HERO, true)).toMatchObject({ x: 5, z: 0, up: 0 });
    const other = crystal(2);
    fx.crystal(other, { x: 10, z: 0 }, HERO, false);
    expect(fx.crystal(other, { x: 5, z: 0 }, HERO, false).z).not.toBeCloseTo(0);
  });
});

it('os fios de luz atrás dos cristais têm um limite em cada quadro', () => {
  for (let i = 0; i < 200; i++) fx.crystal(crystal(i), { x: 5, z: i / 40 }, HERO, false);
  expect(threads().length).toBeGreaterThan(20);
  expect(threads().length).toBeLessThan(60);
  fx.draw(HERO, 1 / 60, false);
  marked.mockClear();
  fx.crystal(crystal(1), { x: 4, z: 0 }, HERO, false);
  expect(threads()).toHaveLength(1);
});

it('o ímã pego abre um clarão e enrola os fios no herói, e com "Sem tremor" nada gira', () => {
  const taken = (still: boolean) => {
    fx.clear();
    marked.mockClear();
    fx.afterStep({ ...createWorld(1), events: [{ type: 'magnetGold', pos: HERO, pulled: 9 }] });
    fx.draw(HERO, 0.2, still);
    return marked.mock.calls.map(([, look]) => look);
  };
  expect(taken(false)).toContain(LOOK.whirl);
  expect(kit.ring).toHaveBeenCalled();
  expect(taken(true)).not.toContain(LOOK.whirl);
});

it('o último cristal fecha com um estouro, uma vez só', () => {
  const frame = (crystals: number) => {
    vi.mocked(kit.burst).mockClear();
    for (let i = 0; i < crystals; i++) fx.crystal(crystal(i), { x: 3, z: 0 }, HERO, false);
    fx.draw(HERO, 1 / 60, false);
    return vi.mocked(kit.burst).mock.calls.length;
  };
  expect([frame(3), frame(1), frame(0), frame(0)]).toEqual([0, 0, 1, 0]);
});

it('com "Menos brilho" os fios de luz são mais fracos', () => {
  const strength = () => {
    marked.mockClear();
    fx.crystal(crystal(1), { x: 5, z: 0 }, HERO, false);
    fx.draw(HERO, 1 / 60, false);
    return threads()[0][4];
  };
  const full = strength();
  glow = 0.4;
  expect(strength()).toBeLessThan(full * 0.85);
});
