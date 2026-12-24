// Types of layout.mjs, for the tests and for the game.

/** The .json next to each sheet. Its conventions are at the top of layout.mjs. */
export type Sheet = {
  /** Side of a frame, in pixels. */
  frame: number;
  /** Rows of the sheet: 8, or as many as the game needs. */
  directions: number;
  frames: number;
  /** World units across a frame. */
  unitsPerFrame: number;
  /** The ground under the model, 0 to 1 from the top left corner of the frame. */
  anchor: { x: number; y: number };
};

/** The same for the Rei, with what each frame has already done and what the game draws on it. */
export type BossSheet = Sheet & {
  /** The direction of each row. They are not whole, because from the side he turns to the camera: 1.4 is 63 degrees. */
  rows: number[];
  names: string[];
  /** Degrees he leans ahead, rolls to his right and twists, and the x and z that he does it around. */
  tilts: number[][];
  /** Three vectors for each eye: where it is, and the way from there to its left and to its top edge. */
  eyes: number[][];
  /** Where the crown sits, and the way up from there. */
  seats: number[][];
};

/** The same for Dona Fiapo. Her walks have a row for each direction; her blows are in reading order, by their names. */
export type PuppetTold = Sheet & {
  rows?: number[];
  names?: string[];
  /**
   * For each picture and each of its directions: where her threads are tied (wrists, knees, the top of her head and
   * shoulders) and where her ember is, three numbers each, in units, for who faces +z.
   */
  strings: number[][][];
};

/** The same for somebody of the village: pictures in reading order, so that a row has frames of them and directions counts the rows. */
export type FolkSheet = Sheet & {
  /** How high a label must be to stay over the head. */
  top: number;
  /** The first picture of each act and how many it has. */
  acts: Record<string, number[]>;
};

export type Bounds = { left: number; right: number; bottom: number; top: number };

export const DIRECTIONS: 8;
export function cell(direction: number, frame: number, frames: number, size: number): { x: number; y: number };
export function inRows(pixels: Uint8ClampedArray, size: number, frames: number, columns: number): { pixels: Uint8ClampedArray; rows: number };
export function directionYaw(direction: number): number;
export function fit(bounds: Bounds, size: number): Pick<Sheet, 'unitsPerFrame' | 'anchor'>;
export function toPetrol(data: Uint8ClampedArray, petrol: number[]): number;
export function shrink(render: Float32Array, factor: number, size: number): Uint8ClampedArray;
export function outline(render: Float32Array, side: number, width: number): void;
