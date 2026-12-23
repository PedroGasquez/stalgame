// Vila Retalho as numbers: who is where, and what cannot be walked through. The rules walk on it, the view draws it.
import type { Vec } from '../sim/types';

/** The square goes from -half to +half. North is negative z, like in the field. */
export const VILLAGE = { half: { x: 22, z: 16 }, start: { x: 0, z: 6 } as Vec };

/** What happens when the hero talks to them. */
export type Service = 'forja' | 'atelie' | 'banca' | 'mural' | 'portao' | 'conversa';

export type PlaceId = 'dedal' | 'alfinete' | 'retros' | 'mural' | 'portao' | 'botao' | 'fita' | 'bulim';

/** reach: how close the hero has to be to talk. radius: what the hero cannot walk into, 0 for nothing. */
export type Place = { id: PlaceId; service: Service; pos: Vec; radius: number; reach: number };

export const PLACES: Place[] = [
  { id: 'dedal', service: 'forja', pos: { x: -12, z: -5 }, radius: 0.6, reach: 2.6 },
  { id: 'alfinete', service: 'atelie', pos: { x: 0, z: -8 }, radius: 0.6, reach: 2.6 },
  { id: 'retros', service: 'banca', pos: { x: 12, z: -5 }, radius: 0.6, reach: 2.6 },
  { id: 'mural', service: 'mural', pos: { x: 7, z: -9 }, radius: 0.8, reach: 2.4 },
  { id: 'portao', service: 'portao', pos: { x: 0, z: 13.5 }, radius: 0, reach: 2.6 },
  { id: 'botao', service: 'conversa', pos: { x: -7, z: 5 }, radius: 0.5, reach: 2.2 },
  { id: 'fita', service: 'conversa', pos: { x: 8, z: 4 }, radius: 0.5, reach: 2.2 },
  { id: 'bulim', service: 'conversa', pos: { x: 3.5, z: 0 }, radius: 0.5, reach: 2 },
];

/** Houses and big things, as circles: cheap to walk around, and no corner to get stuck in. */
export type Obstacle = { id: string; pos: Vec; radius: number };

export const OBSTACLES: Obstacle[] = [
  { id: 'forja', pos: { x: -14, z: -10 }, radius: 4 },
  { id: 'atelie', pos: { x: -1, z: -13 }, radius: 4 },
  { id: 'banca', pos: { x: 14, z: -10 }, radius: 4 },
  { id: 'poco', pos: { x: 0, z: 0 }, radius: 1.8 },
];
