/** Seconds of each simulation step. */
export const STEP = 1 / 60;
/** A slower frame loses time instead of piling up steps. */
export const MAX_STEPS = 5;

/** Turns the time of each frame into fixed simulation steps. */
export class LoopClock {
  paused = false;
  /** Seconds the effects advance on this frame: 0 while paused. */
  elapsed = 0;
  /** How far this frame is between the last two steps, from 0 to 1. */
  alpha = 1;
  /** Time that is not yet a whole step. */
  private owed = 0;

  /** last is the time of the previous frame, in milliseconds. */
  constructor(private last: number) {}

  /** Called on every frame, even while stopped. Returns how many steps to run. */
  tick(now: number, playing: boolean): number {
    const passed = Math.max(0, Math.min((now - this.last) / 1000, MAX_STEPS * STEP));
    this.last = now;
    this.elapsed = this.paused ? 0 : passed;
    if (!playing) {
      this.discard();
      return 0;
    }
    this.owed += this.elapsed;
    const steps = Math.min(MAX_STEPS, Math.floor(this.owed / STEP));
    this.owed -= steps * STEP;
    this.alpha = Math.min(1, this.owed / STEP);
    return steps;
  }

  /** Forgets the time owed, so it is not charged to the player after a stop. */
  discard(): void {
    this.owed = 0;
    this.alpha = 1;
  }
}
