import { cardBonus } from './cards';
import { updateBasicAttack } from './combat';
import { ARENA_RADIUS, CARD_SLOTS, CASTING, CHAMPION, ENEMIES, FORGE, HERO, MAGNET, MAX_CARD_SLOTS, MATCH_DURATION, SKILLS } from './data';
import { updateDrops, updateMagnet } from './drops';
import { spawnCalm, updateEnemies } from './enemies';
import { bonus, updateItems } from './items';
import { claimReward, updateKing } from './king';
import { updatePuppet } from './puppet';
import { updateStreak } from './progression';
import { createRng } from './rng';
import { updateSkills } from './skills';
import { buffActive } from './skills/shared';
import type { CardId, Gear, Intent, Player, World } from './types';

/** A whole number from min to max; anything else is min. */
const level = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && value > min ? Math.min(max, Math.floor(value)) : min;

function createPlayer(gear?: Gear): Player {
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
    cards: [],
    slots: level(gear?.slots, CARD_SLOTS, MAX_CARD_SLOTS),
    weapons: {
      espadachim: level(gear?.weapons?.espadachim, 0, FORGE.maxLevel),
      mago: level(gear?.weapons?.mago, 0, FORGE.maxLevel),
      arqueiro: level(gear?.weapons?.arqueiro, 0, FORGE.maxLevel),
    },
    casting: null,
    items: {},
  };
}

/** cards: the ones already equipped when the match starts. gear: what was bought; none is a new game. */
export function createWorld(seed: number, cards: CardId[] = [], gear?: Gear): World {
  const player = createPlayer(gear);
  player.cards = cards.slice(0, player.slots);
  player.hp = player.maxHp += cardBonus(player, 'maxHp');
  const w: World = {
    time: 0,
    status: 'playing',
    rng: createRng(seed),
    player,
    enemies: [],
    drops: [],
    pending: [],
    pendingKinds: [],
    parcelBonus: [],
    parcelTakes: [],
    puddles: [],
    puddleTimer: 0,
    streak: { count: 0, tier: 0, left: 0, xpRest: 0 },
    next: { valete: ENEMIES.valete.unlockAt, lebre: ENEMIES.lebre.unlockAt, sopeira: ENEMIES.sopeira.unlockAt, champion: CHAMPION.first, magnet: MAGNET.gap.from },
    returns: { fiapoDesfiada: null, reiDesmontado: null },
    champions: 0,
    push: null,
    herGrace: 0,
    puppetStage: 'esperando',
    puppetFall: null,
    puppet: null,
    puppetReward: null,
    trail: [],
    trailTimers: {},
    needle: 0,
    parcels: { state: (seed ^ 0x9e3779b9) >>> 0, fallen: 0, lastAt: 0 },
    events: [],
    zones: [],
    projectiles: [],
    buffs: {},
    fagulhas: null,
    muralha: null,
    vagalumes: { angle: 0, hitTimers: {} },
    nextId: 1,
    spawnBudget: 0,
    kingStage: 'esperando',
    kingFall: null,
    king: null,
    hangers: [],
    kingReward: null,
    stats: { kills: 0, maxHit: 0 },
  };
  spawnCalm(w);
  return w;
}

/** Intent longer than 1 is normalised; shorter vectors (analog stick) keep their magnitude. */
function movePlayer(w: World, { move }: Intent, dt: number): void {
  const { player } = w;
  const wind = buffActive(w, 'ventoAFavor') ? SKILLS.ventoAFavor.speed : 1;
  const length = Math.max(1, Math.hypot(move.x, move.z));
  const speed = HERO.speed * (1 + HERO.speedPerAgilidade * player.stats.agilidade) * (1 + bonus(player, 'moveSpeed'));
  const distance = speed * wind * (player.casting ? CASTING.moveSpeed : 1) * dt;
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
  const before = { ...w.player.pos };
  movePlayer(w, intent, dt);
  updatePuppet(w, dt);
  updateKing(w, intent, dt);
  updateEnemies(w, dt, intent.move);
  if (w.player.hp <= 0) {
    w.status = 'lost';
  } else {
    updateBasicAttack(w, dt);
    updateSkills(w, intent, dt);
    updateItems(w, dt, before);
    updateDrops(w, dt);
    updateStreak(w, dt);
    updateMagnet(w);
    if (w.time >= MATCH_DURATION) {
      w.status = 'won';
      claimReward(w);
    }
  }
  w.enemies = w.enemies.filter((e) => e.hp > 0);
  // A finished match leaves nothing about to fall.
  if (w.status === 'won' || w.status === 'lost') {
    w.hangers = [];
    w.puddles = [];
  }
}
