import { CARDS, CLASSES, DAMAGE, ENEMIES, HERO, KING, PUPPET, SKILLS } from '../sim/data';
import { CARD_NAMES, KING_NAME, PUPPET_NAME, STAT_NAMES } from '../sim/names';
import type { CardEffect, CardId, Choice, ClassId, SkillId, Stat, World } from '../sim/types';

// What each card says, built from the numbers in data.ts.

/** The classes a player can pick. */
export type Path = Exclude<ClassId, 'aprendiz'>;

const decimal = (value: number) => Number(value.toFixed(2)).toLocaleString('pt-BR');
const percent = (share: number) => `${decimal(share * 100)}%`;
const every = (skill: { cooldown: number }) => `a cada ${decimal(skill.cooldown)} s`;
/** "+1 golpe", "+2 golpes". */
const plus = (count: number, noun: string) => `+${count} ${noun}${count === 1 ? '' : 's'}`;

/** How much stronger the next level hits than this one. */
function moreDamage({ mult, multPerLevel }: { mult: number; multPerLevel: number }, level: number): string {
  return `+${Math.round((multPerLevel / (mult + multPerLevel * (level - 1))) * 100)}% de dano`;
}

/** What each point does now, for the current class. */
function describeStat({ player }: World, stat: Stat): string {
  const main = CLASSES[player.classId].stat === stat;
  const effect: Record<Stat, string> = {
    forca: main ? 'Ataque e skills batem mais forte' : 'Não ajuda a sua classe',
    agilidade: main ? 'Bate mais forte, anda e ataca mais rápido' : 'Anda e ataca mais rápido',
    vigor: `+${HERO.hpPerVigor} de vida máxima`,
    mente: main ? 'Ataque e skills batem mais forte' : 'Não ajuda a sua classe',
    sorte: `+${percent(DAMAGE.critPerSorte)} de chance de crítico`,
  };
  return `${effect[stat]}. Agora:\u00a0${player.stats[stat]}`;
}

/** What learning a skill brings. The ones cast by button come with the class. */
const LEARN: Partial<Record<SkillId, () => string>> = {
  lampejo: () => `Clarão ${every(SKILLS.lampejo)} que fere tudo à sua volta`,
  redemoinho: () => `Giro ${every(SKILLS.redemoinho)} que fere e afasta tudo à sua volta`,
  corteDeVento: () => `Meia-lua ${every(SKILLS.corteDeVento)} que voa e atravessa as criaturas`,
  fagulhas: () => `Rajada de ${SKILLS.fagulhas.hits} golpes ${every(SKILLS.fagulhas)} no alvo mais próximo`,
  vagalumes: () => `${SKILLS.vagalumes.count} luzes giram à sua volta e queimam quem encosta`,
  flechaPerfurante: () => `Flecha forte ${every(SKILLS.flechaPerfurante)} que atravessa a fila inteira`,
  lequeDeFlechas: () => `${SKILLS.lequeDeFlechas.count} flechas abertas em leque ${every(SKILLS.lequeDeFlechas)}`,
};

/** What the next level brings, given the current one. */
const UPGRADE: Record<SkillId, (level: number) => string> = {
  lampejo: (level) => `${moreDamage(SKILLS.lampejo, level)} no clarão`,
  redemoinho: (level) => `${moreDamage(SKILLS.redemoinho, level)} no giro`,
  corteDeVento: (level) => `${moreDamage(SKILLS.corteDeVento, level)} na meia-lua`,
  pancada: (level) => `${moreDamage(SKILLS.pancada, level)} na onda`,
  muralha: (level) => `${moreDamage(SKILLS.muralha, level)} em quem encosta na muralha`,
  fagulhas: () => `${plus(SKILLS.fagulhas.hitsPerLevel, 'golpe')} por rajada`,
  vagalumes: () => plus(SKILLS.vagalumes.countPerLevel, 'vagalume'),
  chuvaDeBrasas: (level) => `${moreDamage(SKILLS.chuvaDeBrasas, level)} em cada brasa`,
  circuloDeVelas: (level) => `${moreDamage(SKILLS.circuloDeVelas, level)} nas velas`,
  flechaPerfurante: (level) => `${moreDamage(SKILLS.flechaPerfurante, level)} na flecha`,
  lequeDeFlechas: (level) =>
    `${plus(SKILLS.lequeDeFlechas.countPerLevel, 'flecha')} e ${moreDamage(SKILLS.lequeDeFlechas, level)} em cada`,
  tempestadeDeFlechas: (level) => `${moreDamage(SKILLS.tempestadeDeFlechas, level)} em cada flecha`,
  ventoAFavor: (level) => {
    const { attackSpeed, attackSpeedPerLevel } = SKILLS.ventoAFavor;
    return `Com o vento, ataca ${Math.round((attackSpeed + attackSpeedPerLevel * level - 1) * 100)}% mais rápido`;
  },
};

/** The line under the name of an attribute or skill. */
export function describe(w: World, { id, kind }: Choice): string {
  const key = id.split(':')[1];
  if (kind === 'stat') return describeStat(w, key as Stat);
  if (kind === 'skill') return LEARN[key as SkillId]?.() ?? '';
  return UPGRADE[key as SkillId]?.(w.player.skills[key as SkillId] ?? 1) ?? '';
}

/** How each class plays, in one line. */
export function describeClass(classId: Path): string {
  const { damageTaken } = CLASSES[classId];
  return {
    espadachim: `Corta vários de uma vez, bem de perto, e recebe ${percent(1 - damageTaken)} menos dano`,
    mago: 'Queima de longe: brasas em um alvo e fogo no grupo',
    arqueiro: 'Atira de mais longe, com flechas que atravessam a horda',
  }[classId];
}

/** What happens to the points of Força when changing to a class. */
export function describePoints({ player }: World, classId: Path): string {
  const { stat } = CLASSES[classId];
  const points = player.stats.forca - HERO.startingStat;
  if (points === 0) return `${STAT_NAMES[stat]} fortalece tudo o que você faz`;
  const force = points === 1 ? '1 ponto de Força' : `${points} pontos de Força`;
  return stat === 'forca' ? `Mantém ${force}` : `${force} ${points === 1 ? 'vira' : 'viram'} ${STAT_NAMES[stat]}`;
}

/** "o dobro", "o triplo" or "4 vezes". */
const times = (value: number) => ({ 2: 'o dobro', 3: 'o triplo' })[value] ?? `${decimal(value)} vezes`;

const CARD_TEXTS: Record<keyof CardEffect, (value: number) => string> = {
  maxHp: (value) => `+${value} de vida máxima`,
  // Less than 1 by kill is told the other way round.
  lifeOnKill: (value) =>
    value < 1
      ? `Recupera 1 de vida a cada ${decimal(1 / value)} criaturas derrotadas`
      : `Recupera ${decimal(value)} de vida a cada criatura derrotada`,
  moveSpeed: (value) => `Anda ${percent(value)} mais rápido`,
  attackSpeed: (value) => `Ataca ${percent(value)} mais rápido`,
  damage: (value) => `+${percent(value)} de dano`,
  guard: (value) => `Recebe ${percent(value)} menos dano`,
  critMultiplier: (value) =>
    // "de o dobro" is written "do dobro".
    `O golpe crítico vale ${times(DAMAGE.critMultiplier + value)} em vez ${times(DAMAGE.critMultiplier).replace(/^o /, 'do ')}`,
  critChance: (value) => `+${percent(value)} de chance de golpe crítico`,
  regen: (value) => `Recupera ${decimal(value)} de vida por segundo`,
  contactGuard: (value) => `Recebe ${percent(value)} menos dano de toque`,
  haste: (value) => `Skills recarregam ${percent(value)} mais rápido`,
  xpGain: (value) => `+${percent(value)} de experiência`,
};

/** What a card does while equipped. */
export function describeCard(card: CardId): string {
  return (Object.entries(CARDS[card].effect) as [keyof CardEffect, number][])
    .map(([effect, value]) => CARD_TEXTS[effect](value))
    .join('. ');
}

/** Where to look for a card not found yet. */
export function hintCard(card: CardId): string {
  const { from, golden } = CARDS[card];
  if (from === 'rei') return `Às vezes cai do ${KING_NAME}, que chega aos ${KING.arriveAt / 60} min.`;
  if (from === 'marionete') return `Às vezes cai da ${PUPPET_NAME}, que chega aos ${PUPPET.arriveAt / 60} min.`;
  const creature = CARD_NAMES[(Object.keys(CARDS) as CardId[]).find((id) => CARDS[id].from === from && !CARDS[id].golden)!];
  const name = creature.replace('Carta ', '');
  const minute = ENEMIES[from].unlockAt / 60;
  const when = minute ? `, que aparece depois de ${decimal(minute)} min` : '';
  return `${golden ? 'Muito raramente' : 'Às vezes'} cai de um ${name}${when}.`;
}
