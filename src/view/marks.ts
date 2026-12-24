import * as THREE from 'three';
import { TILT } from './sprites';

// Flat pictures of light, thread, cloth and dust, painted by a formula on squares. All of them
// go in one draw call. The field is bright, so light alone would vanish on it: every picture has
// a pale core, a strong colour and a dark edge, and hides what is behind.

/** What a mark shows. at is 0 to 1 along its life; extra changes with the look. */
export const LOOK = {
  /** A blow that sweeps an arc. extra: half of the arc, in radians. */
  slash: 0,
  /** Three blades running in a circle. extra: how far they have turned. */
  blades: 1,
  /** A heavy wave of dust. extra: any number, to vary. */
  wave: 2,
  /** Cracks in the ground. extra: any number, to vary. */
  cracks: 3,
  /** Light that opens in rays. extra: how far the rays are turned. */
  flash: 4,
  /** A flying half moon. */
  moon: 5,
  /** Ground closed by a line of stitches. at: how many stitches, divided by 100. extra: turn. */
  seam: 6,
  /** Threads of wind running in circles. extra: how far they have turned. */
  wind: 7,
  /** What something fast leaves behind it: its head is ahead. */
  streak: 8,
  /** A soft patch of light. */
  glow: 9,
  /** A line around a circle. */
  ring: 10,
  /** A crochet doily made of light. at: how much of it is open. extra: turn. */
  lace: 11,
  /** The embroidery hoops of a cast, one for each class. at: how much is sewn. extra: turn. */
  hoopSwords: 12,
  hoopFlames: 13,
  hoopFeathers: 14,
  /** Where a skill will land, drawn in chalk. at: how much of the wait is over. extra: turn. */
  target: 15,
  /** A column of light, on a square that stands up. extra: how far its light has risen. */
  beam: 16,
  /** A spark with four points. */
  star: 17,
  /** Darkness around a clear middle. at: radius of the middle. */
  shade: 18,
  /** A flame that stands up. extra: moves it. */
  fire: 19,
  /** A firefly, facing the camera. extra: beat of its wings. */
  firefly: 20,
  /** Ground that burns. at: how hot it is now. extra: moves the embers. */
  scorch: 21,
  /** Rays of light behind something. at: how far they reach. extra: turn. */
  rays: 22,
  /**
   * Light that comes out of something open: thin at its foot and wide at the top, on a square that stands up.
   * Every other stripe is empty, for a second one of another colour. at: how much of it is open. extra: slides the stripes.
   */
  fan: 23,
  /** A magnifying glass that lies on the ground. Its rim is at LENS_RIM of the square, because of the handle. */
  lens: 24,
  /**
   * A piece of the trail of the skates: soft light with a stitch for each foot. at: how much of it is left.
   * extra: how long the square is for a width of 1.
   */
  thread: 25,
  /** A sewing needle that stands on its point, with its thread. */
  needle: 26,
  /** Stitches that run out of a point and stop at the edge. at: how far they are. extra: turn. */
  stitches: 27,
  /** A hem of light that runs out over the ground and pulls threads after it. at: from 0 to 1 it opens, from 1 to 2 it goes. extra: turn. */
  gust: 28,
  /** The pull of a magnet: loops of stitches that go from one of its ends to the other. extra: how far they have run. */
  force: 29,
  /** Threads that wind into the middle. at: how far in they are. extra: turn. */
  whirl: 30,
} as const;

/** Where the rim of LOOK.lens is, for a square of 1. */
export const LENS_RIM = 0.72;

/** What a batch can show: painters written in GLSL, and the number of the look that each of them paints. */
export type Pictures = {
  painters: string;
  looks: Record<string, number>;
  /** Looks that cover whoever stands on them up to the knees, so that a crowd does not hide them. */
  wading?: number[];
  /**
   * Looks with the depth of something upright, down to the ground, like the creatures: whole in front of one or
   * whole behind it. They stand at the middle of their square, or ahead of it by what their height (the scale of
   * their y, which a flat square does not use) has over 1.
   */
  standing?: number[];
};

/**
 * How much nearer, in units, the depth of those looks is. On the screen they stay where they are.
 * With more than this the smallest creatures would sink past their faces.
 */
export const WADE = 0.75;

const isOneOf = (looks: number[] = []) => looks.map((look) => `mark.x == ${look.toFixed(1)}`).join(' || ') || 'false';

const vertex = ({ wading, standing }: Pictures) => /* glsl */ `
  attribute vec3 tone;
  attribute vec4 mark; // look, at, strength, extra
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec4 vMark;
  void main() {
    vAt = position.xz;
    vTone = tone;
    vMark = mark;
    vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * seen;
    float closer = ${isOneOf(wading)} ? ${WADE.toFixed(2)} : 0.0;
    if (${isOneOf(standing)}) {
      vec3 at = (instanceMatrix * vec4(position, 1.0)).xyz;
      vec3 side = instanceMatrix[1].xyz;
      float high = max(length(side), 0.001);
      float ahead = instanceMatrix[3].z + high - 1.0 - at.z;
      // What lies on the ground already has the depth that it needs.
      float upright = abs(side.z) / high / ${Math.cos(TILT).toFixed(4)};
      closer = max(upright * ahead / ${Math.cos(TILT).toFixed(4)}, 0.02 - at.y / ${Math.sin(TILT).toFixed(4)});
    }
    vec4 nearer = projectionMatrix * (seen + vec4(0.0, 0.0, closer, 0.0));
    if (closer != 0.0) gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }
`;

/** What the painters have at hand. */
const TOOLS = /* glsl */ `
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec4 vMark;
  const float TURN = 6.2831853;
  const vec3 PALE = vec3(1.0, 0.97, 0.87);
  const vec3 GOLD = vec3(1.0, 0.78, 0.33);

  vec3 light = vec3(0.0); // added to what is behind
  float cover = 0.0;      // how much of what is behind is hidden
  vec3 tone;
  vec3 ink;
  float r;
  float a; // 0 is ahead
  float t;
  float extra;
  float px; // size of a pixel

  void lay(vec3 color, float amount) {
    light = color * amount + light * (1.0 - amount);
    cover = amount + cover * (1.0 - amount);
  }
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float easeOut(float x) { return 1.0 - (1.0 - x) * (1.0 - x); }
  float near(float x, float middle, float width) { return 1.0 - smoothstep(0.0, width, abs(x - middle)); }
  /** 1 where d is negative, with a soft edge of about a pixel. */
  float fill(float d) { return 1.0 - smoothstep(-px, px, d); }
  float line(float d, float width) { return fill(abs(d) - max(width, px * 0.7)); }
  /** Place inside one of n equal slices: x across it, y away from the centre. */
  vec2 slice(float angle, float n, out float id) {
    float s = angle / TURN * n;
    id = floor(s + 0.5);
    float f = (s - id) * TURN / n;
    return r * vec2(sin(f), cos(f));
  }
`;

const COMMON = /* glsl */ `
  void slash() {
    float q = (a / extra + 1.0) * 0.5;
    float head = easeOut(min(1.0, t / 0.5 + 0.25)) * 1.02;
    float tail = smoothstep(0.35, 1.0, t);
    float along = clamp((q - tail) / max(head - tail, 0.001), 0.0, 1.0);
    float inside = step(tail, q) * smoothstep(head, head - 0.03, q);
    float thick = 0.46 * pow(max(sin(3.1416 * clamp(q, 0.0, 1.0)), 0.0), 0.65) * mix(0.35, 1.0, along) + 0.001;
    float d = (r - 0.97 + thick) / thick;
    inside *= smoothstep(0.0, 0.08, d);
    float edge = smoothstep(0.6, 0.72, d);
    float body = inside * mix(0.35, 1.0, along);
    float grain = 1.0 - 0.3 * (1.0 - edge) * step(0.55, fract(r * 17.0));
    lay(tone, body * (0.45 + 0.55 * d) * grain * fill(r - 0.965));
    lay(PALE, body * edge * fill(r - 0.965));
    lay(ink, inside * 0.8 * line(r - 0.977, 0.014));
  }

  void blades() {
    float u = fract((extra - a) / TURN * 3.0);
    float thick = 0.46 * pow(1.0 - u, 0.8) * pow(smoothstep(0.0, 0.2, u), 0.7) + 0.001;
    float d = (r - 0.955 + thick) / thick;
    float body = smoothstep(0.0, 0.06, d) * (1.0 - u * u);
    body *= smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.6, 1.0, t));
    float edge = smoothstep(0.42, 0.62, d);
    lay(tone, body * (0.35 + 0.65 * d) * fill(r - 0.955));
    lay(PALE, body * edge * fill(r - 0.955));
    lay(ink, body * 0.8 * line(r - 0.968, 0.015));
  }

  void wave() {
    float reach = easeOut(t) * 0.94;
    float ragged = 0.02 * sin(a * 13.0 + extra) + 0.012 * sin(a * 31.0 - extra * 2.0);
    float width = 0.3 * (1.0 - t) + 0.08;
    float d = (r + ragged - reach + width) / width;
    float fade = 1.0 - t * t * t;
    float body = smoothstep(0.0, 0.5, d) * fade;
    lay(ink, body * 0.55 * (1.0 - smoothstep(1.02, 1.1, d)));
    float inside = body * (1.0 - smoothstep(0.96, 1.0, d));
    lay(tone, inside * 0.92);
    lay(PALE, inside * smoothstep(0.66, 0.8, d));
  }

  void cracks() {
    const float SPOKES = 11.0;
    float s = a / TURN * SPOKES;
    float id = floor(s) + extra;
    float size = (0.5 + 0.42 * hash(id)) * smoothstep(0.0, 0.1, t);
    float corner = abs(fract(r * 4.5 + hash(id + 3.0)) - 0.5) * 2.0 - 0.5;
    float away = abs((fract(s) - 0.5 - (hash(id + 7.0) - 0.5) * 0.5) * TURN / SPOKES * r - corner * 0.05);
    float width = 0.035 * max(0.0, 1.0 - r / max(size, 0.001)) + 0.0001;
    float crack = (1.0 - smoothstep(width * 0.75, width + 0.008, away)) * step(r, size);
    float centre = 1.0 - smoothstep(0.05, 0.11, r * (0.8 + 0.4 * hash(floor(s * 2.0))));
    crack = max(crack, centre);
    float fade = 1.0 - smoothstep(0.55, 1.0, t);
    float heat = (1.0 - smoothstep(0.0, 0.45, t)) * (1.0 - smoothstep(0.0, width * 0.6, away));
    // Bare earth where the ground was hit.
    lay(vec3(0.42, 0.28, 0.16), 0.55 * fade * (1.0 - smoothstep(0.1, 0.62, r + 0.05 * sin(a * 9.0 + extra))));
    lay(vec3(0.16, 0.08, 0.05), crack * fade * 0.95);
    lay(tone, heat * crack * fade);
  }

  void flash() {
    float open = easeOut(min(1.0, t * 1.9));
    // Long and short points take turns.
    float s = (a + extra) / TURN * 9.0;
    float tip = 1.0 - abs(fract(s) - 0.5) * 2.0;
    float between = 1.0 - abs(fract(s + 0.5) - 0.5) * 2.0;
    float reach = open * max(0.42 + 0.55 * tip * tip, 0.42 + 0.3 * between * between);
    // It hollows out from the middle while it goes away.
    float hollow = open * 1.02 * pow(clamp((t - 0.3) / 0.7, 0.0, 1.0), 0.65);
    hollow *= step(0.2, hollow); // a tiny hole would look like a pupil
    float d = max(r - reach, hollow - r) * 0.6;
    float shown = 1.0 - smoothstep(0.8, 1.0, t);
    lay(ink, 0.85 * shown * fill(d - 0.018));
    lay(tone, shown * fill(d));
    float rim = min(0.06, hollow * 0.3);
    lay(mix(tone, PALE, 0.55), shown * fill(max(r - reach * 0.8 + 0.03, hollow + rim * 0.5 - r) * 0.6));
    lay(PALE, shown * fill(max(r - reach * 0.62 + 0.03, hollow + rim - r) * 0.6));
  }

  void moon() {
    float outer = length(vAt - vec2(0.0, -0.3));
    float inner = length(vAt - vec2(0.0, -0.78));
    float shape = max(outer - 0.95, 1.04 - inner);
    float side = 1.0 - smoothstep(0.35, 0.8, abs(vAt.x));
    float behind = near(length(vAt - vec2(0.0, -1.02)), 1.04, 0.035) * 0.8 + near(length(vAt - vec2(0.0, -1.3)), 1.04, 0.03) * 0.5;
    lay(PALE, min(1.0, behind) * side * step(vAt.y, 0.2));
    lay(ink, 0.8 * fill(shape - 0.045));
    lay(tone, fill(shape));
    lay(PALE, fill(shape) * smoothstep(0.76, 0.88, outer));
  }

  void seam() {
    float stitch = abs(fract(a / TURN * t * 100.0 + extra) - 0.5);
    float dash = 1.0 - smoothstep(0.29, 0.33, stitch);
    float rim = smoothstep(0.6, 1.0, r) * fill(r - 0.985);
    lay(tone, (0.12 + 0.3 * rim) * fill(r - 0.985));
    lay(ink, 0.6 * line(r - 0.963, 0.03) * (1.0 - smoothstep(0.34, 0.38, stitch)));
    lay(PALE, line(r - 0.963, 0.018) * dash);
  }

  void wind() {
    for (int i = 0; i < 4; i++) {
      float n = float(i);
      float turned = extra * (1.0 + 0.05 * n) + n * 2.2;
      float u = fract((turned - a) / TURN);
      float size = 0.42 - 0.05 * n;
      float middle = 0.42 + 0.17 * n + 0.05 * sin(u * 7.0 + n);
      float shown = step(u, size) * smoothstep(0.0, 0.04, u) * (1.0 - u / size);
      float width = 0.085 * (1.0 - u / size) + 0.004;
      lay(ink, 0.55 * shown * near(r, middle, width * 1.5));
      lay(tone, shown * near(r, middle, width));
      lay(PALE, shown * near(r, middle, width * 0.6));
    }
  }

  void streak() {
    float along = 0.5 + 0.5 * vAt.y;
    float nose = max(0.0, along - 0.78) / 0.22; // round, like the head of a comet
    float wide = along * sqrt(max(0.0, 1.0 - nose * nose)) + 0.001;
    float across = abs(vAt.x) / wide;
    lay(ink, 0.7 * (1.0 - smoothstep(0.86, 1.0, across)) * along);
    lay(tone, (1.0 - smoothstep(0.6, 0.86, across)) * along);
    lay(PALE, (1.0 - smoothstep(0.1, 0.5, across)) * along);
  }

  void glow() {
    float fall = max(0.0, 1.0 - r);
    fall *= fall;
    lay(mix(tone, PALE, 0.45 + 0.55 * fall), fall);
  }

  void ring() {
    lay(ink, 0.6 * line(r - 0.94, 0.05));
    lay(tone, line(r - 0.94, 0.034));
    lay(PALE, line(r - 0.945, 0.016));
  }

  void lace() {
    float turned = a + extra;
    float id;
    float shown = fill(r - t);
    float hem = 0.84 + 0.1 * sqrt(abs(cos(turned * 6.0)));
    vec2 q = slice(turned, 12.0, id);
    vec2 loop = (q - vec2(0.0, 0.7)) / vec2(0.125, 0.15);
    float holes = (length(loop) - 1.0) * 0.12;
    vec2 p = slice(turned + TURN / 24.0, 12.0, id);
    holes = min(holes, length(p - vec2(0.0, 0.47)) - 0.062);
    p = slice(turned, 6.0, id);
    float u = clamp((p.y - 0.1) / 0.28, 0.0, 1.0);
    holes = min(holes, max(abs(p.x) - 0.24 * sqrt(u) * (1.0 - u), max(0.1 - p.y, p.y - 0.38)));
    // Through the holes the ground is seen, a little darker.
    lay(ink, mix(0.2, 0.6, smoothstep(0.0, 0.02, r - hem)) * shown * fill(r - hem - 0.025));
    lay(mix(PALE, tone, smoothstep(0.05, 0.75, r)), shown * fill(r - hem) * (1.0 - fill(holes)) * 0.95);
    float thread = max(line(r - hem + 0.012, 0.015), max(line(holes, 0.013), line(r - 0.385, 0.011)));
    lay(PALE, shown * max(thread, fill(r - 0.06)));
    q = slice(turned + TURN / 24.0, 12.0, id);
    lay(PALE, shown * fill(length(q - vec2(0.0, 0.9)) - 0.028));
    lay(PALE, near(r, t, 0.12) * step(t, 0.99) * fill(r - 0.97));
  }

  void sword(vec2 q, float from, float size) {
    float y = (q.y - from) / size;
    float x = abs(q.x);
    float blade = max(x - 0.085 * size * min(1.0, (1.0 - y) / 0.28), (0.3 - y) * size);
    float hilt = max(x - 0.19 * size, (abs(y - 0.3) - 0.045) * size);
    hilt = min(hilt, max(x - 0.04 * size, (abs(y - 0.15) - 0.15) * size));
    hilt = min(hilt, length(vec2(x, y * size)) - 0.07 * size);
    lay(ink, fill(min(blade, hilt) - 0.022));
    lay(q.x > 0.0 ? PALE : mix(tone, PALE, 0.45), fill(blade));
    lay(GOLD, fill(hilt));
  }

  void flame(vec2 q, float from, float size, float bend, vec3 outside, vec3 inside) {
    float u = (q.y - from) / size;
    float x = q.x - bend * size * u * u;
    float up = clamp(u, 0.0, 1.0);
    float d = max(abs(x) - 0.62 * size * sqrt(up) * (1.0 - up), max(-u, u - 1.0) * size);
    lay(ink, fill(d - 0.022));
    lay(outside, fill(d));
    float v = clamp((u - 0.06) / 0.62, 0.0, 1.0);
    lay(inside, fill(max(abs(x) - 0.34 * size * sqrt(v) * (1.0 - v), max(0.06 - u, u - 0.68) * size)));
  }

  void feather(vec2 q, float from, float size) {
    float u = (q.y - from) / size;
    float up = clamp(u, 0.0, 1.0);
    float x = abs(q.x);
    float wide = 0.24 * size * pow(sin(3.1416 * pow(up, 0.8)), 0.7) + 0.004;
    float vane = max(x - wide, max(0.12 - u, u - 1.0) * size);
    float quill = max(x - 0.028 * size, max(-u, u - 0.95) * size);
    float barbs = step(0.62, fract((u * size - x * 0.9) * 13.0));
    lay(ink, fill(min(vane, quill) - 0.022));
    lay(mix(PALE, tone, smoothstep(0.45, 0.6, u)), fill(vane));
    lay(ink, 0.28 * barbs * fill(vane));
    lay(ink, 0.9 * fill(quill));
  }

  /** The cloth stretched in the hoop, and the rim whose stitches close while the skill is prepared. */
  void hoop() {
    lay(ink, mix(0.35, 0.62, r) * fill(r - 0.99));
    lay(tone, 0.95 * fill(abs(r - 0.905) - 0.066));
    lay(PALE, 0.9 * line(r - 0.835, 0.011));
    const float STITCHES = 24.0;
    float s = fract((a + 3.1416) / TURN) * STITCHES;
    float dash = fill((abs(fract(s) - 0.5) - 0.31) * TURN / STITCHES * r) * fill(abs(r - 0.905) - 0.026);
    float sewn = step(floor(s) + 1.0, t * STITCHES + 0.01);
    lay(ink, 0.75 * dash * (1.0 - sewn));
    lay(vec3(1.0), dash * sewn);
  }

  void hoopSwords() {
    hoop();
    float id;
    vec2 q = slice(a - extra + TURN / 10.0, 5.0, id);
    float d = abs(q.x) - 0.055 * min((q.y - 0.26) / 0.16, (0.68 - q.y) / 0.26);
    lay(ink, fill(d - 0.018) * step(0.24, q.y) * step(q.y, 0.7));
    lay(tone, fill(d) * step(0.26, q.y) * step(q.y, 0.68));
    sword(slice(a - extra, 5.0, id), 0.12, 0.68);
  }

  void hoopFlames() {
    hoop();
    float id;
    vec2 q = slice(a - extra, 8.0, id);
    flame(q, 0.36, 0.44, 0.16 * sin(extra * 9.0 + id * 2.1), tone, GOLD);
    lay(PALE, line(r - 0.335, 0.012));
    vec2 p = slice(a + extra * 1.6, 5.0, id);
    flame(p, 0.05, 0.25, 0.0, GOLD, PALE);
  }

  void hoopFeathers() {
    hoop();
    float id;
    float swirl = (r - 0.4) * 1.1;
    feather(slice(a - extra + swirl, 6.0, id), 0.16, 0.64);
    lay(ink, fill(r - 0.13));
    lay(GOLD, fill(r - 0.1));
  }

  void target() {
    lay(tone, 0.6 * smoothstep(0.62, 1.0, r) * fill(r - 0.985));
    float reach = t * 0.95;
    lay(PALE, 0.3 * fill(r - reach));
    lay(PALE, 0.9 * line(r - reach, 0.011) * step(0.02, t));
    float id;
    float stitch = abs(fract(a / TURN * 36.0 + extra) - 0.5);
    lay(ink, 0.85 * line(r - 0.955, 0.032));
    lay(PALE, line(r - 0.955, 0.018) * (1.0 - smoothstep(0.28, 0.32, stitch)));
    // Four pins close in on the middle.
    vec2 q = slice(a, 4.0, id);
    float tip = mix(0.72, 0.3, easeOut(t));
    float pin = max(abs(q.x) - 0.075 * clamp((q.y - tip) / 0.16, 0.0, 1.0), max(tip - q.y, q.y - tip - 0.16));
    lay(ink, 0.85 * fill(pin - 0.016));
    lay(PALE, fill(pin));
  }

  void beam() {
    float x = vAt.x;
    float up = vAt.y * 0.5 + 0.5;
    const float SIDE = 0.55;
    float wide = abs(x) / SIDE;
    // It comes out of a circle on the ground, so its foot is round.
    float ratio = 0.383 * fwidth(vAt.y) / max(fwidth(vAt.x), 0.0001);
    float foot = ratio * SIDE * (1.0 - sqrt(max(0.0, 1.0 - min(1.0, wide * wide))));
    float above = smoothstep(foot - 0.01, foot + 0.02, up);
    float high = 1.0 - smoothstep(0.25, 1.0, up / max(t, 0.001));
    // Soft sides: the air around it is lit too.
    float air = 1.0 - smoothstep(0.0, 1.0, abs(x));
    lay(mix(tone, PALE, 0.25), 0.7 * air * air * high * smoothstep(0.0, 0.1, up));
    float body = (1.0 - smoothstep(0.55, 1.05, wide)) * above * high;
    lay(tone, body * 0.45);
    lay(PALE, body * (1.0 - smoothstep(0.0, 0.9, wide)) * 0.95);
    // Threads of light that go up, some of them outside.
    float at = x * 0.5 + 0.5;
    float lane = floor(at * 15.0);
    float run = fract(up * 1.3 - extra * (0.7 + 0.8 * hash(lane)) + hash(lane + 4.0));
    float across = abs(fract(at * 15.0) - 0.5);
    float thread = (1.0 - smoothstep(0.06, 0.24, across)) * smoothstep(0.35, 0.95, run) * (1.0 - smoothstep(0.96, 1.0, run));
    lay(PALE, thread * high * above * (1.0 - smoothstep(0.7, 1.0, abs(x))));
  }

  void star() {
    float d = pow(abs(vAt.x), 0.5) + pow(abs(vAt.y), 0.5);
    float halo = max(0.0, 1.0 - r * 1.25);
    lay(tone, 0.75 * halo * halo + 0.9 * (1.0 - smoothstep(0.92, 1.0, d)));
    lay(PALE, 1.0 - smoothstep(0.66, 0.84, d));
    lay(PALE, 1.0 - smoothstep(0.14, 0.24, r));
  }

  void fire() {
    vec2 q = vec2(vAt.x, vAt.y * 0.5 + 0.5);
    float sway = 0.12 * sin(extra * 7.0) + 0.05 * sin(extra * 17.0);
    float x = q.x - sway * 2.0 * q.y * q.y;
    float up = clamp(q.y, 0.0, 1.0);
    float wide = 1.75 * sqrt(up) * (1.0 - up);
    lay(ink, 0.9 * fill((abs(x) - wide - 0.14) * 0.5) * step(0.0, q.y) * step(q.y, 0.99));
    lay(tone, fill((abs(x) - wide) * 0.5) * step(0.02, q.y));
    float v = clamp((q.y - 0.08) / 0.72, 0.0, 1.0);
    lay(GOLD, fill((abs(x) - 1.35 * sqrt(v) * (1.0 - v)) * 0.5) * step(0.08, q.y));
    v = clamp((q.y - 0.12) / 0.5, 0.0, 1.0);
    lay(PALE, fill((abs(x) - 0.85 * sqrt(v) * (1.0 - v)) * 0.5) * step(0.12, q.y));
  }

  void firefly() {
    float halo = max(0.0, 1.0 - r);
    lay(mix(tone, PALE, 0.35), 0.8 * halo * halo);
    vec2 q = vec2(abs(vAt.x), vAt.y);
    // Two pairs of wings that beat, a round lit body and a dark little head.
    float beat = 0.75 + 0.25 * sin(extra);
    vec2 wing = (q - vec2(0.3 * beat, 0.24)) / vec2(0.3 * beat, 0.15);
    float w = (length(wing) - 1.0) * 0.15;
    lay(ink, 0.75 * fill(w - 0.035));
    lay(PALE, 0.85 * fill(w));
    float body = (length((vAt - vec2(0.0, -0.1)) / vec2(0.2, 0.27)) - 1.0) * 0.2;
    lay(ink, fill(body - 0.05));
    lay(tone, fill(body));
    lay(PALE, fill(body + 0.07));
    lay(ink, fill(length(vAt - vec2(0.0, 0.24)) - 0.11));
  }

  void scorch() {
    float ragged = 0.035 * sin(a * 9.0 + 1.3) + 0.02 * sin(a * 23.0 + extra);
    float edge = r - 0.92 - ragged;
    lay(vec3(0.24, 0.12, 0.07), 0.62 * fill(edge) * (0.55 + 0.45 * smoothstep(0.1, 0.8, r)));
    vec2 q = vAt * 5.0;
    float n = sin(q.x * 1.7 + 1.6 * sin(q.y * 1.3 + extra * 0.6)) * sin(q.y * 1.9 + 1.5 * sin(q.x * 1.1 - extra * 0.5));
    float n2 = sin(q.x * 4.1 - q.y * 3.3 + extra) * sin(q.y * 4.7 + q.x * 2.9 - extra * 1.3);
    float hot = n * 0.75 + n2 * 0.35 + 0.35 * t;
    lay(tone * 0.9, fill(edge + 0.02) * smoothstep(0.25, 0.5, hot));
    lay(GOLD, fill(edge + 0.02) * smoothstep(0.5, 0.75, hot));
    lay(PALE, fill(edge + 0.02) * smoothstep(0.85, 1.1, hot));
    lay(ink, 0.85 * line(edge, 0.03));
    lay(mix(tone, GOLD, 0.35 + 0.65 * t), line(edge, 0.017));
  }

  void rays() {
    float wide = 0.5 + 0.5 * cos(a * 9.0 + extra);
    float thin = 0.5 + 0.5 * cos(a * 7.0 - extra * 0.6 + 1.0);
    float ray = max(smoothstep(0.52, 0.6, wide), 0.55 * smoothstep(0.7, 0.8, thin));
    float reach = 1.0 - smoothstep(0.35, 1.0, r / max(t, 0.001));
    lay(tone, 0.8 * ray * reach);
    lay(PALE, ray * reach * (1.0 - smoothstep(0.0, 0.55, r / max(t, 0.001))) * 0.9);
  }

  void shade() {
    lay(tone, smoothstep(t * 0.6, t * 2.6, r));
  }

  void fan() {
    float up = vAt.y * 0.5 + 0.5;
    float across = vAt.x / (0.2 + 0.8 * t * up);
    float body = (1.0 - smoothstep(0.62, 1.0, abs(across))) * smoothstep(0.0, 0.05, up) * (1.0 - smoothstep(0.2, 0.95, up / max(t, 0.001)));
    float stripe = abs(fract(across * 1.5 + extra) - 0.5) * 2.0;
    float ray = smoothstep(0.42, 0.58, stripe);
    lay(tone, 0.8 * body * ray);
    lay(PALE, 0.9 * body * ray * smoothstep(0.7, 0.95, stripe) * (1.0 - smoothstep(0.0, 0.6, up)));
  }

  void lens() {
    const float RIM = ${LENS_RIM.toFixed(2)};
    // The handle goes to the lower right of the screen, and the light comes from the upper left.
    float along = (vAt.x + vAt.y) * 0.7071;
    float across = (vAt.x - vAt.y) * 0.7071;
    float handle = max(abs(across) - 0.05, max(RIM - along, along - 0.96));
    lay(ink, 0.85 * fill(handle - 0.022));
    lay(vec3(0.78, 0.45, 0.2), fill(handle));
    lay(PALE, 0.6 * fill(max(abs(across - 0.02) - 0.01, max(RIM + 0.07 - along, along - 0.92))));
    lay(vec3(0.56, 0.92, 0.95), 0.08 * fill(r - RIM) + 0.34 * smoothstep(RIM * 0.6, RIM, r) * fill(r - RIM));
    float from = abs(atan(across, -along));
    lay(PALE, 0.85 * line(r - RIM * 0.83, 0.022) * fill((from - 0.5) * r));
    lay(PALE, 0.85 * line(r - RIM * 0.83, 0.022) * fill((abs(from - 0.72) - 0.07) * r));
    lay(ink, 0.85 * line(r - RIM, 0.042));
    lay(tone, line(r - RIM, 0.026));
    lay(PALE, 0.8 * line(r - RIM - 0.004, 0.008) * smoothstep(2.2, 0.4, from));
  }

  void thread() {
    float fresh = smoothstep(0.0, 0.35, t);
    float light = (1.0 - smoothstep(0.3, 1.0, abs(vAt.x))) * (1.0 - smoothstep(0.25, 1.0, abs(vAt.y)));
    lay(tone, (0.5 + 0.2 * t) * light * fresh);
    // One foot is always ahead of the other.
    float foot = vAt.x < 0.0 ? -1.0 : 1.0;
    float wide = 0.09 * fresh;
    vec2 q = vec2(abs(vAt.x) - 0.34, (vAt.y - 0.2 * foot) * extra);
    float d = length(vec2(q.x, max(abs(q.y) - 0.27 * extra, 0.0))) - wide;
    lay(ink, 0.7 * fresh * fill(d - 0.045));
    lay(PALE, fresh * fill(d));
  }

  void needle() {
    float x = vAt.x;
    float up = (vAt.y + 0.97) / 1.9; // 0 is its point
    // Its thread leaves the eye and waves behind it.
    float run = clamp(x / 0.8, 0.0, 1.0);
    float path = (vAt.y - 0.67 + 0.75 * run * run - 0.16 * sin(run * 7.0)) * (1.0 - 0.35 * run);
    float thread = max(abs(path) - 0.036, max(-x, x - 0.8));
    lay(ink, 0.85 * fill(thread - 0.03));
    lay(vec3(0.9, 0.27, 0.35), fill(thread));
    float wide = 0.075 * smoothstep(0.0, 0.62, up) * sqrt(clamp((1.0 - up) / 0.1, 0.0, 1.0));
    float body = max(abs(x) - wide, max(-up, up - 1.0));
    lay(ink, 0.9 * fill(body - 0.03));
    lay(tone, fill(body));
    lay(PALE, 0.9 * fill(max(abs(x + wide * 0.4) - wide * 0.22, max(0.1 - up, up - 0.74))));
    lay(ink, fill((length(vec2(x / 0.026, (up - 0.86) / 0.055)) - 1.0) * 0.026));
  }

  void stitches() {
    float id;
    vec2 q = slice(a + extra, 18.0, id);
    float other = abs(mod(id, 2.0));
    float out_ = easeOut(min(1.0, t * 2.2));
    float to = mix(0.14, 0.94 - 0.13 * other, out_);
    float from = mix(0.1, 0.56, out_);
    from = mix(from, to, smoothstep(0.55, 1.0, t));
    float fade = 1.0 - smoothstep(0.8, 1.0, t);
    lay(tone, 0.3 * (1.0 - t) * (1.0 - t) * (1.0 - smoothstep(0.05, 0.8, r)));
    float d = length(vec2(q.x, q.y - clamp(q.y, from, to))) - 0.026;
    lay(ink, 0.85 * fade * fill(d - 0.018));
    lay(tone, fade * fill(d));
    lay(PALE, fade * fill(d + 0.016));
  }

  void gust() {
    float turned = a + extra;
    float front = 0.96 * easeOut(min(t, 1.0));
    float shown = 1.0 - max(0.0, t - 1.0);
    float hem = front - 0.04 + 0.04 * sqrt(abs(cos(turned * 9.0)));
    float d = r - hem;
    float behind = smoothstep(front - 0.42, front, r) * fill(d);
    lay(tone, 0.6 * shown * behind * behind);
    float id;
    vec2 q = slice(turned, 18.0, id);
    float to = front - 0.075;
    float from = max(0.0, to - 0.09 - 0.17 * hash(id));
    lay(PALE, 0.9 * shown * step(0.2, front) * fill(length(vec2(q.x, q.y - clamp(q.y, from, to))) - 0.008));
    lay(ink, 0.6 * shown * line(d, 0.022));
    lay(tone, shown * line(d + 0.024, 0.026));
    lay(PALE, shown * line(d + 0.018, 0.013));
  }

  void force() {
    // Its ends are ahead and behind. Every loop is told by how far out it goes, and grows like those of iron filings.
    float s = max(abs(sin(a)), 0.05);
    float loop = r / (s * s);
    float id = clamp(floor(loop / 0.31 + 0.5), 1.0, 3.0);
    float d = abs(loop - id * 0.31) * s * s / sqrt(1.0 + 4.0 * (1.0 - s * s) / (s * s));
    float stitch = abs(fract(abs(a) * 3.2 - extra + id * 0.37) - 0.5);
    float dash = 1.0 - smoothstep(0.27, 0.33, stitch);
    float shown = smoothstep(0.08, 0.2, r) * (1.0 - 0.2 * id);
    lay(ink, 0.7 * shown * (1.0 - smoothstep(0.33, 0.39, stitch)) * fill(d - 0.026));
    lay(mix(tone, PALE, 0.35), shown * dash * fill(d - 0.013));
  }

  void whirl() {
    float outer = mix(1.0, 0.16, t * t);
    float inner = outer * mix(0.62, 0.2, t);
    float s = (a + extra + 2.8 * r) / TURN * 7.0;
    // Each one has its point ahead, and gets thinner behind it.
    float behind = clamp((r - inner) / max(outer - inner, 0.001), 0.0, 1.0);
    float along = 1.0 - behind;
    float off = abs(fract(s) - 0.5) * TURN / 7.0 * r * 0.36;
    float shown = step(inner, r) * step(r, outer) * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t));
    float wide = 0.034 * along * sqrt(min(1.0, behind / 0.3));
    lay(ink, 0.6 * shown * along * fill(off - wide - 0.012) * smoothstep(0.0, 0.04, behind));
    lay(tone, shown * along * fill(off - wide));
    lay(PALE, shown * along * fill(off - wide * 0.45));
  }
`;

const fragment = ({ painters, looks }: Pictures) => /* glsl */ `${TOOLS}${painters}
  void main() {
    // Mixed as the screen shows them, so that a half faded mark is half as strong.
    tone = linearToOutputTexel(vec4(vTone, 1.0)).rgb;
    ink = tone * tone * 0.36;
    r = length(vAt);
    a = atan(vAt.x, vAt.y);
    t = vMark.y;
    extra = vMark.w;
    px = 0.6 * length(fwidth(vAt));
    int look = int(vMark.x + 0.5);
    ${Object.entries(looks).map(([paint, look]) => `if (look == ${look}) ${paint}();`).join('\n    else ')}
    if (max(cover, light.r + light.g + light.b) < 0.004) discard;
    gl_FragColor = vec4(light * vMark.z, min(1.0, cover * min(1.0, vMark.z)));
  }
`;

/** Emptied and filled again on every frame, like the other batches. */
export class MarkBatch {
  private readonly mesh: THREE.InstancedMesh;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly mark: THREE.InstancedBufferAttribute;
  private count = 0;

  /** depthTest off draws over everything that came before. */
  constructor(
    scene: THREE.Scene, private readonly max: number, order: number, depthTest = true,
    pictures: Pictures = { painters: COMMON, looks: LOOK },
  ) {
    const square = new THREE.BufferGeometry();
    // In rows, because the depth of those that stand bends where they reach the ground.
    square.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.5, 0, 0.5, 1].flatMap((z) => [-1, 0, z, 1, 0, z]), 3));
    square.setIndex([0, 2, 4, 6].flatMap((i) => [i, i + 2, i + 1, i + 1, i + 2, i + 3]));
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mark = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    square.setAttribute('tone', this.tone);
    square.setAttribute('mark', this.mark);
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex(pictures),
      fragmentShader: fragment(pictures),
      transparent: true,
      depthTest,
      depthWrite: false,
      side: THREE.DoubleSide, // some are mirrored
      // Light is added and cover hides, each in its own amount. The screen itself stays opaque.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.InstancedMesh(square, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  /** The matrix puts a square of side 2 that faces +z. */
  add(matrix: THREE.Matrix4, look: number, at: number, color: THREE.Color, strength: number, extra = 0): void {
    if (this.count >= this.max) return;
    matrix.toArray(this.mesh.instanceMatrix.array, this.count * 16);
    this.tone.setXYZ(this.count, color.r, color.g, color.b);
    this.mark.setXYZW(this.count, look, at, strength, extra);
    this.count++;
  }

  flush(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tone.needsUpdate = true;
    this.mark.needsUpdate = true;
    this.count = 0;
  }

  /** Leaves the scene and gives back what it has in the graphics card. */
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
