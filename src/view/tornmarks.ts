import { KING_PICTURES } from './kingmarks';
import type { Pictures } from './marks';

// The pictures of the torn deck: the ground where a blow is coming, the soup, the crown of a
// champion and what each creature comes apart into. A danger is the same violet cloth with a pinked
// hem that the Rei throws, so there is one thing to learn: where it is, do not be. They are painted
// in the same draw call as his.

/** How much larger than what it marks each picture is drawn. The rest is the dark line around it. */
export const LANCE_RIM = 1.18;
export const LEAP_RIM = 1.07;

export const TORN_LOOK = {
  /**
   * The lane of a needle, with its point ahead. at: from 0 to 1 it fills while he aims, and from 1 to 2 it
   * empties behind him. extra: how long it is, in times its width.
   */
  lance: 20,
  /** Where a Lebre will land. at: how much of the wait is over. extra: its reach, in units. */
  leap: 21,
  /** Boiling soup. at: from 0 to 1 it opens, and hurts from then on; from 1 to 2 it dries. extra: moves it. */
  soup: 22,
  /** The crown of a champion, facing the camera. extra: turn. */
  coronet: 23,
  /** What flies out of each one. at: which picture of it. extra: turn. */
  scrap: 24,
  tuft: 25,
  shard: 26,
  fork: 27,
} as const;

const PAINTERS = /* glsl */ `
  void lance() {
    // In this scale the lane is 1.36 wide, whatever its size in the world.
    vec2 p = vAt * vec2(0.8, 0.8 * extra);
    float end = 0.8 * extra - 0.13;
    float s = abs(p.x);
    float d = max(max(s - 0.68, -p.y - end), dot(vec2(s, p.y - end), vec2(0.8, 0.6)));
    px = 0.7 * fwidth(p.x);
    float run = 2.0 * end * fract(min(t, 1.999));
    float left = p.y + end - (t > 1.0 ? run : 0.0);
    hemmed = 0.55;
    danger(p, t > 1.0 ? max(d, -left) : d, p.y / 0.4, t > 1.0 ? -1.0 : p.y + end - 2.0 * end * t);
    // Arrows that run ahead, faster and faster.
    float gap = 1.7;
    float arrow = abs(fract((p.y - t * t * 4.0 + s * 0.8) / gap) - 0.5) * gap - 0.2;
    float shown = smoothstep(0.2, 0.8, left) * smoothstep(0.5, 1.1, end - p.y);
    symbol(max(arrow * 0.78, s - 0.36), shown);
  }

  void leap() {
    vec2 p = vAt * ${LEAP_RIM} * extra;
    float d = length(p) - extra;
    px = 0.7 * fwidth(d);
    danger(p, d, a / TURN * floor(TURN * extra / 0.42), length(p) - extra * t);
    // The tracks of a hare, straight for who looks from the camera: long feet ahead, small paws behind.
    float size = 0.62 * extra;
    vec2 q = vec2(p.x, -p.y * 0.77) / size;
    vec2 foot = turned(vec2(abs(q.x) - 0.36, q.y - 0.24), -0.16);
    float track = (length(foot / vec2(0.2, 0.46)) - 1.0) * 0.2;
    track = min(track, (length(vec2(abs(q.x) - 0.15, q.y + 0.52 + 0.1 * sign(q.x)) / vec2(0.13, 0.19)) - 1.0) * 0.13);
    symbol(track * size, 1.0);
  }

  void soup() {
    float open = easeOut(min(t, 1.0));
    float dry = max(0.0, t - 1.0);
    float ragged = 0.045 * sin(a * 4.0 + 1.7) + 0.03 * sin(a * 7.0 - 2.1) + 0.012 * sin(a * 5.0 + extra * 1.6);
    float reach = (0.9 + ragged) * open;
    float d = r - reach;
    float shown = 1.0 - smoothstep(0.75, 1.0, dry);
    lay(ink * 0.7, 0.55 * shown * (1.0 - smoothstep(0.0, 0.1, d)));
    lay(PALE, 0.95 * shown * fill(d));
    float inside = shown * fill(d + 0.055);
    float swirl = sin(vAt.x * 5.0 + 1.8 * sin(vAt.y * 4.0 + extra)) * sin(vAt.y * 6.0 - 1.5 * sin(vAt.x * 4.0 - extra * 0.8));
    lay(mix(ink, tone, 0.5 + 0.16 * step(0.25, swirl) + 0.12 * step(0.62, swirl)), inside);
    lay(ink, 0.5 * inside * near(d, -0.055, 0.12));
    // Bubbles that swell and burst, each at its own time. A dry one has none.
    float hot = step(0.98, t) * (1.0 - smoothstep(0.45, 0.8, dry));
    for (int i = 0; i < 7; i++) {
      float n = float(i);
      float life = extra * (0.55 + 0.25 * hash(n)) + hash(n + 5.0);
      float turn = floor(life);
      float age = fract(life);
      float where = TURN * hash(n * 7.0 + turn);
      vec2 at = vec2(sin(where), cos(where)) * (0.12 + 0.58 * hash(n * 3.0 + turn * 2.0)) * open;
      float size = (0.06 + 0.07 * hash(n + turn)) * min(1.0, age * 1.6) * mix(0.35, 1.0, hot);
      float b = length(vAt - at) - size;
      float burst = smoothstep(0.8, 0.95, age);
      lay(ink, 0.7 * inside * fill(b - 0.018) * (1.0 - burst));
      lay(mix(tone, PALE, 0.45), inside * fill(b) * (1.0 - burst));
      lay(PALE, inside * fill(length(vAt - at - vec2(-0.35, 0.35) * size) - size * 0.3) * (1.0 - burst));
      lay(PALE, 0.9 * inside * burst * (1.0 - smoothstep(0.95, 1.0, age)) * line(b - 0.02, 0.012));
    }
  }

  void coronet() {
    vec2 p = turned(vAt, extra);
    float s = abs(p.x);
    // Its points lean out a little, and the band bends as something round does.
    float bend = 0.14 * (1.0 - s * s);
    float y = p.y + bend;
    float wide = 0.6 + 0.12 * (y + 0.5);
    float teeth = 0.06 + 0.6 * abs(fract(p.x / wide) - 0.5) * 2.0;
    float d = max(max(s - wide, -0.5 - y), (y - teeth) * 0.64);
    float beads = min(length(p - vec2(0.0, 0.62)), length(vec2(s, p.y) - vec2(0.7, 0.66))) - 0.125;
    lay(ink, fill(min(d, beads) - 0.085));
    lay(mix(vec3(0.88, 0.52, 0.1), vec3(1.0, 0.83, 0.32), smoothstep(-0.5, 0.35, y + 0.2 * p.x)), fill(d));
    lay(vec3(1.0, 0.95, 0.68), 0.9 * fill(max(d + 0.05, abs(p.x + 0.28) - 0.07)));
    lay(ink, 0.65 * fill(d) * line(y + 0.2, 0.022));
    lay(vec3(1.0, 0.93, 0.6), fill(beads));
    lay(vec3(0.75, 0.1, 0.24), fill(length((p - vec2(0.0, -0.44)) / vec2(1.0, 1.15)) - 0.095));
  }

  /** Something torn, cut or broken: a square whose sides are not straight. */
  float ragged(vec2 p, float seed, float rough) {
    p = turned(p, hash(seed) * 6.0);
    vec2 half_ = vec2(0.5 + 0.16 * hash(seed + 1.0), 0.34 + 0.2 * hash(seed + 2.0));
    p.x += p.y * (hash(seed + 3.0) - 0.5) * 0.9;
    vec2 tear = rough * vec2(sin(p.y * 13.0 + seed) + 0.6 * sin(p.y * 29.0), sin(p.x * 11.0 - seed) + 0.6 * sin(p.x * 31.0));
    return boxAt(p + tear, half_);
  }

  void scrap() {
    vec2 p = turned(vAt, extra);
    float d = ragged(p, t, 0.035);
    lay(ink, fill(d - 0.07));
    lay(tone, fill(d));
    // Old cards have print on one side: a piece of a pip or of the crossed threads of their back.
    float back = step(0.5, fract(t * 0.5 + 0.2));
    float cross = min(abs(fract((p.x + p.y) * 2.6) - 0.5), abs(fract((p.x - p.y) * 2.6) - 0.5));
    lay(mix(vec3(0.52, 0.1, 0.22), tone, back * (1.0 - smoothstep(0.08, 0.14, cross))), fill(d + 0.05) * max(back, fill(length(p - vec2(0.2, 0.15)) - 0.26)));
    lay(PALE, 0.8 * line(d + 0.02, 0.02));
  }

  void tuft() {
    vec2 p = turned(vAt, extra);
    float d = length(p) - 0.42;
    for (int i = 0; i < 5; i++) {
      float n = float(i);
      float where = n * 1.2566 + hash(n + t) * 0.8;
      d = min(d, length(p - vec2(sin(where), cos(where)) * 0.42) - 0.24 - 0.12 * hash(n * 2.0 + t));
    }
    lay(ink, 0.8 * fill(d - 0.07));
    lay(tone * 0.84, fill(d));
    lay(mix(tone, PALE, 0.6), fill(max(d + 0.05, length(vAt - vec2(-0.12, 0.14)) - 0.52)));
    lay(ink, 0.3 * fill(d + 0.1) * near(abs(fract(length(p - vec2(0.3, -0.5)) * 4.0) - 0.5), 0.0, 0.09));
  }

  void shard() {
    vec2 p = turned(vAt, extra);
    vec2 q = turned(p, hash(t) * 6.0);
    // Three straight sides, never the same.
    float d = max(dot(q, vec2(0.0, -1.0)) - 0.32 - 0.12 * hash(t + 1.0), max(dot(q, normalize(vec2(0.86, 0.35 + 0.4 * hash(t + 2.0)))), dot(q, normalize(vec2(-0.86, 0.3 + 0.4 * hash(t + 3.0))))) - 0.36);
    lay(ink, fill(d - 0.07));
    lay(tone, fill(d));
    lay(vec3(0.16, 0.42, 0.47), fill(max(d, abs(q.y + 0.12 - 0.08 * sin(q.x * 6.0)) - 0.055)));
    lay(PALE, 0.95 * fill(max(d + 0.07, -(d + 0.16))) * step(q.x, 0.05));
    lay(ink, 0.35 * fill(max(d, q.x + q.y * 0.3 - 0.22)) * step(0.0, q.x + q.y * 0.3 - 0.1));
  }

  void fork() {
    vec2 p = turned(vAt, extra);
    float s = abs(p.x);
    float d = segment(p, vec2(0.0, -0.86), vec2(0.0, 0.1)) - 0.06;
    d = min(d, segment(vec2(s, p.y), vec2(0.0, 0.14), vec2(0.17, 0.26)) - 0.055);
    for (int i = 0; i < 2; i++) d = min(d, segment(vec2(s, p.y), vec2(0.06 + 0.12 * float(i), 0.25), vec2(0.06 + 0.13 * float(i), 0.84)) - 0.04);
    lay(ink, fill(d - 0.07));
    lay(tone, fill(d));
    lay(PALE, fill(d + 0.03));
  }
`;

const { lance, leap, soup, coronet, scrap, tuft, shard, fork } = TORN_LOOK;
/** The Rei's and these, for one batch. */
export const DANGER_PICTURES: Pictures = {
  painters: KING_PICTURES.painters + PAINTERS,
  looks: { ...KING_PICTURES.looks, ...TORN_LOOK },
  wading: [...KING_PICTURES.wading!, lance, leap, soup],
  standing: [...KING_PICTURES.standing!, coronet, scrap, tuft, shard, fork],
};
