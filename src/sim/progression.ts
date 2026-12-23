import { HERO, LEVELING } from './data';
import type { Choice, Player, SkillId, Stat, World } from './types';

const STAT_NAMES: Record<Stat, string> = {
  forca: 'Força',
  agilidade: 'Agilidade',
  vigor: 'Vigor',
  mente: 'Mente',
  sorte: 'Sorte',
};

const SKILL_NAMES: Record<SkillId, string> = {
  fagulhas: 'Fagulhas',
  vagalumes: 'Vagalumes',
  chuvaDeBrasas: 'Chuva de Brasas',
  circuloDeVelas: 'Círculo de Velas',
};

type PendingKind = World['pendingKinds'][number];

/** Automatic skills that a class level can teach. */
const LEARNABLE: SkillId[] = ['fagulhas', 'vagalumes'];

export function baseXpToNext(level: number): number {
  return Math.round(LEVELING.baseXp * LEVELING.baseGrowth ** (level - 1));
}

export function classXpToNext(level: number): number {
  return Math.round(LEVELING.classXp * LEVELING.classGrowth ** (level - 1));
}

/** One option per attribute the class uses: Força does nothing for an Acendedora. */
const statChoices = ({ classId }: Player): Choice[] =>
  (Object.keys(STAT_NAMES) as Stat[])
    .filter((stat) => stat !== 'forca' || classId !== 'acendedora')
    .map((stat) => ({ id: `stat:${stat}`, kind: 'stat', label: `${STAT_NAMES[stat]} +1` }));

/** Distinct random options among new skills, upgrades and attributes. */
function classLevelChoices(w: World): Choice[] {
  const { skills } = w.player;
  const pool = statChoices(w.player);
  for (const id of LEARNABLE) {
    if (skills[id] !== undefined) continue;
    pool.push({ id: `skill:${id}`, kind: 'skill', label: `Aprender ${SKILL_NAMES[id]}` });
  }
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
  if (kind === 'attribute') return statChoices(w.player);
  if (kind === 'classLevel') return classLevelChoices(w);
  return [{ id: 'class:acendedora', kind: 'class', label: 'Virar Acendedora' }];
}

function queue(w: World, kind: PendingKind): void {
  w.pendingKinds.push(kind);
  w.pending.push(choicesFor(w, kind));
}

function grantCircle(w: World): void {
  const { player } = w;
  if (player.classId !== 'acendedora' || player.classLevel < LEVELING.circleAtClassLevel) return;
  player.skills.circuloDeVelas ??= 1;
}

function gainBaseLevels(w: World): void {
  const { player } = w;
  while (player.baseXp >= baseXpToNext(player.baseLevel)) {
    player.baseXp -= baseXpToNext(player.baseLevel);
    player.baseLevel++;
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * LEVELING.baseHeal);
    w.events.push({ type: 'levelUp', track: 'base' });
    if (player.baseLevel === LEVELING.classAtBaseLevel) queue(w, 'class');
    queue(w, 'attribute');
  }
}

function gainClassLevels(w: World): void {
  const { player } = w;
  while (player.classXp >= classXpToNext(player.classLevel)) {
    player.classXp -= classXpToNext(player.classLevel);
    player.classLevel++;
    w.events.push({ type: 'levelUp', track: 'class' });
    grantCircle(w);
    // The Aprendiz gets these choices all at once, when changing class.
    if (player.classId !== 'aprendiz') queue(w, 'classLevel');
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

function becomeAcendedora(w: World): void {
  const { player } = w;
  player.classId = 'acendedora';
  player.stats.mente += player.stats.forca - HERO.startingStat;
  player.stats.forca = HERO.startingStat;
  player.skills.chuvaDeBrasas = 1;
  grantCircle(w);
  for (let level = 2; level <= player.classLevel; level++) queue(w, 'classLevel');
}

function apply(w: World, { id }: Choice): void {
  const { player } = w;
  const [type, key] = id.split(':');
  if (type === 'class') {
    becomeAcendedora(w);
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

/** Applies pending[0][index] and moves on to the next entry. */
export function choose(w: World, index: number): void {
  const choice = w.pending[0]?.[index];
  if (w.status !== 'choosing' || !choice) return;
  apply(w, choice);
  w.pending.shift();
  w.pendingKinds.shift();
  // Options made while waiting in the queue may be stale by now.
  if (w.pendingKinds.length) w.pending[0] = choicesFor(w, w.pendingKinds[0]);
  else w.status = 'playing';
}
