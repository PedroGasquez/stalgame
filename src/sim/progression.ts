import { CLASSES, HERO, LEVELING } from './data';
import { CLASS_NAMES, SKILL_NAMES, STAT_NAMES } from './names';
import type { Choice, ClassId, SkillId, Stat, World } from './types';

type PendingKind = World['pendingKinds'][number];

/** In the order the player sees them. */
const NEW_CLASSES: ClassId[] = ['espadachim', 'mago', 'arqueiro'];

/** Attributes that do nothing but scale damage, so only the classes built on them use them. */
const DAMAGE_STATS: Stat[] = ['forca', 'mente'];

export function baseXpToNext(level: number): number {
  return Math.round(LEVELING.baseXp * LEVELING.baseGrowth ** (level - 1));
}

export function classXpToNext(level: number): number {
  return Math.round(LEVELING.classXp * LEVELING.classGrowth ** (level - 1));
}

const uses = (classId: ClassId, stat: Stat) =>
  !DAMAGE_STATS.includes(stat) || CLASSES[classId].stat === stat;

/** One option per attribute the class uses. */
const statChoices = (classId: ClassId): Choice[] =>
  (Object.keys(STAT_NAMES) as Stat[])
    .filter((stat) => uses(classId, stat))
    .map((stat) => ({ id: `stat:${stat}`, kind: 'stat', label: `${STAT_NAMES[stat]} +1` }));

/** One option per automatic skill of the class still to learn. */
const learnChoices = ({ player }: World): Choice[] =>
  CLASSES[player.classId].autos
    .filter((id) => player.skills[id] === undefined)
    .map((id) => ({ id: `skill:${id}`, kind: 'skill', label: `Aprender ${SKILL_NAMES[id]}` }));

/** Distinct random options among new skills, upgrades and attributes. */
function classLevelChoices(w: World): Choice[] {
  const { classId, skills } = w.player;
  const pool = [...statChoices(classId), ...learnChoices(w)];
  for (const [id, level] of Object.entries(skills) as [SkillId, number][]) {
    if (level >= LEVELING.maxSkillLevel) continue;
    pool.push({
      id: `upgrade:${id}`,
      kind: 'upgrade',
      label: `${SKILL_NAMES[id]} nv. ${level + 1}`,
    });
  }
  // With no skill left to learn or upgrade, only attributes remain in the pool.
  return Array.from(
    { length: LEVELING.classChoices },
    () => pool.splice(Math.floor(w.rng() * pool.length), 1)[0],
  );
}

function choicesFor(w: World, kind: PendingKind): Choice[] {
  switch (kind) {
    case 'attribute':
      return statChoices(w.player.classId);
    case 'class':
      return NEW_CLASSES.map((id) => ({ id: `class:${id}`, kind: 'class', label: `Virar ${CLASS_NAMES[id]}` }));
    case 'classSkill':
      return learnChoices(w);
    case 'classLevel':
      return classLevelChoices(w);
    case 'item':
      return [];
  }
}

function queue(w: World, kind: PendingKind): void {
  w.pendingKinds.push(kind);
  w.pending.push(choicesFor(w, kind));
}

function grantSecondButton({ player }: World): void {
  const second = CLASSES[player.classId].buttons[1];
  if (!second || player.classLevel < LEVELING.secondButtonAtClassLevel) return;
  player.skills[second] ??= 1;
}

function gainBaseLevels(w: World): void {
  const { player } = w;
  while (player.baseXp >= baseXpToNext(player.baseLevel)) {
    player.baseXp -= baseXpToNext(player.baseLevel);
    player.baseLevel++;
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * LEVELING.baseHeal);
    w.events.push({ type: 'levelUp', track: 'base' });
    queue(w, 'attribute');
  }
}

function gainClassLevels(w: World): void {
  const { player } = w;
  while (player.classXp >= classXpToNext(player.classLevel)) {
    player.classXp -= classXpToNext(player.classLevel);
    player.classLevel++;
    w.events.push({ type: 'levelUp', track: 'class' });
    grantSecondButton(w);
    queue(w, player.classLevel === LEVELING.changeAtClassLevel ? 'class' : 'classLevel');
  }
}

/** Adds XP to both tracks. A finished match no longer changes. */
export function gainXp(w: World, amount: number): void {
  if (w.status === 'won' || w.status === 'lost') return;
  w.player.baseXp += amount;
  w.player.classXp += amount;
  gainBaseLevels(w);
  gainClassLevels(w);
  if (w.pending.length) w.status = 'choosing';
}

function changeClass(w: World, classId: ClassId): void {
  const { player } = w;
  const { stat: main, buttons } = CLASSES[classId];
  player.classId = classId;
  w.events.push({ type: 'classChange', classId, pos: { ...player.pos } });
  for (const stat of DAMAGE_STATS) {
    if (uses(classId, stat)) continue;
    player.stats[main] += player.stats[stat] - HERO.startingStat;
    player.stats[stat] = HERO.startingStat;
  }
  player.skills[buttons[0]] = 1;
  grantSecondButton(w);
  // Ahead of everything already waiting.
  w.pendingKinds.unshift('classSkill');
  w.pending.unshift(choicesFor(w, 'classSkill'));
}

function apply(w: World, { id }: Choice): void {
  const { player } = w;
  const [type, key] = id.split(':');
  if (type === 'class') {
    changeClass(w, key as ClassId);
  } else if (type === 'stat') {
    player.stats[key as Stat]++;
    if (key === 'vigor') {
      player.maxHp += HERO.hpPerVigor;
      player.hp += HERO.hpPerVigor;
    }
  } else {
    const skill = key as SkillId;
    player.skills[skill] = (player.skills[skill] ?? 0) + 1;
  }
}

/**
 * Applies pending[0][index] and moves on to the next entry. It happens between steps, so after a
 * valid choice w.events holds what it produced and nothing else: read it right away.
 */
export function choose(w: World, index: number): void {
  const choice = w.pending[0]?.[index];
  if (w.status !== 'choosing' || !choice) return;
  w.events.length = 0;
  w.pending.shift();
  w.pendingKinds.shift();
  apply(w, choice);
  // Options made while waiting in the queue may be stale by now.
  if (w.pendingKinds.length) w.pending[0] = choicesFor(w, w.pendingKinds[0]);
  else w.status = 'playing';
}
