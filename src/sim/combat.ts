import { BASIC_ATTACK, CALM, CLASSES, DAMAGE, ENEMIES, FORGE, isBoss, KING, PUPPET, radiusOf, SKILLS } from './data';
import { spawnDrops } from './drops';
import { bonus, countKill, itemEffect } from './items';
import { defeatKing } from './king';
import { streakKill } from './progression';
import { defeatPuppet, releaseThreads } from './puppet';
import type { Enemy, Stat, Vec, World } from './types';

export function damageRoll(w: World, mult: number, stat: Stat): { amount: number; crit: boolean } {
  const { baseLevel, stats, classId, weapons } = w.player;
  // The weapon of the class in play; the Aprendiz has none.
  const weapon = classId === 'aprendiz' ? 0 : weapons[classId];
  const base = Math.round(
    DAMAGE.base *
      mult *
      (1 + bonus(w.player, 'damage')) *
      (1 + FORGE.damagePerLevel * weapon) *
      DAMAGE.perBaseLevel ** (baseLevel - 1) *
      (1 + DAMAGE.perStat * (stats[stat] - 1)) *
      (DAMAGE.minSpread + DAMAGE.spread * w.rng()),
  );
  const crit = w.rng() < DAMAGE.critChance + DAMAGE.critPerSorte * stats.sorte + bonus(w.player, 'critChance');
  return { amount: crit ? base * (DAMAGE.critMultiplier + bonus(w.player, 'critMultiplier')) : base, crit };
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
  const dizzy =
    (e.kind === 'rei' && w.king?.move === 'tonto') || (e.kind === 'marionete' && w.puppet?.move === 'tonta');
  const share = (dizzy ? (e.kind === 'rei' ? KING : PUPPET).dizzy.damageTaken : 1) *
    (e.kind === 'marionete' ? PUPPET.resist[w.player.classId] : 1);
  const amount = share === 1 ? roll.amount : Math.round(roll.amount * share);
  wound(w, e, amount, roll.crit, total);
  if (roll.crit) splash(w, e, amount);
  return amount;
}

/** The magnifying glasses: a critical blow also hurts a few who are near. What it hurts splashes no one. */
function splash(w: World, hit: Enemy, amount: number): void {
  const lupa = itemEffect(w.player, 'lupa');
  if (!lupa) return;
  const share = Math.max(1, Math.round(amount * lupa.share));
  let count = 0;
  for (const e of w.enemies) {
    if (count >= lupa.most) break;
    if (e === hit || e.hp <= 0) continue;
    const size = lupa.radius + radiusOf(e);
    const x = e.pos.x - hit.pos.x;
    const z = e.pos.z - hit.pos.z;
    if (x * x + z * z > size * size) continue;
    count++;
    wound(w, e, share, false);
  }
  if (count) w.events.push({ type: 'lupa', pos: { ...hit.pos }, radius: lupa.radius });
}

/** Takes the life off a living creature, with everything that follows from it. */
function wound(w: World, e: Enemy, amount: number, crit: boolean, total?: number): void {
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
  if (crit && e.kind === 'marionete') releaseThreads(w);
  if (e.hp <= 0) {
    w.stats.kills++;
    countKill(w);
    streakKill(w);
    const { player } = w;
    if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + bonus(player, 'lifeOnKill'));
    w.events.push({ type: 'kill', kind: e.kind, pos: { ...e.pos } });
    if (e.kind === 'rei') defeatKing(w, e);
    else if (e.kind === 'marionete') defeatPuppet(w, e);
    else spawnDrops(w, e);
  }
}

/**
 * How far a creature is from a point, for the range of what aims at it: to its centre, but to the edge of the
 * body for a boss, who is too big to be reached otherwise.
 */
export function reach(e: Enemy, from: Vec): number {
  const distance = Math.hypot(e.pos.x - from.x, e.pos.z - from.z);
  return isBoss(e.kind) ? distance - ENEMIES[e.kind].radius : distance;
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
  return CLASSES[w.player.classId].damageTaken * shield * (1 - bonus(w.player, 'guard'));
}

/** One blow on the hero, after every defence. contact: the touch of a creature, that the socks soften. */
export function hurtHero(w: World, damage: number, contact = false, source = '?'): void {
  const { player } = w;
  if (player.hp <= 0) return;
  const amount = damage * damageTaken(w) * (contact ? 1 - bonus(player, 'contactGuard') : 1);
  player.hp = Math.max(0, player.hp - amount);
  w.events.push({ type: 'playerHit', amount, source });
}

/**
 * A blow of Dona Fiapo: a share of the maximum life, whatever the class. None lands right after another, so a
 * moment of being caught is one mistake.
 */
export function hurtByHer(w: World, share: number, source: string): void {
  if (w.herGrace > 1e-9) return;
  const { maxHp, classId } = w.player;
  w.herGrace = PUPPET.grace;
  // hurtHero takes the class's defence off again.
  hurtHero(w, (share * maxHp) / CLASSES[classId].damageTaken, false, source);
}

/** Multiplies the pace of the basic attack. */
function attackSpeed(w: World): number {
  const gear = 1 + bonus(w.player, 'attackSpeed');
  if (!((w.buffs.ventoAFavor ?? 0) > 0)) return gear;
  const { attackSpeed: base, attackSpeedPerLevel } = SKILLS.ventoAFavor;
  return gear * (base + attackSpeedPerLevel * ((w.player.skills.ventoAFavor ?? 1) - 1));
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
    if (distance > range + radiusOf(e)) return false;
    const turn = Math.atan2(z, x) - aim;
    // A boss is wide: the side of its body counts.
    const half = isBoss(e.kind) ? Math.asin(Math.min(1, radiusOf(e) / distance)) : 0;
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
