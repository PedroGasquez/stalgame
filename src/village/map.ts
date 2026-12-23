// Vila Retalho as numbers: who is where, and what cannot be walked through. The rules walk on it, the view draws it.
import type { Vec } from '../sim/types';

/** The square goes from -half to +half. North is negative z, like in the field; the camera looks north. */
export const VILLAGE = { half: { x: 14, z: 10 }, start: { x: 0.5, z: 4 } as Vec };

/** What happens when the hero talks to them. */
export type Service = 'forja' | 'atelie' | 'banca' | 'mural' | 'portao' | 'conversa';

export type PlaceId = 'dedal' | 'alfinete' | 'retros' | 'mural' | 'portao' | 'botao' | 'fita' | 'bulim';

/** reach: how close the hero has to be to talk. radius: what the hero cannot walk into, 0 for nothing. */
export type Place = { id: PlaceId; service: Service; pos: Vec; radius: number; reach: number };

export const PLACES: Place[] = [
  { id: 'dedal', service: 'forja', pos: { x: -6.3, z: -2.9 }, radius: 0.6, reach: 2.6 },
  { id: 'alfinete', service: 'atelie', pos: { x: -1.5, z: -5.8 }, radius: 0.6, reach: 2.6 },
  { id: 'retros', service: 'banca', pos: { x: 8.8, z: -2.2 }, radius: 0.6, reach: 2.6 },
  { id: 'mural', service: 'mural', pos: { x: 2.4, z: -8.4 }, radius: 0.8, reach: 2.4 },
  { id: 'portao', service: 'portao', pos: { x: 5.9, z: -9.2 }, radius: 0, reach: 2.4 },
  { id: 'botao', service: 'conversa', pos: { x: -6.4, z: 4.6 }, radius: 0.5, reach: 2.2 },
  { id: 'fita', service: 'conversa', pos: { x: 6.8, z: 4.2 }, radius: 0.5, reach: 2.2 },
  { id: 'bulim', service: 'conversa', pos: { x: 3.4, z: 1.2 }, radius: 0.5, reach: 2 },
];

/**
 * Houses and big things, as circles: cheap to walk around, and no corner to get stuck in. A long thing
 * is several circles with the same id. The houses keep to the north and the sides, so that nothing tall
 * stands in front of the hero.
 */
export type Obstacle = { id: string; pos: Vec; radius: number };

export const OBSTACLES: Obstacle[] = [
  // The forge: an old sewing machine turned a little to the square, and its anvil.
  { id: 'forja', pos: { x: -11.5, z: -4.1 }, radius: 1.7 },
  { id: 'forja', pos: { x: -9.8, z: -4.7 }, radius: 1.7 },
  { id: 'forja', pos: { x: -8.1, z: -5.3 }, radius: 1.7 },
  { id: 'forja', pos: { x: -6.4, z: -5.9 }, radius: 1.7 },
  { id: 'bigorna', pos: { x: -7.25, z: -2.45 }, radius: 0.4 },
  { id: 'atelie', pos: { x: -1.9, z: -9.6 }, radius: 2.8 },
  // The posts of the gate.
  { id: 'portao', pos: { x: 3.9, z: -9.8 }, radius: 0.7 },
  { id: 'portao', pos: { x: 7.9, z: -9.8 }, radius: 0.7 },
  { id: 'banca', pos: { x: 10.9, z: -4.6 }, radius: 2.4 },
  { id: 'poco', pos: { x: 0, z: -0.5 }, radius: 1.7 },
  // Corners where a house would hide the hero.
  { id: 'canto', pos: { x: -10, z: -9 }, radius: 3.6 },
  { id: 'canto', pos: { x: -5.6, z: -9 }, radius: 1.8 },
  { id: 'canto', pos: { x: 11.8, z: -8.8 }, radius: 3.4 },
  // Behind the forge, where there would be a closed pocket.
  { id: 'canto', pos: { x: -13.2, z: -6.2 }, radius: 1.3 },
  // And between the atelier, the mural and the gate.
  { id: 'canto', pos: { x: 1.4, z: -9.7 }, radius: 0.9 },
  { id: 'varal', pos: { x: -12.2, z: 2.6 }, radius: 2.4 },
  { id: 'canteiro', pos: { x: 12.4, z: 3 }, radius: 2.2 },
  // Small things standing in the square.
  { id: 'lampiao', pos: { x: -3.7, z: -4.3 }, radius: 0.3 },
  { id: 'lampiao', pos: { x: -5.1, z: 1 }, radius: 0.3 },
  { id: 'lampiao', pos: { x: 5.1, z: -3.2 }, radius: 0.3 },
  { id: 'lampiao', pos: { x: 5.4, z: 1.2 }, radius: 0.3 },
  { id: 'radio', pos: { x: 8.75, z: 3.45 }, radius: 0.5 },
  { id: 'cesta', pos: { x: 8.35, z: 4.75 }, radius: 0.45 },
  { id: 'banquinho', pos: { x: -8.7, z: 6.2 }, radius: 0.45 },
];
