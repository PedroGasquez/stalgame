import { drawGlyph, type Felt, layOut } from './lettering';
import type { TotalItem } from './numbers';

// What is written over the world, on the same 2D canvas as the damage numbers: the skill being
// prepared, the total of a cast and the name of a new class. The news of the Rei are in kingsigns.ts,
// with the ribbon of this file. Sizes are in CSS pixels.

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
/** The hero on the screen: his middle, where his head ends and how far from it he goes. */
export type HeroBox = { x: number; head: number; feet: number; half: number };

const INK = '#3a1d12';
const LINEN = '#fff3d6';

export const clamp = (value: number, from: number, to: number) => Math.min(Math.max(from, to), Math.max(from, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Overshoots a little before settling at 1. */
export const popIn = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

// ---------------------------------------------------------------- golden total

const DIGITS = '0123456789.';
/** Height of a digit on the sheet; they are only ever scaled down from it. */
const SHEET = 100;
const PAD = 26;
const CELL = 86 + PAD * 2;

/** Seconds a total stays after it last grew, and how long it takes to leave. */
export const TOTAL_LIFE = 1.5;
const TOTAL_FADE = 0.35;
/** Height of its digits after the first hit, what each digit adds, and the most that further hits add. */
const TOTAL_SIZE = 42;
const TOTAL_DIGIT = 5;
const TOTAL_GROWTH = 32;

/** Height of the digits of a total: every hit adds a little, less and less. */
export const totalSize = ({ hits, text }: { hits: number; text: string }) =>
  TOTAL_SIZE + TOTAL_DIGIT * text.length + TOTAL_GROWTH * (1 - Math.exp(-(hits - 1) / 5));

export function goldenFelt(ctx: CanvasRenderingContext2D): Felt {
  const cloth = ctx.createLinearGradient(0, 0, 0, 100);
  cloth.addColorStop(0, '#ffe87f');
  cloth.addColorStop(0.5, '#ffc02e');
  cloth.addColorStop(1, '#ee7d12');
  return { outline: '#4a1c0a', cloth, shine: 'rgba(255, 250, 214, 0.7)', thread: 'transparent' };
}

function goldenSheet(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * DIGITS.length;
  canvas.height = SHEET + PAD * 2;
  const ctx = canvas.getContext('2d')!;
  const felt = goldenFelt(ctx);
  [...DIGITS].forEach((digit, i) => {
    ctx.save();
    ctx.translate(i * CELL + PAD, PAD);
    drawGlyph(ctx, digit, felt);
    ctx.restore();
  });
  return canvas;
}

/**
 * Where the middle of a total goes: over the place that was hit, inside the screen, and above
 * the head of the hero when it would cover him.
 */
export function placeTotal(
  at: Point, size: Size, hero: HeroBox, screen: Size, top: number,
): Point {
  const halfWidth = size.width / 2;
  const halfHeight = size.height / 2;
  const x = clamp(at.x, halfWidth + 8, screen.width - halfWidth - 8);
  let y = at.y;
  const beside = Math.abs(x - hero.x) >= halfWidth + hero.half;
  if (!beside && y + halfHeight > hero.head && y - halfHeight < hero.feet) y = hero.head - halfHeight;
  return { x, y: clamp(y, top + halfHeight, screen.height - halfHeight - 8) };
}

// ---------------------------------------------------------------- ribbons with words

const FELT: Record<string, Felt> = {
  espadachim: { outline: '#3a0f1c', cloth: '#c23150', shine: 'rgba(244, 142, 160, 0.45)', thread: '#ffe9c4' },
  mago: { outline: '#4a1a08', cloth: '#f07a22', shine: 'rgba(255, 206, 120, 0.45)', thread: '#fff1cf' },
  arqueiro: { outline: '#1f2c10', cloth: '#6f9a2c', shine: 'rgba(200, 228, 128, 0.42)', thread: '#fff1cf' },
};

/** Seconds for the ribbon to unroll, and between one letter and the next. */
const UNROLL = 0.2;
const LETTER = 0.03;
/** Of a ribbon whose letters are 100 tall: its height, and what it has beyond its words on both sides together. */
export const RIBBON = { tall: 148, ends: 136 };
/** Height of the letters that make a ribbon this wide. */
export const lettersFor = (words: string, width: number) => (width * 100) / (layOut(words).width + RIBBON.ends);
const LINEN_RIBBON = { cloth: LINEN, seam: '#d9a95c' };
export type Ribbon = typeof LINEN_RIBBON;
const NAME_SIZE = 84;
/** The most that a name takes of the screen. */
const NAME_WIDTH = { share: 0.84, pixels: 700 };

export function createOverlay(ctx: CanvasRenderingContext2D) {
  let sheet: HTMLCanvasElement | undefined;

  /** Above the head: what is being prepared and how much is missing. */
  function castBar({ x, y }: Point, label: string, progress: number, color: string, appear: number): void {
    const width = 86;
    const height = 9;
    const left = x - width / 2;
    const top = y - height - 6;
    ctx.save();
    ctx.globalAlpha = Math.min(1, appear);
    ctx.lineJoin = 'round';
    ctx.font = '800 15px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.strokeText(label, x, top - 8);
    ctx.fillStyle = LINEN;
    ctx.fillText(label, x, top - 8);
    // A cream frame with a dark edge on both sides.
    const frame = (grow: number, style: string) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.roundRect(left - grow, top - grow, width + grow * 2, height + grow * 2, height / 2 + grow);
      ctx.fill();
    };
    frame(4.5, INK);
    frame(2.5, LINEN);
    frame(0.5, INK);
    const filled = Math.max(height, width * progress);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left, top, filled, height, height / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.roundRect(left + 3, top + 1.5, Math.max(1, filled - 6), 2.5, 1.25);
    ctx.fill();
    ctx.restore();
  }

  /** One golden number for each cast, the newest on top of the others. */
  function totals(
    items: readonly TotalItem[], place: (n: TotalItem) => Point, hero: HeroBox, screen: Size, top: number,
  ): void {
    let above = Infinity; // totals over the hero pile up
    for (const n of items) {
      sheet ??= goldenSheet();
      const { glyphs, width } = layOut(n.text);
      const most = Math.min(0.72 * screen.width, 460);
      const popping = Math.max(0, 1 - n.age / 0.18);
      const size = Math.min(totalSize(n), (most * 100) / width);
      const scale = (size / 100) * popIn(0.45 + n.born / 0.16) * (1 + 0.32 * popping * popping);
      const leaving = Math.max(0, (n.age - TOTAL_LIFE + TOTAL_FADE) / TOTAL_FADE);
      const box = { width: (width * size) / 100, height: size * 1.25 };
      const spot = placeTotal(place(n), box, hero, screen, top);
      if (spot.y + box.height / 2 > above && spot.y - box.height / 2 < above + box.height) spot.y = above - box.height / 2;
      above = spot.y - box.height / 2;
      ctx.save();
      ctx.globalAlpha = 1 - leaving;
      ctx.translate(spot.x, spot.y - 26 * leaving * leaving);
      ctx.scale(scale, scale);
      for (const { char, x } of glyphs) {
        ctx.drawImage(
          sheet, DIGITS.indexOf(char) * CELL, 0, CELL, SHEET + PAD * 2, x - width / 2 - PAD, -SHEET / 2 - PAD, CELL, SHEET + PAD * 2,
        );
      }
      ctx.restore();
    }
  }

  /** The name of the class on a ribbon. at is the middle of its lower side. */
  function className(classId: string, name: string, at: Point, age: number, left: number, screen: { width: number }): void {
    const felt = FELT[classId];
    if (!felt) return;
    const most = Math.min(screen.width * NAME_WIDTH.share, NAME_WIDTH.pixels);
    const size = Math.min(NAME_SIZE, lettersFor(name, most));
    ribbon(name, felt, { x: at.x, y: at.y - (RIBBON.tall / 200) * size }, size, age, left);
  }

  /** A ribbon that unrolls with a few words. at is its middle, size the height of the letters and left the time until it is gone. */
  function ribbon(words: string, felt: Felt, at: Point, size: number, age: number, left: number, look: Ribbon = LINEN_RIBBON): void {
    if (age <= 0) return;
    const { glyphs, width } = layOut(words);
    const scale = size / 100;
    const open = easeOut(Math.min(1, age / UNROLL));
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(scale, scale * easeOut(clamp(left / 0.14, 0, 1))); // it closes like an eye
    banner((width / 2 + 34) * open, age, look);
    for (let i = 0; i < glyphs.length; i++) {
      const { char, x, width: wide } = glyphs[i];
      const since = age - UNROLL * 0.5 - i * LETTER;
      if (since <= 0) continue;
      const pop = popIn(since / 0.2);
      const fall = (1 - Math.min(1, since / 0.12)) * -46;
      ctx.save();
      ctx.translate(x - width / 2 + wide / 2, fall + wave(x - width / 2, age));
      ctx.rotate(((i * 0.618) % 1 - 0.5) * 0.12);
      ctx.scale(pop, pop);
      ctx.translate(-wide / 2, -50);
      drawGlyph(ctx, char, felt);
      ctx.restore();
    }
    ctx.restore();
  }

  /** How much the banner is up or down at x. */
  const wave = (x: number, age: number) => Math.sin(x * 0.008 + age * 4) * 5;

  function banner(half: number, age: number, { cloth, seam }: Ribbon): void {
    const tall = RIBBON.tall / 2;
    const side = (grow: number) => {
      ctx.beginPath();
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const x = -half + (2 * half * i) / steps;
        ctx.lineTo(x, -tall - grow + wave(x, age));
      }
      // A notch at each end, like a cut ribbon.
      ctx.lineTo(half + 34 + grow * 2, -tall - grow + wave(half, age));
      ctx.lineTo(half + 8 + grow, wave(half, age));
      ctx.lineTo(half + 34 + grow * 2, tall + grow + wave(half, age));
      for (let i = steps; i >= 0; i--) {
        const x = -half + (2 * half * i) / steps;
        ctx.lineTo(x, tall + grow + wave(x, age));
      }
      ctx.lineTo(-half - 34 - grow * 2, tall + grow + wave(-half, age));
      ctx.lineTo(-half - 8 - grow, wave(-half, age));
      ctx.lineTo(-half - 34 - grow * 2, -tall - grow + wave(-half, age));
      ctx.closePath();
    };
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(58, 29, 18, 0.35)';
    ctx.translate(0, 9);
    side(4);
    ctx.fill();
    ctx.translate(0, -9);
    ctx.fillStyle = INK;
    side(5);
    ctx.fill();
    ctx.fillStyle = cloth;
    side(0);
    ctx.fill();
    ctx.strokeStyle = seam;
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    side(-11);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { castBar, totals, className, ribbon };
}
