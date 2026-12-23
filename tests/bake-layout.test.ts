import { describe, expect, it } from 'vitest';
import {
  cell,
  clipTimes,
  codedPose,
  directionYaw,
  DIRECTIONS,
  fit,
  FRAME,
  FRAMES,
  shrink,
  toPetrol,
} from '../scripts/bake/layout.mjs';

const PETROL = [0x1f, 0x6f, 0x7c];

describe('sheet layout', () => {
  it('gives every direction and frame its own cell inside the 768x1024 sheet', () => {
    const seen = new Set<string>();
    for (let direction = 0; direction < DIRECTIONS; direction++) {
      for (let frame = 0; frame < FRAMES; frame++) {
        const { x, y } = cell(direction, frame);
        seen.add(`${x},${y}`);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + FRAME).toBeLessThanOrEqual(768);
        expect(y + FRAME).toBeLessThanOrEqual(1024);
        expect([x % FRAME, y % FRAME]).toEqual([0, 0]);
      }
    }
    expect(seen.size).toBe(48);
  });

  it('puts directions in rows and frames in columns', () => {
    expect(cell(0, 0)).toEqual({ x: 0, y: 0 });
    expect(cell(2, 5)).toEqual({ x: 640, y: 256 });
  });

  it('starts over after the last frame, whatever the number of frames', () => {
    expect(cell(3, 6)).toEqual(cell(3, 0));
    expect(cell(3, 6, 10)).toEqual({ x: 768, y: 384 });
    expect(cell(3, 10, 10)).toEqual(cell(3, 0, 10));
  });

  it('turns counter-clockwise seen from above, starting towards the camera (+z)', () => {
    const facing = (d: number) => [Math.sin(directionYaw(d)), Math.cos(directionYaw(d))].map((v) => Math.round(v) + 0);
    expect(facing(0)).toEqual([0, 1]);
    expect(facing(2)).toEqual([1, 0]); // right of the screen
    expect(facing(4)).toEqual([0, -1]);
    expect(facing(6)).toEqual([-1, 0]);
  });
});

describe('poses made in code', () => {
  it.each(['walk', 'idle'] as const)('%s closes its cycle without a jerk', (motion) => {
    const poses = Array.from({ length: FRAMES + 1 }, (_, i) => Object.values(codedPose(motion, i, FRAMES)));
    poses[FRAMES].forEach((value, i) => expect(value).toBeCloseTo(poses[0][i], 9));
    const steps = poses.slice(1).map((pose, i) => Math.max(...pose.map((v, k) => Math.abs(v - poses[i][k]))));
    expect(steps[FRAMES - 1]).toBeLessThanOrEqual(Math.max(...steps.slice(0, -1)) + 1e-9);
    expect(Math.min(...steps)).toBeGreaterThan(0.001); // and never stands still
  });

  it('never sinks the walk into the ground, and sways to both sides', () => {
    const poses = Array.from({ length: FRAMES }, (_, i) => codedPose('walk', i, FRAMES));
    expect(Math.min(...poses.map((p) => p.hop))).toBeGreaterThanOrEqual(0);
    expect(Math.min(...poses.map((p) => p.roll))).toBeLessThan(-0.1);
    expect(Math.max(...poses.map((p) => p.roll))).toBeGreaterThan(0.1);
  });
});

describe('clip times', () => {
  it('spreads a loop evenly and leaves out the repeated last pose', () => {
    expect(clipTimes(3, 6)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
  });

  it('samples both ends of a range', () => {
    const times = clipTimes(6.6, 5, 1.5, 2.3);
    [1.5, 1.7, 1.9, 2.1, 2.3].forEach((t, i) => expect(times[i]).toBeCloseTo(t));
    expect(times[4]).toBe(2.3);
  });

  it('completes a range with only one end', () => {
    expect(clipTimes(2, 3, 1)).toEqual([1, 1.5, 2]);
    expect(clipTimes(2, 3, undefined, 1)).toEqual([0, 0.5, 1]);
    expect(clipTimes(2, 1, 1)).toEqual([1]);
  });

  it.each([[-1, 1], [0, 2.1], [1, 1], [1.5, 1], [3, undefined]])('rejects the range %s to %s in a 2 s clip', (from, to) => {
    expect(() => clipTimes(2, 6, from, to)).toThrow(/2\.00 s/);
  });
});

describe('framing', () => {
  const bounds = { left: -0.4, right: 0.8, bottom: -0.3, top: 1.1 };

  it('fits the bounds with at least 2 px to spare on every side', () => {
    const { unitsPerFrame, anchor } = fit(bounds);
    const px = FRAME / unitsPerFrame;
    expect(anchor.x * FRAME + bounds.left * px).toBeGreaterThan(2);
    expect(anchor.x * FRAME + bounds.right * px).toBeLessThan(FRAME - 2);
    expect(anchor.y * FRAME - bounds.top * px).toBeGreaterThan(2);
    expect(anchor.y * FRAME - bounds.bottom * px).toBeLessThan(FRAME - 2);
    expect(unitsPerFrame).toBeLessThan(1.4 * 1.1); // and does not waste the frame
  });

  it('keeps a fixed scale, or says which one would be enough', () => {
    expect(fit(bounds, 3).unitsPerFrame).toBe(3);
    const enough = fit(bounds).unitsPerFrame;
    expect(fit(bounds, enough).unitsPerFrame).toBe(enough);
    expect(() => fit(bounds, enough - 0.02)).toThrow(`--units-per-frame ${enough}`);
  });
});

describe('petrol blue', () => {
  const change = (...pixel: number[]) => {
    const data = new Uint8ClampedArray([...pixel, 255]);
    toPetrol(data, PETROL);
    return [...data].slice(0, 3);
  };

  it('moves blue to petrol and keeps its shading', () => {
    expect(change(60, 120, 190)).toEqual(PETROL);
    const two = new Uint8ClampedArray([40, 90, 150, 255, 80, 150, 220, 255]);
    toPetrol(two, PETROL);
    expect(two[1]).toBeLessThan(PETROL[1]);
    expect(two[5]).toBeGreaterThan(PETROL[1]);
  });

  it.each([
    ['brown', 0x4a, 0x2c, 0x22],
    ['cream', 0xf4, 0xe2, 0xbd],
    ['wine', 0x9c, 0x2f, 0x45],
    ['grey', 0x80, 0x80, 0x84],
  ])('leaves %s alone', (_, r, g, b) => {
    expect(change(r, g, b)).toEqual([r, g, b]);
  });
});

describe('shrinking a frame', () => {
  /** A picture twice the frame: light on the left half and nothing on the right. */
  const picture = (edge: number, light: number) => {
    const size = FRAME * 2;
    const source = new Float32Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < edge; x++) source.fill(1, (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
    for (let i = 0; i < source.length; i++) if (i % 4 < 3) source[i] *= light;
    return source;
  };
  const pixel = (image: Uint8ClampedArray, x: number, y = 64) => [...image.slice((y * FRAME + x) * 4, (y * FRAME + x) * 4 + 4)];

  it('keeps the full colour where the edge is half transparent', () => {
    const image = shrink(picture(129, 1), 2);
    expect(pixel(image, 63)).toEqual([255, 255, 255, 255]);
    expect(pixel(image, 64)).toEqual([255, 255, 255, 128]);
  });

  it('spreads colour under the transparent neighbours, without making them visible', () => {
    const image = shrink(picture(128, 0.5), 2);
    expect(pixel(image, 63)).toEqual([188, 188, 188, 255]); // linear 0.5 in sRGB
    expect(pixel(image, 64)).toEqual([188, 188, 188, 0]);
    expect(pixel(image, 66)).toEqual([188, 188, 188, 0]);
    expect(pixel(image, 127)).toEqual([0, 0, 0, 0]);
  });
});
