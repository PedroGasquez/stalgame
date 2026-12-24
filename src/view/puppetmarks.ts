import type { Pictures } from './marks';
import { DANGER_PICTURES } from './tornmarks';

// The pictures of Dona Fiapo: her threads, in the air and on the ground, and the ember in her face. A
// danger of hers is the same violet cloth with a pinked hem as all the others. They are painted in the
// same draw call.

/** How much larger than what it marks each picture is drawn. The rest is the dark line around it. */
export const SNARE_RIM = 1.18;
export const DOLL_RIM = 1.07;
/** Half of the width of the square of a thread, in units: the thread waves inside it. */
export const THREAD_ROOM = 0.6;

export const PUPPET_LOOK = {
  /**
   * The lane of a thread that will cut. at: from 0 to 1 it tightens while the cloth fills from its middle, and from
   * 1 to 2 the cloth opens in two. extra: how long it is, in times its width.
   */
  snare: 28,
  /**
   * Where she will fall. at: how much of the wait is over; below 0, the shadow still goes after somebody, and the
   * number only turns its stitches. extra: its reach, in units.
   */
  doll: 29,
  /** A thread that holds her, from where it is tied (its foot) up into the dark. at: how loose it is. extra: moves it. */
  string: 30,
  /** A thread from her fingers to who she plays with. at: how much it hangs, to one side or the other. extra: moves it. */
  tie: 31,
  /** A thread that has just snapped. at: how much of its time is over. extra: any number, to vary. */
  whip: 32,
  /** The light of an ember, facing the camera. extra: moves it. */
  ember: 33,
} as const;

const PAINTERS = /* glsl */ `
  void snare() {
    // In this scale the lane is 1.36 wide, whatever its size in the world.
    vec2 p = vAt * vec2(0.8, 0.8 * extra);
    float end = 0.8 * extra - 0.13;
    float s = abs(p.x);
    px = 0.7 * fwidth(p.x);
    float go = min(t, 1.0);
    float cut = max(0.0, t - 1.0);
    float gap = 0.68 * easeOut(cut) * step(0.001, cut);
    float d = max(max(s - 0.68, abs(p.y) - end), gap - s);
    hemmed = 0.5;
    danger(p, d, p.y / 0.42, s - 0.68 * go);
    // The thread lies there in waves, and is straight by the time it cuts.
    float loose = (1.0 - go) * (1.0 - go);
    float way = 0.26 * loose * sin(p.y * 1.7 + extra * 5.0) + 0.1 * loose * sin(p.y * 4.1 - go * 5.0 + extra);
    float thread = max(abs(p.x - way) - mix(0.07, 0.1, go) * (1.0 - cut), abs(p.y) - end);
    symbol(thread, 1.0 - cut);
    lay(vec3(1.0), 0.9 * (1.0 - cut) * step(0.001, cut) * fill(thread + 0.03));
  }

  /** Her, with her arms up and a thread on each hand: head, bun, skirt and legs. */
  float dollAt(vec2 q) {
    vec2 m = vec2(abs(q.x), q.y);
    float d = min(length(q - vec2(0.0, 0.32)) - 0.17, length(q - vec2(0.0, 0.56)) - 0.105);
    float skirt = max(dot(m - vec2(0.09, 0.13), normalize(vec2(1.0, 0.62))), -0.36 - q.y);
    d = min(d, max(skirt, q.y - 0.14));
    d = min(d, segment(m, vec2(0.06, 0.08), vec2(0.4, 0.3)) - 0.05);
    d = min(d, segment(m, vec2(0.13, -0.36), vec2(0.17, -0.64)) - 0.055);
    return min(d, segment(m, vec2(0.4, 0.3), vec2(0.4, 0.84)) - 0.022);
  }

  void doll() {
    vec2 p = vAt * ${DOLL_RIM} * extra;
    float d = length(p) - extra;
    px = 0.7 * fwidth(d);
    if (t < 0.0) {
      // Still after somebody: a shadow with a hem that turns, and nothing full about it.
      lay(ink, 0.34 * (1.0 - smoothstep(-0.9, 0.0, d)));
      float dash = abs(fract(a / TURN * 16.0 - t) - 0.5) - 0.3;
      float hem = max(abs(d + 0.14) - 0.085, dash * TURN * extra / 16.0);
      symbol(hem, 1.0);
    } else {
      danger(p, d, a / TURN * floor(TURN * extra / 0.42), length(p) - extra * t);
    }
    // Straight for who looks from the camera.
    float size = 0.72 * extra;
    symbol(dollAt(vec2(p.x, -p.y * 0.77) / size + vec2(0.0, -0.05)) * size, t < 0.0 ? 0.75 : 1.0);
  }

  /** A thread this far from its middle, in units, pale with a dark edge. shown: 0 to 1. */
  void threadAt(float d, float shown) {
    float thick = max(0.026, px * 0.8);
    lay(vec3(0.15, 0.07, 0.12), 0.7 * shown * fill(d - thick - max(0.022, px * 0.7)));
    lay(tone, shown * fill(d - thick));
  }

  void string_() {
    float s = vAt.y * 0.5 + 0.5;
    px = 0.7 * fwidth(vAt.x) * ${THREAD_ROOM.toFixed(2)};
    float way = t * s * (0.62 * sin(s * 7.0 + extra) + 0.3 * sin(s * 15.0 - extra * 1.7));
    threadAt(abs(vAt.x - way) * ${THREAD_ROOM.toFixed(2)}, smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.3, 0.98, s)));
  }

  void tie() {
    float s = vAt.y * 0.5 + 0.5;
    px = 0.7 * fwidth(vAt.x) * ${THREAD_ROOM.toFixed(2)};
    float hang = sin(3.1416 * s);
    float way = t * hang + 0.06 * hang * sin(s * 22.0 - extra * 9.0);
    // Whole at both ends, and faint over the field between them.
    threadAt(abs(vAt.x - way) * ${THREAD_ROOM.toFixed(2)}, 0.42 + 0.58 * abs(s - 0.5) * 2.0);
    // A pull runs along it, from her to them.
    float pull = fract(extra * 1.6) * 1.4 - 0.2;
    lay(PALE, 0.9 * near(s, pull, 0.07) * fill(abs(vAt.x - way) * ${THREAD_ROOM.toFixed(2)} - 0.05));
  }

  void whip() {
    float s = vAt.y * 0.5 + 0.5;
    px = 0.7 * fwidth(vAt.x) * ${THREAD_ROOM.toFixed(2)};
    // Its loose end flies up and curls more and more.
    float from = 0.85 * t * (2.0 - t) * 0.8;
    float q = max(0.0, s - from);
    float way = 0.75 * exp(-q * 3.2) * sin(q * 24.0 - t * 9.0 + extra) * smoothstep(0.0, 0.2, t);
    threadAt(abs(vAt.x - way) * ${THREAD_ROOM.toFixed(2)}, step(from, s) * (1.0 - smoothstep(0.6, 1.0, s)) * (1.0 - t * t));
  }

  void ember() {
    float beat = 0.85 + 0.15 * sin(extra * 11.0) * sin(extra * 4.3);
    float halo = max(0.0, 1.0 - r);
    light += tone * (0.55 * halo * halo * beat);
    // It glares to both sides, as a lamp seen through a crack.
    float glare = max(0.0, 1.0 - abs(vAt.x) * 1.05) * max(0.0, 1.0 - abs(vAt.y) * 9.0);
    light += mix(tone, PALE, 0.5) * (0.6 * glare * glare * beat);
    light += PALE * (0.7 * max(0.0, 1.0 - r * 5.0) * beat);
  }
`;

const { snare, doll, string, whip } = PUPPET_LOOK;
/** Everything that is painted where a creature or a boss is about to hit, for one batch. */
export const FIGHT_PICTURES: Pictures = {
  painters: DANGER_PICTURES.painters + PAINTERS,
  looks: { ...DANGER_PICTURES.looks, snare, doll, string_: string, tie: PUPPET_LOOK.tie, whip, ember: PUPPET_LOOK.ember },
  wading: [...DANGER_PICTURES.wading!, snare, doll],
  standing: [...DANGER_PICTURES.standing!, string, whip, PUPPET_LOOK.ember],
};
