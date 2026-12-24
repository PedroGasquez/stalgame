/** Shares of the full sharpness, from the best to the lightest. */
export const SHARPNESS = [1, 0.8, 0.65, 0.5];
/** A frame slower than this, in milliseconds, is seen as a stutter: about 42 per second. */
const SLOW = 24;
/** Frames in each measure, and how many are let go while the page settles or the change does. */
const FRAMES = 45;
const SETTLE = 20;
/** Fewer points that do not save this share of the time are not worth their price. */
const GAIN = 0.1;

/**
 * Keeps the game smooth on any device: when the frames are slow the world is drawn with fewer
 * points. It never goes back up during a visit, or the picture would keep changing. If drawing
 * less does not help, the drawing was not the problem: the last step is undone and it stops.
 * The valley and the village share the sharpness, but each one is measured by itself.
 */
export class Pace {
  private level = 0;
  private place = '';
  /** Where drawing less did not help. */
  private readonly settled = new Set<string>();
  private last = 0;
  private skip = SETTLE;
  private times: number[] = [];
  /** The usual frame before the last step down. */
  private before = 0;

  get sharpness(): number {
    return SHARPNESS[this.level];
  }

  /** Told of each frame that is drawn, in milliseconds, and where. True when the sharpness has changed. */
  frame(now: number, place = 'vale'): boolean {
    const time = now - this.last;
    this.last = now;
    if (place !== this.place) {
      // What was being measured in the other place says nothing of this one.
      this.place = place;
      this.times = [];
      this.before = 0;
      this.skip = SETTLE;
    }
    if (this.settled.has(place)) return false;
    if (this.skip > 0) {
      this.skip--;
      return false;
    }
    this.times.push(time);
    if (this.times.length < FRAMES) return false;
    // The one in the middle: a hiccup, or a visit to another tab, says nothing of the others.
    const usual = this.times.sort((a, b) => a - b)[FRAMES >> 1];
    this.times = [];
    if (this.before && usual > this.before * (1 - GAIN)) {
      this.settled.add(place);
      this.level--;
      return true;
    }
    this.before = 0;
    if (usual <= SLOW || this.level === SHARPNESS.length - 1) return false;
    this.before = usual;
    this.level++;
    this.skip = SETTLE;
    return true;
  }
}
