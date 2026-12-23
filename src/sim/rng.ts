import type { Rng } from './types';

/** mulberry32 with its state in the object given, so that a match stays plain data. */
export function roll(stream: { state: number }): number {
  stream.state = (stream.state + 0x6d2b79f5) >>> 0;
  let t = stream.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createRng(seed: number): Rng {
  const stream = { state: seed >>> 0 };
  return () => roll(stream);
}
