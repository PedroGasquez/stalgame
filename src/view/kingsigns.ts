import type { BossKind } from '../sim/types';
import { type KingMood, kingFace, puppetFace } from './hudart';
import type { KingSigns } from './kingfx';
import { drawGlyph, type Felt, layOut } from './lettering';
import { clamp, type createOverlay, goldenFelt, type HeroBox, lettersFor, placeTotal, type Point, popIn, RIBBON, type Ribbon, type Size } from './overlay';

// What is said about a boss over the world, on the canvas of the numbers: ribbons when it comes and
// when it goes, a shout while it is dizzy, and an arrow with its face when it is out of sight.

type Box = { left: number; top: number; right: number; bottom: number };
/** The words of a ribbon and how tall they are next to the tallest ones of the message. */
export type Line = readonly [words: string, share: number];

const INK = '#3a1d12';
const VIOLET: Felt = { outline: '#2c0f3d', cloth: '#9a3fcb', shine: 'rgba(222, 170, 246, 0.5)', thread: '#ffe9c4' };
const CREAM: Felt = { outline: '#2c0f3d', cloth: '#fff0cc', shine: 'rgba(255, 255, 255, 0.8)', thread: '#c99a5a' };
const VELVET: Ribbon = { cloth: '#7a2ba6', seam: '#d9a6f2' };
const WINE: Ribbon = { cloth: '#a32038', seam: '#f5b7a0' };

type News = NonNullable<KingSigns['news']>;
/** Each message, and the ways of breaking it into ribbons. The Rei never leaves. */
export const NEWS: Record<BossKind, Partial<Record<News['of'], readonly (readonly Line[])[]>>> = {
  rei: {
    chegada: [[['O REI GUARDA-ROUPA', 1], ['ESTÁ CHEGANDO', 0.72]], [['O REI', 0.72], ['GUARDA-ROUPA', 1], ['ESTÁ CHEGANDO', 0.82]]],
    derrota: [[['REI DERROTADO!', 1]], [['REI', 0.8], ['DERROTADO!', 1]]],
  },
  marionete: {
    chegada: [[['DONA FIAPO', 1], ['ESTÁ DESCENDO', 0.72]]],
    derrota: [[['DONA FIAPO DERROTADA!', 1]], [['DONA FIAPO', 0.8], ['DERROTADA!', 1]]],
    partida: [[['DONA FIAPO', 1], ['SUBIU PELOS FIOS', 0.72]]],
  },
};
/** Tallest letters of the news, and of the shout. */
const NEWS_SIZE: Record<News['of'], number> = { chegada: 56, derrota: 72, partida: 46 };
const SHOUT = { most: 54, width: 0.42, height: 0.08, jump: 1.25 };
/** Seconds between two ribbons of the same message. */
const NEXT_LINE = 0.28;

/**
 * What the bars of hud.css leave free for a message above the hero, how low the windows at the top
 * go, at their sides (bar) and in the middle (middle), what the life of a boss takes at the foot of the screen,
 * and the corner of the skill buttons, measured from the lower right one.
 */
const SCREENS = {
  wide: { message: { top: 126, side: 210 }, bar: 128, middle: 84, foot: 44, buttons: { width: 230, height: 122 } },
  // The row of the items goes up to the middle.
  tall: { message: { top: 194, side: 12 }, bar: 194, middle: 194, foot: 0, buttons: { width: 242, height: 132 } },
  low: { message: { top: 76, side: 282 }, bar: 110, middle: 70, foot: 36, buttons: { width: 242, height: 132 } },
};
/** Where the row of the items ends, from the upper left corner of the screen. */
export const WORN_ROW: Record<keyof typeof SCREENS, Size> = {
  wide: { width: 194, height: 154 }, tall: { width: 194, height: 194 }, low: { width: 176, height: 184 },
};
export const screenKind = ({ width, height }: Size): keyof typeof SCREENS =>
  height <= 480 ? 'low' : width <= 700 && height > width ? 'tall' : 'wide';
const kindOf = (screen: Size) => SCREENS[screenKind(screen)];

/** Where the bars at the middle of the top end while a boss is there. */
export const underTheBar = (screen: Size): number => kindOf(screen).middle;

/** How much taller the letters have to be for a message to take one more line. */
const WORTH_A_LINE = 1.25;

/** The way of breaking a message that suits that room, and the height of its tallest letters. */
export function fitLines(ways: readonly (readonly Line[])[], room: Size, most: number): { lines: readonly Line[]; size: number } {
  const fits = ways.map((lines) => {
    const tall = lines.reduce((sum, [, share]) => sum + share, 0) * (RIBBON.tall / 100);
    return { lines, size: Math.min(most, room.height / tall, ...lines.map(([words, share]) => lettersFor(words, room.width) / share)) };
  });
  return fits.reduce((best, next) => (next.size > best.size * WORTH_A_LINE ? next : best));
}

/** Half of the label with his face, with its tip, as it is drawn on a phone; a large screen gets a larger one. */
const LABEL = 38;
export const labelOn = ({ width, height }: Size): number => clamp(Math.min(width, height) * 0.075, LABEL, 66);

/**
 * Where the label that points to him goes: from the hero towards him, up to where the bars, the items, the skill
 * buttons and the edges of the screen begin.
 */
export function placeLabel(hero: HeroBox, towards: Point, screen: Size): Point {
  const { bar, foot, buttons } = kindOf(screen);
  const size = labelOn(screen);
  const room: Box = { left: size + 4, top: bar + size, right: screen.width - size - 4, bottom: screen.height - size - 4 - foot };
  const from = { x: hero.x, y: (hero.head + hero.feet) / 2 };
  const reach = Math.min(
    towards.x ? ((towards.x > 0 ? room.right : room.left) - from.x) / towards.x : Infinity,
    towards.y ? Math.max(0, ((towards.y > 0 ? room.bottom : room.top) - from.y) / towards.y) : Infinity,
  );
  const at = { x: clamp(from.x + towards.x * reach, room.left, room.right), y: clamp(from.y + towards.y * reach, room.top, room.bottom) };
  // On a phone held sideways the bar is so near the hero that the label would cover him.
  const clear = size + hero.half + 6;
  if (at.y + size > hero.head && at.y - size < hero.feet && Math.abs(at.x - hero.x) < clear) {
    at.x = hero.x + (towards.x < 0 ? -clear : clear);
  }
  // Out of the corners of the buttons and of the items by the nearest side.
  const free = { x: screen.width - buttons.width - size, y: screen.height - buttons.height - size };
  if (at.x > free.x && at.y > free.y) {
    if (at.x - free.x < at.y - free.y) at.x = free.x;
    else at.y = free.y;
  }
  const row = WORN_ROW[screenKind(screen)];
  const past = { x: row.width + size, y: row.height + size };
  if (at.x < past.x && at.y < past.y) {
    if (past.x - at.x < past.y - at.y) at.x = past.x;
    else at.y = past.y;
  }
  return at;
}

/** The word that is shouted while he is dizzy, and what it takes of the screen. */
const SHOUTED = 'AGORA!';
export function shoutSize({ width, height }: Size): Size {
  const wide = layOut(SHOUTED).width;
  const letters = Math.min(SHOUT.most, height * SHOUT.height, (width * SHOUT.width * 100) / wide);
  return { width: (wide * letters) / 100, height: letters * SHOUT.jump };
}

/** How far below his crown the middle of his doors is, in halves of him. */
const DOORS = 1.45;

/**
 * Where the middle of the shout goes, and to where its arrow points: over his crown, or if the bars are in the way
 * beside his head, on the side farther from the hero. A narrow screen has no room there, and it goes on his open doors:
 * his eyes have to stay in sight, because they say that he is dizzy.
 */
export function placeShout(crown: Point, half: number, size: Size, hero: HeroBox, screen: Size): Point & { arrow?: 'down' | 'left' | 'right' } {
  const top = underTheBar(screen);
  const above = { x: crown.x, y: crown.y - size.height * 1.05 };
  if (above.y - size.height / 2 >= top) return { ...placeTotal(above, size, hero, screen, top), arrow: 'down' };
  const beside = half + size.width / 2 + size.height * 0.8;
  const fits = (side: number) => Math.abs(crown.x + side * beside - screen.width / 2) + size.width / 2 + 6 <= screen.width / 2;
  const away = crown.x < hero.x ? -1 : 1;
  if (!fits(away) && !fits(-away)) {
    const y = crown.y + half * DOORS;
    const onHero = Math.abs(crown.x - hero.x) < size.width / 2 + hero.half && y + size.height / 2 > hero.head && y - size.height / 2 < hero.feet;
    return placeTotal({ x: crown.x, y: onHero ? hero.feet + size.height / 2 : y }, size, hero, screen, top);
  }
  const side = fits(away) ? away : -away;
  const at = placeTotal({ x: crown.x + side * beside, y: crown.y + half * 0.7 }, size, hero, screen, top);
  return { ...at, arrow: side > 0 ? 'left' : 'right' };
}

const MOODS: KingMood[] = ['calm', 'mad', 'dizzy'];
/** Of the picture of a face, about three times the size it has on a small label. */
const FACE = { width: 108, height: 132 };

/** Three faces of a boss side by side, painted when they arrive. */
function faceSheet(boss: BossKind): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = FACE.width * MOODS.length;
  sheet.height = FACE.height;
  const paper = sheet.getContext('2d')!;
  MOODS.forEach((mood, i) => {
    const picture = new Image();
    picture.onload = () => paper.drawImage(picture, i * FACE.width, 0, FACE.width, FACE.height);
    const face = (boss === 'rei' ? kingFace : puppetFace)(mood).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${FACE.width}" height="${FACE.height}" `);
    picture.src = `data:image/svg+xml,${encodeURIComponent(face)}`;
  });
  return sheet;
}

export type View = {
  screen: Size;
  hero: HeroBox;
  /** Where the top of it is on the screen, how far it goes to each side of there, and whether it is in sight. */
  crown: Point;
  half: number;
  inSight: boolean;
  /** From the hero to it, as seen on the screen. */
  towards: Point;
  /** Nothing jumps: "Sem tremor" is on. */
  still: boolean;
};

export function createKingSigns(ctx: CanvasRenderingContext2D, { ribbon }: Pick<ReturnType<typeof createOverlay>, 'ribbon'>) {
  const faces: Partial<Record<BossKind, HTMLCanvasElement>> = {};
  let golden: Felt | undefined;
  /** The label: how much of it is out, from 0 to 1, where it is and since when. */
  const label = { out: 0, x: 0, y: 0, angle: 0, age: 0, mood: 'calm' as KingMood, boss: 'rei' as BossKind };
  /** The news go below the hero. It is settled when they start, or they would jump as he runs. */
  let below = false;

  /**
   * The news on ribbons, one below the other, between the bars and the head of the hero. Those of a defeat
   * go below the feet of the hero instead, when the boss falls to pieces above.
   */
  function news(boss: BossKind, { of, age, left }: News, { screen, hero, crown }: View, dt: number): void {
    const { message, buttons } = kindOf(screen);
    if (age <= dt + 0.02) below = of === 'derrota' && crown.y < hero.head;
    const [top, bottom] = below ? [hero.feet + 12, screen.height - buttons.height] : [message.top, hero.head - 6];
    const room = { width: screen.width - message.side * 2, height: Math.max(60, bottom - top) };
    const { lines, size } = fitLines(NEWS[boss][of]!, room, NEWS_SIZE[of]);
    const tall = (share: number) => (size * share * RIBBON.tall) / 100;
    let y = top + (room.height - lines.reduce((sum, [, share]) => sum + tall(share), 0)) / 2;
    lines.forEach(([words, share], i) => {
      const [felt, look] = of === 'derrota' ? [(golden ??= goldenFelt(ctx)), WINE] : share === 1 ? [VIOLET, undefined] : [CREAM, VELVET];
      ribbon(words, felt, { x: screen.width / 2, y: y + tall(share) / 2 }, size * share, age - i * NEXT_LINE, left, look);
      y += tall(share);
    });
  }

  /** "AGORA!" while it is dizzy, with an arrow to it. */
  function shout({ age, left }: NonNullable<KingSigns['chance']>, { screen, hero, crown, half, still }: View): void {
    golden ??= goldenFelt(ctx);
    const { glyphs, width } = layOut(SHOUTED);
    const box = shoutSize(screen);
    const size = box.height / SHOUT.jump;
    const { x, y, arrow } = placeShout(crown, half, box, hero, screen);
    const beat = still ? 0 : age * 7;
    ctx.save();
    ctx.globalAlpha = clamp(left / 0.15, 0, 1);
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    const letter = (char: string, x: number, y: number, wide: number, pop: number, turn = 0) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      ctx.scale(pop, pop);
      ctx.translate(-wide / 2, -50);
      drawGlyph(ctx, char, golden!);
      ctx.restore();
    };
    const away = 10 * Math.abs(Math.sin(beat));
    const beside = width / 2 + 52 + away;
    const [arrowX, arrowY, turn] = arrow === 'down' ? [0, 118 + away, 0] : arrow === 'left' ? [-beside, 0, Math.PI / 2] : [beside, 0, -Math.PI / 2];
    if (arrow) letter('↓', arrowX, arrowY, 60, 0.8 * popIn((age - 0.2) / 0.2), turn);
    glyphs.forEach(({ char, x, width: wide }, i) => {
      const jump = still ? 0 : -16 * Math.max(0, Math.sin(beat - i * 0.55));
      letter(char, x - width / 2 + wide / 2, jump, wide, popIn((age - i * 0.035) / 0.2), Math.sin(i * 2.4) * 0.09);
    });
    ctx.restore();
  }

  /** The round label at the edge of the screen: its face, and a tip towards it. */
  function pointer(boss: BossKind, mood: KingMood | null, { screen, hero, inSight, towards, still }: View, dt: number): void {
    const wanted = !!mood && !inSight;
    if (wanted) {
      const to = placeLabel(hero, towards, screen);
      const follow = label.out ? 1 - Math.exp(-dt * 16) : 1;
      label.x += (to.x - label.x) * follow;
      label.y += (to.y - label.y) * follow;
      label.angle = Math.atan2(towards.y, towards.x);
      label.mood = mood;
      label.boss = boss;
    }
    label.age = wanted ? label.age + dt : 0;
    label.out = clamp(label.out + (wanted ? dt : -dt) / 0.16, 0, 1);
    if (!label.out) return;
    const face = (faces[label.boss] ??= faceSheet(label.boss));
    const { x, y, angle } = label;
    const now = label.mood === 'dizzy';
    const beat = still ? 0 : Math.sin(label.age * (now ? 14 : 5));
    const [cloth, light] = now ? ['#ffb92e', '#fff0ad'] : label.mood === 'mad' ? ['#d9364a', '#ff9c8d'] : ['#9a3fcb', '#d9a6f2'];
    ctx.save();
    ctx.translate(x, y);
    const grown = (popIn(label.out) * (1 + 0.05 * beat) * labelOn(screen)) / LABEL;
    ctx.scale(grown, grown);
    ctx.lineJoin = 'round';
    const drop = (grow: number, style: string) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + grow, angle + 0.62, angle - 0.62);
      ctx.lineTo(Math.cos(angle) * (39 + grow * 1.5), Math.sin(angle) * (39 + grow * 1.5));
      ctx.closePath();
      ctx.fill();
    };
    ctx.translate(0, 2.5);
    drop(3, 'rgba(58, 29, 18, 0.45)');
    ctx.translate(0, -2.5);
    drop(3, INK);
    drop(0, cloth);
    const disc = (radius: number, style: string) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(21.8, INK);
    disc(20, '#fff3d6');
    ctx.strokeStyle = light;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3.5, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 24.2, angle + 0.6, angle - 0.6);
    ctx.stroke();
    ctx.setLineDash([]);
    // The top of its head comes out of the label.
    ctx.drawImage(face, MOODS.indexOf(label.mood) * FACE.width, 0, FACE.width, FACE.height, -18, -28, 36, 44);
    ctx.restore();
  }

  return {
    draw(signs: KingSigns, view: View, dt: number): void {
      if (signs.news) faces[signs.boss] ??= faceSheet(signs.boss); // they take a moment to arrive
      pointer(signs.boss, signs.mood, view, dt);
      if (signs.chance && view.inSight) shout(signs.chance, view);
      if (signs.news) news(signs.boss, signs.news, view, dt);
    },
    clear(): void {
      label.out = label.age = 0;
    },
  };
}
