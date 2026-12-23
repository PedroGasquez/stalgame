import type { CardId, ClassId, Fighter, SkillId, Stat } from './types';

// Names the player reads, the same everywhere.

export const CLASS_NAMES: Record<ClassId, string> = {
  aprendiz: 'Aprendiz',
  espadachim: 'Espadachim',
  mago: 'Mago',
  arqueiro: 'Arqueiro',
};

export const STAT_NAMES: Record<Stat, string> = {
  forca: 'Força',
  agilidade: 'Agilidade',
  vigor: 'Vigor',
  mente: 'Mente',
  sorte: 'Sorte',
};

export const SKILL_NAMES: Record<SkillId, string> = {
  lampejo: 'Lampejo',
  redemoinho: 'Redemoinho',
  corteDeVento: 'Corte de Vento',
  pancada: 'Pancada no Chão',
  muralha: 'Muralha de Pano',
  fagulhas: 'Fagulhas',
  vagalumes: 'Vagalumes',
  chuvaDeBrasas: 'Chuva de Brasas',
  circuloDeVelas: 'Círculo de Velas',
  flechaPerfurante: 'Flecha Perfurante',
  lequeDeFlechas: 'Leque de Flechas',
  tempestadeDeFlechas: 'Tempestade de Flechas',
  ventoAFavor: 'Vento a Favor',
};

export const CARD_NAMES: Record<CardId, string> = {
  bulim: 'Carta Bulim',
  bulimDourado: 'Carta Bulim Dourado',
  novelo: 'Carta Novelo',
  noveloDourado: 'Carta Novelo Dourado',
  relojim: 'Carta Relojim',
  relojimDourado: 'Carta Relojim Dourado',
  rei: 'Carta Rei Guarda-Roupa',
};

export const KING_NAME = 'Rei Guarda-Roupa';

/** The weapon of each class, the one the forge improves. */
export const WEAPON_NAMES: Record<Fighter, string> = {
  espadachim: 'Espada de Alfaiate',
  mago: 'Cajado da Lanterna',
  arqueiro: 'Arco de Varal',
};
