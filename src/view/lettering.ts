// Letters and digits cut out of felt, for the few words that deserve it: the name of the game, the
// name of a class, the damage of a skill and the news of the bosses. Each one is a few thick strokes,
// so it needs no font and looks the same everywhere.

/** Width and strokes of each glyph, which is 100 tall. y goes down and strokes are THICK wide. */
const GLYPHS: Record<string, [width: number, strokes: string]> = {
  A: [80, 'M8 96 L40 6 L72 96 M22 66 H58'],
  Á: [80, 'M8 96 L40 14 L72 96 M22 70 H58 M36 -18 L54 -32'],
  B: [76, 'M12 50 V8 H40 C70 8 70 50 40 50 H12 V92 H44 C80 92 78 50 40 50'],
  C: [80, 'M74 26 C60 0 28 0 15 26 C3 52 10 96 44 96 C60 96 70 88 76 76'],
  D: [82, 'M12 6 V94 C52 100 78 78 78 50 C78 22 52 0 12 6 Z'],
  E: [66, 'M62 8 H12 V92 H64 M12 50 H52'],
  F: [64, 'M62 8 H12 V94 M12 50 H52'],
  G: [84, 'M76 26 C62 0 28 0 15 26 C3 52 10 96 44 96 C68 96 78 82 78 58 H52'],
  H: [80, 'M12 6 V94 M68 6 V94 M12 50 H68'],
  I: [24, 'M12 6 V94'],
  L: [64, 'M12 6 V92 H62'],
  M: [94, 'M10 94 L19 8 L47 64 L75 8 L84 94'],
  N: [82, 'M12 94 V6 L70 94 V6'],
  O: [84, 'M42 4 C-4 4 -4 96 42 96 C88 96 88 4 42 4 Z'],
  P: [72, 'M12 94 V8 H38 C76 8 76 58 38 58 H12'],
  Q: [86, 'M42 4 C-4 4 -4 96 42 96 C88 96 88 4 42 4 Z M50 68 L78 98'],
  R: [74, 'M12 94 V8 H38 C76 8 76 56 38 56 H12 M38 56 L68 94'],
  S: [76, 'M66 22 C54 -2 12 0 12 28 C12 56 68 44 68 72 C68 102 22 102 8 78'],
  T: [76, 'M6 8 H70 M38 8 V94'],
  U: [80, 'M10 6 V60 C10 108 70 108 70 60 V6'],
  0: [76, 'M38 4 C0 4 0 96 38 96 C76 96 76 4 38 4 Z'],
  1: [48, 'M12 26 L36 6 V94'],
  2: [74, 'M10 28 C12 -4 64 -4 64 28 C64 54 28 68 10 92 H68'],
  3: [74, 'M12 8 H60 L34 42 C76 40 76 96 34 96 C20 96 10 88 6 76'],
  4: [80, 'M54 94 V6 L8 68 H74'],
  5: [74, 'M62 8 H20 L15 46 C32 34 68 38 68 66 C68 102 22 104 6 82'],
  6: [76, 'M58 6 C26 16 8 42 8 66 C8 106 68 106 68 66 C68 32 20 32 10 60'],
  7: [70, 'M8 8 H64 L30 94'],
  8: [76, 'M38 48 C4 44 6 4 38 4 C70 4 72 44 38 48 C-4 52 -2 96 38 96 C78 96 80 52 38 48 Z'],
  9: [76, 'M18 94 C48 86 68 58 68 34 C68 -6 8 -6 8 34 C8 68 58 66 66 40'],
  '.': [26, 'M13 92 V92.1'],
  '!': [26, 'M13 6 V62 M13 92 V92.1'],
  '-': [48, 'M8 54 H40'],
  ' ': [30, ''],
  '↓': [60, 'M30 4 V66 M6 44 L30 68 L54 44'],
};

/** Of a stroke, in the units of the glyphs. */
export const THICK = 23;
/** Between two glyphs. A stroke goes half of THICK beyond the width of its glyph. */
const GAP = THICK + 4;

/** The place of each glyph of a text in a line that starts at 0, and the width of the whole line. */
export function layOut(text: string): { glyphs: { char: string; x: number; width: number }[]; width: number } {
  let x = THICK / 2;
  const glyphs = [...text].map((char) => {
    const [width] = GLYPHS[char];
    const placed = { char, x, width };
    x += width + GAP;
    return placed;
  });
  return { glyphs, width: x - GAP + THICK / 2 };
}

export const strokesOf = (char: string): string => GLYPHS[char][1];

export type Felt = {
  outline: string;
  cloth: string | CanvasGradient;
  /** Light along the upper side of the strokes. */
  shine: string;
  thread: string;
};

const paths = new Map<string, Path2D>();
function pathOf(char: string): Path2D {
  let path = paths.get(char);
  if (!path) paths.set(char, (path = new Path2D(strokesOf(char))));
  return path;
}

/** Draws one glyph with its corner on 0, in the units of the glyphs. */
export function drawGlyph(ctx: CanvasRenderingContext2D, char: string, { outline, cloth, shine, thread }: Felt): void {
  const path = pathOf(char);
  const stroke = (style: string | CanvasGradient, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke(path);
  };
  ctx.lineCap = ctx.lineJoin = 'round';
  // It stands a little off the page: the outline is deeper below.
  ctx.translate(0, 5);
  stroke(outline, THICK + 15);
  ctx.translate(0, -5);
  stroke(outline, THICK + 15);
  stroke(cloth, THICK);
  ctx.translate(-1.5, -4);
  stroke(shine, THICK * 0.42);
  ctx.translate(1.5, 4);
  ctx.setLineDash([9, 9]);
  stroke(thread, 3.4);
  ctx.setLineDash([]);
}
