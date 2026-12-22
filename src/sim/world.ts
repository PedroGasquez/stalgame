import { ARENA_RADIUS, HERO } from './data';
import { createRng } from './rng';
import type { Intent, Player, World } from './types';

function createPlayer(): Player {
  const s = HERO.startingStat;
  const maxHp = HERO.hp + HERO.hpPerVigor * s;
  return {
    pos: { x: 0, z: 0 },
    hp: maxHp,
    maxHp,
    classId: 'aprendiz',
    baseLevel: 1,
    baseXp: 0,
    classLevel: 1,
    classXp: 0,
    stats: { forca: s, agilidade: s, vigor: s, mente: s, sorte: s },
    skills: {},
    cooldowns: {},
    attackTimer: 0,
    sucata: 0,
  };
}

export function createWorld(seed: number): World {
  return {
    time: 0,
    status: 'playing',
    rng: createRng(seed),
    player: createPlayer(),
    enemies: [],
    drops: [],
    pending: [],
    events: [],
    nextId: 1,
  };
}

/** Intent longer than 1 is normalised; shorter vectors (analog stick) keep their magnitude. */
function movePlayer(player: Player, { move }: Intent, dt: number): void {
  const length = Math.max(1, Math.hypot(move.x, move.z));
  const distance = HERO.speed * (1 + HERO.speedPerAgilidade * player.stats.agilidade) * dt;
  const x = player.pos.x + (move.x / length) * distance;
  const z = player.pos.z + (move.z / length) * distance;
  const outside = Math.max(1, Math.hypot(x, z) / ARENA_RADIUS);
  player.pos.x = x / outside;
  player.pos.z = z / outside;
}

/** Advances the simulation by dt seconds. Events only describe the latest step. */
export function step(w: World, intent: Intent, dt: number): void {
  w.events.length = 0;
  if (w.status !== 'playing') return;
  w.time += dt;
  movePlayer(w.player, intent, dt);
}
