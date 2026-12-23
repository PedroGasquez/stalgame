// Items: the parcels that creatures drop, the choice inside them and what the items do.
import { cardBonus } from './cards';
import { ARENA_RADIUS, DROPS, ITEMS, PARCELS, SKILLS } from './data';
import { ITEM_NAMES } from './names';
import { roll } from './rng';
import type { CardEffect, Choice, Enemy, ItemEffect, ItemId, ItemPlace, Player, SkillId, Vec, World } from './types';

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

/**
 * Puts a parcel on the ground. It is not an item of the full ground: it never pushes another out. Its id is
 * negative, so that it does not change the ids, and with them the walk, of the creatures that come after.
 */
export function dropParcel(w: World, at: Vec, levels: number, id: number): void {
  const pos = onGround(at);
  w.drops.push({ id, kind: 'embrulho', value: levels, pos, pulled: false, wait: PARCELS.wait });
  w.parcels.lastAt = w.time;
  w.events.push({ type: 'parcelDrop', pos: { ...pos } });
}

/** A creature of the horde fell: it may leave a parcel. Once one is due, the chance grows until it is certain. */
export function parcelOnKill(w: World, e: Enemy): void {
  const { parcels } = w;
  if (e.kind === 'rei' || parcels.fallen >= PARCELS.max) return;
  const wait = parcels.fallen ? PARCELS.gap : PARCELS.first;
  const waited = w.time - parcels.lastAt;
  if (waited < wait.from) return;
  if (waited < wait.by && roll(parcels) >= PARCELS.chance[e.kind] * (1 + PARCELS.rise * (waited - wait.from))) return;
  dropParcel(w, e.pos, 0, -++parcels.fallen);
}

/** The level an item would have if taken now, with the extra levels of the parcel. */
function levelOf({ items }: Player, id: ItemId, extra: number): number {
  const held = items[ITEMS[id].place];
  return Math.min(PARCELS.maxLevel, (held?.id === id ? held.level + 1 : 1) + extra);
}

function choiceOf(player: Player, id: ItemId, extra: number): Choice {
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
export function itemChoices(w: World, extra: number): Choice[] {
  const { player } = w;
  const held = (id: ItemId) => player.items[ITEMS[id].place];
  const pool = IDS().filter((id) => !(held(id)?.id === id && held(id)!.level >= PARCELS.maxLevel));
  const picked: ItemId[] = [];
  const take = (from: ItemId[]) => {
    if (!from.length || picked.length >= PARCELS.choices) return;
    const id = from[Math.floor(roll(w.parcels) * from.length)];
    pool.splice(pool.indexOf(id), 1);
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
