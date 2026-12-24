import type { GameEvent, Vec } from '../sim/types';

export type NumberItem = {
  key: number;
  pos: Vec;
  text: string;
  crit: boolean;
  combo: boolean;
  /** Seconds since it appeared or last grew. */
  age: number;
};

type Entry = NumberItem & { enemyId: number; amount: number };

type DamageEvent = GameEvent & { type: 'damage' };

/** Seconds each kind of number stays on screen. */
const LIFE = { common: 0.75, crit: 1.05, combo: 1.15 };

const lifeOf = (n: NumberItem) => (n.combo ? LIFE.combo : n.crit ? LIFE.crit : LIFE.common);

/** Whole number with Brazilian thousands separators: 1248 -> 1.248. */
export function formatNumber(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '.');
}

const isCommon = (n: Entry) => !n.crit && !n.combo;

/** The damage numbers on screen, oldest first, never more than max. */
export class DamageNumbers {
  private items: Entry[] = [];
  private nextKey = 1;

  constructor(private readonly max = 80) {}

  push(e: DamageEvent): void {
    if (e.total !== undefined) {
      this.pushCombo(e, e.total);
      return;
    }
    const full = this.items.length >= this.max;
    const same = full && !e.crit && this.items.find((n) => isCommon(n) && n.enemyId === e.enemyId);
    if (same) this.grow(same, same.amount + e.amount, e);
    else this.add(e, e.amount, false);
  }

  /** Ages the numbers. The same array is returned every time. */
  update(dt: number): NumberItem[] {
    let kept = 0;
    for (const n of this.items) {
      n.age += dt;
      if (n.age < lifeOf(n)) this.items[kept++] = n;
    }
    this.items.length = kept;
    return this.items;
  }

  /** The total before this hit identifies the burst, even after it changes target. */
  private pushCombo(e: DamageEvent, total: number): void {
    const before = total - e.amount;
    const burst = before > 0 && this.items.find((n) => n.combo && n.amount === before);
    if (burst) this.grow(burst, total, e);
    else this.add(e, total, true);
  }

  private grow(n: Entry, amount: number, e: DamageEvent): void {
    n.amount = amount;
    n.text = formatNumber(amount);
    n.enemyId = e.enemyId;
    n.pos = e.pos;
    n.age = 0;
  }

  private add(e: DamageEvent, amount: number, combo: boolean): void {
    if (this.items.length >= this.max && !this.makeRoom(combo || e.crit)) return;
    this.items.push({
      key: this.nextKey++,
      pos: e.pos,
      text: formatNumber(amount),
      crit: e.crit && !combo,
      combo,
      age: 0,
      enemyId: e.enemyId,
      amount,
    });
  }

  /** Frees one place, least important first. False when the newcomer matters less. */
  private makeRoom(important: boolean): boolean {
    if (this.mergeRepeated()) return true;
    let index = this.items.findIndex(isCommon);
    if (index < 0 && !important) return false;
    if (index < 0) index = this.items.findIndex((n) => n.crit);
    this.items.splice(Math.max(0, index), 1);
    return true;
  }

  /** Adds the oldest common number to a newer one of the same creature. */
  private mergeRepeated(): boolean {
    const newest = new Map<number, Entry>();
    for (const n of this.items) if (isCommon(n)) newest.set(n.enemyId, n);
    const index = this.items.findIndex((n) => isCommon(n) && newest.get(n.enemyId) !== n);
    if (index < 0) return false;
    const [old] = this.items.splice(index, 1);
    const kept = newest.get(old.enemyId)!;
    kept.amount += old.amount;
    kept.text = formatNumber(kept.amount);
    return true;
  }
}

export type TotalItem = {
  castId: number;
  pos: Vec;
  text: string;
  /** How many times it has grown. */
  hits: number;
  /** Seconds since it appeared, and since it last grew. */
  born: number;
  age: number;
};

/** The total of each cast of a button skill: one number that grows with every hit. */
export class CastTotals {
  private items: TotalItem[] = [];

  /** life is how long a total stays after it last grew. */
  constructor(private readonly life: number, private readonly max = 4) {}

  push({ castId, pos, total }: GameEvent & { type: 'castTotal' }): void {
    let item = this.items.find((n) => n.castId === castId);
    if (!item) {
      if (this.items.length >= this.max) this.items.shift();
      item = { castId, pos, text: '', hits: 0, born: 0, age: 0 };
      this.items.push(item);
    }
    item.pos = pos;
    item.text = formatNumber(total);
    item.hits++;
    item.age = 0;
  }

  /** Ages the totals, oldest first. The same array is returned every time. */
  update(dt: number): readonly TotalItem[] {
    let kept = 0;
    for (const n of this.items) {
      n.born += dt;
      n.age += dt;
      if (n.age < this.life) this.items[kept++] = n;
    }
    this.items.length = kept;
    return this.items;
  }

  clear(): void {
    this.items.length = 0;
  }
}

const GLYPHS = '0123456789.';
/** Font size of the glyph sheet; numbers are only ever scaled down from it. */
const SHEET_SIZE = 72;
const SHEET_PAD = 12;
const SHEET_ROW = SHEET_SIZE + SHEET_PAD * 2;
const OUTLINE = '#2a1420';

/** One row of the sheet each. Sizes are in CSS pixels. */
const STYLES = [
  { fill: '#fff1d2', size: 21, rise: 34, pop: 0.35 },
  { fill: '#ff9a2e', size: 33, rise: 44, pop: 0.9 },
  { fill: '#4fe3d6', size: 38, rise: 40, pop: 0.45 },
];

const styleOf = (n: NumberItem) => (n.combo ? 2 : n.crit ? 1 : 0);

/** Every glyph in every style, drawn once: each number is then a few image copies. */
function createSheet() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `900 ${SHEET_SIZE}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.font = font;
  const widths = [...GLYPHS].map((g) => Math.ceil(ctx.measureText(g).width));
  const cell = Math.max(...widths) + SHEET_PAD * 2;
  canvas.width = cell * GLYPHS.length;
  canvas.height = SHEET_ROW * STYLES.length;
  ctx.font = font; // resizing clears the state
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 15;
  ctx.strokeStyle = OUTLINE;
  STYLES.forEach(({ fill }, row) => {
    ctx.fillStyle = fill;
    [...GLYPHS].forEach((glyph, i) => {
      const x = i * cell + SHEET_PAD;
      const y = (row + 0.5) * SHEET_ROW;
      ctx.strokeText(glyph, x, y);
      ctx.fillText(glyph, x, y);
    });
  });
  return { canvas, widths, cell };
}

/** Around the hero, in CSS pixels, numbers are drawn faint so that they never hide it. */
const HERO_CLEARING = { x: 45, y: 55, alpha: 0.2, edge: 0.3 };

/** Opacity of a number whose centre is dx and dy pixels away from the hero. */
export function clearingAlpha(dx: number, dy: number): number {
  const { x, y, alpha, edge } = HERO_CLEARING;
  const outside = Math.max(Math.abs(dx) / x, Math.abs(dy) / y) - 1;
  // A soft edge: a rising number fades in instead of popping.
  return alpha + (1 - alpha) * Math.max(0, Math.min(1, outside / edge));
}

type Point = { x: number; y: number };

/** Draws the numbers on a 2D canvas laid over the world. */
export function createNumberPainter(ctx: CanvasRenderingContext2D) {
  const sheet = createSheet();

  /** x and y are CSS pixels, the point of the screen where the creature was hit. */
  function draw(n: NumberItem, x: number, y: number, hero: Point): void {
    const row = styleOf(n);
    const { size, rise, pop } = STYLES[row];
    const life = lifeOf(n);
    const popping = Math.max(0, 1 - n.age / 0.14);
    // Longer numbers are also a little bigger, so growth can be felt.
    const scale =
      ((size * (0.85 + 0.07 * n.text.length)) / SHEET_SIZE) * (1 + pop * popping * popping);
    const progress = n.age / life;
    const climb = rise * (1 - (1 - progress) ** 3);
    // Spreads the numbers of one creature; combos stay put, so the total is easy to read.
    const drift = n.combo ? 0 : (((n.key * 0.618) % 1) - 0.5) * (18 + 26 * progress);

    let width = 0;
    for (const glyph of n.text) width += sheet.widths[GLYPHS.indexOf(glyph)];
    const centreX = x + drift;
    const centreY = y - climb - (n.combo ? 22 : 0);
    let left = centreX - (width * scale) / 2;
    const top = centreY - (SHEET_ROW * scale) / 2;
    ctx.globalAlpha =
      Math.min(1, (1 - progress) * 3.5) * clearingAlpha(centreX - hero.x, centreY - hero.y);
    for (const glyph of n.text) {
      const i = GLYPHS.indexOf(glyph);
      ctx.drawImage(
        sheet.canvas,
        i * sheet.cell,
        row * SHEET_ROW,
        sheet.cell,
        SHEET_ROW,
        left - SHEET_PAD * scale,
        top,
        sheet.cell * scale,
        SHEET_ROW * scale,
      );
      left += sheet.widths[i] * scale;
    }
  }

  /** Important numbers are drawn last, on top of the others. */
  return (numbers: NumberItem[], place: (n: NumberItem) => Point, hero: Point) => {
    for (let row = 0; row < STYLES.length; row++) {
      for (const n of numbers) {
        if (styleOf(n) !== row) continue;
        const { x, y } = place(n);
        draw(n, x, y, hero);
      }
    }
    ctx.globalAlpha = 1;
  };
}
