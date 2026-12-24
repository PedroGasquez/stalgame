import * as THREE from 'three';
import type { ClassId, Vec } from '../sim/types';
import { LOOK } from './marks';
import { newRibbon } from './ribbons';
import { COLORS, CREAM, TAU } from './shapes';
import { FACING, type Kit, UPRIGHT } from './skillfx';
import { TILT } from './sprites';

// What the hero lives as an event: the two kinds of level, and the change of class. They speak
// with the same things: a doily of light that opens on the ground, light that goes up, ribbons of
// cloth that coil and sparks of a lantern. No game stops for a level.

const color = (hex: number) => new THREE.Color(hex);
const AMBER = color(0xffb52e);

/** The base level is an event; the class level is the same in a low voice. */
const LEVELS = {
  base: {
    life: 1.7, lace: 2.15, column: 0.95, height: 9.5, sparks: 26, tone: AMBER,
    ribbons: [color(0xc23a55), color(0x2a8c9a)],
  },
  class: {
    life: 1.1, lace: 1.35, column: 0.5, height: 5.5, sparks: 10, tone: color(0x22b8b2), ribbons: [color(0x1fa8a4)],
  },
};
type Level = (typeof LEVELS)[keyof typeof LEVELS];

/** Seconds that the wave of a level takes to go, once it is as far as it pushes. */
const WAVE_GOES = 0.24;

/** Seconds of the class change, and the moment in it when the clothes change. */
export const CLASS_CHANGE = 2.1;
export const PEAK = 0.9;
/** The name comes a little after the clothes. */
export const NAME_AT = PEAK + 0.1;
/** Seconds the light of the peak takes to open and go. */
const BURST = 0.55;

const CLOTHS: Record<ClassId, { tone: THREE.Color; ribbons: THREE.Color[] }> = {
  aprendiz: { tone: AMBER, ribbons: [color(COLORS.petrol), CREAM] },
  espadachim: { tone: color(0xf0566f), ribbons: [color(0xc23150), color(0xf4e2bd), color(0x8c2340)] },
  mago: { tone: color(0xff9a34), ribbons: [color(0xee7520), color(0xa52a48), color(0xffc23c)] },
  arqueiro: { tone: color(0x9cc43e), ribbons: [color(0x6f9a2c), color(0xe8a02c), color(0xf4e2bd)] },
};
const WRAPS = 9;
const THREADS = 16;
const DUSK = color(0x0d2a3c);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const ease = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** Always the same number from 0 to 1 for a pair: nothing has to be kept for each spark. */
const dice = (i: number, n: number) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function createCeremony({ pose, marks, behind, over, ribbons, burst, ring, shine, shake }: Kit) {
  const levels = {
    base: { age: Infinity, x: 0, z: 0 },
    class: { age: Infinity, x: 0, z: 0 },
  };
  const wave = { age: Infinity, radius: 1, time: 1 };
  const change = { age: CLASS_CHANGE, from: 'aprendiz' as ClassId, to: 'aprendiz' as ClassId };
  const ribbon = newRibbon();
  const strong = () => 0.65 + 0.35 * shine();

  /** A column of light around the hero: strong behind him, a veil in front. */
  function column(hero: Vec, radius: number, height: number, grown: number, tone: THREE.Color, strength: number, risen: number): void {
    const half = radius / 0.55;
    // Behind him it starts below the ground, so that its foot is seen around his feet.
    const low = -(radius + 0.4) * Math.tan(TILT);
    behind.add(pose(hero.x, low + height / 2, hero.z - 0.4, half, 1, height / 2, UPRIGHT), LOOK.beam, grown, tone, strength, risen);
    over.add(pose(hero.x, height / 2, hero.z + radius, half, 1, height / 2, UPRIGHT), LOOK.beam, grown, tone, 0.16 * strength, risen + 0.4);
  }

  /** Sparks of a lantern, going up and swaying. since is how long ago the first one left. */
  function sparks(hero: Vec, count: number, reach: number, since: number, tone: THREE.Color, strength: number): void {
    for (let i = 0; i < count; i++) {
      const age = since - dice(i, 1) * 0.55;
      const life = 0.7 + 0.5 * dice(i, 2);
      if (age <= 0 || age >= life) continue;
      const t = age / life;
      const angle = dice(i, 3) * TAU;
      const out = reach * (0.35 + 0.65 * dice(i, 4)) * (1 - 0.35 * t);
      const y = 0.15 + (2.6 + 2.2 * dice(i, 5)) * t * (1.5 - 0.5 * t);
      const size = (0.16 + 0.2 * dice(i, 6)) * Math.min(1, t * 8, (1 - t) * 3) * (0.8 + 0.2 * Math.sin(age * 25 + i));
      over.add(
        pose(hero.x + Math.sin(angle) * out + Math.sin(age * 6 + i) * 0.12, y, hero.z + Math.cos(angle) * out, size, 1, size, FACING),
        LOOK.star, 0, tone, strength,
      );
    }
  }

  function drawLevel(level: Level, { age, x, z }: { age: number; x: number; z: number }, hero: Vec): void {
    const { life, lace, column: radius, height, tone } = level;
    const strength = strong();
    const leaving = 1 - ease(life * 0.6, life, age);
    marks.add(pose(x, 0.08, z, lace * (0.9 + 0.1 * leaving)), LOOK.lace, easeOut(clamp01(age / 0.3)), tone, leaving * strength, age * 0.6);
    // The column shoots up, stands for a moment and gets thinner until it is gone.
    const up = easeOut(clamp01((age - 0.05) / 0.28));
    const thin = 1 - 0.75 * ease(life * 0.4, life * 0.85, age);
    if (up > 0 && thin > 0.26) {
      column(hero, radius * thin, height, 0.15 + 0.85 * up, tone, strength * (1 - ease(life * 0.5, life * 0.85, age)), age * 1.6);
    }
    level.ribbons.forEach((cloth, i) => {
      const late = age - 0.06 - i * 0.07;
      ribbon.x = hero.x;
      ribbon.z = hero.z;
      ribbon.radius = lace * 0.62;
      ribbon.endRadius = lace * 0.34;
      ribbon.low = 0.12;
      ribbon.high = 1.9 + lace * 0.7;
      ribbon.angle = (i / level.ribbons.length) * TAU + age * 5;
      ribbon.turns = TAU * 1.35;
      ribbon.width = 0.28 + 0.07 * lace;
      ribbon.lean = 0.35;
      ribbon.from = ease(life * 0.26, life * 0.68, late);
      ribbon.to = easeOut(clamp01(late / (life * 0.42)));
      ribbon.wave = i * 2 + age * 6;
      ribbon.color = cloth;
      ribbon.strength = 1;
      ribbons.add(ribbon);
    });
    sparks(hero, level.sparks, lace * 0.8, age, tone, strength);
  }

  /** The wave that pushes the crowd away from him. It runs over the crowd; with less light, under it. */
  function drawWave(hero: Vec): void {
    const { age, radius, time } = wave;
    const at = age < time ? age / time : 1 + (age - time) / WAVE_GOES;
    if (at >= 2) return;
    (shine() < 1 ? marks : over).add(pose(hero.x, 0.1, hero.z, radius / 0.96), LOOK.gust, at, AMBER, strong(), age * 0.8);
  }

  // -------------------------------------------------------------- class change

  function drawChange(hero: Vec, age: number): void {
    const { tone, ribbons: cloths } = CLOTHS[change.to];
    const strength = strong();
    const leaving = 1 - ease(CLASS_CHANGE - 0.4, CLASS_CHANGE, age);
    // The world gets dark around him, and he never does.
    behind.add(pose(hero.x, 0.02, hero.z, 34), LOOK.shade, 0.075, DUSK, 0.6 * ease(0, 0.35, age) * leaving);
    const revealed = age - PEAK;
    if (revealed > 0) {
      const size = 7.5 * easeOut(clamp01(revealed / 0.3));
      behind.add(pose(hero.x, 0.95, hero.z, size, 1, size, FACING), LOOK.rays, 1, tone, leaving * strength * 0.85, age * 0.7);
    }
    behind.add(pose(hero.x, 0.08, hero.z, 2.5), LOOK.lace, easeOut(clamp01(age / 0.6)), tone, leaving * strength, age * 0.8);

    if (revealed < 0) gather(hero, age, cloths, strength);
    wrap(hero, age, cloths);
    if (revealed > 0) sparks(hero, 30, 2.4, revealed, tone, strength * leaving);
    const flash = (revealed + 0.08) / BURST;
    if (flash > 0 && flash < 1) {
      // Nearer to the camera than anything he wears, and on the screen over the middle of him.
      over.add(pose(hero.x, 0.95 + Math.tan(TILT) * 1.5, hero.z + 1.5, 4.4, 1, 4.4, FACING), LOOK.flash, flash, tone, strength, 0.3);
    }
  }

  /** Threads come from all around to him. */
  function gather(hero: Vec, age: number, cloths: THREE.Color[], strength: number): void {
    for (let i = 0; i < THREADS; i++) {
      const t = (age - dice(i, 1) * 0.42) / 0.42;
      if (t <= 0 || t >= 1) continue;
      const angle = (i / THREADS) * TAU + t * 0.9;
      const away = lerp(6.5, 0.7, t * t);
      const long = 0.5 + 1.1 * Math.sin(Math.PI * t);
      over.add(
        pose(hero.x + Math.sin(angle) * away, 0.3 + 0.8 * t, hero.z + Math.cos(angle) * away, 0.2, 1, long, 0, angle + Math.PI),
        LOOK.streak, 0, cloths[i % cloths.length], strength,
      );
    }
  }

  /** Bands of cloth close around him from the feet up, and at the peak they fly away. */
  function wrap(hero: Vec, age: number, cloths: THREE.Color[]): void {
    const free = clamp01((age - PEAK) / 0.75);
    for (let i = 0; i < WRAPS; i++) {
      const late = clamp01((age - 0.05 - i * 0.045) / 0.45);
      if (late <= 0 || free >= 1) continue;
      const close = ease(0, 1, late);
      const open = easeOut(free);
      ribbon.x = hero.x;
      ribbon.z = hero.z;
      const height = 0.12 + i * 0.2;
      const body = 0.58 * Math.sqrt(1 - ((height - 0.8) / 1.5) ** 2); // round, like a cocoon
      ribbon.radius = lerp(lerp(3.4, body, close), 2.2 + 1.6 * dice(i, 1), open);
      ribbon.endRadius = lerp(lerp(1.7, body * 0.94, close), 3 + 1.8 * dice(i, 2), open);
      // Every other band climbs the other way, so that they cross.
      const climb = (i % 2 ? -0.42 : 0.42) * close;
      ribbon.low = height - climb / 2 + open * (0.4 + i * 0.22) - free * free * 0.9;
      ribbon.high = ribbon.low + climb + open * 0.8 * (dice(i, 3) - 0.3);
      ribbon.angle = i * 2.4 + age * 4 + age * age * 7 + open * 1.2;
      ribbon.turns = TAU * lerp(1.15, 0.45, open);
      ribbon.width = lerp(0.3, 0.46, close);
      ribbon.lean = lerp(0.5, 0.12, close) + open * 0.5;
      ribbon.from = 0;
      ribbon.to = late;
      ribbon.wave = i * 1.9 + age * 9;
      ribbon.color = cloths[i % cloths.length];
      ribbon.strength = 1 - free * free;
      ribbons.add(ribbon);
    }
  }

  const celebrating = () => change.age < CLASS_CHANGE;

  return {
    /** A level was won, wherever the hero is. */
    levelUp(track: 'base' | 'class', hero: Vec): void {
      Object.assign(levels[track], { age: 0, x: hero.x, z: hero.z });
      const { tone, lace } = LEVELS[track];
      ring(hero, 0.5, lace * 2, 0.6, tone);
      burst(hero, 0.3, track === 'base' ? 14 : 6, [tone, CREAM], 6, 0.13);
    },
    /** The rules push the crowd away: as far as this, in this time. */
    push(radius: number, time: number): void {
      Object.assign(wave, { age: 0, radius, time });
    },
    classChange(from: ClassId, to: ClassId): void {
      Object.assign(change, { age: 0, from, to });
    },
    celebrating,
    /** Seconds since the change started, or since it ended in the hands of who skipped it. */
    changeAge: () => change.age,
    skip(): void {
      change.age = CLASS_CHANGE;
    },
    /** What the hero wears now: the clothes change at the peak. */
    outfit: (classId: ClassId): ClassId => (change.age < PEAK ? change.from : classId),
    draw(hero: Vec, dt: number): void {
      for (const track of ['class', 'base'] as const) {
        const level = levels[track];
        level.age += dt;
        if (level.age < LEVELS[track].life) drawLevel(LEVELS[track], level, hero);
      }
      wave.age += dt;
      drawWave(hero);
      if (!celebrating()) return;
      const before = change.age;
      change.age += dt;
      if (before < PEAK && change.age >= PEAK) {
        burst(hero, 0.9, 34, CLOTHS[change.to].ribbons, 9, 0.2);
        ring(hero, 0.6, 6, 0.55, CLOTHS[change.to].tone);
        shake(0.35);
      }
      if (celebrating()) drawChange(hero, change.age);
    },
    clear(): void {
      levels.base.age = levels.class.age = wave.age = Infinity;
      change.age = CLASS_CHANGE;
    },
  };
}
