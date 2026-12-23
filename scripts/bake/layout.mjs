// The parts of the sprite baker that are plain calculation: where each picture goes in the
// sheet, how a model without a skeleton moves, how big it is drawn and how pixels are cleaned.
//
// What a reader of the sheets must assume:
// - Rows are directions, columns are frames, and cell() gives the top left corner in pixels.
//   Row 0 faces the camera (+z) and each row turns 45 degrees counter-clockwise seen from
//   above, so the row of a yaw of atan2(x, z) is round(yaw / 45 degrees), modulo 8.
// - The picture is what an orthographic camera tilted 50 degrees sees, light included. Draw it
//   unlit, on a square of unitsPerFrame that faces the camera.
// - anchor is the point on the ground under the model, from the top left corner of the frame.
// - Colours are sRGB with STRAIGHT alpha, and colour goes on for a few pixels under the
//   transparent ones. Load with premultiplyAlpha = false and use normal blending, or multiply
//   by alpha after sampling. No halo then, with linear filtering or with an alpha test.

/** Side of a frame, in pixels. */
export const FRAME = 128;
export const DIRECTIONS = 8;
/** Frames per direction, unless --frames says otherwise. */
export const FRAMES = 6;
/** Pixels left free on each side of a frame: 2 are promised, 1 is slack for rounding. */
const MARGIN = 3;
/** How far colour spreads under transparent pixels, enough for three levels of mipmaps. */
const SPREAD = 8;

const TAU = Math.PI * 2;
const wrap = (value, size) => ((value % size) + size) % size;

export function cell(direction, frame, frames = FRAMES) {
  return { x: wrap(frame, frames) * FRAME, y: wrap(direction, DIRECTIONS) * FRAME };
}

export const directionYaw = (direction) => (direction * TAU) / DIRECTIONS;

/**
 * Pose of a model without animation in one of the frames of its cycle. hop is a fraction of
 * the model's height; wide and tall are scales. The walk is the one the game gives the Bulim.
 */
export function codedPose(motion, frame, frames) {
  // Starting a quarter of a frame late, no two neighbours fall on the same height of the wave.
  const wave = Math.sin(((frame + 0.25) / frames) * TAU);
  if (motion === 'idle') return { hop: 0, roll: 0, wide: 1 - wave * 0.02, tall: 1 + wave * 0.02 };
  const lift = Math.abs(wave);
  return { hop: lift * 0.13, roll: wave * 0.16, wide: 1.04 - lift * 0.08, tall: 0.92 + lift * 0.16 };
}

/**
 * Moments of a clip to photograph. The whole clip is a loop, so its last pose, equal to the
 * first, is left out. A range is a single action, so both ends are in.
 */
export function clipTimes(duration, frames, from, to) {
  if (from === undefined && to === undefined) {
    return Array.from({ length: frames }, (_, i) => (i * duration) / frames);
  }
  const start = from ?? 0;
  const end = to ?? duration;
  if (!(start >= 0 && start < end && end <= duration)) {
    throw new Error(
      `O trecho de ${start} a ${end} s não serve: a animação vai de 0 a ${duration.toFixed(2)} s, e --from vem antes de --to.`,
    );
  }
  return Array.from({ length: frames }, (_, i) => (i === frames - 1 && i > 0 ? end : start + (i * (end - start)) / (frames - 1 || 1)));
}

/** Scale and anchor that hold the bounds, given in units around the ground point, y upwards. */
export function fit({ left, right, bottom, top }, unitsPerFrame) {
  const largest = Math.max(right - left, top - bottom);
  const enough = Math.ceil(((largest * FRAME) / (FRAME - 2 * MARGIN)) * 100) / 100;
  if (unitsPerFrame < enough) {
    throw new Error(
      `Com ${unitsPerFrame} unidades por quadro o modelo seria cortado. Ele precisa de --units-per-frame ${enough} ou mais; use o mesmo valor em todas as folhas do personagem.`,
    );
  }
  const units = unitsPerFrame ?? enough;
  const round = (value) => Math.round(value * 1e4) / 1e4;
  return {
    unitsPerFrame: units,
    anchor: { x: round(0.5 - (left + right) / 2 / units), y: round(0.5 + (bottom + top) / 2 / units) },
  };
}

const toLinear = (byte) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toByte = (light) => 255 * (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);
const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smoothstep = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Turns the saturated blues of a picture (sRGB bytes, RGBA) into the given colour, in place.
 * Their average becomes that colour, and each pixel stays as much lighter or darker as it was.
 * Returns the share of the picture that changed.
 */
export function toPetrol(data, petrol) {
  const target = petrol.map(toLinear);
  const blues = new Float32Array(data.length / 4);
  let amount = 0;
  let light = 0;
  for (let i = 0; i < blues.length; i++) {
    const [r, g, b] = data.subarray(i * 4, i * 4 + 3);
    if (b <= r) continue;
    blues[i] = smoothstep(0.15, 0.4, (b - r) / b) * smoothstep(-0.1, 0, (b - g) / b);
    amount += blues[i];
    light += blues[i] * luminance(toLinear(r), toLinear(g), toLinear(b));
  }
  if (!light) return 0;
  const average = light / amount;
  blues.forEach((blue, i) => {
    if (!blue) return;
    const own = [...data.subarray(i * 4, i * 4 + 3)].map(toLinear);
    const shade = luminance(...own) / average;
    own.forEach((value, c) => (data[i * 4 + c] = Math.round(toByte(value + (target[c] * shade - value) * blue))));
  });
  return amount / blues.length;
}

/**
 * Shrinks a render, factor times larger than a frame, to one frame of sRGB bytes with straight
 * alpha. The render is in linear light with premultiplied alpha, which is what makes a plain
 * average right at the edges.
 */
export function shrink(render, factor) {
  const out = new Uint8ClampedArray(FRAME * FRAME * 4);
  const size = FRAME * factor;
  for (let y = 0; y < FRAME; y++) {
    for (let x = 0; x < FRAME; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = y * factor; sy < (y + 1) * factor; sy++) {
        for (let sx = x * factor; sx < (x + 1) * factor; sx++) {
          for (let c = 0; c < 4; c++) sum[c] += render[(sy * size + sx) * 4 + c];
        }
      }
      const at = (y * FRAME + x) * 4;
      const alpha = Math.round((255 * sum[3]) / factor ** 2);
      if (!alpha) continue;
      for (let c = 0; c < 3; c++) out[at + c] = Math.round(toByte(sum[c] / sum[3]));
      out[at + 3] = alpha;
    }
  }
  spreadColour(out);
  return out;
}

/** Gives transparent pixels the colour of their neighbours, ring after ring. */
function spreadColour(image) {
  const known = Uint8Array.from({ length: FRAME * FRAME }, (_, i) => (image[i * 4 + 3] ? 1 : 0));
  for (let ring = 0; ring < SPREAD; ring++) {
    const found = [];
    for (let y = 0; y < FRAME; y++) {
      for (let x = 0; x < FRAME; x++) {
        if (known[y * FRAME + x]) continue;
        const sum = [0, 0, 0];
        let count = 0;
        for (let ny = Math.max(0, y - 1); ny <= Math.min(FRAME - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(FRAME - 1, x + 1); nx++) {
            const at = ny * FRAME + nx;
            if (!known[at]) continue;
            count++;
            for (let c = 0; c < 3; c++) sum[c] += image[at * 4 + c];
          }
        }
        if (count) found.push([y * FRAME + x, sum.map((value) => value / count)]);
      }
    }
    for (const [at, colour] of found) {
      image.set(colour, at * 4);
      known[at] = 1;
    }
  }
}
