import { beforeEach, describe, expect, it } from 'vitest';
import { LoopClock, MAX_STEPS, STEP } from '../src/clock';

const MS = STEP * 1000;
let clock: LoopClock;
let now: number;

/** One frame, ms after the previous one. Returns the steps to run. */
const frame = (ms: number, playing = true) => clock.tick((now += ms), playing);

beforeEach(() => {
  now = 1000;
  clock = new LoopClock(now);
});

describe('LoopClock', () => {
  it('uma pausa longa entre quadros roda no máximo 5 passos e descarta o resto', () => {
    expect(frame(60_000)).toBe(MAX_STEPS);
    expect(clock.elapsed).toBeCloseTo(MAX_STEPS * STEP);
    expect(frame(MS / 2)).toBe(0);
  });

  it('acumula quadros menores que um passo', () => {
    const steps = Array.from({ length: 144 }, () => frame(1000 / 144));
    const total = steps.reduce((sum, n) => sum + n, 0);
    expect(Math.max(...steps)).toBe(1);
    expect(total).toBeGreaterThanOrEqual(59);
    expect(total).toBeLessThanOrEqual(60);
  });

  it('nunca passa de 5 passos, mesmo com sobra do quadro anterior', () => {
    frame(MS * 0.99);
    expect(frame(60_000)).toBe(MAX_STEPS);
    expect(clock.alpha).toBeLessThan(1);
  });

  it('o tempo em pausa não conta', () => {
    clock.paused = true;
    for (let i = 0; i < 100; i++) {
      expect(frame(MS * 3)).toBe(0);
      expect(clock.elapsed).toBe(0);
    }
  });

  it('retomar não dá salto, mesmo sem quadros durante a pausa', () => {
    frame(MS * 0.5);
    clock.paused = true;
    frame(MS);
    clock.paused = false;
    expect(frame(MS)).toBe(1);

    // A hidden tab gets no frames at all: only one arrives before resuming.
    clock.paused = true;
    frame(300_000);
    clock.paused = false;
    expect(frame(MS)).toBeLessThanOrEqual(2);
  });

  it('com uma escolha aberta só os efeitos avançam, e a sobra é esquecida', () => {
    frame(MS * 0.9);
    expect(frame(MS * 2, false)).toBe(0);
    expect(clock.elapsed).toBeCloseTo(STEP * 2);
    expect(clock.alpha).toBe(1);
    expect(frame(MS * 0.5)).toBe(0);
    expect(clock.alpha).toBeCloseTo(0.5);
  });

  it('um relógio que anda para trás não gera tempo negativo', () => {
    expect(frame(-50)).toBe(0);
    expect(clock.elapsed).toBe(0);
  });
});
