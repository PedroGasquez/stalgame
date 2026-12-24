import type { Drop, ItemId } from '../sim/types';
import { FETCHED, fetchedOf, itemArt } from './itemart';
import { labelOn, placeLabel, screenKind, WORN_ROW } from './kingsigns';
import { clamp, type HeroBox, type Point, popIn, type Size } from './overlay';

// What is drawn about the parcels over the world, on the canvas of the numbers: a gift tag at the edge of
// the screen that points to one out of sight, or to the golden magnet, and the item just put on, which goes
// from the hero to its row. The tag has the ink and the stitches of the label of the Rei, but it is turquoise,
// small and not round. For the magnet and a parcel of luck it is of gold.

const INK = '#45220f';
const CLOTH = '#22b3be';
const GOLD = '#ffc52e';
const LINEN = '#fff6e2';

/** From the middle of the tag to its point, as it is drawn on a phone; a large screen gets a larger one. */
const TAG = 31;
export const tagOn = ({ width, height }: Size): number => clamp(Math.min(width, height) * 0.058, TAG, 42);

/** Room between the tag and the label of the Rei. */
const GAP = 4;

/** Where the tag goes: at the edge, towards the parcel, and beside the label of the Rei when both point the same way. */
export function placeTag(hero: HeroBox, towards: Point, screen: Size, king?: Point): Point {
  const clear = labelOn(screen) + tagOn(screen) + GAP;
  const turned = (by: number) => {
    const [sin, cos] = [Math.sin(by), Math.cos(by)];
    return placeLabel(hero, { x: towards.x * cos - towards.y * sin, y: towards.x * sin + towards.y * cos }, screen);
  };
  for (let by = 0; king && by < Math.PI; by += 0.04) {
    for (const side of [by, -by]) {
      const at = turned(side);
      if (Math.hypot(at.x - king.x, at.y - king.y) >= clear) return at;
    }
  }
  return turned(0);
}

export type View = {
  screen: Size;
  hero: HeroBox;
  /** The nearest one out of sight, and from the hero to it, as seen on the screen. */
  drop?: Drop;
  towards?: Point;
  /** Where the label of the Rei is, if it is out. */
  king?: Point;
  /** Nothing jumps nor flies: "Sem tremor" is on. */
  still: boolean;
};

/** Seconds the item just put on is over the hero, and those it takes to fly to its row. */
const HOLD = 0.35;
const FLY = 0.38;
const TILE = 50;

/** A drawing painted a moment later, only once: an SVG drawn at every frame would be painted again at every frame. */
function pictureOf(art: string, width: number, height: number): HTMLCanvasElement {
  const dense = Math.min(3, Math.ceil(devicePixelRatio || 1));
  const paper = document.createElement('canvas');
  [paper.width, paper.height] = [width * dense, height * dense];
  const picture = new Image();
  picture.onload = () => paper.getContext('2d')!.drawImage(picture, 0, 0, paper.width, paper.height);
  // Without a size of its own, some browsers paint nothing.
  const sized = art.replace('<svg ', `<svg ${art.includes('xmlns=') ? '' : 'xmlns="http://www.w3.org/2000/svg" '}width="${paper.width}" height="${paper.height}" `);
  picture.src = `data:image/svg+xml,${encodeURIComponent(sized)}`;
  return paper;
}

export function createParcelSigns(ctx: CanvasRenderingContext2D) {
  // Before the first one falls: the tag would come out empty for a moment.
  const pictures = FETCHED.map((draw) => pictureOf(draw(), 42, 59));
  /** The tag: how much of it is out, from 0 to 1, where it is and since when. */
  const tag = { out: 0, x: 0, y: 0, angle: 0, age: 0, shows: 0, golden: false };
  let worn: { picture: HTMLCanvasElement; age: number } | null = null;

  function pointer({ screen, hero, drop, towards, king, still }: View, dt: number): void {
    if (drop && towards) {
      const to = placeTag(hero, towards, screen, king);
      const follow = tag.out ? 1 - Math.exp(-dt * 16) : 1;
      tag.x += (to.x - tag.x) * follow;
      tag.y += (to.y - tag.y) * follow;
      tag.angle = Math.atan2(towards.y, towards.x);
      tag.shows = fetchedOf(drop);
      tag.golden = drop.kind === 'imaDourado' || (drop.takes ?? 1) > 1;
    }
    tag.age = towards ? tag.age + dt : 0;
    tag.out = clamp(tag.out + (towards ? dt : -dt) / 0.16, 0, 1);
    if (!tag.out) return;
    const { angle } = tag;
    // It tugs towards the parcel twice, and then waits a moment.
    const tug = still ? 0 : 5 * Math.max(0, Math.sin(tag.age * 9)) * (tag.age % 2.1 < 0.7 ? 1 : 0);
    const size = (popIn(tag.out) * tagOn(screen)) / TAG;
    ctx.save();
    ctx.translate(tag.x + Math.cos(angle) * tug, tag.y + Math.sin(angle) * tug);
    ctx.scale(size, size);
    ctx.lineJoin = 'round';
    const shape = (grow: number, down: number) => {
      ctx.save();
      ctx.translate(0, down);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(TAG - 3 + grow, 0);
      ctx.lineTo(12 + grow * 0.4, 17 + grow);
      ctx.lineTo(-17 - grow, 17 + grow);
      ctx.lineTo(-17 - grow, -17 - grow);
      ctx.lineTo(12 + grow * 0.4, -17 - grow);
      ctx.closePath();
      ctx.restore();
    };
    const cloth = (grow: number, down: number, style: string) => {
      shape(grow, down);
      ctx.fillStyle = ctx.strokeStyle = style;
      ctx.lineWidth = 5;
      ctx.fill();
      ctx.stroke();
    };
    cloth(2.6, 2.5, 'rgba(58, 29, 18, 0.45)');
    cloth(2.6, 0, INK);
    cloth(0, 0, tag.golden ? GOLD : CLOTH);
    shape(-1.4, 0);
    ctx.strokeStyle = tag.golden ? '#fffbe0' : '#d9fbf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3.5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    const disc = (radius: number, style: string, ahead = -1.5) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * ahead, Math.sin(angle) * ahead, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(15, INK);
    disc(13.2, LINEN);
    // The hole of the string.
    disc(3.4, INK, 20.5);
    disc(1.7, LINEN, 20.5);
    // Its bow comes out of the tag.
    ctx.drawImage(pictures[tag.shows], Math.cos(angle) * -1.5 - 15, Math.sin(angle) * -1.5 - 23.5, 30, 42);
    ctx.restore();
  }

  function putOn({ screen, hero, still }: View, dt: number): void {
    if (!worn) return;
    worn.age += dt;
    const { age, picture } = worn;
    const t = clamp((age - HOLD) / FLY, 0, 1);
    if (t >= 1) {
      worn = null;
      return;
    }
    const from = { x: hero.x, y: hero.head - TILE * 0.72 };
    const row = WORN_ROW[screenKind(screen)];
    const to = { x: row.width / 2, y: row.height - 20 };
    const gone = still ? 0 : t * t;
    const lift = still ? 0 : -46 * Math.sin(Math.PI * t);
    const size = (still ? 1 : popIn(age / 0.22) * (1 - 0.4 * gone)) * TILE;
    ctx.save();
    ctx.globalAlpha = still ? Math.min(1, age / 0.15) * (1 - t) : 1 - clamp((t - 0.8) / 0.2, 0, 1);
    ctx.translate(from.x + (to.x - from.x) * gone, from.y + (to.y - from.y) * gone + lift);
    ctx.scale(size / TILE, size / TILE);
    const square = (grow: number, style: string, down = 0) => {
      const half = TILE / 2 + grow;
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.roundRect(-half, -half + down, half * 2, half * 2, 13 + grow);
      ctx.fill();
    };
    square(0, 'rgba(58, 29, 18, 0.45)', 3);
    square(0, INK);
    square(-3, LINEN);
    ctx.drawImage(picture, -21, -21, 42, 42);
    ctx.restore();
  }

  return {
    /** The hero put on this one. */
    equip(id: ItemId): void {
      worn = { picture: pictureOf(itemArt(id), 42, 42), age: 0 };
    },
    draw(view: View, dt: number): void {
      pointer(view, dt);
      putOn(view, dt);
    },
    clear(): void {
      tag.out = tag.age = 0;
      worn = null;
    },
  };
}
