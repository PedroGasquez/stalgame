import { cardOf, findCard } from './cards';
import { ARENA_RADIUS, CARD_CHANCE, CHAMPION, DROPS, ECHO, ENEMIES, isEcho, MAGNET, PARCELS, STREAK } from './data';
import { bonus, dropParcel, parcelOnKill, recharge } from './items';
import { onGround, shower } from './king';
import { gainXp, openParcel } from './progression';
import type { CardId, Drop, EchoKind, Enemy, HordeKind, Vec, World } from './types';

/** Applies the item's effect. The caller takes it off the ground. */
export function collect(w: World, { kind, value, card, pos, takes }: Pick<Drop, 'kind' | 'value' | 'card' | 'takes'> & { pos?: Vec }): void {
  const { player } = w;
  if (kind === 'carta') return findCard(w, card!); // it has its own event
  if (kind === 'embrulho') return openParcel(w, pos ?? player.pos, value, takes); // and so has a parcel
  if (kind === 'xp') gainXp(w, value + extraXp(w, value));
  else if (kind === 'sucata') player.sucata += value;
  else {
    if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + player.maxHp * value);
    recharge(w);
  }
  w.events.push({ type: 'pickup', kind, value });
}

/** What the streak and the cards add to a bead. Fractions wait until they make a whole point. */
function extraXp(w: World, value: number): number {
  const { streak } = w;
  streak.xpRest += value * (STREAK.xp * streak.tier + bonus(w.player, 'xpGain'));
  const whole = Math.floor(streak.xpRest + 1e-9);
  streak.xpRest -= whole;
  return whole;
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

/** A champion bursts into XP and sucata, and every few of them leave a parcel. */
function championRain(w: World, e: Enemy, kind: HordeKind): void {
  const { xp, sucata, piles, parcelEvery } = CHAMPION;
  shower(w, 'xp', ENEMIES[kind].xp * xp, e.pos, 1.4, piles);
  shower(w, 'sucata', sucata, e.pos, 2.2, piles);
  w.events.push({ type: 'championDown', kind, pos: { ...e.pos } });
  if (++w.champions % parcelEvery) return;
  // Its own id, and the wait for the next parcel of the horde goes on.
  const last = w.parcels.lastAt;
  dropParcel(w, e.pos, 0, -(1000 + w.champions));
  w.parcels.lastAt = last;
}

/** A boss that had come back fell again: a small rain, seldom its card, and it will return. */
function echoRain(w: World, e: Enemy, kind: EchoKind): void {
  const { sucata, piles, cardChance, again } = ECHO;
  w.returns[kind] = w.time + again;
  shower(w, 'xp', ENEMIES[kind].xp, e.pos, 1.2, piles);
  shower(w, 'sucata', sucata, e.pos, 2, piles);
  dropItem(w, 'pocao', DROPS.pocaoHeal, onGround(e.pos));
  if (w.rng() >= cardChance) return;
  const card = cardOf(kind === 'reiDesmontado' ? 'rei' : 'marionete', true);
  dropItem(w, 'carta', 0, onGround(e.pos), card);
  w.events.push({ type: 'cardDrop', card, pos: onGround(e.pos) });
}

/** The golden magnet falls near the hero now and then, one at a time. */
export function updateMagnet(w: World): void {
  // Not while a boss is on his way or on the floor.
  if (w.time < w.next.magnet || w.kingFall || w.king || w.kingReward || w.puppet) return;
  const { gap, near, far } = MAGNET;
  w.next.magnet = w.time + gap.from + (gap.to - gap.from) * w.rng();
  if (w.drops.some((d) => d.kind === 'imaDourado')) return;
  const hero = w.player.pos;
  const angle = w.rng() * Math.PI * 2;
  const distance = near + (far - near) * w.rng();
  dropMagnet(w, onGround({ x: hero.x + Math.cos(angle) * distance, z: hero.z + Math.sin(angle) * distance }));
}

/** XP, plus independent rolls for sucata, a potion and each card of the kind, spread around the creature. */
export function spawnDrops(w: World, e: Enemy): void {
  if (isEcho(e.kind)) return echoRain(w, e, e.kind);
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
  const kind = e.kind as HordeKind;
  if (e.champion) championRain(w, e, kind);
  else dropItem(w, 'xp', ENEMIES[kind].xp, around(0));
  if (!e.champion && w.rng() < DROPS.sucataChance) {
    const { sucataMin, sucataMax } = DROPS;
    const value = sucataMin + Math.floor(w.rng() * (sucataMax - sucataMin + 1));
    dropItem(w, 'sucata', value, around(1));
  }
  if (w.rng() < DROPS.pocaoChance) dropItem(w, 'pocao', DROPS.pocaoHeal, around(2));
  for (const golden of [true, false]) {
    if (w.rng() >= (golden ? CARD_CHANCE.golden : CARD_CHANCE.common)) continue;
    const card = cardOf(kind, golden);
    const pos = around(golden ? 0.5 : 1.5);
    dropItem(w, 'carta', 0, pos, card);
    w.events.push({ type: 'cardDrop', card, pos: { ...pos } });
  }
  parcelOnKill(w, e);
}

function takeMagnet(w: World, magnet: Drop): void {
  w.drops = w.drops.filter((d) => d !== magnet);
  let pulled = 0;
  for (const d of w.drops) {
    if (d.kind !== 'xp') continue;
    d.pulled = d.rushed = true;
    pulled++;
  }
  w.events.push({ type: 'magnetGold', pos: { ...magnet.pos }, pulled });
}

/** Catches the items near the hero, moves the caught ones and collects those that arrive. */
export function updateDrops(w: World, dt: number): void {
  const hero = w.player.pos;
  const reachOfPull = DROPS.magnetRadius + bonus(w.player, 'magnet');
  const magnet = w.drops.find((d) => d.kind === 'imaDourado' && Math.hypot(d.pos.x - hero.x, d.pos.z - hero.z) <= MAGNET.pickupRadius);
  if (magnet) takeMagnet(w, magnet);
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
    const advance = Math.min((drop.rushed ? MAGNET.speed : DROPS.magnetSpeed) * dt, distance);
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
