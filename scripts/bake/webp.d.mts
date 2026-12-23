// Types of the parts of webp.mjs that are tested.

export function chunksOf(bytes: Uint8Array): Record<string, Uint8Array>;
export function continueColour(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray;
export function joinAlpha(colour: Uint8Array, alpha: Uint8Array, width: number, height: number): Uint8Array;
