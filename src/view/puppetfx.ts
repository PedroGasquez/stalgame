import * as THREE from 'three';
import { STEP } from '../clock';
import { ENEMIES, PUPPET } from '../sim/data';
import type { Enemy, GameEvent, Puppet, Vec, World } from '../sim/types';
import { Pool } from './batches';
import { createDust, DUST } from './dust';
import { DANGER, FALL_MARK, type KingSigns } from './kingfx';
import { KING_LOOK } from './kingmarks';
import { LOOK, type MarkBatch } from './marks';
import type { createPuppet } from './puppet';
import { DESCENT, FOLDED, PUPPET_END, PUPPET_HEAP, PUPPET_STRIDE, type PuppetAct, type PuppetPose, SNAPS, TAKEN, THREADS, UNSEEN } from './puppetacts';
import { DOLL_RIM, PUPPET_LOOK, SNARE_RIM, THREAD_ROOM } from './puppetmarks';
import { CREAM, TAU } from './shapes';
import { FACING, type Kit } from './skillfx';
import { TILT } from './sprites';
import type { Scatter } from './tornfx';
import { TORN_LOOK } from './tornmarks';

// Everything around Dona Fiapo that is not her body: the threads that hold her, those on the ground
// and those of who she plays with, her shadow before she falls, the ember in her face, how she comes and
// how she ends. The rules of the fight are in src/sim/puppet.ts, and nothing here has a size or a time of
// its own for what hurts.

const color = (hex: number) => new THREE.Color(hex);
const THREAD = color(0xf1e6cd);
/** The threads of who she plays with have the colour of their edge. */
const TIED = color(0xe6c8ff);
const AMBER = color(0xff8a1e);
const RAGE = color(0xffa03a);
const GOLD = color(0xffc22e);
const SOOT = color(0x4a3a52);
const SPARKS = [color(0xffb040), color(0xff7a1e), CREAM];
/** What she is made of. */
const PIECES: Scatter[] = [
  { look: TORN_LOOK.shard, count: 18, colors: [0xe6edf4, 0xcfd9e4, 0xffffff].map(color), speed: 7.5, up: 10, size: [0.3, 0.66], air: 0.3, high: 1.1 },
  { look: TORN_LOOK.scrap, count: 14, colors: [0x7a1b33, 0x5a1226, 0xcfc0a0].map(color), speed: 5, up: 9, size: [0.3, 0.55], air: 2.6, high: 1.3 },
  { look: TORN_LOOK.tuft, count: 5, colors: [0x40344f, 0x2c2436].map(color), speed: 4, up: 7, size: [0.25, 0.4], air: 3, high: 1.4 },
  { look: KING_LOOK.button, count: 3, colors: [0xffa030, 0xb98a3a].map(color), speed: 6, up: 11, size: [0.2, 0.28], air: 0.4, high: 1.3 },
];
const CHIPS: Scatter[] = [{ ...PIECES[0], count: 5, speed: 5, up: 5, size: [0.14, 0.26], high: 0.4 }];

/** Units over where it is tied that a thread is seen, and how much it goes to the middle on its way. */
const REACH = 6.6;
const GATHER = 0.3;
/** Seconds that a snapped thread flies, that the thread of a creature takes to reach it, and to fall when it is let go. */
const WHIP = 0.5;
const TIE = 0.22;
const LOOSE = 0.35;
/** Units nearer than her that her threads are: they are in front of her cloth. */
const FRONT = 1.7;
/** Before she comes, loose threads look for the ground: how long they take to come down and to leave. */
const FEELERS = { count: 7, down: 2.4, up: 0.45 };
/** Seconds that the ribbons of what happens to her stay. */
const NEWS = { chegada: 3.6, derrota: 3, partida: 3 };
/** How dark the field is while she is there, and before that. */
const GLOOM = { warned: 1, here: 0.42 };
/** Units between two steps of hers. */
const STEP_LONG = PUPPET_STRIDE / 2;

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const clamp01 = (t: number) => clamp(t, 0, 1);
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];

/** Whether a thread of hers has already reached a creature. */
export const isTied = ({ bound }: Enemy) => bound > 0 && bound < PUPPET.bind.time - TIE;

const newWhip = () => ({ age: 0, life: 0, x: 0, z: 0, high: 0, from: [0, 0] as [number, number], seed: 0 });
const newLoose = () => ({ age: 0, life: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), side: 1 });

export function createPuppetFx(kit: Kit, danger: MarkBatch, puppet: ReturnType<typeof createPuppet>, scatter: (at: Vec, what: Scatter, big?: number) => void) {
  const { pose, marks, behind, burst, ring, shake, shine } = kit;
  const dust = createDust(kit, danger);
  const whips = new Pool(10, newWhip);
  const loosened = new Pool(12, newLoose);

  /** Where she was before the latest step, where she is in this frame, and where she last fell. */
  const before: Vec = { x: 0, z: 0 };
  const now: Vec = { x: 0, z: 0 };
  const landing: Vec = { x: 0, z: 0 };
  let hp = 0;
  let flash = 0;
  /** How white a hit may make her, and whether she may not tremble. */
  let whitest = 1;
  let steady = false;
  let yaw = 0;
  /** Units she covered on her feet, and in the latest step. */
  let walked = 0;
  let stepped = 0;
  /** Seconds since the warning, since she last fell, since she was beaten, since she was taken back and since she is dizzy. */
  let warned = Infinity;
  let fallen = Infinity;
  let beaten = Infinity;
  let taken = Infinity;
  let dizzy = 0;
  let mad = false;
  let screamed = false;
  let burstOpen = false;
  let snapped = 0;
  let dusk = 0;
  let clock = 0;
  let debris = 0;
  /** Places where she is about to hit, drawn in this frame. */
  let dangers = 0;
  /** The creatures that have a thread of hers, and for how long. */
  const tied = new Map<number, { e: Enemy; age: number }>();

  const matrix = new THREE.Matrix4();
  const [along, across, normal] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [hand, end, spot] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  /** For pictures that hide what is behind: they can lose less than light. */
  const strong = () => 0.7 + 0.3 * shine();
  const bodyOf = (w: World) => (w.puppet ? w.enemies.find((e) => e.id === w.puppet!.enemyId) : undefined);
  /** Seconds until something, in this frame. */
  const until = (left: number, alpha: number) => Math.max(0, left + (1 - alpha) * STEP);
  const progressOf = ({ left, time }: Pick<Puppet, 'left' | 'time'>, alpha: number) => (time > 0 ? clamp01(1 - until(left, alpha) / time) : 1);
  /** Units nearer that a thing has to be drawn, right in front of her. */
  const clearOf = (x: number, z: number) => (z - now.z > 0.4 && Math.hypot(x - now.x, z - now.z) < 2 ? 1 : 0);

  // -------------------------------------------------------------- threads

  /** A strip for a thread between two points of the plane of her picture, which stands where she does. */
  function strip({ x, z }: Vec, high: number, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): THREE.Matrix4 {
    const [right, up] = [(ax + bx) / 2, (ay + by) / 2];
    along.set((bx - ax) / 2, ((by - ay) / 2) * COS, (-(by - ay) / 2) * SIN);
    normal.set(0, SIN, COS);
    across.crossVectors(normal, along).normalize().multiplyScalar(THREAD_ROOM);
    normal.multiplyScalar(1 + up * SIN + FRONT);
    return matrix.makeBasis(across, normal, along).setPosition(x + right, high + up * COS, z - up * SIN);
  }

  /** The same between two points of the world. */
  function line(from: THREE.Vector3, to: THREE.Vector3): THREE.Matrix4 {
    along.subVectors(to, from).multiplyScalar(0.5);
    normal.set(0, SIN, COS);
    across.crossVectors(normal, along).normalize().multiplyScalar(THREAD_ROOM);
    return matrix.makeBasis(across, normal, along).setPosition(spot.addVectors(from, to).multiplyScalar(0.5));
  }

  const topOf = ([right, up]: readonly [number, number]): [number, number] => [right * (1 - GATHER), up + REACH * COS];

  /** What holds her: from her hands, knees, shoulders and head up into the dark. */
  function drawThreads(at: PuppetPose, act: PuppetAct, doll = puppet): void {
    if (act.high >= UNSEEN) return;
    act.threads.forEach((tight, i) => {
      if (tight === null) return;
      const tie = doll.tie(i);
      // Those of her knees cross her cloth, so they are fainter.
      const strength = (i === THREADS.leftKnee || i === THREADS.rightKnee ? 0.6 : 0.95) * act.shown;
      danger.add(strip(at, act.high, tie, topOf(tie)), PUPPET_LOOK.string, 1 - tight, THREAD, strength, clock * 2.2 + i * 1.7);
    });
  }

  /** Loose threads that come down before her and look for a place. */
  function drawFeelers(w: World, alpha: number): void {
    if (!w.puppetFall) return;
    const left = until(w.puppetFall.left, alpha) - DESCENT;
    const age = PUPPET.arriveAt - PUPPET.warnAt - DESCENT - left;
    if (left <= 0 || age < 0) return;
    const down = smoothstep(age, 0, FEELERS.down) * smoothstep(left, 0, FEELERS.up);
    for (let i = 0; i < FEELERS.count; i++) {
      const angle = (i / FEELERS.count) * TAU + 0.4;
      const away = 0.6 + 0.9 * ((i * 0.618) % 1);
      // Each one feels the ground at its own time.
      const low = 0.25 + 0.7 * Math.max(0, Math.sin(clock * 1.7 + i * 2.1)) + (1 - down) * 9;
      const x = Math.sin(angle) * away + 0.22 * Math.sin(clock * 1.3 + i * 1.9);
      const up = low * COS - Math.cos(angle) * away * SIN;
      danger.add(strip(w.puppetFall.pos, 0, [x, up], [x * 0.8, up + REACH * COS]), PUPPET_LOOK.string, 0.35, THREAD, 0.95 * down, clock * 1.6 + i * 2.3);
    }
  }

  function snap(at: Vec, high: number, thread: number): void {
    const [right, up] = puppet.tie(thread);
    Object.assign(whips.take(), { life: WHIP, x: at.x, z: at.z, high, from: [right, up], seed: Math.random() * 6 });
    puppet.place(at, [right, up], spot);
    burst({ x: spot.x, z: spot.z }, spot.y, 4, [CREAM, THREAD], 4, 0.09);
  }

  /** The place of a creature that a thread is tied to: over its head. */
  const holdOf = (e: Enemy, out: THREE.Vector3) => out.set(e.pos.x, 1.35, e.pos.z + 0.5);
  /** Which of her hands plays with it. With one thread less there is only one hand left. */
  const handFor = (e: Enemy, i: number) => (mad ? THREADS.leftWrist : e.pos.x < now.x || (e.pos.x === now.x && i % 2) ? THREADS.leftWrist : THREADS.rightWrist);

  function drawTies(w: World, at: PuppetPose | null, dt: number): void {
    const held = new Set<number>();
    if (w.puppet?.bound.length) {
      for (const e of w.enemies) {
        if (e.bound <= 0) continue;
        held.add(e.id);
        if (!tied.has(e.id)) tied.set(e.id, { e, age: 0 });
      }
    }
    let i = 0;
    for (const [id, tie] of tied) {
      const { e } = tie;
      if (at) puppet.place(at, puppet.tie(handFor(e, i)), hand);
      hand.y += FRONT * SIN * 0.6;
      hand.z += FRONT * COS * 0.6;
      holdOf(e, end);
      if (!at || !held.has(id)) {
        const last = Object.assign(loosened.take(), { life: LOOSE, side: i % 2 ? 1 : -1 });
        last.from.copy(hand);
        last.to.copy(end);
        tied.delete(id);
        continue;
      }
      tie.age += dt;
      const thrown = clamp01(tie.age / TIE);
      if (thrown < 1) end.lerpVectors(hand, end, thrown);
      danger.add(line(hand, end), PUPPET_LOOK.tie, (i % 2 ? 0.3 : -0.3) * (0.6 + 0.4 * Math.sin(clock * 6 + i)), TIED, 0.95, clock + i * 0.37);
      i++;
    }
    loosened.each(dt, (t) => {
      const gone = t.age / t.life;
      t.from.y -= dt * 6 * gone;
      danger.add(line(t.from, t.to), PUPPET_LOOK.tie, t.side * (0.3 + 0.6 * gone), TIED, 0.95 * (1 - gone), clock);
    });
  }

  // -------------------------------------------------------------- where she is about to hit

  /** Her shadow. going: the wait that is over, or null while it still goes after somebody. */
  function drawDoll({ x, z }: Vec, radius: number, going: number | null): void {
    const at = going === null ? -0.001 - ((clock * 0.55) % 1) * 0.998 : clamp01(going);
    danger.add(pose(x, 0.05, z, radius * DOLL_RIM), PUPPET_LOOK.doll, at, DANGER, going === null ? 1 : Math.min(1, 0.35 + going * 9), radius);
    dangers++;
  }

  function drawDanger(w: World, alpha: number): void {
    dangers = 0;
    // The match is over: nothing is about to fall.
    if (w.status === 'won' || w.status === 'lost') return;
    if (w.puppetFall) {
      const going = 1 - until(w.puppetFall.left, alpha) / FALL_MARK;
      if (going >= 0) drawDoll(w.puppetFall.pos, PUPPET.fall.radius, going);
    }
    if (!w.puppet) return;
    const { move, threads, target, left, time, lock } = w.puppet;
    if (move === 'fios' || move === 'corta') {
      const t = progressOf(w.puppet, alpha);
      // The hems of all of them go under the cloth of all of them.
      for (const look of [PUPPET_LOOK.hem, PUPPET_LOOK.snare]) {
        for (const { from, to, width } of threads) {
          const half = Math.hypot(to.x - from.x, to.z - from.z) / 2;
          const wide = (width / 2) * SNARE_RIM;
          const long = half + wide - width / 2;
          danger.add(
            pose((from.x + to.x) / 2, 0.055, (from.z + to.z) / 2, wide, 1, long, 0, Math.atan2(to.x - from.x, to.z - from.z)),
            look, move === 'fios' ? t : 1 + t, DANGER, move === 'fios' ? Math.min(1, t * 8) : 1, long / wide,
          );
        }
      }
      dangers += threads.length;
    }
    if (move !== 'sobe') return;
    const { yank } = PUPPET;
    if (!lock) drawDoll(target, yank.radius, progressOf({ left, time }, alpha));
    else drawDoll(target, yank.chase.radius, left > lock ? null : 1 - until(left, alpha) / lock);
  }

  // -------------------------------------------------------------- events

  function beforeStep(w: World): void {
    const body = bodyOf(w);
    if (!body) return;
    before.x = body.pos.x;
    before.z = body.pos.z;
  }

  /** She hits the ground, with that much force. */
  function crash(at: Vec, force: number): void {
    fallen = 0;
    Object.assign(landing, at);
    dust.cloud(at, Math.round(12 * force), 1.2, 8 * force, 0.95, 0.8);
    dust.roar(at, 5.5 * force, 0.45, DUST);
    dust.crater(at, 0.72);
    ring(at, 1, 6.5 * force, 0.5, DUST);
    for (const chips of CHIPS) scatter(at, chips);
    shake(0.75 * force);
  }

  function cut(lines: Extract<GameEvent, { type: 'puppetThreads' }>['lines']): void {
    for (const { from, to } of lines) {
      for (let i = 0; i < 6; i++) {
        const t = (i + Math.random()) / 6;
        burst({ x: lerp(from.x, to.x, t), z: lerp(from.z, to.z, t) }, 0.15, 2, [CREAM, DANGER], 5.5, 0.11);
      }
    }
    shake(0.4);
  }

  function afterStep(w: World): void {
    const body = bodyOf(w);
    stepped = body && w.puppet!.move === 'anda' ? Math.hypot(body.pos.x - before.x, body.pos.z - before.z) : 0;
    walked += stepped;
    for (const e of w.events) {
      switch (e.type) {
        case 'puppetWarn':
          warned = 0;
          break;
        case 'puppetArrive':
          Object.assign(before, e.pos);
          yaw = 0;
          walked = stepped = 0;
          mad = screamed = burstOpen = false;
          crash(e.pos, 1.15);
          break;
        case 'puppetThreads':
          if (e.phase === 'cut') cut(e.lines);
          break;
        case 'puppetLift':
          dust.cloud(e.pos, 7, 0.8, 4, 0.6);
          break;
        case 'puppetFall':
          Object.assign(before, e.pos);
          crash(e.pos, 1);
          break;
        case 'puppetDizzy':
          dizzy = 0;
          break;
        case 'puppetBind':
          for (const at of e.targets) burst(at, 0.9, 3, [TIED, CREAM], 3.5, 0.1);
          break;
        case 'puppetRage':
          mad = true;
          screamed = false;
          Object.assign(now, e.pos);
          snap(now, 0, THREADS.rightWrist);
          shake(0.5);
          break;
        case 'puppetDefeated':
          beaten = 0;
          snapped = 0;
          burstOpen = false;
          Object.assign(now, e.pos);
          break;
        case 'puppetLeaves':
          taken = 0;
          Object.assign(now, e.pos);
          dust.cloud(e.pos, 8, 0.8, 4, 0.7);
          break;
      }
    }
    if (body && body.hp < hp) flash = 1;
    hp = body?.hp ?? 0;
  }

  // -------------------------------------------------------------- Dona Fiapo

  function poseOf(w: World, alpha: number): PuppetPose | null {
    const still = { yaw, walked: walked - (1 - alpha) * stepped, rage: mad, fallen, flash: flash * whitest, steady };
    if (beaten < PUPPET_END) return { ...still, ...now, move: 'fim', age: beaten, time: PUPPET_END };
    if (taken < TAKEN) return { ...still, ...now, move: 'leva', age: taken, time: TAKEN };
    if (w.puppetFall) {
      const left = until(w.puppetFall.left, alpha);
      return left > DESCENT ? null : { ...still, ...w.puppetFall.pos, yaw: 0, rage: false, move: 'desce', age: DESCENT - left, time: DESCENT };
    }
    if (!w.puppet || !bodyOf(w)) return null;
    const { move, left, time, from, target } = w.puppet;
    const age = Math.max(0, time - until(left, alpha));
    if (move === 'sobe') return { ...still, ...(age < time / 2 ? from : target), move, age, time };
    // She is still folded where she fell, and catches up with the rules as she is pulled up.
    const late = smoothstep(fallen, FOLDED * 0.8, FOLDED + 0.3);
    return { ...still, x: lerp(landing.x, now.x, late), z: lerp(landing.z, now.z, late), move, age, time };
  }

  /** Dust, crumbs and sparks, as she moves. */
  function live(w: World, body: Enemy, alpha: number, dt: number): void {
    const { move, dir } = w.puppet!;
    now.x = lerp(before.x, body.pos.x, alpha);
    now.z = lerp(before.z, body.pos.z, alpha);
    const turn = Math.atan2(dir.x, dir.z) - yaw;
    yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 8);
    if (move !== 'anda') return;
    if (Math.floor(walked / STEP_LONG) > Math.floor((walked - stepped) / STEP_LONG) && dt > 0) dust.puff(now.x + dir.x * 0.5, 0.16, now.z + dir.z * 0.5, dir.x, 0.5, 0.32, 0.4);
    if (!mad) return;
    // The arm without a thread scratches the ground.
    debris -= dt;
    if (debris > 0) return;
    debris = 0.13;
    dust.puff(now.x - dir.x * 0.7 + dir.z * 0.9, 0.12, now.z - dir.z * 0.7 - dir.x * 0.9, -dir.x, -dir.z, 0.24, 0.45);
  }

  /** The ember in the broken half of her face. */
  function drawEmber(at: PuppetPose, act: PuppetAct): void {
    if (act.high >= UNSEEN || act.picture === 'monte2') return;
    const [right, up] = puppet.ember;
    const loud = act.picture === 'grita' || act.picture === 'grita2';
    const size = (loud ? 2.1 : mad ? 1.6 : 1.2) * (act.picture === 'monte' ? 0.7 : 1);
    puppet.place(at, puppet.ember, spot);
    danger.add(pose(spot.x, spot.y, spot.z, size, 1 + up * SIN + FRONT, size, FACING), PUPPET_LOOK.ember, 0, AMBER, shine() * act.shown, clock + right);
  }

  /** What happens once in the middle of a move: the scream, the threads that snap, and the end. */
  function beats(at: PuppetPose, act: PuppetAct): void {
    if (at.move === 'furia' && !screamed && at.age > 0.3) {
      screamed = true;
      for (let i = 0; i < 4; i++) dust.roar(at, 8.5, 0.7, RAGE, 0.17 * i);
      puppet.place(at, puppet.ember, spot);
      burst({ x: spot.x, z: spot.z }, spot.y, 16, SPARKS, 8, 0.15);
      shake(0.85);
    }
    if (at.move !== 'fim') return;
    for (; snapped < SNAPS.length; snapped++) {
      const [thread, when] = ORDER[snapped];
      if (when > at.age) break;
      if (thread === THREADS.rightWrist && mad) continue; // that one went before
      snap(at, act.high, thread);
      shake(0.22);
    }
    if (burstOpen || at.age < PUPPET_HEAP) return;
    burstOpen = true;
    for (const piece of PIECES) scatter(at, piece);
    dust.cloud(at, 13, 1, 7, 1, 0.9);
    dust.cloud(at, 6, 0.4, 2.5, 0.7, 1.2, SOOT);
    burst(at, 0.9, 26, [...SPARKS, GOLD], 10, 0.18);
    ring(at, 1, 8.5, 0.7, GOLD);
    shake(1);
  }

  function drawHer(w: World, alpha: number, dt: number): void {
    const at = poseOf(w, alpha);
    const act = puppet.draw(at, dt);
    if (at && act) {
      drawThreads(at, act);
      drawEmber(at, act);
      beats(at, act);
    }
    drawTies(w, at, dt);
  }

  /** Golden arrows around her: this is the time to hit her. */
  function drawChance(w: World, alpha: number, dt: number): void {
    dizzy += dt;
    const size = ENEMIES.marionete.radius + 2;
    danger.add(pose(now.x, 0.065, now.z, size), KING_LOOK.dizzy, progressOf(w.puppet!, alpha), GOLD, 1, dizzy * 2.6);
    marks.add(pose(now.x, 0.05, now.z, size * 1.25), LOOK.glow, 0, GOLD, 0.45 * shine());
  }

  function drawDefeat(): void {
    const since = beaten - PUPPET_HEAP;
    if (since < 0) return;
    const { x, z } = now;
    const leaving = 1 - smoothstep(since, 1.1, PUPPET_END - PUPPET_HEAP);
    if (leaving <= 0) return;
    danger.add(pose(x, 0, z - 2, 6.2, 1, 6.2, FACING), KING_LOOK.glory, clamp01(since / 0.25), GOLD, strong() * leaving, since * 0.35);
    if (since < 0.3) {
      const size = lerp(2.4, 5, shine());
      behind.add(pose(x, 1.8, z, size, 1, size, FACING), LOOK.flash, Math.min(0.3, since / 0.4), GOLD, lerp(0.45, 1, shine()) * (1 - smoothstep(since, 0.12, 0.3)), 0.4);
    }
  }

  /** Draws her and everything around her. calm: she does not tremble. */
  function draw(w: World, alpha: number, time: number, flashLimit = 1, calm = false): void {
    const dt = w.status === 'choosing' ? 0 : time; // she waits for the choice of a level, like the creatures
    if (w.puppetStage === 'aviso' || (w.puppetStage === 'esperando' && w.time > PUPPET.warnAt - 20 && w.time < PUPPET.leaveAt)) puppet.prepare();
    clock += dt;
    warned += dt;
    fallen += dt;
    beaten += dt;
    taken += dt;
    flash = Math.max(0, flash - dt / 0.13);
    const wanted = w.puppetStage === 'aviso' ? GLOOM.warned : w.puppetStage === 'luta' ? GLOOM.here : 0;
    dusk = lerp(dusk, wanted, 1 - Math.exp(-dt * 1.6));

    const body = bodyOf(w);
    if (body) live(w, body, alpha, dt);
    dust.drawGround(dt);
    drawDanger(w, alpha);
    if (w.puppet?.move === 'tonta' && body) drawChance(w, alpha, dt);
    drawDefeat();
    whitest = flashLimit;
    steady = calm;
    drawHer(w, alpha, dt);
    drawFeelers(w, alpha);
    whips.each(dt, (t) => danger.add(strip(t, t.high, t.from, topOf(t.from)), PUPPET_LOOK.whip, t.age / t.life, THREAD, 1, t.seed));
    dust.drawRoars(dt);
    dust.drawPuffs(dt, clearOf);
  }

  return {
    beforeStep,
    afterStep,
    draw,
    /** The threads of her, or of the small one that she comes back as. */
    drawThreads,
    /** How dark the field is, from 0 to 1. */
    dusk: () => dusk,
    /** How many places where she is about to hit are drawn. */
    dangers: () => dangers,
    /** What is said about her over the world. Null while she has no part in the match. */
    signs(w: World, alpha: number): KingSigns | null {
      const said = (of: keyof typeof NEWS, age: number) => (age > 0 && age < NEWS[of] ? { of, age, left: NEWS[of] - age } : null);
      const news = said('derrota', beaten - PUPPET_HEAP) ?? said('partida', taken - TAKEN) ?? said('chegada', warned);
      const here = !!w.puppet && !!bodyOf(w);
      if (!news && !here && !w.puppetFall) return null;
      const signs: KingSigns = { boss: 'marionete', place: w.puppetFall?.pos ?? now, news, chance: null, mood: null };
      if (w.status === 'won' || w.status === 'lost') return signs;
      if (here) {
        const isDizzy = w.puppet!.move === 'tonta';
        if (isDizzy) signs.chance = { age: dizzy, left: until(w.puppet!.left, alpha) };
        signs.mood = isDizzy ? 'dizzy' : mad ? 'mad' : 'calm';
      } else if (w.puppetFall && w.puppetFall.left < FALL_MARK) signs.mood = 'calm';
      return signs;
    },
    clear(): void {
      for (const pool of [whips, loosened, dust]) pool.clear();
      tied.clear();
      warned = fallen = beaten = taken = Infinity;
      hp = flash = yaw = walked = stepped = dizzy = dusk = 0;
      mad = screamed = burstOpen = false;
      puppet.reset();
    },
  };
}

/** The threads that snap at her defeat, one after the other. */
const ORDER = [...SNAPS].sort(([, a], [, b]) => a - b);
