import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';
import type { Intent } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still = { move: { x: 0, z: 0 }, cast: [false, false] } as Intent;

describe('world', () => {
  it('diagonal não é mais rápida', () => {
    const w = createWorld(1);
    step(w, { ...still, move: { x: 1, z: 1 } }, 1);
    expect(Math.hypot(w.player.pos.x, w.player.pos.z)).toBeCloseTo(5 * 1.02, 2);
  });

  it('não sai da arena', () => {
    const w = createWorld(1);
    for (let i = 0; i < 30; i++) step(w, { ...still, move: { x: 1, z: 0 } }, 1);
    expect(w.player.pos.x).toBeLessThanOrEqual(60);
  });

  it('mesma semente, mesma partida', () => {
    const run = () => {
      const w = createWorld(7);
      for (let i = 0; i < 600; i++) step(w, still, 1 / 60);
      return JSON.stringify(w);
    };
    expect(run()).toBe(run());
  });

  it('fora de "playing" nada avança', () => {
    const w = createWorld(1);
    w.status = 'choosing';
    step(w, still, 1);
    expect(w.time).toBe(0);
  });

  it('herói começa com atributos 1 e 110 de HP', () => {
    const { player } = createWorld(1);
    expect(Object.values(player.stats)).toEqual([1, 1, 1, 1, 1]);
    expect(player.maxHp).toBe(110);
    expect(player.hp).toBe(110);
  });

  it('direcional analógico mantém a intensidade', () => {
    const w = createWorld(1);
    step(w, { ...still, move: { x: 0, z: -0.5 } }, 1);
    expect(w.player.pos.z).toBeCloseTo(-0.5 * 5 * 1.02, 5);
  });

  it('zera os eventos a cada passo, mesmo parado em uma escolha', () => {
    const w = createWorld(1);
    w.status = 'choosing';
    w.events.push({ type: 'levelUp', track: 'base' });
    step(w, still, 1 / 60);
    expect(w.events).toEqual([]);
  });

  it('o gerador repete a sequência da mesma semente, em [0,1)', () => {
    const take = (seed: number) => {
      const rng = createRng(seed);
      return Array.from({ length: 1000 }, rng);
    };
    const values = take(7);
    expect(take(7)).toEqual(values);
    expect(take(8)).not.toEqual(values);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});
