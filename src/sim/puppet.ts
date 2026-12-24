// Dona Fiapo: the first boss, a creature of World.enemies moved by these rules instead of the horde's.
import { cardOf } from './cards';
import { hurtByHer } from './combat';
import { ARENA_RADIUS, CONTACT_COOLDOWN, DROPS, ECHO, ENEMIES, HERO, HERO_RADIUS, PARCELS, PUPPET, SPAWN } from './data';
import { dropItem } from './drops';
import { aimLane, spawnEnemy } from './enemies';
import { dropParcel } from './items';
import { fallPoint, onGround, shower } from './king';
import type { Enemy, PuppetMove, Thread, Vec, World } from './types';

const EPSILON = 1e-9;
const RADIUS = ENEMIES.marionete.radius;
const LIMIT = ARENA_RADIUS - RADIUS;

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

function towards(from: Vec, to: Vec): Vec {
  const x = to.x - from.x;
  const z = to.z - from.z;
  const length = Math.hypot(x, z);
  return length ? { x: x / length, z: z / length } : { x: 1, z: 0 };
}

/** For tests: the clock jumps to just before she is announced. */
export function toPuppet(w: World, before = 2): void {
  w.time = PUPPET.warnAt - before;
}

function arrive(w: World, pos: Vec): void {
  const e = spawnEnemy(w, 'marionete', { ...pos });
  w.puppetStage = 'luta';
  w.puppetFall = null;
  w.puppet = {
    enemyId: e.id,
    move: 'anda',
    left: 0,
    time: 0,
    dir: towards(pos, w.player.pos),
    from: { ...pos },
    target: { ...pos },
    lock: 0,
    threads: [],
    rage: false,
    last: null,
    again: 0,
    bound: [],
    boundLeft: 0,
  };
  w.events.push({ type: 'puppetArrive', pos: { ...pos } });
  if (distance(pos, w.player.pos) <= PUPPET.fall.radius) hurtByHer(w, PUPPET.fall.share, 'quedaDela');
  start(w, e, 'anda');
}

const WAYS = 16;

/** Two threads that cross at `at`. */
function pair(w: World, at: Vec): Thread[] {
  const { length, width } = PUPPET.threads;
  const angle = w.rng() * Math.PI;
  const open = 0.9 + w.rng() * 0.6;
  return [angle, angle + open].map((a) => {
    const half = { x: (Math.cos(a) * length) / 2, z: (Math.sin(a) * length) / 2 };
    return { from: { x: at.x - half.x, z: at.z - half.z }, to: { x: at.x + half.x, z: at.z + half.z }, width };
  });
}

/** How many of the directions a person might run still reach a spot clear of every thread before the cut. */
export function waysOut(threads: Thread[], hero: Vec): number {
  const { aim, notice } = PUPPET.threads;
  const reach = HERO.speed * (aim - notice);
  let open = 0;
  for (let i = 0; i < WAYS; i++) {
    const angle = (i / WAYS) * Math.PI * 2;
    for (let far = 0.5; far <= reach; far += 0.25) {
      const p = { x: hero.x + Math.cos(angle) * far, z: hero.z + Math.sin(angle) * far };
      if (Math.hypot(p.x, p.z) > ARENA_RADIUS || threads.some((thread) => onThread(thread, p, 0.3))) continue;
      open++;
      break;
    }
  }
  return open;
}

/**
 * Crossing pairs: the first where the hero stands, the others around. Of the patterns tried, the one that leaves
 * the fewest ways out, and never none.
 */
function layThreads(w: World): Thread[] {
  const { pairs, pairsRage, spread, patterns } = PUPPET.threads;
  const total = w.puppet!.rage ? pairsRage : pairs;
  const hero = w.player.pos;
  let best: Thread[] | null = null;
  let fewest = Infinity;
  for (let i = 0; i < patterns; i++) {
    const threads = pair(w, hero);
    for (let k = 1; k < total; k++) {
      const angle = w.rng() * Math.PI * 2;
      const off = spread * (0.5 + 0.5 * w.rng());
      threads.push(...pair(w, { x: hero.x + Math.cos(angle) * off, z: hero.z + Math.sin(angle) * off }));
    }
    const open = waysOut(threads, hero);
    if (open > 0 && open < fewest) {
      best = threads;
      fewest = open;
    }
  }
  // One pair alone always leaves room.
  return best ?? pair(w, hero);
}

/** Whether a point is on a thread. */
export function onThread({ from, to, width }: Thread, p: Vec, margin = 0): boolean {
  const x = to.x - from.x;
  const z = to.z - from.z;
  const share = Math.min(1, Math.max(0, ((p.x - from.x) * x + (p.z - from.z) * z) / (x * x + z * z)));
  return Math.hypot(p.x - from.x - x * share, p.z - from.z - z * share) <= width / 2 + margin;
}

/**
 * Ties threads to the creatures closest to her, stitching novelos up from the floor when there are too few, and
 * sends those without a move of their own charging at the hero.
 */
function bind(w: World, e: Enemy): void {
  const puppet = w.puppet!;
  const { count, range, time, aim } = PUPPET.bind;
  const near = w.enemies
    .filter((other) => other !== e && other.hp > 0 && !other.bound && distance(other.pos, e.pos) <= range)
    .sort((a, b) => distance(a.pos, e.pos) - distance(b.pos, e.pos) || a.id - b.id)
    .slice(0, count);
  for (let i = near.length; i < count && w.enemies.length < SPAWN.maxAlive; i++) {
    const angle = (i / count) * Math.PI * 2;
    const at = { x: e.pos.x + Math.cos(angle) * (RADIUS + 1), z: e.pos.z + Math.sin(angle) * (RADIUS + 1) };
    const born = spawnEnemy(w, 'novelo', at);
    born.contactTimer = CONTACT_COOLDOWN;
    near.push(born);
  }
  for (const other of near) {
    other.bound = time;
    other.calm = false;
    // A valete has its row and a lebre its leap: they only run faster.
    if (other.kind !== 'valete' && other.kind !== 'lebre') aimLane(w, other, towards(other.pos, w.player.pos), aim);
  }
  // In rage a second batch joins the first.
  puppet.bound = [...puppet.bound, ...near.map((other) => other.id)];
  puppet.boundLeft = near.length ? time : 0;
  w.events.push({
    type: 'puppetBind', pos: { ...e.pos }, ids: near.map((other) => other.id), targets: near.map((other) => ({ ...other.pos })), time,
  });
}

/** A strong blow on her, or time: the creatures are let go. */
export function releaseThreads(w: World): void {
  const puppet = w.puppet;
  if (!puppet?.bound.length) return;
  for (const e of w.enemies) if (puppet.bound.includes(e.id)) e.bound = 0;
  puppet.bound = [];
  puppet.boundLeft = 0;
}

function duration(move: PuppetMove, rage: boolean): number {
  const { pause, threads, yank, dizzy, bind, rage: roar } = PUPPET;
  switch (move) {
    case 'anda':
      return rage ? pause.rage : pause.calm;
    case 'fios':
      return threads.aim;
    case 'corta':
      return threads.cut;
    case 'sobe':
      return yank.time;
    case 'tonta':
      return dizzy.time;
    case 'prende':
      return bind.casting;
    case 'furia':
      return roar.time;
  }
}

function start(w: World, e: Enemy, move: PuppetMove, chase = false): void {
  const puppet = w.puppet!;
  puppet.move = move;
  puppet.time = puppet.left = duration(move, puppet.rage);
  if (move !== 'corta' && move !== 'tonta') puppet.dir = towards(e.pos, w.player.pos);
  if (move === 'fios') {
    puppet.threads = layThreads(w);
    w.events.push({ type: 'puppetThreads', phase: 'aim', lines: puppet.threads, time: puppet.time });
  } else if (move === 'corta') {
    w.events.push({ type: 'puppetThreads', phase: 'cut', lines: puppet.threads, time: puppet.time });
    if (puppet.threads.some((thread) => onThread(thread, w.player.pos))) hurtByHer(w, PUPPET.threads.share, 'fios');
  } else if (move === 'sobe') {
    const { radius, chase: again } = PUPPET.yank;
    puppet.lock = 0;
    if (chase) {
      puppet.time = puppet.left = again.time;
      puppet.lock = again.lock;
    }
    puppet.from = { ...e.pos };
    puppet.target = shadow(w);
    w.events.push({
      type: 'puppetLift', pos: { ...e.pos }, target: { ...puppet.target },
      radius: chase ? again.radius : radius, time: puppet.time, ...(chase && { lock: again.lock }),
    });
  } else if (move === 'prende') {
    bind(w, e);
  } else if (move === 'tonta') {
    w.events.push({ type: 'puppetDizzy', pos: { ...e.pos }, time: puppet.time });
  } else if (move === 'furia') {
    w.events.push({ type: 'puppetRage', pos: { ...e.pos }, time: puppet.time });
  }
}

/** Where the shadow of a fall goes: under the hero, with her body inside the arena. */
function shadow({ player: { pos } }: World): Vec {
  const outside = Math.max(1, Math.hypot(pos.x, pos.z) / LIMIT);
  return { x: pos.x / outside, z: pos.z / outside };
}

/** One of the three attacks, never the one before. In rage they come in pairs. */
function attack(w: World, e: Enemy): void {
  const puppet = w.puppet!;
  const options = (['fios', 'sobe', 'prende'] as const).filter((move) => move !== puppet.last);
  const move = options[Math.floor(w.rng() * options.length)];
  puppet.last = move;
  puppet.again = puppet.rage ? 1 : 0;
  start(w, e, move);
}

/** What follows each move when its time is over. */
function finish(w: World, e: Enemy): void {
  const puppet = w.puppet!;
  switch (puppet.move) {
    case 'anda':
      return attack(w, e);
    case 'fios':
      return start(w, e, 'corta');
    case 'corta':
      puppet.threads = [];
      if (puppet.again-- > 0) return start(w, e, 'fios');
      return start(w, e, 'anda');
    case 'sobe': {
      const radius = puppet.lock ? PUPPET.yank.chase.radius : PUPPET.yank.radius;
      e.pos = { ...puppet.target };
      w.events.push({ type: 'puppetFall', pos: { ...e.pos }, radius });
      e.contactTimer = CONTACT_COOLDOWN;
      if (distance(e.pos, w.player.pos) <= radius) hurtByHer(w, PUPPET.yank.share, 'puxao');
      if (puppet.again-- > 0) return start(w, e, 'sobe', true);
      return start(w, e, 'tonta');
    }
    case 'prende':
      if (puppet.again-- > 0) return start(w, e, 'prende');
      return start(w, e, 'anda');
    default:
      return start(w, e, 'anda');
  }
}

function walk(w: World, e: Enemy, dt: number): void {
  const hero = w.player.pos;
  const gap = distance(e.pos, hero);
  const speed = ENEMIES.marionete.speed * (gap > PUPPET.far.distance ? PUPPET.far.speed : 1);
  const dir = (w.puppet!.dir = towards(e.pos, hero));
  const advance = Math.max(0, Math.min(speed * dt, gap - RADIUS - HERO_RADIUS));
  e.pos.x += dir.x * advance;
  e.pos.z += dir.z * advance;
}

function touch(w: World, e: Enemy, dt: number): void {
  e.contactTimer = Math.max(0, e.contactTimer - dt);
  const { move } = w.puppet!;
  if (move === 'sobe' || move === 'tonta' || e.contactTimer > 0) return;
  if (distance(e.pos, w.player.pos) > RADIUS + HERO_RADIUS + 0.05) return;
  e.contactTimer = CONTACT_COOLDOWN;
  hurtByHer(w, PUPPET.touch, 'toqueDela');
}

/** Not beaten in time: her threads take her back, and there is no reward. */
function leave(w: World, e: Enemy): void {
  releaseThreads(w);
  w.puppet = null;
  w.puppetStage = 'recolhida';
  w.events.push({ type: 'puppetLeaves', pos: { ...e.pos } });
  w.enemies = w.enemies.filter((other) => other !== e);
}

/** The fight is won: the reward comes once she has fallen to pieces. */
export function defeatPuppet(w: World, e: Enemy): void {
  releaseThreads(w);
  w.puppet = null;
  w.puppetStage = 'derrotada';
  w.returns.fiapoDesfiada = w.time + ECHO.first;
  w.puppetReward = { pos: { ...e.pos }, left: PUPPET.reward.after };
  w.events.push({ type: 'puppetDefeated', pos: { ...e.pos } });
}

function dropReward(w: World, at: Vec): void {
  const { sucata, piles, cardChance, cardAt, cardWait } = PUPPET.reward;
  shower(w, 'xp', ENEMIES.marionete.xp, at, 1.6, piles);
  shower(w, 'sucata', sucata, at, 2.6, piles);
  dropItem(w, 'pocao', DROPS.pocaoHeal, { x: at.x + 0.8, z: at.z });
  const side = towards(at, w.player.pos);
  if (w.rng() < cardChance) {
    const card = cardOf('marionete', true);
    const pos = onGround({ x: at.x + side.x * cardAt, z: at.z + side.z * cardAt });
    dropItem(w, 'carta', 0, pos, card);
    w.drops.at(-1)!.wait = cardWait;
    w.events.push({ type: 'cardDrop', card, pos: { ...pos } });
  }
  const parcel = { x: at.x + side.x - side.z * cardAt, z: at.z + side.z + side.x * cardAt };
  dropParcel(w, parcel, PARCELS.reiBonus, -(PARCELS.max + 2));
}

/** Runs the warning, the fall and the fight, on every step. */
export function updatePuppet(w: World, dt: number): void {
  w.herGrace = Math.max(0, w.herGrace - dt);
  if (w.puppetStage === 'esperando') {
    // A clock that jumped past her time (tests) does not bring her.
    if (w.time < PUPPET.warnAt - EPSILON || w.time >= PUPPET.leaveAt) return;
    const pos = fallPoint(w, PUPPET.fall.distance, LIMIT);
    const left = Math.max(0, PUPPET.arriveAt - w.time);
    w.puppetStage = 'aviso';
    w.puppetFall = { pos, left };
    w.events.push({ type: 'puppetWarn', pos: { ...pos }, time: left });
    return;
  }
  if (w.puppetStage === 'aviso') {
    w.puppetFall!.left = Math.max(0, PUPPET.arriveAt - w.time);
    if (w.time >= PUPPET.arriveAt - EPSILON) arrive(w, w.puppetFall!.pos);
    return;
  }
  if (w.puppetReward) {
    w.puppetReward.left -= dt;
    if (w.puppetReward.left <= EPSILON) {
      dropReward(w, w.puppetReward.pos);
      w.puppetReward = null;
    }
    return;
  }
  const { puppet } = w;
  const e = puppet && w.enemies.find((enemy) => enemy.id === puppet.enemyId);
  if (!puppet || !e) return;
  if (w.time >= PUPPET.leaveAt - EPSILON) return leave(w, e);
  if (puppet.boundLeft > 0 && (puppet.boundLeft -= dt) <= EPSILON) releaseThreads(w);
  // The roar, only once, and never in the middle of a blow.
  if (!puppet.rage && e.hp <= e.maxHp * PUPPET.rage.at && (puppet.move === 'anda' || puppet.move === 'tonta')) {
    puppet.rage = true;
    start(w, e, 'furia');
  }
  if (puppet.move === 'anda') walk(w, e, dt);
  puppet.left -= dt;
  if (puppet.move === 'sobe') {
    if (puppet.lock && puppet.left > puppet.lock) puppet.target = shadow(w);
    const share = 1 - Math.max(0, puppet.left) / puppet.time;
    e.pos.x = puppet.from.x + (puppet.target.x - puppet.from.x) * share;
    e.pos.z = puppet.from.z + (puppet.target.z - puppet.from.z) * share;
  }
  touch(w, e, dt);
  if (puppet.left <= EPSILON) finish(w, e);
}
