import type { ClassId, Fighter } from '../sim/types';
import type { PlaceId } from '../village/map';

// What the page tells the drawing of the village, besides where the hero is. The residents, the
// place and the sounds follow the same clock at the forge.

export type ForgeAct = 'martela' | 'sucesso' | 'falha';

/** The scene of the forge while it plays. progress goes from 0 to 1 in each act. */
export type ForgeScene = {
  act: ForgeAct;
  progress: number;
  /** The weapon on the anvil. Without it, the one the hero carries. */
  weapon?: Fighter;
};

/** Seconds of each act. The result comes after the three blows and a pause. */
export const FORGE_TIME: Record<ForgeAct, number> = { martela: 2.1, sucesso: 1.8, falha: 1.8 };
/** When the hammer lands, as parts of martela. After the last one everybody holds their breath. */
export const BLOWS = [0.2, 0.44, 0.68];

export type VillageState = {
  /** The clothes of the hero and the weapon he carries. */
  classId: ClassId;
  /** Level of that weapon, for its glow. */
  weaponLevel?: number;
  /** Who he is talking to, while any window of theirs is open. */
  talking: PlaceId | null;
  forge: ForgeScene | null;
};
