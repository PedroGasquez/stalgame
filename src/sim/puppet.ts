// Dona Fiapo: the first boss, a creature of World.enemies moved by these rules instead of the horde's.
import { PUPPET } from './data';
import type { World } from './types';

/** For tests: the clock jumps to just before she is announced. */
export function toPuppet(w: World, before = 2): void {
  w.time = PUPPET.warnAt - before;
}

export function updatePuppet(_w: World, _dt: number): void {}
