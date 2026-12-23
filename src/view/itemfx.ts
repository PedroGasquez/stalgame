import * as THREE from 'three';
import type { GameEvent, Vec, World } from '../sim/types';
import { Pool } from './batches';
import { LENS_RIM, LOOK } from './marks';
import { CREAM, TAU } from './shapes';
import { FACING, type Kit, UPRIGHT } from './skillfx';

// What the items that act by themselves look like. They act all the time and in the middle of the
// crowd, so each one is a thin picture of the item, brass and aqua, that is gone in half a second:
// never violet and never with a saw edge, which mean danger. The crowd would hide them on the ground,
// so all but the trail go over it. All of it goes in the batches of the marks.

const BRASS = new THREE.Color(0xffb930);
const AQUA = new THREE.Color(0x2fc3cf);
const SPARKS = [BRASS, CREAM];

/** Seconds each picture is seen. */
const LENS_LIFE = 0.46;
const NEEDLE_LIFE = 0.62;
const POCKETS_LIFE = 0.85;
/** Seconds between two glasses, and between two needles: with a crowd there would be dozens at once. */
const LENS_EVERY = 0.3;
const NEEDLE_EVERY = 0.2;
/** Seconds the needle takes to fall, from this height. */
const FALL = 0.09;
const HEIGHT = 5;
const NEEDLE_SIZE = 1.75;
/** The trail breaks where two of its spots are farther apart than this: the hero was carried there. */
const BREAK = 1.5;
/** Stars that come out of the pockets, and how high they go with the hoop that carries them. */
const STARS = 12;
const RISE = 2.3;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

const newSpot = () => ({ age: 0, life: 0, x: 0, z: 0, radius: 1, turn: 0 });

export function createItemFx({ pose, marks, over, burst, ring, shine, shake }: Kit) {
  const lenses = new Pool(2, newSpot);
  const needles = new Pool(4, newSpot);
  const pockets = { age: POCKETS_LIFE };
  let sinceLens = LENS_EVERY;
  let sinceNeedle = NEEDLE_EVERY;

  /** These also hide what is behind them, so with "Menos brilho" they lose less than a light. */
  const strength = () => 0.55 + 0.45 * shine();

  function put(pool: Pool<ReturnType<typeof newSpot>>, life: number, { x, z }: Vec, radius: number): void {
    Object.assign(pool.take(), { life, x, z, radius, turn: Math.random() * TAU });
  }

  function event(e: GameEvent, hero: Vec): void {
    if (e.type === 'lupa' && sinceLens >= LENS_EVERY) {
      sinceLens = 0;
      put(lenses, LENS_LIFE, e.pos, e.radius);
    } else if (e.type === 'agulha' && sinceNeedle >= NEEDLE_EVERY) {
      sinceNeedle = 0;
      put(needles, NEEDLE_LIFE, e.pos, e.radius);
      burst(e.pos, 0.4, 6, SPARKS, 6, 0.13);
      shake(0.1);
    } else if (e.type === 'bolsos') {
      pockets.age = 0;
    } else if (e.type === 'itemEquipped') {
      ring(hero, 0.4, 2.4, 0.5, BRASS);
      burst(hero, 1, 10, [BRASS, AQUA, CREAM], 5, 0.13);
    }
  }

  /** From each spot to the next, and from the last one to his feet. */
  function trail({ trail: spots }: World, hero: Vec): void {
    for (let i = 0; i < spots.length; i++) {
      const { pos, radius, left, time } = spots[i];
      const next = spots[i + 1]?.pos ?? hero;
      const x = next.x - pos.x;
      const z = next.z - pos.z;
      const long = Math.hypot(x, z);
      if (long < 0.05 || long > BREAK) continue;
      // Longer than the piece, because its light fades into that of the next one.
      const half = long * 0.8;
      marks.add(
        pose(pos.x + x / 2, 0.08, pos.z + z / 2, radius, 1, half, 0, Math.atan2(x, z)),
        LOOK.thread, clamp01(left / time), AQUA, strength(), half / radius,
      );
    }
  }

  function draw(w: World, hero: Vec, dt: number): void {
    sinceLens += dt;
    sinceNeedle += dt;
    trail(w, hero);
    lenses.each(dt, ({ age, life, x, z, radius }) => {
      const t = age / life;
      const size = (radius / LENS_RIM) * (0.35 + 0.65 * easeOut(clamp01(t / 0.35)));
      over.add(pose(x, 0.11, z, size), LOOK.lens, 0, BRASS, strength() * (1 - clamp01((t - 0.5) / 0.5)));
    });
    needles.each(dt, ({ age, life, x, z, radius, turn }) => {
      const landed = age - FALL;
      const high = Math.max(0, -landed / FALL) * HEIGHT;
      if (landed > 0) over.add(pose(x, 0.12, z, radius), LOOK.stitches, landed / (life - FALL), BRASS, strength(), turn);
      // It stays in the ground, trembles and goes up again.
      const away = clamp01((age - life + 0.14) / 0.14);
      const lean = landed > 0 ? 0.16 * Math.exp(-landed * 9) * Math.sin(landed * 48) : 0;
      const size = NEEDLE_SIZE * (1 - 0.4 * away);
      over.add(pose(x, size * 0.95 + high + away * 1.2, z, size, 1, size, UPRIGHT, 0, lean), LOOK.needle, 0, BRASS, strength() * (1 - away));
    });
    if (pockets.age < POCKETS_LIFE) {
      pockets.age += dt;
      // A hoop goes up around him, and the stars run after it.
      const up = clamp01(pockets.age / (POCKETS_LIFE * 0.6));
      if (up < 1) over.add(pose(hero.x, 0.15 + easeOut(up) * RISE, hero.z, 1.25 - 0.5 * up), LOOK.ring, 0, AQUA, strength() * (1 - up * up));
      for (let i = 0; i < STARS; i++) {
        const t = clamp01((pockets.age - i * 0.03) / (POCKETS_LIFE - STARS * 0.03));
        if (t <= 0 || t >= 1) continue;
        const angle = i * 2.4 + t * 5;
        const out = 1.15 - 0.4 * t;
        const size = 0.5 * Math.sin(Math.PI * t);
        over.add(
          pose(hero.x + Math.sin(angle) * out, 0.35 + easeOut(t) * RISE, hero.z + Math.cos(angle) * out, size, 1, size, FACING),
          LOOK.star, 0, i % 2 ? AQUA : BRASS, strength(),
        );
      }
    }
  }

  return {
    event,
    draw,
    clear(): void {
      lenses.clear();
      needles.clear();
      pockets.age = POCKETS_LIFE;
      sinceLens = LENS_EVERY;
      sinceNeedle = NEEDLE_EVERY;
    },
  };
}
