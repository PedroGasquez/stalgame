// The picture that a model wears, read and painted again by where each point of it is on the model.
import * as THREE from 'three';

/** The picture of a texture, as pixels that can be read and changed. */
export function pixelsOf({ image }) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return { canvas, context, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
}

/** A texture of a picture that was changed, read in the same way as the old one. */
export function pictureOf({ canvas, context, pixels }, old) {
  context.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  return Object.assign(map, { flipY: old.flipY, colorSpace: old.colorSpace, wrapS: old.wrapS, wrapT: old.wrapT, anisotropy: 8 });
}

/** The same texture painted again: change(at, colour) gets each point of it and changes its colour. places has where each vertex is. */
export function paintByPlace(map, geometry, places, change) {
  const picture = pixelsOf(map);
  const { data, width, height } = picture.pixels;
  const { uv } = geometry.attributes;
  const index = geometry.index.array;
  const known = new Float32Array(width * height * 3).fill(NaN);
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
    const [x0, y0, x1, y1, x2, y2] = [i, j, k].flatMap((n) => [uv.getX(n) * width - 0.5, uv.getY(n) * height - 0.5]);
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!area) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(height - 1, Math.max(y0, y1, y2)); y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(width - 1, Math.max(x0, x1, x2)); x++) {
        const s = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area;
        const r = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area;
        if (s < -0.01 || r < -0.01 || s + r > 1.01) continue;
        for (let c = 0; c < 3; c++) {
          const [p, q, w] = [places[i], places[j], places[k]].map((at) => at.getComponent(c));
          known[(y * width + x) * 3 + c] = p + (q - p) * s + (w - p) * r;
        }
      }
    }
  }
  // The picture goes on a little beyond each island: that part belongs to its nearest point.
  let edge = [];
  for (let i = 0; i < width * height; i++) if (!Number.isNaN(known[i * 3])) edge.push(i);
  for (let ring = 0; ring < 12; ring++) {
    const next = [];
    for (const i of edge) {
      for (const o of [i - 1, i + 1, i - width, i + width]) {
        if (o < 0 || o >= width * height || !Number.isNaN(known[o * 3])) continue;
        known.copyWithin(o * 3, i * 3, i * 3 + 3);
        next.push(o);
      }
    }
    edge = next;
  }
  const at = new THREE.Vector3();
  const colour = new THREE.Color();
  for (let i = 0; i < width * height; i++) {
    if (Number.isNaN(known[i * 3])) continue;
    colour.fromArray(data, i * 4).multiplyScalar(1 / 255);
    change(at.fromArray(known, i * 3), colour);
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(255 * [colour.r, colour.g, colour.b][c]);
  }
  return pictureOf(picture, map);
}
