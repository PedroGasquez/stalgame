import * as THREE from 'three';
import { STEP } from '../clock';
import { ECHO, ENEMIES } from '../sim/data';
import type { EchoKind, Enemy, Vec, World } from '../sim/types';
import type { Look, Renderer } from './bosspicture';
import { createKing, KING_END, type KingPose } from './king';
import { createPuppet } from './puppet';
import { FOLDED, PUPPET_END, type PuppetAct, type PuppetPose } from './puppetacts';
import { CREAM, STEAM } from './shapes';
import type { Kit } from './skillfx';
import { KING_LOOK } from './kingmarks';
import type { Scatter } from './tornfx';
import { TORN_LOOK } from './tornmarks';

// The beaten bosses that come back: the pictures of each one, smaller and faded. The rules are in
// src/sim/enemies.ts, and tornfx.ts draws on the ground where they are about to hit, as for any creature.

const color = (hex: number) => new THREE.Color(hex);
const DUST = color(0xdfc596);
const KING_LOOK_OF: Look = { size: ECHO.size, tint: color(0xd8d4e6) };
const PUPPET_LOOK_OF: Look = { size: ECHO.size, tint: color(0xd2daee) };
/** Seconds before it comes back in which its pictures are brought. */
const EARLY = 8;
const PIECES: Record<EchoKind, Scatter[]> = {
  fiapoDesfiada: [
    { look: TORN_LOOK.shard, count: 9, colors: [CREAM, STEAM], speed: 6, up: 8, size: [0.22, 0.44], air: 0.3, high: 0.8 },
    { look: TORN_LOOK.scrap, count: 6, colors: [0x7a1b33, 0xcfc0a0].map(color), speed: 4.5, up: 7, size: [0.2, 0.36], air: 2.6, high: 0.9 },
  ],
  reiDesmontado: [
    { look: TORN_LOOK.scrap, count: 10, colors: [0x5a2a1a, 0xb5652f, 0x7a1b33].map(color), speed: 6, up: 8, size: [0.24, 0.46], air: 1.6, high: 1 },
    { look: KING_LOOK.button, count: 4, colors: [color(0xffc22e)], speed: 6, up: 10, size: [0.18, 0.26], air: 0.4, high: 1 },
  ],
};

/** What is known of one of them on the screen. */
const newPart = () => ({
  /** Its creature, while it lives. */
  id: 0,
  before: { x: 0, z: 0 } as Vec,
  after: { x: 0, z: 0 } as Vec,
  now: { x: 0, z: 0 } as Vec,
  yaw: 0, hp: 0, flash: 0,
  /** Units it covered on its feet, and in the latest step. */
  walked: 0, stepped: 0,
  /** Seconds since it fell apart, and since it last landed. */
  beaten: Infinity, landed: Infinity,
});
type Part = ReturnType<typeof newPart>;

const lerp = THREE.MathUtils.lerp;

export function createEchoes(
  scene: THREE.Scene,
  renderer: Renderer,
  { burst, ring, shake }: Pick<Kit, 'burst' | 'ring' | 'shake'>,
  scatter: (at: Vec, what: Scatter, big?: number) => void,
  threads: (at: PuppetPose, act: PuppetAct, doll: ReturnType<typeof createPuppet>) => void,
) {
  const king = createKing(scene, renderer, undefined, KING_LOOK_OF);
  const puppet = createPuppet(scene, renderer, undefined, PUPPET_LOOK_OF);
  const parts: Record<EchoKind, Part> = { fiapoDesfiada: newPart(), reiDesmontado: newPart() };
  const kinds = Object.keys(parts) as EchoKind[];

  const bodyOf = (w: World, kind: EchoKind) => w.enemies.find((e) => e.kind === kind);

  function afterStep(w: World): void {
    for (const e of w.events) {
      if (e.type === 'echoSpawn') {
        Object.assign(parts[e.kind], newPart(), { id: e.enemyId, before: { ...e.pos }, after: { ...e.pos }, now: { ...e.pos } });
        ring(e.pos, 0.6, 4, 0.5, DUST);
      } else if (e.type === 'leapLand' && e.echo) {
        const part = parts[e.echo];
        part.landed = 0;
        part.before = { ...e.pos };
        part.after = { ...e.pos };
        shake(0.2);
      } else if (e.type === 'kill' && (e.kind === 'fiapoDesfiada' || e.kind === 'reiDesmontado')) {
        const part = parts[e.kind];
        part.beaten = 0;
        part.now = { ...e.pos };
        for (const piece of PIECES[e.kind]) scatter(e.pos, piece);
        burst(e.pos, 1, 14, [CREAM, DUST], 7, 0.18);
        ring(e.pos, 0.6, 4.5, 0.5, DUST);
        shake(0.35);
      }
    }
    for (const kind of kinds) {
      const part = parts[kind];
      const body = bodyOf(w, kind);
      if (!body) continue;
      if (part.id !== body.id) Object.assign(part, newPart(), { id: body.id, after: { ...body.pos }, hp: body.hp });
      part.before = part.after;
      part.after = { ...body.pos };
      part.stepped = body.phase === 'anda' ? Math.hypot(part.after.x - part.before.x, part.after.z - part.before.z) : 0;
      part.walked += part.stepped;
      if (body.hp < part.hp) part.flash = 1;
      part.hp = body.hp;
    }
  }

  /** Seconds into its phase in this frame. */
  const ageOf = ({ left, time }: Enemy, alpha: number) => Math.max(0, time - Math.max(0, left + (1 - alpha) * STEP));

  /** Where it is in this frame, and where it turns to. */
  function live(w: World, body: Enemy, part: Part, alpha: number, dt: number): void {
    part.now = { x: lerp(part.before.x, part.after.x, alpha), z: lerp(part.before.z, part.after.z, alpha) };
    const { phase, aim, from } = body;
    if (phase === 'para' || phase === 'descansa') return;
    const to = phase === 'anda' ? { x: w.player.pos.x - part.now.x, z: w.player.pos.z - part.now.z }
      : phase === 'salta' ? { x: aim.x - from.x, z: aim.z - from.z } : aim;
    const turn = Math.atan2(to.x, to.z) - part.yaw;
    part.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * (phase === 'anda' ? 7 : 16));
  }

  function kingPose(body: Enemy | undefined, part: Part, alpha: number, flash: number): KingPose | null {
    // His steps are as short as he is.
    const walk = (part.walked - (1 - alpha) * part.stepped) / (ENEMIES.rei.speed * ECHO.size);
    const still = { ...part.now, high: 0, yaw: part.yaw, walk, rage: false, flash };
    if (!body) return part.beaten < KING_END ? { ...still, move: 'fim', progress: part.beaten / KING_END } : null;
    const move = ({ mira: 'mira', avanca: 'investe', para: 'tonto' } as const)[body.phase as string] ?? 'anda';
    return { ...still, move, progress: body.time ? Math.min(1, ageOf(body, alpha) / body.time) : 0 };
  }

  function puppetPose(body: Enemy | undefined, part: Part, alpha: number, flash: number, steady: boolean): PuppetPose | null {
    // One of her threads never came back.
    const still = {
      ...part.now, yaw: part.yaw, walked: (part.walked - (1 - alpha) * part.stepped) / ECHO.size, rage: true, fallen: part.landed, flash, steady,
    };
    if (!body) return part.beaten < PUPPET_END ? { ...still, move: 'fim', age: part.beaten, time: PUPPET_END } : null;
    const { phase, time, from, aim } = body;
    const age = ageOf(body, alpha);
    if (phase === 'salta') return { ...still, ...(age < time / 2 ? from : aim), fallen: Infinity, move: 'sobe', age, time };
    if (phase === 'descansa') return { ...still, move: 'tonta', age, time };
    return { ...still, fallen: Math.max(FOLDED, part.landed), move: 'anda', age: 0, time: 0 };
  }

  return {
    afterStep,
    /** steady: she does not tremble. flashLimit: how white a hit may make them. */
    draw(w: World, alpha: number, time: number, flashLimit = 1, steady = false): void {
      const dt = w.status === 'choosing' ? 0 : time; // they wait for the choice of a level, like the creatures
      const early = (kind: EchoKind) => w.returns[kind] !== null && w.time > w.returns[kind] - EARLY;
      if (early('reiDesmontado')) king.prepare();
      if (early('fiapoDesfiada')) puppet.prepare();
      for (const kind of kinds) {
        const part = parts[kind];
        part.beaten += dt;
        part.landed += dt;
        part.flash = Math.max(0, part.flash - dt / 0.13);
        const body = bodyOf(w, kind);
        if (body) live(w, body, part, alpha, dt);
      }
      const { fiapoDesfiada: her, reiDesmontado: him } = parts;
      king.draw(kingPose(bodyOf(w, 'reiDesmontado'), him, alpha, him.flash * flashLimit), dt);
      const at = puppetPose(bodyOf(w, 'fiapoDesfiada'), her, alpha, her.flash * flashLimit, steady);
      const act = puppet.draw(at, dt);
      if (at && act) threads(at, act, puppet);
    },
    clear(): void {
      for (const kind of kinds) Object.assign(parts[kind], newPart());
      king.reset();
      puppet.reset();
    },
  };
}
