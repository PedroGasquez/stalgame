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

/** Steps of alpha: nobody sees more of them on an edge, and fewer make a smaller file. */
const ALPHAS = 15;

/** Encodes sRGB pixels with straight alpha. quality goes from 0 to 1 and is only for the colour. */
export async function encodeWebp(pixels, width, height, quality) {
  const encode = async (picture, at) => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    canvas.getContext('2d').putImageData(new ImageData(picture, width, height), 0, 0);
    return chunksOf(new Uint8Array(await (await blobOf(canvas, at)).arrayBuffer()));
  };
  const colour = new Uint8ClampedArray(pixels);
  const alpha = new Uint8ClampedArray(pixels.length);
  for (let i = 3; i < pixels.length; i += 4) {
    alpha[i - 2] = (Math.round((pixels[i] * ALPHAS) / 255) * 255) / ALPHAS;
    colour[i] = alpha[i] = 255;
  }
  const [{ 'VP8 ': lossy }, { VP8L: exact }] = [await encode(colour, quality), await encode(alpha, 1)];
  if (!lossy || !exact) throw new Error('Este navegador não codifica WebP como se espera.');
  return joinAlpha(lossy, exact, width, height);
}
