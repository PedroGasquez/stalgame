// Walking in Vila Retalho. Pure, like src/sim: no DOM, no three.js, no clock.
import type { Vec } from '../sim/types';
import { VILLAGE, type PlaceId } from './map';

export type Village = {
  pos: Vec;
  /** Who can be talked to now: the nearest within reach. */
  near: PlaceId | null;
};

export function createVillage(pos: Vec = VILLAGE.start): Village {
  return { pos: { ...pos }, near: null };
}
