import { BASIC_ATTACK, DAMAGE, ENEMIES } from './data';
import { gainXp } from './progression';
import type { Enemy, Stat, Vec, World } from './types';

export function damageRoll(w: World, mult: number, stat: Stat): { amount: number; crit: boolean } {
  const { baseLevel, stats } = w.player;
  const base = Math.round(
    DAMAGE.base *
      mult *
      DAMAGE.perBaseLevel ** (baseLevel - 1) *
      (1 + DAMAGE.perStat * (stats[stat] - 1)) *
      (DAMAGE.minSpread + DAMAGE.spread * w.rng()),
  );
  const crit = w.rng() < DAMAGE.critChance + DAMAGE.critPerSorte * stats.sorte;
  return { amount: crit ? base * DAMAGE.critMultiplier : base, crit };
}

/**
 * Damages a creature and returns the amount. `total` is the combo total before this hit.
 * A creature that is already dead takes nothing and returns 0.
 */
export function hitEnemy(w: World, e: Enemy, mult: number, stat: Stat, total?: number): number {
  if (e.hp <= 0) return 0;
  const { amount, crit } = damageRoll(w, mult, stat);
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
  if (e.hp <= 0) {
    w.stats.kills++;
    w.events.push({ type: 'kill', kind: e.kind, pos: { ...e.pos } });
    gainXp(w, ENEMIES[e.kind].xp);
  }
  return amount;
}

/** Closest living creature within range. */
export function nearestEnemy(w: World, from: Vec, range: number): Enemy | null {
  let best: Enemy | null = null;
  let bestDistance = range;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const distance = Math.hypot(e.pos.x - from.x, e.pos.z - from.z);
    if (distance <= bestDistance) {
      best = e;
      bestDistance = distance;
    }
  }
  return best;
}

export function updateBasicAttack(w: World, dt: number): void {
  const { player } = w;
  player.attackTimer -= dt;
  if (player.attackTimer > 0) return;
  const target = nearestEnemy(w, player.pos, BASIC_ATTACK.range);
  if (!target) {
    player.attackTimer = 0; // stay ready, without banking attacks
    return;
  }
  // Adding keeps the leftover of the step, so the average interval is exact.
  player.attackTimer += Math.max(
    BASIC_ATTACK.minInterval,
    BASIC_ATTACK.interval * (1 - BASIC_ATTACK.reductionPerAgilidade * player.stats.agilidade),
  );
  hitEnemy(w, target, BASIC_ATTACK.mult, BASIC_ATTACK.stat[player.classId]);
}
