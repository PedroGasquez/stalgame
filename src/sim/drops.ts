import { ARENA_RADIUS, DROPS, ENEMIES } from './data';
import { gainXp } from './progression';
import type { Drop, Enemy, Vec, World } from './types';

/** Applies the item's effect. The caller takes it off the ground. */
function collect(w: World, { kind, value }: Drop): void {
  const { player } = w;
  if (kind === 'xp') gainXp(w, value);
  else if (kind === 'sucata') player.sucata += value;
  else if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + player.maxHp * value);
  w.events.push({ type: 'pickup', kind, value });
}

/** The oldest item that is not a potion, which would be wasted at full HP; else the oldest. */
function takeOldest(w: World): Drop {
  const index = w.drops.findIndex((d) => d.kind !== 'pocao');
  return w.drops.splice(Math.max(0, index), 1)[0];
}

/** Puts an item on the ground. With the ground full, an old one is collected at once. */
export function dropItem(w: World, kind: Drop['kind'], value: number, pos: Vec): void {
  if (w.drops.length >= DROPS.maxOnGround) collect(w, takeOldest(w));
  w.drops.push({ id: w.nextId++, kind, value, pos, pulled: false });
}

/** XP, plus independent rolls for sucata and a potion, spread around the creature. */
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
}

/** Catches the items near the hero, moves the caught ones and collects those that arrive. */
export function updateDrops(w: World, dt: number): void {
  const hero = w.player.pos;
  w.drops = w.drops.filter((drop) => {
    const dx = hero.x - drop.pos.x;
    const dz = hero.z - drop.pos.z;
    let distance = Math.hypot(dx, dz);
    drop.pulled ||= distance <= DROPS.magnetRadius;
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
