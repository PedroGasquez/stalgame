// A WebP of lossy colour and exact alpha. The encoder of the browser erases the colour of clear
// pixels, which the filters of the graphics card mix into the edges; here colour and alpha are
// encoded apart, by the browser, and joined in one file (RFC 9649).

const blobOf = (canvas, quality) => new Promise((done) => canvas.toBlob(done, 'image/webp', quality));

/** The parts of a WebP file, by name. */
export function chunksOf(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const name = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (name(0) !== 'RIFF' || name(8) !== 'WEBP') throw new Error('Isto não é um WebP.');
  const chunks = {};
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    chunks[name(at)] = bytes.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  return chunks;
}

/** Joins a picture of colour, a VP8 chunk, with one of alpha, a VP8L chunk with it in the green. */
export function joinAlpha(colour, alpha, width, height) {
  const about = new Uint8Array(10);
  about[0] = 0x10; // it has alpha
  [width - 1, height - 1].forEach((side, i) => [0, 8, 16].forEach((shift, b) => (about[4 + i * 3 + b] = side >> shift)));
  // As alpha, the lossless picture goes without its own header of 5 bytes, after one that says so.
  const plain = new Uint8Array(alpha.length - 4);
  plain[0] = 1;
  plain.set(alpha.subarray(5), 1);
  const chunks = [['VP8X', about], ['ALPH', plain], ['VP8 ', colour]];
  const total = chunks.reduce((sum, [, data]) => sum + 8 + data.length + (data.length % 2), 4);
  const file = new Uint8Array(8 + total);
  const view = new DataView(file.buffer);
  const write = (text, at) => [...text].forEach((letter, i) => (file[at + i] = letter.charCodeAt(0)));
  write('RIFF', 0);
  view.setUint32(4, total, true);
  write('WEBP', 8);
  let at = 12;
  for (const [name, data] of chunks) {
    write(name, at);
    view.setUint32(at + 4, data.length, true);
    file.set(data, at + 8);
    at += 8 + data.length + (data.length % 2);
  }
  return file;
}

/**
 * Gives the clear pixels a soft continuation of the picture, because every edge costs bytes: each
 * one takes the average of the closest square, of any size, that has some colour.
 */
export function continueColour(pixels, width, height) {
  const known = (i) => pixels[i + 3] || pixels[i] || pixels[i + 1] || pixels[i + 2];
  const first = new Float32Array(width * height * 4);
  for (let i = 0; i < first.length; i += 4) if (known(i)) first.set([pixels[i], pixels[i + 1], pixels[i + 2], 1], i);
  const levels = [{ w: width, h: height, sum: first }];
  while (levels[0].w > 1 || levels[0].h > 1) {
    const { w, h, sum } = levels[0];
    const half = { w: Math.ceil(w / 2), h: Math.ceil(h / 2) };
    half.sum = new Float32Array(half.w * half.h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const to = ((y >> 1) * half.w + (x >> 1)) * 4;
        for (let c = 0; c < 4; c++) half.sum[to + c] += sum[(y * w + x) * 4 + c];
      }
    }
    for (let i = 0; i < half.sum.length; i += 4) {
      const count = half.sum[i + 3];
      for (let c = 0; c < 4 && count; c++) half.sum[i + c] /= count;
    }
    levels.unshift(half);
  }
  for (let n = 1; n < levels.length; n++) {
    const [coarse, { w, h, sum }] = [levels[n - 1], levels[n]];
    for (let i = 0; i < sum.length; i += 4) {
      if (sum[i + 3]) continue;
      // Between the middles of the four larger squares around it.
      const [x, y] = [((i / 4) % w) / 2 - 0.25, Math.floor(i / 4 / w) / 2 - 0.25];
      const [left, top] = [Math.floor(x), Math.floor(y)];
      for (const [px, py] of [[left, top], [left + 1, top], [left, top + 1], [left + 1, top + 1]]) {
        const share = (1 - Math.abs(x - px)) * (1 - Math.abs(y - py));
        const from = (Math.min(Math.max(py, 0), coarse.h - 1) * coarse.w + Math.min(Math.max(px, 0), coarse.w - 1)) * 4;
        for (let c = 0; c < 3; c++) sum[i + c] += share * coarse.sum[from + c];
      }
      sum[i + 3] = 1;
    }
  }
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < out.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = first[i + c];
  return out;
}

/**
 * Steps of alpha. The game cuts every sprite sharp in the middle of its edge, so more of them are not seen, and
 * with 4 values or fewer a lossless WebP packs 4 pixels in a byte.
 */
const ALPHAS = 3;

/** Encodes sRGB pixels with straight alpha. quality goes from 0 to 1 and is only for the colour. */
export async function encodeWebp(pixels, width, height, quality) {
  const encode = async (picture, at) => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    canvas.getContext('2d').putImageData(new ImageData(picture, width, height), 0, 0);
    return chunksOf(new Uint8Array(await (await blobOf(canvas, at)).arrayBuffer()));
  };
  const colour = continueColour(pixels, width, height);
  const alpha = new Uint8ClampedArray(pixels.length);
  for (let i = 3; i < pixels.length; i += 4) {
    alpha[i - 2] = (Math.round((pixels[i] * ALPHAS) / 255) * 255) / ALPHAS;
    colour[i] = alpha[i] = 255;
  }
  const [{ 'VP8 ': lossy }, { VP8L: exact }] = [await encode(colour, quality), await encode(alpha, 1)];
  if (!lossy || !exact) throw new Error('Este navegador não codifica WebP como se espera.');
  return joinAlpha(lossy, exact, width, height);
}
