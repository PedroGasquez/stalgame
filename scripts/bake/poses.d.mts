// Types of the parts of poses.mjs that are tested.

export const ANKLE: { back: number; up: number };
export const STRIDE: number;
export function runningFoot(phase: number): [ahead: number, up: number, pitch: number];
