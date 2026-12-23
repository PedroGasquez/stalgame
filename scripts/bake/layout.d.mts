// Types of layout.mjs, for the tests and for the game.

/** The .json next to each sheet. Its conventions are at the top of layout.mjs. */
export type Sheet = {
  /** Side of a frame, in pixels. */
  frame: number;
  directions: 8;
  frames: number;
  /** World units across a frame. */
  unitsPerFrame: number;
  /** The ground under the model, 0 to 1 from the top left corner of the frame. */
  anchor: { x: number; y: number };
};

export type Motion = 'walk' | 'idle';
export type Bounds = { left: number; right: number; bottom: number; top: number };

export const FRAME: number;
export const DIRECTIONS: 8;
export const FRAMES: number;
export function cell(direction: number, frame: number, frames?: number): { x: number; y: number };
export function directionYaw(direction: number): number;
export function codedPose(
  motion: Motion,
  frame: number,
  frames: number,
): { hop: number; roll: number; wide: number; tall: number };
export function clipTimes(duration: number, frames: number, from?: number, to?: number): number[];
export function fit(bounds: Bounds, unitsPerFrame?: number): Pick<Sheet, 'unitsPerFrame' | 'anchor'>;
export function toPetrol(data: Uint8ClampedArray, petrol: number[]): number;
export function shrink(render: Float32Array, factor: number): Uint8ClampedArray;
