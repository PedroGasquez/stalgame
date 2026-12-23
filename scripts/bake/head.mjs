// What every hero has: the regions of his painted body, hair under the headgear, live eyes.
import * as THREE from 'three';
import { ball, cord, fuse, piece, place } from './kit.mjs';

const { clamp } = THREE.MathUtils;
const INK = 0x2a1814;
const HAIR = [0x5a3320, 0x6e4128, 0x492817];

/** The part of the painted body at a point, from where it is and the colour it has in the file. */
export function regionAt({ x, y }, { r, g, b }) {
  const light = Math.max(r, g, b);
  const grey = light - Math.min(r, g, b) < 0.1 * light + 0.02;
  const brown = grey || light < 0.6 || g < r * 0.72;
  if (y > 1.62 || (y > 1.13 && b > r * 1.1 && b > 0.18)) return 'cap';
  if (y > 0.6 && y < 1.2 && Math.abs(x) < 0.34 && r > g * 1.75 && r > b * 1.15) return 'scarf';
  if (y > 1.13 && Math.abs(x) < 0.5) return 'skin';
  if (y < 0.34) return 'boots';
  if (y < 0.5 && brown) return 'legs';
  if (Math.abs(x) > 0.55 || (Math.abs(x) > 0.46 && brown)) return 'gloves';
  if ((b > r * 0.95 && !grey) || (r > 0.6 && b < r * 0.42)) return 'patch';
  return 'coat';
}

/** The face stays clear in the shade of a hat. */
export const clearFace = (body, least = 0.78) =>
  body.brighten((at, colour) => (at.z > 0 && regionAt(at, colour) === 'skin' ? least : 0));

/** How bright each region is in the file, so that a new colour keeps its folds and shadows. */
const BRIGHT = { cap: 0.72, scarf: 0.55, boots: 0.38, legs: 0.36, gloves: 0.4, patch: 0.62, coat: 0.86 };

/** Dyes the body. dyes gives the new colour of each region, or a function of the point that gives it. */
export function dye(body, dyes) {
  const cloth = new THREE.Color();
  body.repaint((at, colour) => {
    const region = regionAt(at, colour);
    const wanted = typeof dyes[region] === 'function' ? dyes[region](at) : dyes[region];
    if (wanted === undefined) return;
    const light = Math.max(colour.r, colour.g, colour.b);
    const shade = clamp(light / BRIGHT[region], 0.4, 1.3) ** 0.75;
    cloth.set(wanted).convertLinearToSRGB();
    colour.setRGB(Math.min(1, cloth.r * shade), Math.min(1, cloth.g * shade), Math.min(1, cloth.b * shade));
  });
}

/** Middle and half sizes of the hair, which takes the place of the cap. */
const SKULL = { at: [0.005, 1.37, -0.03], size: [0.335, 0.35, 0.325] };

/** Presses the cap onto the head, where it becomes the hair. */
export function pressCap(body) {
  const middle = new THREE.Vector3(...SKULL.at);
  const p = new THREE.Vector3();
  body.reshape((at, colour) => {
    if (regionAt(at, colour) !== 'cap') return;
    p.subVectors(at, middle);
    const far = Math.hypot(p.x / SKULL.size[0], p.y / SKULL.size[1], p.z / SKULL.size[2]);
    if (far > 1) at.copy(middle).addScaledVector(p, 1 / far);
  });
}

export const hairColour = ({ x, y, z }) => HAIR[Math.abs(Math.floor(Math.atan2(x, z) * 9 + y * 6)) % 3];

/** One lock of hair: from where it grows to its end, thick in the middle. */
const lock = (points, size, tone) =>
  piece(cord(points, (t) => size * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8, { along: 16, across: 7 }), HAIR[tone % 3]);

/** Locks over the forehead, by the ears and on the neck. */
export function locks({ fringe = true, back = true } = {}) {
  const pieces = [];
  if (fringe) {
    [-0.95, -0.62, -0.3, 0.04, 0.36, 0.7, 1].forEach((angle, i) => {
      const out = (r) => [Math.sin(angle) * r, Math.cos(angle) * r];
      const [x0, z0] = out(0.2);
      const [x1, z1] = out(0.27);
      const [x2, z2] = out(0.32);
      const long = 0.03 * Math.abs(Math.sin(i * 2.3)) + 0.05 * Math.abs(angle);
      const sweep = -0.045 + 0.05 * Math.sign(angle) * Math.abs(angle);
      pieces.push(lock([[x0, 1.63, z0 - 0.02], [x1, 1.58, z1 - 0.02], [x2 + sweep * 0.6, 1.52 - long, z2 - 0.012], [x2 + sweep * 1.4, 1.475 - long * 1.5, z2 - 0.012]], 0.048, i));
    });
  }
  for (const side of [1, -1]) {
    pieces.push(lock([[side * 0.3, 1.5, 0.12], [side * 0.335, 1.38, 0.13], [side * 0.31, 1.24, 0.14]], 0.055, side + 1));
  }
  if (back) {
    [-1.1, -0.75, -0.4, -0.05, 0.3, 0.65, 1].forEach((angle, i) => {
      const [x, z] = [Math.sin(angle), -Math.cos(angle)];
      pieces.push(lock([[x * 0.3, 1.36, z * 0.3 - 0.02], [x * 0.34, 1.26, z * 0.34 - 0.02], [x * 0.35, 1.16 - 0.02 * (i % 2), z * 0.36 - 0.02]], 0.07, i));
    });
  }
  return pieces;
}

const EYES = [{ x: 0.145, turn: 0.42 }, { x: -0.133, turn: -0.42 }];

/** Eyes with a light in them over the painted ones, and lids to close them. */
export function eyes(body, skin = 0xe9ab84) {
  const where = ({ x, turn }, out = 0) => ({ at: [x, 1.395, 0.268 + out], turn: [-0.1, turn, 0] });
  const open = fuse(EYES.map((eye) => place([
    piece(ball(18), INK, { scale: [0.043, 0.062, 0.03], shine: 1 }),
    piece(ball(8), 0xffffff, { at: [-0.013, 0.022, 0.024], scale: [0.014, 0.016, 0.009], glow: 0.7 }),
  ], where(eye))));
  const closed = fuse(EYES.map((eye) => place([
    piece(ball(18), skin, { scale: [0.05, 0.07, 0.034] }),
    piece(cord([[-0.044, 0.004, 0.018], [-0.022, -0.014, 0.034], [0, -0.019, 0.038], [0.022, -0.014, 0.034], [0.044, 0.004, 0.018]], 0.0095, { along: 16, across: 6 }), INK),
  ], where(eye))));
  body.wear('Head', open);
  body.wear('Head', closed);
  return (blink) => {
    open.visible = !blink;
    closed.visible = blink;
  };
}
