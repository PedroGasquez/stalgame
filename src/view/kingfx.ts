import * as THREE from 'three';
import { STEP } from '../clock';
import { ENEMIES, KING } from '../sim/data';
import type { Enemy, GameEvent, King, KingMove, Vec, World } from '../sim/types';
import { Pool } from './batches';
import type { KingMood } from './hudart';
import { type createKing, KING_BEAT, KING_END, KING_LANDS, KING_STEP, type KingPose } from './king';
import { KING_LOOK, RIM } from './kingmarks';
import { KING_BURST, knocks } from './knocks';
import { LOOK, type MarkBatch } from './marks';
import { CREAM, TAU, WHITE } from './shapes';
import { FACING, type Kit } from './skillfx';
import { TILT } from './sprites';

// Everything around the Rei Guarda-Roupa that is not his body: the marks of where he is going to
// hit, what flies out of his doors, dust, the arrival and the defeat. The rules of the fight are in
// src/sim/king.ts, and nothing here has a size or a time of its own for what hurts.

/** What is said about him over the world, and where he is, for the arrow at the edge of the screen. */
export type KingSigns = {
  /** Where he is, or was beaten, or is about to fall. */
  place: Vec;
  news: { of: 'chegada' | 'derrota'; age: number; left: number } | null;
  /** Dizzy: seconds since it started and until it ends. */
  chance: { age: number; left: number } | null;
  /** He is in the field, or falls in a moment, and looks like this. */
  mood: KingMood | null;
};

const color = (hex: number) => new THREE.Color(hex);
/** Only what the Rei is about to hit has this colour. */
export const DANGER = color(0xa23ad2);
/** His rage, which hurts nobody by itself. */
const RAGE = color(0xe8503f);
const GOLD = color(0xffc22e);
const DUST = color(0xdfc596);
const SOOT = color(0x6b4a7c);
const CLOTHES = [0xc23a55, 0x23818b, 0xe0a63a, 0x5b6fb8, 0xf1dfb8, 0x7a9a3c].map(color);
const BUTTONS = [0xe2473a, 0xffc93f, 0x3fb4b8, 0xf4e2bd].map(color);
const YARN = color(0xc23a55);
const SPLINTERS = [color(0xb5652f), color(0x7a4020), CREAM];

/** Seconds that the mark of the fall takes to fill, right before it. */
export const FALL_MARK = 3;
/** Seconds that he takes to come down and settle, and where he starts from. */
const COMING = 1.2;
const SETTLING = COMING * (1 - KING_LANDS);
const HIGH = 15;
/** The last seconds of a hanger in the air, and its speed. */
const HANGER_FALL = 0.3;
const HANGER_SPEED = 38;
const HANGER_SIZE = 1.35;
/** Seconds that a hanger stays stuck in the ground. */
const STUCK = 0.85;
/** Where the tip that hits is in the picture of a hanger, and the turn that puts it straight down. */
const TIP = { away: 1.058, turn: 1.078 };
/** Seconds that the yarn balls that he spits fly. */
export const FLIGHT = 0.42;
/** Seconds that the ribbons of the arrival and of the defeat stay. */
const NEWS = { chegada: 3.6, derrota: 3 };
/** His reward jumps out of the heap that he leaves: how far from it, at most, and how long after the burst. */
const REWARD = { reach: 4, after: 0.45 };
/** Seconds that the flattened grass takes to stand up again, and the ground to close where he fell. */
const TRACK = 4;
const CRATER = { life: 7, size: 3.3 };

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const clamp01 = (t: number) => clamp(t, 0, 1);
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

const newPuff = () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, color: DUST, seed: 0 });
const newThing = () => ({
  age: 0, life: 0, look: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, turn: 0, spin: 0, flip: 0, lying: 0, color: WHITE,
});
const newHanger = () => ({ age: 0, life: 0, x: 0, z: 0, side: 1 });
const newTrack = () => ({ age: 0, life: 0, x: 0, z: 0, yaw: 0, length: 0, run: 0 });
const newRoar = () => ({ age: 0, life: 0, x: 0, z: 0, reach: 0, color: DUST });
const newCrater = () => ({ age: 0, life: 0, x: 0, z: 0, seed: 0 });

export function createKingFx(kit: Kit, danger: MarkBatch, king: ReturnType<typeof createKing>) {
  const { pose, marks, behind, burst, ring, shake, shine } = kit;
  const puffs = new Pool(72, newPuff);
  const things = new Pool(72, newThing);
  const stuck = new Pool(14, newHanger);
  /** Hangers that leave his doors for the sky, one for each that will fall. */
  const thrown = new Pool(14, newThing);
  const tracks = new Pool(4, newTrack);
  const roars = new Pool(6, newRoar);
  const craters = new Pool(1, newCrater);
  /** The Novelos that he spat and are still in the air. */
  const flying = new Map<Enemy, number>();

  /** Where he was before the latest step. */
  const before: Vec = { x: 0, z: 0 };
  /** Where he is in this frame, and where he was last seen. */
  const now: Vec = { x: 0, z: 0 };
  const landing: Vec = { x: 0, z: 0 };
  let hp = 0;
  let flash = 0;
  let yaw = 0;
  let walk = 0;
  /** Seconds since the warning, since he landed, since he was beaten and since he got dizzy. */
  let warned = Infinity;
  let landed = Infinity;
  let beaten = Infinity;
  let dizzy = 0;
  /** The doors have already burst open in this move. */
  let opened = false;
  let track: ReturnType<typeof newTrack> | undefined;
  /** Units run since the last dust, and seconds since the last smoke. */
  let dustDebt = 0;
  let smokeDebt = 0;
  let clothDebt = 0;
  let knocked = 0;
  let lastId = 0;
  let dusk = 0;
  /** Places where he is about to hit, drawn in this frame. */
  let dangers = 0;
  let warm = false;

  /** For pictures that hide what is behind: they can lose less than light. */
  const strong = () => 0.7 + 0.3 * shine();
  const bodyOf = (w: World) => (w.king ? w.enemies.find((e) => e.id === w.king!.enemyId) : undefined);
  /** Seconds until something, in this frame. */
  const until = (left: number, alpha: number) => Math.max(0, left + (1 - alpha) * STEP);
  const progressOf = ({ left, time }: King, alpha: number) => (time > 0 ? clamp01(1 - until(left, alpha) / time) : 1);

  // -------------------------------------------------------------- dust, clothes and buttons

  function puff(x: number, y: number, z: number, vx: number, vz: number, size: number, life = 0.6, tone = DUST, vy = 0.6): void {
    Object.assign(puffs.take(), {
      life: life * randomBetween(0.8, 1.2), x, y, z, vx, vy, vz, size: size * randomBetween(0.8, 1.2), color: tone, seed: Math.random() * 40,
    });
  }

  /** Dust that opens in a circle. */
  function cloud(at: Vec, count: number, from: number, speed: number, size: number, life = 0.7): void {
    const start = Math.random() * TAU;
    for (let i = 0; i < count; i++) {
      const angle = start + (i / count) * TAU + randomBetween(-0.2, 0.2);
      const [x, z] = [Math.sin(angle), Math.cos(angle)];
      puff(at.x + x * from, 0.3, at.z + z * from, x * speed, z * speed, size, life);
    }
  }

  /** Clothes and buttons that jump out of a point: all around, to a heading, or to both sides so that they do not hide his face. */
  function fling(x: number, y: number, z: number, count: number, speed: number, up: number, to?: number | 'sides'): void {
    for (let i = 0; i < count; i++) {
      const isButton = i % 3 === 2;
      const angle = to === undefined ? Math.random() * TAU : to === 'sides' ? (i % 2 ? 1 : -1) * randomBetween(0.9, 2.2) : to + randomBetween(-1.1, 1.1);
      const out = speed * randomBetween(0.45, 1);
      Object.assign(things.take(), {
        look: isButton ? KING_LOOK.button : pick([KING_LOOK.shirt, KING_LOOK.sock, KING_LOOK.trousers]),
        life: randomBetween(1.7, 2.6), x, y: y + randomBetween(-0.4, 0.6), z,
        vx: Math.sin(angle) * out, vz: Math.cos(angle) * out, vy: up * randomBetween(0.6, 1.15),
        size: isButton ? randomBetween(0.2, 0.3) : randomBetween(0.6, 0.85),
        turn: Math.random() * TAU, spin: randomBetween(-7, 7), flip: Math.random() * TAU, lying: 0,
        color: pick(isButton ? BUTTONS : CLOTHES),
      });
    }
  }

  /** What he leaves on the grass, under all the rest. */
  function drawTracks(dt: number): void {
    craters.each(dt, (c) => danger.add(pose(c.x, 0.04, c.z, CRATER.size), KING_LOOK.crater, c.age / c.life, DUST, 1, c.seed));
    tracks.each(dt, (t) => {
      const wide = KING.charge.width / 2;
      const half = t.length / 2 + wide * 0.8;
      const middle = t.length / 2;
      danger.add(
        pose(t.x + Math.sin(t.yaw) * middle, 0.045, t.z + Math.cos(t.yaw) * middle, wide, 1, half, 0, t.yaw),
        KING_LOOK.track, clamp01((t.run + wide) / (2 * half)), DUST, Math.min(1, (t.life - t.age) / 1.4), half / wide,
      );
    });
  }

  function drawPools(dt: number): void {
    roars.each(dt, (r) => danger.add(pose(r.x, 0.09, r.z, r.reach), KING_LOOK.roar, r.age / r.life, r.color, strong(), r.reach));
    stuck.each(dt, (h) => {
      const tremble = 0.4 * Math.exp(-7 * h.age) * Math.sin(h.age * 52);
      plantHanger(h.x, 0, h.z, h.side, 0.3 + tremble, 0.2, Math.min(1, (h.life - h.age) / 0.2));
    });
    things.each(dt, (p) => {
      const isButton = p.look === KING_LOOK.button;
      if (p.y > 0.07 || p.vy > 0) {
        // Cloth is held by the air and buttons are not.
        p.vy = Math.max(isButton ? -30 : -3.2, p.vy - (isButton ? 19 : 12) * dt);
        const drag = Math.exp(-(isButton ? 0.4 : 1.5) * dt);
        p.vx *= drag;
        p.vz *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.turn += p.spin * dt;
        p.flip += dt * 6;
        if (p.y < 0.07 && isButton && p.vy < -4) {
          p.y = 0.08;
          p.vy *= -0.42;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
      } else {
        p.lying = Math.min(1, p.lying + dt * 7);
      }
      const wide = lerp(Math.cos(p.flip) * 0.75 + 0.25, 1, p.lying);
      danger.add(
        pose(p.x, Math.max(0.07, p.y), p.z, p.size * wide, 1, p.size, lerp(FACING, -Math.PI, p.lying)),
        p.look, p.lying ? 0 : p.age * 7, p.color, Math.min(1, (p.life - p.age) / 0.3), p.turn,
      );
    });
    thrown.each(dt, (p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.turn += p.spin * dt;
      const size = p.size * (0.5 + 0.5 * clamp01(p.age / 0.15));
      danger.add(pose(p.x, p.y, p.z, size, 1, size, FACING), KING_LOOK.hanger, 0, WHITE, 1, p.turn);
    });
    puffs.each(dt, (p) => {
      const slow = Math.exp(-3 * dt);
      p.vx *= slow;
      p.vz *= slow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      danger.add(pose(p.x, p.y, p.z, p.size, 1, p.size, FACING), KING_LOOK.puff, p.age / p.life, p.color, 0.95, p.seed);
    });
  }

  // -------------------------------------------------------------- hangers

  /**
   * Stands a hanger on the tip of one of its shoulders. lean turns it from straight down, and sunk is how
   * much of it is under the ground, in halves of its size.
   */
  function plantHanger(x: number, y: number, z: number, side: number, lean: number, sunk: number, strength: number): void {
    const up = HANGER_SIZE * (TIP.away * Math.cos(lean) - sunk);
    const across = -HANGER_SIZE * TIP.away * Math.sin(lean) * side;
    danger.add(
      pose(x + across, y + up * Math.cos(TILT), z - up * Math.sin(TILT), HANGER_SIZE * side, 1, HANGER_SIZE, FACING),
      KING_LOOK.hanger, sunk > 0 ? (1 - up / HANGER_SIZE) / 2 : 0, WHITE, strength, TIP.turn - lean,
    );
  }

  /** Which of its two shoulders hits. It only has to be the same in the air and in the ground. */
  const sideOf = ({ x }: Vec) => (Math.round(x * 97) % 2 ? 1 : -1);

  function hangerFell({ pos, radius }: Extract<GameEvent, { type: 'hangerFell' }>): void {
    Object.assign(stuck.take(), { life: STUCK, x: pos.x, z: pos.z, side: sideOf(pos) });
    cloud(pos, 6, 0.4, 4.5, 0.42, 0.5);
    burst(pos, 0.3, 6, SPLINTERS, 6, 0.13);
    ring(pos, 0.5, radius, 0.25, DANGER);
    shake(0.2);
  }

  // -------------------------------------------------------------- where he is about to hit

  function drawDanger(w: World, alpha: number): void {
    dangers = 0;
    // The match is over: nothing is about to fall.
    if (w.status === 'won' || w.status === 'lost') return;
    const { fall } = KING;
    if (w.kingFall) {
      const left = until(w.kingFall.left, alpha);
      const t = 1 - left / FALL_MARK;
      const { x, z } = w.kingFall.pos;
      if (t >= 0) {
        danger.add(pose(x, 0.05, z, fall.radius * RIM), KING_LOOK.fall, clamp01(t), DANGER, Math.min(1, t * 12), fall.radius);
        dangers++;
      }
    }
    if (w.king) {
      const { move, from, dir, length } = w.king;
      if (move === 'mira' || move === 'investe') {
        const wide = (KING.charge.width / 2) * RIM;
        const half = length / 2 + wide;
        const t = progressOf(w.king, alpha);
        danger.add(
          pose(from.x + (dir.x * length) / 2, 0.055, from.z + (dir.z * length) / 2, wide, 1, half, 0, Math.atan2(dir.x, dir.z)),
          KING_LOOK.lane, move === 'mira' ? t : 1 + t, DANGER, move === 'mira' ? Math.min(1, t * 9) : 1, half,
        );
        dangers++;
      }
    }
    for (const { pos, radius, left, time } of w.hangers) {
      const t = clamp01(1 - until(left, alpha) / time);
      danger.add(pose(pos.x, 0.06, pos.z, radius * RIM), KING_LOOK.drop, t, DANGER, Math.min(1, t * 10), radius);
      dangers++;
    }
    for (const { pos, left } of w.hangers) {
      const falling = until(left, alpha);
      if (falling < HANGER_FALL) plantHanger(pos.x, falling * HANGER_SPEED, pos.z, sideOf(pos), 0.3, 0, 1);
    }
  }

  // -------------------------------------------------------------- events

  function beforeStep(w: World): void {
    lastId = w.nextId;
    const body = bodyOf(w);
    if (!body) return;
    before.x = body.pos.x;
    before.z = body.pos.z;
  }

  function moveStarted({ move, pos, dir }: Extract<GameEvent, { type: 'kingMove' }>, w: World): void {
    opened = false;
    dizzy = 0;
    track = undefined;
    if (move === 'investe') {
      track = Object.assign(tracks.take(), { life: Infinity, x: pos.x, z: pos.z, yaw: Math.atan2(dir.x, dir.z), length: w.king!.length, run: 0 });
      cloud(pos, 7, 1.4, 5, 0.75);
      dustDebt = clothDebt = 0;
      shake(0.35);
    }
    if (move === 'tonto') {
      cloud(pos, 9, 1.5, 6, 0.85);
      burst(pos, 0.6, 12, SPLINTERS, 7, 0.17);
      shake(0.5);
    }
  }

  function afterStep(w: World): void {
    for (const e of w.events) {
      switch (e.type) {
        case 'kingWarning':
          warned = 0;
          knocked = 0;
          break;
        case 'kingArrived':
          arrived(e.pos, w);
          break;
        case 'kingMove':
          if (track) track.life = track.age + TRACK;
          moveStarted(e, w);
          break;
        case 'hangerFell':
          hangerFell(e);
          break;
        case 'kingDefeated':
          if (track) track.life = track.age + TRACK;
          track = undefined;
          beaten = 0;
          opened = false;
          Object.assign(now, e.pos);
          break;
      }
    }
    if (w.kingFall) {
      // The knocks are times of the match: a pause holds them, like the sound of them.
      const passed = KING.arriveAt - KING.warnAt - w.kingFall.left;
      const due = knocks(KING.arriveAt - KING.warnAt).filter((at) => at <= passed + 1e-6).length;
      if (due > knocked) {
        // Something wants to come out, right where he is going to fall.
        shake(0.42);
        ring(w.kingFall.pos, 0.5, 2.6, 0.4, DUST);
        cloud(w.kingFall.pos, 5, 0.6, 2.4, 0.5, 0.5);
      }
      knocked = Math.max(knocked, due);
    }
    const body = bodyOf(w);
    if (body && body.hp < hp) flash = 1;
    hp = body?.hp ?? 0;
    for (const { id } of w.hangers) if (id >= lastId) throwHanger();
    if (w.king?.move === 'invoca') {
      for (const e of w.enemies) {
        if (e.id < lastId || e.kind !== KING.summon.kind || Math.hypot(e.pos.x - before.x, e.pos.z - before.z) > 4) continue;
        flying.set(e, -0.015 * flying.size); // one after the other
      }
    }
  }

  function arrived(at: Vec, w: World): void {
    landed = 0;
    walk = 0;
    Object.assign(landing, at);
    Object.assign(before, at);
    yaw = 0;
    hp = bodyOf(w)?.hp ?? 0;
    ring(at, 1.5, 8, 0.6, DUST);
    Object.assign(roars.take(), { life: 0.55, x: at.x, z: at.z, reach: 7, color: DUST });
    Object.assign(craters.take(), { life: CRATER.life, x: at.x, z: at.z, seed: Math.random() * 40 });
    cloud(at, 14, 1.7, 9, 1.15, 0.95);
    cloud(at, 8, 1, 4, 0.8, 1.1);
    burst(at, 0.5, 26, SPLINTERS, 10, 0.2);
    fling(at.x, 2.4, at.z, 7, 5, 8, 'sides');
    shake(1);
  }

  // -------------------------------------------------------------- the Rei

  /** The moment in which the doors open, seen once in each move. */
  function doorsOpen(move: KingMove | 'fim'): void {
    const { mouth } = king;
    const at = { x: mouth.x, z: mouth.z };
    if (move === 'invoca') {
      for (let i = 0; i < 6; i++) puff(at.x, mouth.y - 0.5, at.z + 0.2, (i % 2 ? 1 : -1) * randomBetween(3, 7), randomBetween(1, 4), 0.5, 0.45, CREAM, 0.3);
      fling(at.x, mouth.y, at.z, 4, 6, 5, 'sides');
      shake(0.3);
    } else if (move === 'furia') {
      for (let i = 0; i < 3; i++) Object.assign(roars.take(), { life: 0.75, age: -0.14 * i, x: now.x, z: now.z, reach: 9.5, color: RAGE });
      fling(at.x, mouth.y, at.z, 24, 8, 10, 'sides');
      cloud(now, 10, 2, 7, 0.9);
      burst(now, 2.4, 18, SPLINTERS, 9, 0.17);
      shake(0.9);
    } else if (move === 'fim') {
      fling(at.x, mouth.y + 0.4, at.z, 40, 9.5, 12);
      cloud(now, 14, 1.4, 8, 1.1, 0.9);
      burst(now, 2.2, 40, [...BUTTONS, ...SPLINTERS], 11, 0.2);
      ring(now, 1, 9, 0.7, GOLD);
      shake(1);
    }
  }

  function poseOf(w: World, alpha: number): KingPose | null {
    const still = { yaw, walk, rage: w.king?.rage ?? beaten < KING_END, flash };
    if (beaten < KING_END) return { ...still, ...now, high: 0, move: 'fim', progress: beaten / KING_END };
    const falling = COMING * KING_LANDS;
    if (w.kingFall) {
      const left = until(w.kingFall.left, alpha);
      if (left > falling) return null;
      const t = 1 - left / falling;
      return { ...still, ...w.kingFall.pos, yaw: 0, high: HIGH * (1 - t * t), move: 'cai', progress: t * KING_LANDS };
    }
    if (!w.king || !bodyOf(w)) return null;
    const settled = landed / SETTLING;
    if (settled < 1) {
      // He is still squashed where he fell, and catches up with the rules at the end.
      const { x, z } = landing;
      const late = smoothstep(settled, 0.5, 1);
      return {
        ...still, x: lerp(x, now.x, late), z: lerp(z, now.z, late), yaw: 0, high: 0, move: 'cai',
        progress: KING_LANDS + settled * (1 - KING_LANDS),
      };
    }
    return { ...still, ...now, high: 0, move: w.king.move, progress: progressOf(w.king, alpha) };
  }

  /** Feet, dust, smoke and what he leaves behind, as he moves. */
  function live(w: World, body: Enemy, alpha: number, dt: number): void {
    const { move, dir, rage } = w.king!;
    now.x = lerp(before.x, body.pos.x, alpha);
    now.z = lerp(before.z, body.pos.z, alpha);
    const speed = w.status === 'playing' ? Math.hypot(body.pos.x - before.x, body.pos.z - before.z) / STEP : 0;
    const turn = Math.atan2(dir.x, dir.z) - yaw;
    if (landed > SETTLING) yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * (move === 'anda' ? 7 : 16));

    const steps = Math.floor(walk / KING_STEP);
    walk += (dt * speed) / ENEMIES.rei.speed;
    if (move === 'anda' && Math.floor(walk / KING_STEP) > steps) {
      const side = steps % 2 ? 1 : -1;
      const foot = { x: now.x + Math.cos(yaw) * side * 0.95 + dir.x * 0.7, z: now.z - Math.sin(yaw) * side * 0.95 + dir.z * 0.7 };
      for (const way of [-1, 1]) puff(foot.x, 0.22, foot.z + 0.2, way * 1.7 + dir.x, 0.7, 0.46, 0.5);
      shake(0.2);
    }
    if (track) {
      const run = progressOf(w.king!, alpha) * track.length;
      dustDebt += run - track.run;
      clothDebt += run - track.run;
      track.run = run;
      for (; dustDebt > 0.9; dustDebt -= 0.9) {
        for (const side of [-1, 1]) {
          puff(now.x - dir.x * 1.2 + dir.z * side * 1.3, 0.35, now.z - dir.z * 1.2 - dir.x * side * 1.3, dir.z * side * 2.4, -dir.x * side * 2.4, 0.75, 0.75);
        }
        shake(0.13);
      }
      for (; clothDebt > 1.7; clothDebt -= 1.7) fling(now.x, 1.9, now.z, 1, 2.5, 5, yaw + Math.PI);
    }
    if (move === 'mira' && Math.random() < dt * 9) {
      puff(now.x - dir.x * 1.5, 0.25, now.z - dir.z * 1.5, -dir.x * 3 + randomBetween(-1, 1), -dir.z * 3 + randomBetween(-1, 1), 0.5, 0.45);
    }
    if (rage && move !== 'tonto') {
      smokeDebt += dt;
      for (; smokeDebt > 0.16; smokeDebt -= 0.16) {
        puff(king.crown.x + randomBetween(-0.8, 0.8), king.crown.y - 0.5, king.crown.z, randomBetween(-0.6, 0.6), 0, 0.4, 0.75, SOOT, 2.1);
      }
    }
  }

  /** Golden arrows around him: this is the time to hit him. */
  function drawChance(w: World, alpha: number, dt: number): void {
    dizzy += dt;
    const size = ENEMIES.rei.radius + 1.5;
    danger.add(pose(now.x, 0.065, now.z, size), KING_LOOK.dizzy, progressOf(w.king!, alpha), GOLD, 1, dizzy * 2.6);
    marks.add(pose(now.x, 0.05, now.z, size * 1.25), LOOK.glow, 0, GOLD, 0.45 * shine());
  }

  function drawDefeat(): void {
    const since = beaten - KING_BURST;
    if (since < 0) return;
    const { x, z } = now;
    const leaving = 1 - smoothstep(since, 1, KING_END - KING_BURST);
    if (leaving <= 0) return;
    danger.add(pose(x, 0, z - 2.4, 7, 1, 7, FACING), KING_LOOK.glory, clamp01(since / 0.25), GOLD, strong() * leaving, since * 0.35);
    // Over him and the crowd, but never over the hero. It fades before it hollows out: at this size the hole looks like a window.
    if (since < 0.3) behind.add(pose(x, 2.2, z, 5.8, 1, 5.8, FACING), LOOK.flash, Math.min(0.3, since / 0.4), GOLD, strong() * (1 - smoothstep(since, 0.12, 0.3)), 0.4);
  }

  function drawFlights(alpha: number, dt: number): void {
    const { mouth } = king;
    for (const [e, was] of flying) {
      const age = was + dt;
      if (age >= FLIGHT || e.hp <= 0) {
        flying.delete(e);
        if (e.hp > 0) puff(e.pos.x, 0.25, e.pos.z, 0, 0.4, 0.5, 0.4);
        continue;
      }
      flying.set(e, age);
      const t = clamp01(age / FLIGHT);
      if (age < 0) continue;
      const y = lerp(mouth.y, 0.45, t) + Math.sin(Math.PI * t) * 1.5;
      // Towards the camera at first, where it looks the same but his doors do not cut it.
      const nearer = 2.5 * (1 - t);
      danger.add(
        pose(lerp(mouth.x, e.pos.x, t), y + nearer * Math.sin(TILT), lerp(mouth.z, e.pos.z, t) + nearer * Math.cos(TILT), 0.62, 1, 0.62, FACING),
        KING_LOOK.yarn, 0, YARN, 1, e.id + age * 16 * alpha,
      );
    }
  }

  /** Draws him and everything around him. flashLimit is how white a hit may make him. */
  function draw(w: World, alpha: number, time: number, flashLimit = 1): void {
    const dt = w.status === 'choosing' ? 0 : time; // he waits for the choice of a level, like the creatures
    // Its first use, which prepares the shader, goes with those of the others and not into the fight.
    if (!warm) danger.add(pose(0, 0, 0, 0), KING_LOOK.puff, 0, DUST, 0);
    warm = true;
    if (w.kingStage === 'aviso' || (w.kingStage === 'esperando' && w.time > KING.warnAt - 20)) king.prepare();
    warned += dt;
    landed += dt;
    beaten += dt;
    flash = Math.max(0, flash - dt / 0.13);
    const wanted = w.kingStage === 'aviso' ? 1 : 0;
    dusk = lerp(dusk, wanted, 1 - Math.exp(-dt * (wanted ? 1.5 : 2.4)));

    const body = bodyOf(w);
    if (body) live(w, body, alpha, dt);
    const shown = poseOf(w, alpha);
    king.draw(shown && { ...shown, flash: flash * flashLimit }, dt);
    if (shown && shown.move !== 'cai' && !opened && shown.progress >= ((KING_BEAT as Partial<Record<string, number>>)[shown.move] ?? Infinity)) {
      opened = true;
      doorsOpen(shown.move as KingMove | 'fim');
    }
    drawTracks(dt);
    drawDanger(w, alpha);
    if (w.king?.move === 'tonto' && body) drawChance(w, alpha, dt);
    drawDefeat();
    drawFlights(alpha, dt);
    drawPools(dt);
  }

  /** One hanger goes up from his doors for each one that will come down. */
  function throwHanger(): void {
    const { mouth } = king;
    Object.assign(thrown.take(), {
      life: 0.45, x: mouth.x + randomBetween(-0.4, 0.4), y: mouth.y + 0.5, z: mouth.z, vx: randomBetween(-5, 5), vy: 26, vz: -2, size: 0.8,
      turn: Math.random() * TAU, spin: randomBetween(-14, 14),
    });
  }

  return {
    beforeStep,
    afterStep,
    draw,
    /** A Novelo that he spat and is still in the air: it is not on the ground yet. */
    isFlying: (e: Enemy) => flying.has(e),
    /** Seconds until what falls here is seen. */
    holds: ({ x, z }: Vec) => (Math.hypot(x - now.x, z - now.z) < REWARD.reach ? Math.max(0, KING_BURST + REWARD.after - beaten) : 0),
    /** How dark the field is, from 0 to 1. */
    dusk: () => dusk,
    /** How many places where he is about to hit are drawn. */
    dangers: () => dangers,
    signs(w: World, alpha: number): KingSigns {
      const said = (of: 'chegada' | 'derrota', age: number) => (age > 0 && age < NEWS[of] ? { of, age, left: NEWS[of] - age } : null);
      const signs: KingSigns = { place: w.kingFall?.pos ?? now, news: said('derrota', beaten - KING_BURST) ?? said('chegada', warned), chance: null, mood: null };
      if (w.status === 'won' || w.status === 'lost') return signs;
      if (w.king && bodyOf(w)) {
        const isDizzy = w.king.move === 'tonto';
        if (isDizzy) signs.chance = { age: dizzy, left: until(w.king.left, alpha) };
        signs.mood = isDizzy ? 'dizzy' : w.king.rage ? 'mad' : 'calm';
      } else if (w.kingFall && w.kingFall.left < FALL_MARK) {
        signs.mood = 'calm';
      }
      return signs;
    },
    clear(): void {
      for (const pool of [puffs, things, stuck, thrown, tracks, roars, craters]) pool.clear();
      flying.clear();
      warned = landed = beaten = Infinity;
      hp = flash = yaw = walk = dizzy = dusk = knocked = 0;
      opened = false;
      track = undefined;
      king.reset();
    },
  };
}
