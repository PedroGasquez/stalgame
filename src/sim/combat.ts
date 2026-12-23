import { cardBonus } from './cards';
import { BASIC_ATTACK, CALM, CLASSES, DAMAGE, ENEMIES, FORGE, KING, SKILLS } from './data';
import { spawnDrops } from './drops';
import { defeatKing } from './king';
import type { Enemy, Stat, Vec, World } from './types';

export function damageRoll(w: World, mult: number, stat: Stat): { amount: number; crit: boolean } {
  const { baseLevel, stats, classId, weapons } = w.player;
  // The weapon of the class in play; the Aprendiz has none.
  const weapon = classId === 'aprendiz' ? 0 : weapons[classId];
  const base = Math.round(
    DAMAGE.base *
      mult *
      (1 + cardBonus(w.player, 'damage')) *
      (1 + FORGE.damagePerLevel * weapon) *
      DAMAGE.perBaseLevel ** (baseLevel - 1) *
      (1 + DAMAGE.perStat * (stats[stat] - 1)) *
      (DAMAGE.minSpread + DAMAGE.spread * w.rng()),
  );
  const crit = w.rng() < DAMAGE.critChance + DAMAGE.critPerSorte * stats.sorte;
  return { amount: crit ? base * (DAMAGE.critMultiplier + cardBonus(w.player, 'critMultiplier')) : base, crit };
}

/** A calm creature was hit: it and the calm ones of its kind close by turn angry. */
function anger(w: World, hit: Enemy): void {
  hit.calm = false;
  for (const e of w.enemies) {
    if (e.kind === hit.kind && Math.hypot(e.pos.x - hit.pos.x, e.pos.z - hit.pos.z) <= CALM.angerRadius) e.calm = false;
  }
  w.events.push({ type: 'angered', pos: { ...hit.pos } });
}

/**
 * Damages a creature and returns the amount. `total` is the combo total before this hit.
 * A creature that is already dead takes nothing and returns 0.
 */
export function hitEnemy(w: World, e: Enemy, mult: number, stat: Stat, total?: number): number {
  if (e.hp <= 0) return 0;
  const roll = damageRoll(w, mult, stat);
  const dizzy = e.kind === 'rei' && w.king?.move === 'tonto';
  const amount = dizzy ? Math.round(roll.amount * KING.dizzy.damageTaken) : roll.amount;
  const { crit } = roll;
  e.hp -= amount;
  w.stats.maxHit = Math.max(w.stats.maxHit, amount);
  w.events.push({
    type: 'damage',
    enemyId: e.id,
    pos: { ...e.pos },
    amount,
    crit,
    ...(total !== undefined && { total: total + amount }),
  });
  if (e.calm) anger(w, e);
  if (e.hp <= 0) {
    w.stats.kills++;
    const { player } = w;
    if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + cardBonus(player, 'lifeOnKill'));
    w.events.push({ type: 'kill', kind: e.kind, pos: { ...e.pos } });
    if (e.kind === 'rei') defeatKing(w, e);
    else spawnDrops(w, e);
  }
  return amount;
}

/**
 * How far a creature is from a point, for the range of what aims at it: to its centre, but to the edge of the
 * body for the Rei, who is too big to be reached otherwise.
 */
export function reach(e: Enemy, from: Vec): number {
  const distance = Math.hypot(e.pos.x - from.x, e.pos.z - from.z);
  return e.kind === 'rei' ? distance - ENEMIES.rei.radius : distance;
}

/** Closest living creature within range. */
export function nearestEnemy(w: World, from: Vec, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestDistance = range;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const distance = reach(e, from);
    if (distance <= bestDistance) {
      best = e;
      bestDistance = distance;
    }
  }
  return best;
}

/** Fraction of a creature's damage that reaches the hero now. */
export function damageTaken(w: World): number {
  const shield = (w.buffs.muralha ?? 0) > 0 ? SKILLS.muralha.damageTaken : 1;
  return CLASSES[w.player.classId].damageTaken * shield * (1 - cardBonus(w.player, 'guard'));
}

/** One blow on the hero, after every defence. */
export function hurtHero(w: World, damage: number): void {
  const { player } = w;
  if (player.hp <= 0) return;
  const amount = damage * damageTaken(w);
  player.hp = Math.max(0, player.hp - amount);
  w.events.push({ type: 'playerHit', amount });
}

/** Multiplies the pace of the basic attack. */
function attackSpeed(w: World): number {
  const cards = 1 + cardBonus(w.player, 'attackSpeed');
  if (!((w.buffs.ventoAFavor ?? 0) > 0)) return cards;
  const { attackSpeed: base, attackSpeedPerLevel } = SKILLS.ventoAFavor;
  return cards * (base + attackSpeedPerLevel * ((w.player.skills.ventoAFavor ?? 1) - 1));
}

/** The aimed creature first, then the others inside the opening of the blow. */
function reached(w: World, target: Enemy, range: number, arc: number): Enemy[] {
  if (!arc) return [target];
  const { pos } = w.player;
  const aim = Math.atan2(target.pos.z - pos.z, target.pos.x - pos.x);
  const others = w.enemies.filter((e) => {
    if (e === target || e.hp <= 0) return false;
    const x = e.pos.x - pos.x;
    const z = e.pos.z - pos.z;
    const distance = Math.hypot(x, z);
    if (distance > range + ENEMIES[e.kind].radius) return false;
    const turn = Math.atan2(z, x) - aim;
    // The Rei is wide: the side of its body counts.
    const half = e.kind === 'rei' ? Math.asin(Math.min(1, ENEMIES.rei.radius / distance)) : 0;
    return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) <= arc / 2 + half;
  });
  return [target, ...others];
}

export function updateBasicAttack(w: World, dt: number): void {
  const { player } = w;
  // Faster attacks also shorten the wait already in progress.
  player.attackTimer -= dt * attackSpeed(w);
  if (player.attackTimer > 0) return;
  if (player.casting) {
    player.attackTimer = 0; // ready for when the casting ends
    return;
  }
  const { attack, stat } = CLASSES[player.classId];
  const target = nearestEnemy(w, player.pos, attack.range);
  if (!target) {
    player.attackTimer = 0; // stay ready, without banking attacks
    return;
  }
  // Adding keeps the leftover of the step, so the average interval is exact.
  player.attackTimer += Math.max(
    BASIC_ATTACK.minInterval,
    BASIC_ATTACK.interval * (1 - BASIC_ATTACK.reductionPerAgilidade * player.stats.agilidade),
  );
  const targets = reached(w, target, attack.range, attack.arc);
  w.events.push({
    type: 'attack',
    classId: player.classId,
    pos: { ...player.pos },
    targets: targets.map((e) => ({ ...e.pos })),
  });
  for (const e of targets) hitEnemy(w, e, attack.mult, stat);
}
