import { CLASSES, HERO, LEVEL_PUSH, LEVELING, PARCELS, STREAK } from './data';
import { CLASS_NAMES, SKILL_NAMES, STAT_NAMES } from './names';
import { choiceOf, equip, itemChoices } from './items';
import type { Choice, ClassId, ItemId, SkillId, Stat, Vec, World } from './types';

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

/** The items of a parcel. Should they run short, attributes fill the places. */
function parcelChoices(w: World, extra: number, takes: number): Choice[] {
  const choices = itemChoices(w, extra, takes > 1);
  const stats = statChoices(w.player.classId);
  while (choices.length < PARCELS.choices) choices.push(...stats.splice(Math.floor(w.rng() * stats.length), 1));
  return choices;
}

/** extra: the extra levels of the items, only for 'item'. */
function choicesFor(w: World, kind: PendingKind, extra = 0, takes = 1): Choice[] {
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
      return parcelChoices(w, extra, takes);
  }
}

function queue(w: World, kind: PendingKind, extra = 0, takes = 1): void {
  w.pendingKinds.push(kind);
  w.pending.push(choicesFor(w, kind, extra, takes));
}

/** The hero opens a parcel found at pos, whose items come with these extra levels. */
export function openParcel(w: World, pos: Vec, extra: number, takes = 1): void {
  if (w.status === 'won' || w.status === 'lost') return;
  w.events.push({ type: 'parcelOpened', pos: { ...pos }, ...(takes > 1 && { takes }) });
  w.parcelBonus.push(extra);
  w.parcelTakes.push(takes);
  queue(w, 'item', extra, takes);
  w.status = 'choosing';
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
    w.push = { left: LEVEL_PUSH.time, started: false };
    queue(w, 'attribute');
  }
}

function gainClassLevels(w: World): void {
  const { player } = w;
  while (player.classXp >= classXpToNext(player.classLevel)) {
    player.classXp -= classXpToNext(player.classLevel);
    player.classLevel++;
    w.events.push({ type: 'levelUp', track: 'class' });
    w.push = { left: LEVEL_PUSH.time, started: false };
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

function apply(w: World, { id, level }: Choice): void {
  const { player } = w;
  const [type, key] = id.split(':');
  if (type === 'class') {
    changeClass(w, key as ClassId);
  } else if (type === 'item') {
    equip(w, key as ItemId, level!);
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

/** The items left in a parcel, with the levels and replacements of now. */
function retell(w: World, rest: Choice[], extra: number): Choice[] {
  return rest.map((c) => (c.kind === 'item' ? choiceOf(w.player, c.id.slice(5) as ItemId, extra) : c));
}

/**
 * Applies pending[0][index] and moves on to the next entry. It happens between steps, so after a
 * valid choice w.events holds what it produced and nothing else: read it right away.
 */
export function choose(w: World, index: number): void {
  const choice = w.pending[0]?.[index];
  if (w.status !== 'choosing' || !choice) return;
  w.events.length = 0;
  const rest = w.pending.shift()!.filter((c) => c !== choice);
  if (w.pendingKinds[0] === 'item' && w.parcelTakes[0] > 1) {
    w.parcelTakes[0]--;
    apply(w, choice);
    // The others stay, told again: what is held has changed.
    w.pending.unshift(retell(w, rest, w.parcelBonus[0]));
    return;
  }
  if (w.pendingKinds.shift() === 'item') {
    w.parcelBonus.shift();
    w.parcelTakes.shift();
  }
  apply(w, choice);
  // Options made while waiting in the queue may be stale by now.
  if (w.pendingKinds.length) w.pending[0] = choicesFor(w, w.pendingKinds[0], w.parcelBonus[0], w.parcelTakes[0]);
  else w.status = 'playing';
}

/** Defeats in a row: each step of STREAK is told once, and makes every bead of XP worth more. */
export function streakKill(w: World): void {
  const { streak } = w;
  streak.count++;
  streak.left = STREAK.window;
  if (streak.tier >= STREAK.steps.length || streak.count < STREAK.steps[streak.tier]) return;
  streak.tier++;
  w.events.push({ type: 'streakUp', tier: streak.tier, count: streak.count, pos: { ...w.player.pos } });
}

export function updateStreak(w: World, dt: number): void {
  const { streak } = w;
  if (!streak.count) return;
  streak.left -= dt;
  if (streak.left > 0) return;
  if (streak.tier) w.events.push({ type: 'streakEnd', tier: streak.tier, count: streak.count });
  streak.count = streak.tier = streak.left = 0;
}
