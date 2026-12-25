// The beaten bosses that come back, on the screen.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import { ECHO } from '../src/sim/data';
import { spawnEcho } from '../src/sim/enemies';
import { createWorld, step } from '../src/sim/world';
import { createEchoes } from '../src/view/echoes';
import { PUPPET_END, puppetAct } from '../src/view/puppetacts';

// No pictures here: the shapes stay.
vi.mock('../src/view/sprites', async (real) => ({ ...(await real<object>()), loadSheet: () => new Promise(() => {}) }));

const still = { move: { x: 0, z: 0 }, cast: [false, false] as [boolean, boolean] };

describe('chefes que voltam, em cena', () => {
  let scene: THREE.Scene;
  const threads = vi.fn();
  const scatter = vi.fn();
  let echoes: ReturnType<typeof createEchoes>;
  let w: ReturnType<typeof createWorld>;
  const seen = (kind: 'king' | 'puppet') =>
    scene.children.find((child) => (kind === 'king' ? child instanceof THREE.Group : (child as THREE.Mesh).material instanceof THREE.MeshLambertMaterial))!;
  const play = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      step(w, still, STEP);
      echoes.afterStep(w);
      echoes.draw(w, 1, STEP);
    }
  };

  beforeEach(() => {
    scene = new THREE.Scene();
    threads.mockClear();
    scatter.mockClear();
    echoes = createEchoes(scene, { initTexture: () => {} }, { burst: vi.fn(), ring: vi.fn(), shake: vi.fn() }, scatter, threads);
    w = createWorld(1);
    w.enemies = [];
    w.spawnBudget = -1e9;
    w.player.attackTimer = w.player.hp = w.player.maxHp = 1e9;
    w.player.baseXp = w.player.classXp = -1e9;
    echoes.draw(w, 1, STEP);
  });

  it('aparecem desde o primeiro quadro, menores e onde as regras dizem', () => {
    expect([seen('king').visible, seen('puppet').visible]).toEqual([false, false]);
    const him = spawnEcho(w, 'reiDesmontado', { x: 12, z: 0 });
    const her = spawnEcho(w, 'fiapoDesfiada', { x: -14, z: 0 });
    play(STEP * 2);
    for (const [shape, e] of [[seen('king'), him], [seen('puppet'), her]] as const) {
      expect(shape.visible).toBe(true);
      expect(shape.position.x).toBeCloseTo(e.pos.x, 1);
      expect(Math.abs(shape.scale.y - ECHO.size)).toBeLessThan(0.1);
    }
  });

  it('a que cai se desfaz uma vez e some, e uma nova partida esquece os dois', () => {
    const her = spawnEcho(w, 'fiapoDesfiada', { x: -14, z: 0 });
    play(0.2);
    her.hp = 1;
    hitEnemy(w, her, 1, 'forca');
    echoes.afterStep(w);
    const pieces = scatter.mock.calls.length;
    expect(pieces).toBeGreaterThan(0);
    play(1);
    expect(threads.mock.lastCall![0].move).toBe('fim');
    play(PUPPET_END);
    expect(seen('puppet').visible).toBe(false);
    expect(scatter).toHaveBeenCalledTimes(pieces);
    spawnEcho(w, 'reiDesmontado', { x: 12, z: 0 });
    play(0.2);
    echoes.clear();
    expect(seen('king').visible).toBe(false);
  });

  it('andando sem nunca ter caído, ela tem um tamanho', () => {
    const { tall } = puppetAct({ x: 0, z: 0, yaw: 0, move: 'anda', age: 0, time: 0, walked: 0, rage: true, fallen: Infinity, flash: 0 });
    expect(tall).toBe(1);
  });
});
