import { cardOf, findCard } from './cards';
import { ARENA_RADIUS, CARD_CHANCE, DROPS, ENEMIES, PARCELS } from './data';
import { bonus, parcelOnKill, recharge } from './items';
import { gainXp, openParcel } from './progression';
import type { CardId, Drop, Enemy, Vec, World } from './types';

/** Applies the item's effect. The caller takes it off the ground. */
export function collect(w: World, { kind, value, card, pos, takes }: Pick<Drop, 'kind' | 'value' | 'card' | 'takes'> & { pos?: Vec }): void {
  const { player } = w;
  if (kind === 'carta') return findCard(w, card!); // it has its own event
  if (kind === 'embrulho') return openParcel(w, pos ?? player.pos, value, takes); // and so has a parcel
  if (kind === 'xp') gainXp(w, value);
  else if (kind === 'sucata') player.sucata += value;
  else {
    if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + player.maxHp * value);
    recharge(w);
  }
  w.events.push({ type: 'pickup', kind, value });
}

/** The oldest item that is not a potion, which would be wasted at full HP; else the oldest potion. */
function takeOldest(w: World): Drop | undefined {
  let index = w.drops.findIndex((d) => d.kind === 'xp' || d.kind === 'sucata');
  if (index < 0) index = w.drops.findIndex((d) => d.kind === 'pocao');
  return index < 0 ? undefined : w.drops.splice(index, 1)[0];
}

/** Puts an item on the ground. With the ground full, an old one is collected at once. */
export function dropItem(w: World, kind: Drop['kind'], value: number, pos: Vec, card?: CardId): void {
  // Parcels do not count.
  const full = w.drops.length >= DROPS.maxOnGround && w.drops.filter((d) => d.kind !== 'embrulho').length >= DROPS.maxOnGround;
  const oldest = full ? takeOldest(w) : undefined;
  if (oldest) collect(w, oldest);
  w.drops.push({ id: w.nextId++, kind, value, pos, pulled: false, ...(card && { card }) });
}

/** The golden magnet on the floor. Its id is its own, like any item. */
export function dropMagnet(w: World, pos: Vec): void {
  w.drops.push({ id: w.nextId++, kind: 'imaDourado', value: 0, pos: { ...pos }, pulled: false });
}

/** XP, plus independent rolls for sucata, a potion and each card of the kind, spread around the creature. */
export function spawnDrops(w: World, e: Enemy): void {
  // The centre is pulled in near the edge, so every item lands inside the arena.
  const inwards = Math.max(1, Math.hypot(e.pos.x, e.pos.z) / (ARENA_RADIUS - DROPS.scatter));
  const start = w.rng() * Math.PI * 2;
  // One third of a turn each, so the items of one creature never overlap.
  const around = (slot: number): Vec => {
    const angle = start + (slot * Math.PI * 2) / 3;
    return {
      x: e.pos.x / inwards + Math.cos(angle) * DROPS.scatter,
      z: e.pos.z / inwards + Math.sin(angle) * DROPS.scatter,
    };
  };
  dropItem(w, 'xp', ENEMIES[e.kind].xp, around(0));
  if (w.rng() < DROPS.sucataChance) {
    const { sucataMin, sucataMax } = DROPS;
    const value = sucataMin + Math.floor(w.rng() * (sucataMax - sucataMin + 1));
    dropItem(w, 'sucata', value, around(1));
  }
  if (w.rng() < DROPS.pocaoChance) dropItem(w, 'pocao', DROPS.pocaoHeal, around(2));
  for (const golden of [true, false]) {
    if (w.rng() >= (golden ? CARD_CHANCE.golden : CARD_CHANCE.common)) continue;
    const card = cardOf(e.kind, golden);
    const pos = around(golden ? 0.5 : 1.5);
    dropItem(w, 'carta', 0, pos, card);
    w.events.push({ type: 'cardDrop', card, pos: { ...pos } });
  }
  parcelOnKill(w, e);
}

/** Catches the items near the hero, moves the caught ones and collects those that arrive. */
export function updateDrops(w: World, dt: number): void {
  const hero = w.player.pos;
  const reachOfPull = DROPS.magnetRadius + bonus(w.player, 'magnet');
  w.drops = w.drops.filter((drop) => {
    const dx = hero.x - drop.pos.x;
    const dz = hero.z - drop.pos.z;
    let distance = Math.hypot(dx, dz);
    if (drop.kind === 'imaDourado') return true;
    if (drop.kind === 'carta' || drop.kind === 'embrulho') {
      if (drop.wait && drop.wait > 0) drop.wait -= dt;
      const near = drop.kind === 'carta' ? DROPS.cardPickupRadius : PARCELS.pickupRadius;
      if ((drop.wait ?? 0) > 0 || distance > near) return true;
      collect(w, drop);
      return false;
    }
    drop.pulled ||= distance <= reachOfPull;
    if (!drop.pulled) return true;
    const advance = Math.min(DROPS.magnetSpeed * dt, distance);
    if (advance > 0) {
      drop.pos.x += (dx / distance) * advance;
      drop.pos.z += (dz / distance) * advance;
      distance -= advance;
    }
    if (distance > DROPS.pickupRadius) return true;
    collect(w, drop);
    return false;
  });
}
