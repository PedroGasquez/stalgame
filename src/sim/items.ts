// Items: the parcels that creatures drop, the choice inside them and what the items do.
import { cardBonus } from './cards';
import { hitEnemy } from './combat';
import { ARENA_RADIUS, DROPS, isBoss, isEcho, ITEMS, LUCK, PARCELS, radiusOf, SKILLS } from './data';
import { ITEM_NAMES } from './names';
import { roll } from './rng';
import { densestTarget, EPSILON, hitAround, mainStat } from './skills/shared';
import type { CardEffect, Choice, Enemy, HordeKind, ItemEffect, ItemId, ItemPlace, Player, SkillId, Vec, World } from './types';

const IDS = () => Object.keys(ITEMS) as ItemId[];

/** The ones that change how the match is played, not only a number. */
const SPECIAL: (keyof ItemEffect)[] = ['lupa', 'recharge', 'magnet', 'trail', 'needle'];

/** What the level of an item does. */
const effectOf = ({ id, level }: { id: ItemId; level: number }) => ITEMS[id].levels[level - 1];

/** The effect of the held item that has this one, if any. */
export function itemEffect<K extends keyof ItemEffect>({ items }: Player, key: K): ItemEffect[K] | undefined {
  for (const place in items) {
    const value = effectOf(items[place as ItemPlace]!)[key];
    if (value !== undefined) return value;
  }
}

type Sum = Exclude<keyof ItemEffect, 'lupa' | 'trail' | 'needle'>;

/** What the cards and the items add to one effect. */
export function bonus(player: Player, effect: Sum): number {
  let sum = cardBonus(player, effect as keyof CardEffect);
  for (const place in player.items) sum += effectOf(player.items[place as ItemPlace]!)[effect] ?? 0;
  return sum;
}

/** Seconds a skill takes to be ready again for this hero. */
export function cooldownOf(player: Player, skill: Exclude<SkillId, 'vagalumes'>): number {
  return SKILLS[skill].cooldown * (1 - bonus(player, 'haste'));
}

/** Pulled in near the edge, so that it lands inside the arena. */
function onGround({ x, z }: Vec): Vec {
  const outside = Math.max(1, Math.hypot(x, z) / (ARENA_RADIUS - DROPS.scatter));
  return { x: x / outside, z: z / outside };
}

/** How many of its items a parcel gives: more than one has a golden ribbon. */
function luckyTakes(w: World): number {
  const luck = roll(w.parcels);
  return luck < LUCK.three ? 3 : luck < LUCK.three + LUCK.two ? 2 : 1;
}

/**
 * Puts a parcel on the ground. It is not an item of the full ground: it never pushes another out. Its id is
 * negative, so that it does not change the ids, and with them the walk, of the creatures that come after.
 */
export function dropParcel(w: World, at: Vec, levels: number, id: number, takes = luckyTakes(w)): void {
  const pos = onGround(at);
  w.drops.push({ id, kind: 'embrulho', value: levels, pos, pulled: false, wait: PARCELS.wait, ...(takes > 1 && { takes }) });
  w.parcels.lastAt = w.time;
  w.events.push({ type: 'parcelDrop', pos: { ...pos } });
  if (takes > 1) w.events.push({ type: 'luckyParcel', pos: { ...pos }, takes });
}

/** A creature of the horde fell: it may leave a parcel. Once one is due, the chance grows until it is certain. */
export function parcelOnKill(w: World, e: Enemy): void {
  const { parcels } = w;
  if (isBoss(e.kind) || isEcho(e.kind) || parcels.fallen >= PARCELS.max) return;
  const wait = parcels.fallen ? PARCELS.gap : PARCELS.first;
  const waited = w.time - parcels.lastAt;
  if (waited < wait.from) return;
  if (waited < wait.by && roll(parcels) >= PARCELS.chance[e.kind as HordeKind] * (1 + PARCELS.rise * (waited - wait.from))) return;
  dropParcel(w, e.pos, 0, -++parcels.fallen);
}

/** The level an item would have if taken now, with the extra levels of the parcel. */
function levelOf({ items }: Player, id: ItemId, extra: number): number {
  const held = items[ITEMS[id].place];
  return Math.min(PARCELS.maxLevel, (held?.id === id ? held.level + 1 : 1) + extra);
}

export function choiceOf(player: Player, id: ItemId, extra: number): Choice {
  const held = player.items[ITEMS[id].place];
  const level = levelOf(player, id, extra);
  return {
    id: `item:${id}`,
    kind: 'item',
    label: `${ITEM_NAMES[id]} nv. ${level}`,
    level,
    ...(held && held.id !== id && { replaces: { ...held } }),
  };
}

/**
 * Up to 3 different items. One of them replaces nothing while a place is free or an item can improve, and one
 * changes how the match is played while there is such an item to offer.
 */
export function itemChoices(w: World, extra: number, apart = false): Choice[] {
  const { player } = w;
  const held = (id: ItemId) => player.items[ITEMS[id].place];
  const pool = IDS().filter((id) => !(held(id)?.id === id && held(id)!.level >= PARCELS.maxLevel));
  const picked: ItemId[] = [];
  const take = (from: ItemId[]) => {
    if (!from.length || picked.length >= PARCELS.choices) return;
    const id = from[Math.floor(roll(w.parcels) * from.length)];
    pool.splice(pool.indexOf(id), 1);
    // All of them may be taken: then none shares a place with another.
    if (apart) pool.splice(0, pool.length, ...pool.filter((other) => ITEMS[other].place !== ITEMS[id].place));
    // At a random place, so that the sure ones are not always first.
    picked.splice(Math.floor(roll(w.parcels) * (picked.length + 1)), 0, id);
  };
  const special = (id: ItemId) => SPECIAL.some((key) => ITEMS[id].levels[0][key] !== undefined);
  take(pool.filter((id) => !held(id) || held(id)!.id === id));
  if (!picked.some(special)) take(pool.filter(special));
  while (pool.length && picked.length < PARCELS.choices) take(pool);
  return picked.map((id) => choiceOf(player, id, extra));
}

/** Puts an item in its place. What was there stops counting at once, and losing life this way never kills. */
export function equip(w: World, id: ItemId, level: number): void {
  const { player } = w;
  const { place } = ITEMS[id];
  const old = player.items[place];
  const other = old && old.id !== id ? old : undefined;
  const life = (effectOf({ id, level }).maxHp ?? 0) - ((old && effectOf(old).maxHp) ?? 0);
  player.items[place] = { id, level };
  player.maxHp += life;
  if (player.hp > 0) player.hp = Math.min(player.maxHp, Math.max(Math.min(player.hp, 1), player.hp + life));
  if (other && effectOf(other).trail) {
    w.trail = [];
    w.trailTimers = {};
  }
  if (other && effectOf(other).needle) w.needle = 0;
  w.events.push({ type: 'itemEquipped', id, level, ...(other && { replaced: { ...other } }) });
}

/** Lays the trail of the skates from where the hero was before this step, and hurts who steps on it. */
function runTrail(w: World, dt: number, before: Vec): void {
  const trail = itemEffect(w.player, 'trail');
  if (!trail) return;
  const { every, max, interval } = PARCELS.trail;
  for (const spot of w.trail) spot.left -= dt;
  w.trail = w.trail.filter((spot) => spot.left > EPSILON);
  const { pos } = w.player;
  const last = w.trail.at(-1);
  const moved = Math.hypot(pos.x - before.x, pos.z - before.z) > 0;
  if (moved && (!last || Math.hypot(pos.x - last.pos.x, pos.z - last.pos.z) >= every)) {
    if (w.trail.length >= max) w.trail.shift();
    w.trail.push({ id: w.nextId++, pos: { ...pos }, radius: trail.radius, left: trail.time, time: trail.time });
  }
  for (const id of Object.keys(w.trailTimers).map(Number)) {
    w.trailTimers[id] -= dt;
    if (w.trailTimers[id] <= EPSILON) delete w.trailTimers[id];
  }
  if (!w.trail.length) return;
  for (const e of w.enemies) {
    if (e.hp <= 0 || w.trailTimers[e.id] !== undefined) continue;
    const size = radiusOf(e);
    const onIt = w.trail.some(({ pos: p, radius }) => {
      const x = p.x - e.pos.x;
      const z = p.z - e.pos.z;
      return x * x + z * z <= (radius + size) ** 2;
    });
    if (!onIt) continue;
    w.trailTimers[e.id] = interval;
    hitEnemy(w, e, trail.mult, mainStat(w));
  }
}

/** The blow of the golden needle, on the biggest group close by. Without one it waits. */
function runNeedle(w: World): void {
  const needle = itemEffect(w.player, 'needle');
  if (!needle || w.needle < needle.kills) return;
  const pos = densestTarget(w, PARCELS.needleRange, needle.radius);
  if (!pos) return;
  // What the blow itself kills does not count for the next one.
  const left = w.needle % needle.kills;
  w.events.push({ type: 'agulha', pos: { ...pos }, radius: needle.radius });
  hitAround(w, pos, needle.radius, needle.mult);
  w.needle = left;
}

/** The items that act by themselves, on every step. before: where the hero was when it began. */
export function updateItems(w: World, dt: number, before: Vec): void {
  const { player } = w;
  const regen = bonus(player, 'regen');
  if (regen && player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + regen * dt);
  runTrail(w, dt, before);
  runNeedle(w);
}

/** A creature died: the golden needle counts it. */
export function countKill(w: World): void {
  if (itemEffect(w.player, 'needle')) w.needle++;
}

/** The apron: a potion takes a share off the wait of every skill. */
export function recharge(w: World): void {
  const share = itemEffect(w.player, 'recharge');
  if (!share) return;
  const { cooldowns, pos } = w.player;
  for (const skill of Object.keys(cooldowns) as (keyof typeof cooldowns)[]) cooldowns[skill]! *= 1 - share;
  w.events.push({ type: 'bolsos', pos: { ...pos } });
}
