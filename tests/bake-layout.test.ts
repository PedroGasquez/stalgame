import { describe, expect, it } from 'vitest';
import { cell, directionYaw, DIRECTIONS, fit, inRows, outline, shrink, toPetrol } from '../scripts/bake/layout.mjs';
import { ANKLE, runningFoot, STRIDE } from '../scripts/bake/poses.mjs';
import { chunksOf, continueColour, joinAlpha } from '../scripts/bake/webp.mjs';

const FRAME = 128;
const PETROL = [0x1f, 0x6f, 0x7c];

describe('a ordem dos quadros na folha', () => {
  it('cada direção e quadro tem o seu lugar, com uma direção em cada linha', () => {
    const seen = new Set<string>();
    for (let direction = 0; direction < DIRECTIONS; direction++) {
      for (let frame = 0; frame < 6; frame++) {
        const { x, y } = cell(direction, frame, 6, FRAME);
        seen.add(`${x},${y}`);
        expect([x, y]).toEqual([frame * FRAME, direction * FRAME]);
      }
    }
    expect(seen.size).toBe(48);
  });

  it('recomeça depois do último quadro e da última direção', () => {
    expect(cell(3, 10, 10, 160)).toEqual(cell(3, 0, 10, 160));
    expect(cell(-1, 2, 10, 160)).toEqual({ x: 320, y: 1120 });
  });

  it('uma tira comprida vira várias linhas, na ordem da leitura', () => {
    const [size, frames, columns] = [3, 7, 3];
    const strip = new Uint8ClampedArray(size * frames * size * 4);
    for (let i = 0; i < strip.length; i++) strip[i] = Math.floor((Math.floor(i / 4) % (size * frames)) / size) + 1;
    const { pixels, rows } = inRows(strip, size, frames, columns);
    expect(rows).toBe(3);
    expect(pixels.length).toBe(columns * size * rows * size * 4);
    const at = (x: number, y: number) => pixels[(y * columns * size + x) * 4];
    for (let picture = 0; picture < columns * rows; picture++) {
      const { x, y } = cell(Math.floor(picture / columns), picture % columns, columns, size);
      for (const [dx, dy] of [[0, 0], [2, 1], [2, 2]]) expect(at(x + dx, y + dy)).toBe(picture < frames ? picture + 1 : 0);
    }
  });

  it('gira para a esquerda visto de cima, a partir da câmera (+z)', () => {
    const facing = (d: number) => [Math.sin(directionYaw(d)), Math.cos(directionYaw(d))].map((v) => Math.round(v) + 0);
    expect(facing(0)).toEqual([0, 1]);
    expect(facing(2)).toEqual([1, 0]); // right of the screen
    expect(facing(4)).toEqual([0, -1]);
    expect(facing(6)).toEqual([-1, 0]);
  });
});

describe('a corrida', () => {
  /** Where the ball of the foot is, ahead of the hips and up, at a moment of its own turn. */
  const ball = (phase: number) => {
    const [ahead, up, pitch] = runningFoot(phase);
    const a = (pitch * Math.PI) / 180;
    return [ahead + ANKLE.back * Math.cos(a) - ANKLE.up * Math.sin(a), up - ANKLE.up * Math.cos(a) - ANKLE.back * Math.sin(a)];
  };
  const steps = Array.from({ length: 200 }, (_, i) => i / 200);

  it('o pé não escorrega: no chão, volta exatamente na velocidade do chão', () => {
    const grounded = steps.filter((phase) => Math.abs(ball(phase)[1]) < 1e-6);
    expect(grounded.length).toBeGreaterThan(200 * 0.25);
    expect(grounded.length).toBeLessThan(200 * 0.4); // a run: at times no foot is on the ground
    for (const phase of grounded) expect(ball(phase)[0] - ball(0)[0]).toBeCloseTo(-phase * STRIDE);
  });

  it('o pé nunca afunda, e a volta se fecha sem tranco', () => {
    for (const phase of steps) expect(ball(phase)[1], `${phase}`).toBeGreaterThan(-0.01);
    const jumps = steps.map((phase, i) => {
      const [now, next] = [ball(phase), ball(steps[(i + 1) % 200])];
      return Math.hypot(next[0] - now[0], next[1] - now[1]);
    });
    expect(Math.max(...jumps)).toBeLessThan(0.05);
  });
});

describe('o enquadramento', () => {
  const bounds = { left: -0.4, right: 0.8, bottom: -0.3, top: 1.1 };

  it('cabe tudo, com pelo menos 2 px de folga de cada lado', () => {
    const { unitsPerFrame, anchor } = fit(bounds, FRAME);
    const px = FRAME / unitsPerFrame;
    expect(anchor.x * FRAME + bounds.left * px).toBeGreaterThan(2);
    expect(anchor.x * FRAME + bounds.right * px).toBeLessThan(FRAME - 2);
    expect(anchor.y * FRAME - bounds.top * px).toBeGreaterThan(2);
    expect(anchor.y * FRAME - bounds.bottom * px).toBeLessThan(FRAME - 2);
    expect(unitsPerFrame).toBeLessThan(1.4 * 1.1); // and does not waste the frame
  });
});

describe('o azul petróleo', () => {
  const change = (...pixel: number[]) => {
    const data = new Uint8ClampedArray([...pixel, 255]);
    toPetrol(data, PETROL);
    return [...data].slice(0, 3);
  };

  it('troca o azul pelo petróleo e mantém as sombras', () => {
    expect(change(60, 120, 190)).toEqual(PETROL);
    const two = new Uint8ClampedArray([40, 90, 150, 255, 80, 150, 220, 255]);
    toPetrol(two, PETROL);
    expect(two[1]).toBeLessThan(PETROL[1]);
    expect(two[5]).toBeGreaterThan(PETROL[1]);
  });

  it.each([
    ['marrom', 0x4a, 0x2c, 0x22],
    ['creme', 0xf4, 0xe2, 0xbd],
    ['vinho', 0x9c, 0x2f, 0x45],
    ['cinza', 0x80, 0x80, 0x84],
  ])('não mexe no %s', (_, r, g, b) => {
    expect(change(r, g, b)).toEqual([r, g, b]);
  });
});

describe('a redução de um quadro', () => {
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

  it('mantém a cor inteira onde a borda é meio transparente', () => {
    const image = shrink(picture(129, 1), 2, FRAME);
    expect(pixel(image, 63)).toEqual([255, 255, 255, 255]);
    expect(pixel(image, 64)).toEqual([255, 255, 255, 128]);
  });

  it('espalha a cor sob os vizinhos transparentes, sem mostrá-los', () => {
    const image = shrink(picture(128, 0.5), 2, FRAME);
    expect(pixel(image, 63)).toEqual([188, 188, 188, 255]); // linear 0.5 in sRGB
    expect(pixel(image, 64)).toEqual([188, 188, 188, 0]);
    expect(pixel(image, 66)).toEqual([188, 188, 188, 0]);
    expect(pixel(image, 127)).toEqual([0, 0, 0, 0]);
  });
});

describe('a linha em volta do personagem', () => {
  const side = 32;
  /** A square of one colour in the middle of nothing. */
  const square = (r: number, g: number, b: number) => {
    const render = new Float32Array(side * side * 4);
    for (let y = 10; y < 22; y++) for (let x = 10; x < 22; x++) render.set([r, g, b, 1], (y * side + x) * 4);
    outline(render, side, 2);
    return (x: number, y: number) => [...render.slice((y * side + x) * 4, (y * side + x) * 4 + 4)];
  };

  it('é escura, tem dois pixels e não mexe no que está dentro', () => {
    const at = square(0.8, 0.2, 0.2);
    expect(at(10, 15)).toEqual([0.8, 0.2, 0.2, 1].map(Math.fround));
    for (const x of [9, 8]) {
      const [r, g, b, a] = at(x, 15);
      expect(a).toBeGreaterThan(0.4);
      expect(Math.max(r, g, b) / a).toBeLessThan(0.2);
    }
    expect(at(6, 15)).toEqual([0, 0, 0, 0]);
  });

  it('guarda um pouco da cor que contorna', () => {
    const [red] = square(0.9, 0.1, 0.1)(9, 15);
    const [, , blue] = square(0.1, 0.1, 0.9)(9, 15);
    expect(red).toBeGreaterThan(square(0.1, 0.1, 0.9)(9, 15)[0]);
    expect(blue).toBeGreaterThan(square(0.9, 0.1, 0.1)(9, 15)[2]);
  });
});

describe('WebP com a cor e a transparência separadas', () => {
  it('tem um cabeçalho com o tamanho, a transparência sem o cabeçalho dela e a cor', () => {
    const colour = Uint8Array.from([1, 2, 3]);
    const alpha = Uint8Array.from([0x2f, 9, 9, 9, 9, 50, 51, 52]);
    const file = joinAlpha(colour, alpha, 1728, 1152);
    expect(file.length % 2).toBe(0);
    expect(new DataView(file.buffer).getUint32(4, true)).toBe(file.length - 8);
    const { VP8X, ALPH, 'VP8 ': picture } = chunksOf(file);
    expect([...VP8X]).toEqual([0x10, 0, 0, 0, 1727 & 255, 1727 >> 8, 0, 1151 & 255, 1151 >> 8, 0]);
    expect([...ALPH]).toEqual([1, 50, 51, 52]); // 1 says that it is lossless
    expect([...picture]).toEqual([1, 2, 3]);
  });

  it('a cor segue por baixo do que é transparente, sem mexer no que aparece', () => {
    const [width, height] = [9, 5];
    const pixels = new Uint8ClampedArray(width * height * 4);
    const [red, blue] = [[200, 40, 20, 255], [20, 40, 200, 128]];
    pixels.set(red, 0);
    pixels.set(blue, pixels.length - 4);
    const out = continueColour(pixels, width, height);
    expect([...out.slice(0, 4), ...out.slice(-4)]).toEqual([...red, ...blue]);
    for (let i = 4; i < out.length - 4; i += 4) {
      const [r, g, b, a] = out.slice(i, i + 4);
      expect(a).toBe(0);
      expect(g).toBeGreaterThan(37);
      expect(r + b).toBeGreaterThan(200);
    }
    // Closer to the red, redder.
    expect(out[4]).toBeGreaterThan(out[out.length - 8]);
  });
});
