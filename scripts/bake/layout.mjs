// The parts of the sprite baker that are plain calculation: where each picture goes in the
// sheet, how big it is drawn and what is done to its pixels.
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

export const DIRECTIONS = 8;
/** Pixels left free on each side of a frame: 2 are promised, 1 is slack for rounding. */
const MARGIN = 3;
/** How far colour spreads under transparent pixels, enough for three levels of mipmaps. */
const SPREAD = 8;

const TAU = Math.PI * 2;
const wrap = (value, size) => ((value % size) + size) % size;

/** Top left corner of a frame of that size, in a sheet with that many of them in each direction. */
export function cell(direction, frame, frames, size) {
  return { x: wrap(frame, frames) * size, y: wrap(direction, DIRECTIONS) * size };
}

/**
 * The same pictures in reading order, so many in each row: one row of all the acts of somebody
 * would be wider than a graphics card takes. Returns the pixels and how many rows they take.
 */
export function inRows(pixels, size, frames, columns) {
  const rows = Math.ceil(frames / columns);
  const out = new Uint8ClampedArray(columns * size * rows * size * 4);
  for (let frame = 0; frame < frames; frame++) {
    const [left, top] = [(frame % columns) * size, Math.floor(frame / columns) * size];
    for (let y = 0; y < size; y++) {
      const from = (y * frames * size + frame * size) * 4;
      out.set(pixels.subarray(from, from + size * 4), ((top + y) * columns * size + left) * 4);
    }
  }
  return { pixels: out, rows };
}

export const directionYaw = (direction) => (direction * TAU) / DIRECTIONS;

/** Scale and anchor that hold the bounds, given in units around the ground point, y upwards. */
export function fit({ left, right, bottom, top }, size) {
  const largest = Math.max(right - left, top - bottom);
  const units = Math.ceil(((largest * size) / (size - 2 * MARGIN)) * 100) / 100;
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
export function shrink(render, factor, size) {
  const out = new Uint8ClampedArray(size * size * 4);
  const side = size * factor;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = y * factor; sy < (y + 1) * factor; sy++) {
        for (let sx = x * factor; sx < (x + 1) * factor; sx++) {
          for (let c = 0; c < 4; c++) sum[c] += render[(sy * side + sx) * 4 + c];
        }
      }
      const at = (y * size + x) * 4;
      const alpha = Math.round((255 * sum[3]) / factor ** 2);
      if (!alpha) continue;
      for (let c = 0; c < 3; c++) out[at + c] = Math.round(toByte(sum[c] / sum[3]));
      out[at + 3] = alpha;
    }
  }
  spreadColour(out, size);
  return out;
}

/** The darkest a line gets, and how much of the colour next to it stays in it. */
const INK = [0.012, 0.006, 0.01];
const INK_COLOUR = 0.16;

/**
 * Draws a line of that many pixels around a square render, in place: linear light, premultiplied
 * alpha. Each part of it is a dark shade of the colour it goes around.
 */
export function outline(render, side, width) {
  const reach = Math.ceil(width);
  const around = [];
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) if (Math.hypot(x, y) <= width + 0.5) around.push([x, y, Math.hypot(x, y)]);
  }
  const solid = (x, y) => x >= 0 && y >= 0 && x < side && y < side && render[(y * side + x) * 4 + 3] > 0.5;
  const nearest = new Map();
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      if (!solid(x, y) || (solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) continue;
      for (const [dx, dy, distance] of around) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 0 || ny < 0 || nx >= side || ny >= side) continue;
        const at = ny * side + nx;
        if (render[at * 4 + 3] >= 1) continue;
        const known = nearest.get(at);
        if (!known || distance < known[1]) nearest.set(at, [(y * side + x) * 4, distance]);
      }
    }
  }
  const lines = [...nearest].map(([at, [from, distance]]) => {
    const cover = Math.min(1, Math.max(0, width + 0.5 - distance)) * (1 - render[at * 4 + 3]);
    const ink = INK.map((dark, c) => cover * (dark + (INK_COLOUR * render[from + c]) / render[from + 3]));
    return [at * 4, ink, cover];
  });
  for (const [at, ink, cover] of lines) {
    for (let c = 0; c < 3; c++) render[at + c] += ink[c];
    render[at + 3] += cover;
  }
}

/** Gives transparent pixels the colour of their neighbours, ring after ring. */
function spreadColour(image, size) {
  const known = Uint8Array.from({ length: size * size }, (_, i) => (image[i * 4 + 3] ? 1 : 0));
  for (let ring = 0; ring < SPREAD; ring++) {
    const found = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (known[y * size + x]) continue;
        const sum = [0, 0, 0];
        let count = 0;
        for (let ny = Math.max(0, y - 1); ny <= Math.min(size - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(size - 1, x + 1); nx++) {
            const at = ny * size + nx;
            if (!known[at]) continue;
            count++;
            for (let c = 0; c < 3; c++) sum[c] += image[at * 4 + c];
          }
        }
        if (count) found.push([y * size + x, sum.map((value) => value / count)]);
      }
    }
    for (const [at, colour] of found) {
      image.set(colour, at * 4);
      known[at] = 1;
    }
  }
}
