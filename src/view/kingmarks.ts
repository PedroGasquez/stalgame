import { KING } from '../sim/data';
import type { Pictures } from './marks';

// The pictures of the Rei: the cloth of danger that he throws on the ground, and what comes out
// of his doors. Only danger is violet, with an edge cut by pinking shears: the hero has no skill
// like that, so whoever sees it knows where not to be.

/** How much larger than its reach a danger is drawn. The cloth ends at the reach; the rest is the dark line around it. */
export const RIM = 1.07;
/** Half of the lane of the charge. */
const HALF = KING.charge.width / 2;

export const KING_LOOK = {
  /** Where he will fall. at: how much of the wait is over. extra: its reach, in units. */
  fall: 0,
  /** Where a hanger will fall. The same. */
  drop: 1,
  /**
   * The lane of the charge. at: from 0 to 1 it fills from his side while he aims, and from 1 to 2 it empties
   * behind him. extra: half of its length in units, with the round ends and the line around it.
   */
  lane: 2,
  /** Around him while he is dizzy. at: how much of that time is over. extra: moves the arrows. */
  dizzy: 3,
  /** Grass flattened by a wardrobe. at: how much of it he has run. extra: half of its length, in halves of its width. */
  track: 4,
  /** Sound that opens on the ground, and hurts nobody. extra: any number, to vary. */
  roar: 5,
  /** Things that fly. at: any number, to wave the cloth. extra: how far they are turned. */
  shirt: 6,
  sock: 7,
  trousers: 8,
  button: 9,
  yarn: 10,
  /** A hanger. at: the part of it that is under the ground. extra: turn. */
  hanger: 11,
  /** A puff of dust. extra: any number, to vary. */
  puff: 12,
  /** The ground where he fell: broken, with the grass flat around it. at: life. extra: any number, to vary. */
  crater: 13,
  /** A sun that comes up behind what is left of him. at: how far its rays reach. extra: turn. */
  glory: 14,
} as const;

const PAINTERS = /* glsl */ `
  float segment(vec2 p, vec2 from, vec2 to) {
    vec2 way = to - from;
    return length(p - from - way * clamp(dot(p - from, way) / dot(way, way), 0.0, 1.0));
  }
  float boxAt(vec2 p, vec2 half_) {
    vec2 d = abs(p) - half_;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  }
  vec2 turned(vec2 p, float angle) { return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * p; }

  /** A coat hanger with its tips at x = +-1, from -0.3 to 1. */
  float hangerAt(vec2 p) {
    vec2 q = vec2(abs(p.x), p.y);
    float arm = segment(q, vec2(0.0, 0.36), vec2(0.5, 0.12)) - 0.125;
    arm = min(arm, segment(q, vec2(0.5, 0.12), vec2(0.88, -0.16)) - 0.125);
    return min(arm, segment(q, vec2(0.0, -0.22), vec2(0.86, -0.22)) - 0.06);
  }
  float hookAt(vec2 p) {
    vec2 k = p - vec2(0.0, 0.79);
    float bend = k.x < 0.0 && k.y < 0.0 ? length(k - vec2(-0.17, 0.0)) : abs(length(k) - 0.17);
    return min(bend, segment(p, vec2(0.0, 0.4), vec2(0.0, 0.62))) - 0.055;
  }

  /** How wide the hem of a danger is: less than 1 for something narrow, or it would be all hem. */
  float hemmed = 1.0;

  /**
   * The cloth of a danger, in units. d: how far from its edge, negative inside. along: teeth along the edge.
   * over: how far from what is already full, negative inside; when that touches the edge, it hits.
   */
  void danger(vec2 p, float d, float along, float over) {
    float inside = fill(d);
    float stripe = smoothstep(0.42, 0.5, abs(fract((p.x - p.y) * 0.62) - 0.5) * 2.0);
    lay(mix(tone, vec3(0.84, 0.76, 1.0), 0.36 + 0.14 * stripe), 0.68 * inside);
    float full = inside * fill(over);
    lay(mix(ink, tone, 0.62 + 0.2 * stripe), 0.72 * full);
    lay(tone * 1.25, 0.8 * inside * near(over, -0.09, 0.2) * fill(over));
    float tooth = 1.0 - abs(fract(along) - 0.5) * 2.0;
    float hem = (0.15 + 0.17 * tooth) * hemmed;
    float rim = max(d - 0.11, -(d + hem + 0.05));
    lay(ink, 0.95 * fill(rim));
    lay(PALE, fill(max(d, -(d + hem))));
    lay(PALE, inside * line(over + 0.045, 0.045) * step(0.04, t));
  }

  /** What is written on a danger: cream, with a dark edge. */
  void symbol(float d, float shown) {
    lay(ink, 0.9 * shown * fill(d - 0.075));
    lay(PALE, 0.96 * shown * fill(d));
  }

  void fall() {
    vec2 p = vAt * ${RIM} * extra;
    float d = length(p) - extra;
    px = 0.7 * fwidth(d);
    danger(p, d, a / TURN * floor(TURN * extra / 0.42), length(p) - extra * t);
    // His crown, straight for who looks from the camera.
    vec2 q = vec2(p.x, -p.y * 0.77) / 1.05;
    float s = abs(q.x);
    float crown = max(boxAt(q - vec2(0.0, 0.0), vec2(0.74, 0.42)), q.y - 0.02 - 0.4 * abs(fract(q.x / 0.74 + 0.5) - 0.5) * 2.0 * step(s, 0.75));
    float pin = min(length(vec2(s, q.y) - vec2(0.74, 0.5)), length(q - vec2(0.0, 0.5))) - 0.12;
    symbol(min(crown, pin) * 1.05, 1.0);
    lay(ink, 0.9 * fill((abs(q.y + 0.22) - 0.035) * 1.05) * fill((s - 0.7) * 1.05));
  }

  void drop() {
    vec2 p = vAt * ${RIM} * extra;
    float d = length(p) - extra;
    px = 0.7 * fwidth(d);
    danger(p, d, a / TURN * floor(TURN * extra / 0.42), length(p) - extra * t);
    float size = 0.5 * extra;
    vec2 q = vec2(p.x, -p.y * 0.77) / size + vec2(0.0, 0.25);
    symbol(min(hangerAt(q), hookAt(q)) * size, 1.0);
  }

  void lane() {
    const float HALF = ${HALF.toFixed(3)};
    vec2 p = vAt * vec2(HALF * ${RIM}, extra);
    float ends = extra - HALF * ${RIM};
    float past = clamp(p.y, -ends, ends);
    vec2 q = vec2(p.x, p.y - past);
    float d = length(q) - HALF;
    px = 0.7 * fwidth(d);
    // Teeth along the sides, and around the round ends.
    float along = abs(q.y) > 0.0 ? abs(atan(q.y, abs(q.x))) * HALF : -abs(p.y - sign(p.y) * ends);
    float over = p.y + ends + HALF - 2.0 * (ends + HALF) * min(t, 1.0);
    // What he has already crossed is safe again.
    float left = p.y + ends + HALF - 2.0 * ends * max(0.0, t - 1.0);
    danger(p, max(d, t > 1.0 ? -left : d), along / 0.42, over);
    // Arrows that run to the end, faster and faster.
    float gap = 1.9;
    float run = p.y - t * t * 5.0;
    float arrow = abs(fract((run + abs(p.x) * 0.75) / gap) - 0.5) * gap - 0.24;
    arrow = max(arrow, abs(p.x) - 0.78);
    float shown = smoothstep(0.3, 1.3, t > 1.0 ? left : p.y + ends + HALF) * smoothstep(0.5, 1.5, ends + HALF - p.y);
    symbol(arrow * 0.8, shown);
  }

  void dizzy() {
    float turn = a / TURN + 0.5;
    float shown = smoothstep(0.0, 0.06, t);
    lay(tone, shown * 0.42 * smoothstep(0.35, 0.95, r) * fill(r - 0.93));
    // The ring empties like the time to hit him.
    lay(ink, shown * 0.85 * fill(abs(r - 0.92) - 0.058));
    lay(tone, shown * fill(abs(r - 0.92) - 0.04) * step(turn, 1.0 - t));
    lay(PALE, shown * fill(abs(r - 0.935) - 0.012) * step(turn, 1.0 - t));
    // Arrows that say where to hit.
    float id;
    vec2 q = slice(a, 8.0, id);
    float run = fract(extra) * 0.16;
    for (int i = 0; i < 2; i++) {
      float tip = 0.8 - run - 0.16 * float(i);
      float fade = smoothstep(0.52, 0.6, tip) * (1.0 - smoothstep(0.76, 0.8, tip)) * shown;
      float arrow = max(abs(q.y - tip - abs(q.x) * 0.8) - 0.042, abs(q.x) - 0.12);
      lay(ink, 0.85 * fade * fill(arrow - 0.022));
      lay(mix(tone, PALE, 0.6), fade * fill(arrow));
    }
  }

  void track() {
    vec2 p = vec2(vAt.x, vAt.y * extra);
    float side = abs(p.x) + 0.07 * sin(p.y * 5.0) + 0.05 * sin(p.y * 13.0 + p.x * 4.0);
    float body = (1.0 - smoothstep(0.72, 0.95, side)) * smoothstep(0.0, 0.7, p.y + extra) * step(vAt.y, t * 2.0 - 1.0);
    lay(vec3(0.24, 0.34, 0.13), 0.4 * body);
    // Blades of grass that point to where he went, and the holes of his feet.
    float lane = floor((p.x + 1.0) * 6.0);
    float blade = fract(p.y * 1.3 + hash(lane) * 3.0);
    float across = abs(fract((p.x + 1.0) * 6.0) - 0.5);
    lay(vec3(0.17, 0.26, 0.09), 0.45 * body * step(across, 0.3 * (1.0 - blade)) * step(blade, 0.75));
    float beat = p.y * 0.9;
    vec2 foot = vec2(abs(p.x) - 0.5, (fract(beat + (p.x > 0.0 ? 0.5 : 0.0)) - 0.5) / 0.9);
    lay(vec3(0.2, 0.15, 0.08), 0.6 * body * (1.0 - smoothstep(0.13, 0.19, length(foot * vec2(1.0, 0.75)))));
  }

  void roar() {
    float open = easeOut(t);
    float fade = 1.0 - t * t;
    for (int i = 0; i < 2; i++) {
      float n = float(i);
      float reach = open * 0.95 - n * 0.12;
      if (reach < 0.08) continue;
      float wavy = r + 0.013 * sin(a * 18.0 + n * 2.0 + extra) - reach;
      // Sound and not a wall: thin lines with gaps, that get thinner towards their ends.
      float along = abs(fract((a + n * 0.6 + extra) / TURN * 5.0) - 0.5) * 2.0;
      float width = (0.03 - 0.008 * n) * (1.0 - 0.6 * t) * sqrt(max(0.0, 1.0 - along * along * 1.4));
      float d = abs(wavy) - width;
      float shown = fade * step(0.004, width);
      lay(ink, 0.55 * shown * fill(d - 0.012));
      lay(tone, 0.95 * shown * fill(d));
      lay(PALE, 0.95 * shown * fill(d + width * 0.5));
    }
  }

  /** Cloth cut to a shape, with its hem sewn. hem: how far from its edge the thread goes. */
  void cloth(float d, vec2 p) {
    lay(ink, fill(d - 0.07));
    lay(tone * (0.82 + 0.24 * smoothstep(-0.7, 0.6, p.y)), fill(d));
    lay(ink, 0.3 * fill(d) * smoothstep(-0.16, 0.0, d) * step(p.y + p.x * 0.4, 0.0));
    lay(PALE, 0.85 * line(d + 0.075, 0.017) * step(0.4, fract((p.x + p.y) * 6.0)));
  }

  void shirt() {
    vec2 p = turned(vAt, extra);
    p.x += 0.07 * sin(p.y * 4.0 + t);
    p.y += 0.05 * sin(p.x * 5.0 + t * 1.3);
    vec2 q = vec2(abs(p.x), p.y);
    float d = boxAt(p + vec2(0.0, 0.14), vec2(0.3, 0.5)) - 0.07;
    d = min(d, segment(q, vec2(0.26, 0.34), vec2(0.72, 0.02)) - 0.15);
    d = max(d, 0.17 - length(p - vec2(0.0, 0.52)));
    cloth(d, p);
    for (int i = 0; i < 3; i++) lay(PALE, fill(length(p - vec2(0.0, 0.18 - 0.26 * float(i))) - 0.045));
  }

  void sock() {
    vec2 p = turned(vAt, extra);
    p.x += 0.08 * sin(p.y * 4.0 + t);
    float d = segment(p, vec2(-0.16, 0.62), vec2(-0.16, -0.36)) - 0.24;
    d = min(d, segment(p, vec2(-0.14, -0.42), vec2(0.4, -0.52)) - 0.23);
    cloth(d, p);
    lay(PALE, 0.95 * fill(max(d, 0.55 - p.y)));
    lay(PALE, 0.95 * fill(max(d, 0.36 - p.x)));
    lay(ink, 0.35 * fill(d) * step(0.55, p.y) * step(0.5, fract(p.x * 9.0)));
  }

  void trousers() {
    vec2 p = turned(vAt, extra);
    p.x += 0.07 * sin(p.y * 4.0 + t);
    vec2 q = vec2(abs(p.x), p.y);
    float d = min(segment(q, vec2(0.2, 0.42), vec2(0.3, -0.62)) - 0.19, boxAt(p - vec2(0.0, 0.56), vec2(0.35, 0.09)) - 0.04);
    cloth(d, p);
    lay(GOLD, fill(length(p - vec2(0.0, 0.56)) - 0.055));
    lay(ink, 0.5 * fill(d) * line(p.x, 0.012) * step(p.y, 0.44));
  }

  void button() {
    vec2 p = turned(vAt, extra);
    float d = length(p) - 0.8;
    lay(ink, fill(d - 0.13));
    lay(tone, fill(d));
    lay(PALE, 0.55 * line(length(p - vec2(0.03, -0.05)) - 0.66, 0.05) * step(0.0, p.y));
    lay(ink, 0.45 * line(length(p) - 0.52, 0.045));
    lay(ink, fill(length(abs(p) - 0.19) - 0.1));
  }

  void yarn() {
    vec2 p = turned(vAt, extra);
    float d = length(p) - 0.68;
    // The loose end flies behind it.
    lay(ink, fill(abs(vAt.x - 0.12 * sin(vAt.y * 9.0 + extra)) - 0.085) * step(vAt.y, -0.4));
    lay(tone, fill(abs(vAt.x - 0.12 * sin(vAt.y * 9.0 + extra)) - 0.045) * step(vAt.y, -0.4));
    lay(ink, fill(d - 0.1));
    lay(tone, fill(d));
    float strand = min(abs(fract((p.x + 0.5 * p.y * p.y) * 3.2) - 0.5), p.x > 0.0 ? 1.0 : abs(fract((p.y - 0.4 * p.x * p.x) * 3.2) - 0.5));
    lay(ink, 0.55 * fill(d + 0.05) * (1.0 - smoothstep(0.05, 0.12, strand)));
    lay(PALE, 0.5 * fill(length(p - vec2(-0.22, 0.26)) - 0.12));
  }

  void hanger() {
    if (vAt.y < t * 2.0 - 1.0) return;
    vec2 p = turned(vAt, extra) * 1.04 + vec2(0.0, 0.32);
    float wood = hangerAt(p);
    float steel = hookAt(p);
    lay(ink, fill(min(wood, steel) - 0.065));
    lay(vec3(0.80, 0.86, 0.90), fill(steel));
    lay(vec3(1.0), 0.8 * fill(steel + 0.035));
    float up = p.y + 0.52 * abs(p.x);
    lay(mix(vec3(0.62, 0.34, 0.14), vec3(0.93, 0.62, 0.30), smoothstep(0.24, 0.42, up)), fill(wood));
    lay(vec3(1.0, 0.86, 0.6), 0.85 * fill(wood) * near(up, 0.44, 0.045));
    lay(ink, 0.3 * fill(wood + 0.03) * step(0.75, fract(p.x * 4.0 + p.y * 7.0)));
    lay(ink, fill(length(vec2(p.x, p.y - 0.37)) - 0.075));
    lay(GOLD, fill(length(vec2(p.x, p.y - 0.37)) - 0.045));
  }

  void puff() {
    // A cloud that opens and then breaks into balls that go out one by one.
    float grown = 0.5 + 0.5 * easeOut(min(1.0, t * 2.4));
    float apart = smoothstep(0.25, 1.0, t);
    float d = length(vAt) - 0.44 * grown * (1.0 - 1.4 * apart);
    float shade = length(vAt - vec2(-0.05, 0.09)) - 0.4 * grown * (1.0 - 1.4 * apart);
    for (int i = 0; i < 6; i++) {
      float n = float(i);
      float where = (n + hash(n + extra) * 0.6) * TURN / 6.0;
      vec2 at = vec2(sin(where), cos(where)) * (0.46 * grown + 0.2 * apart);
      float size = (0.25 + 0.13 * hash(n * 3.0 + extra)) * grown * (1.0 - smoothstep(0.35 + 0.3 * hash(n + 7.0 + extra), 1.0, t));
      d = min(d, length(vAt - at) - size);
      shade = min(shade, length(vAt - at - vec2(-0.05, 0.09)) - size * 0.9);
    }
    lay(ink, 0.5 * fill(d - 0.05 * (1.0 - apart)));
    lay(tone * 0.86, 0.96 * fill(d));
    lay(mix(tone, PALE, 0.62), fill(max(d + 0.03, shade)));
  }

  void crater() {
    float gone = 1.0 - smoothstep(0.7, 1.0, t);
    float wide = 0.62 + 0.03 * sin(a * 7.0 + extra) + 0.02 * sin(a * 13.0);
    lay(vec3(0.24, 0.34, 0.13), 0.42 * gone * (1.0 - smoothstep(wide, wide + 0.12, r)));
    // Grass pushed out all around.
    float blade = fract(a * 40.0 / TURN);
    float reach = 0.7 + 0.22 * hash(floor(a * 40.0 / TURN) + extra);
    lay(vec3(0.17, 0.26, 0.09), 0.5 * gone * step(0.4, r) * step(r, reach) * step(abs(blade - 0.5), 0.34 * (reach - r) / (reach - 0.4)));
    // Cracks from the middle, each with its own turns.
    float id;
    vec2 q = slice(a + extra, 9.0, id);
    float long_ = 0.55 + 0.4 * hash(id + extra);
    float bent = q.x + 0.045 * sin(q.y * 17.0 + id * 2.3) + 0.02 * sin(q.y * 41.0 + id);
    float crack = abs(bent) - 0.05 * (1.0 - q.y / long_);
    lay(vec3(0.16, 0.10, 0.07), 0.85 * gone * fill(crack) * step(0.12, q.y) * step(q.y, long_));
    lay(vec3(0.33, 0.24, 0.13), 0.7 * gone * (1.0 - smoothstep(0.2, 0.42, r + 0.04 * sin(a * 9.0))));
  }

  void glory() {
    float id;
    vec2 q = slice(a + extra, 14.0, id);
    float isLong = step(0.5, fract(id * 0.5 + 0.25));
    float reach = t * mix(0.7, 0.98, isLong);
    // Wedges that get wider as they go, and end softly.
    float d = abs(q.x) - q.y * 0.115;
    float body = 1.0 - smoothstep(0.35 * reach, reach, r);
    lay(ink, 0.45 * body * fill(d - 0.012));
    lay(mix(tone, PALE, 0.55 * (1.0 - isLong)), 0.9 * body * fill(d));
    lay(PALE, 0.9 * (1.0 - smoothstep(0.0, 0.42 * t, r)));
  }
`;

const { fall, drop, lane, dizzy, shirt, sock, trousers, button, yarn, hanger, puff, glory } = KING_LOOK;
export const KING_PICTURES: Pictures = {
  painters: PAINTERS,
  looks: KING_LOOK,
  wading: [fall, drop, lane, dizzy],
  standing: [shirt, sock, trousers, button, yarn, hanger, puff, glory],
};
