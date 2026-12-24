import type { CardId, ClassId, EchoKind, Fighter, HordeKind, ItemId, ItemPlace, SkillId, Stat } from './types';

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

export const PLACE_NAMES: Record<ItemPlace, string> = {
  cabeca: 'Cabeça',
  corpo: 'Corpo',
  maos: 'Mãos',
  pes: 'Pés',
  amuleto: 'Amuleto',
};

export const ITEM_NAMES: Record<ItemId, string> = {
  chapeuDeDedal: 'Chapéu de Dedal',
  toucaDeDormir: 'Touca de Dormir',
  oculosDeLupa: 'Óculos de Lupa',
  coleteAcolchoado: 'Colete Acolchoado',
  capaDeCortina: 'Capa de Cortina',
  aventalDeBolsos: 'Avental de Bolsos',
  luvasDeForno: 'Luvas de Forno',
  dedeiras: 'Dedeiras',
  luvaDeIma: 'Luva de Ímã',
  botasDeFeltro: 'Botas de Feltro',
  meiasGrossas: 'Meias Grossas',
  patinsDeCarretel: 'Patins de Carretel',
  botaoDaSorte: 'Botão da Sorte',
  relogioDeBolso: 'Relógio de Bolso',
  agulhaDourada: 'Agulha Dourada',
};

export const CARD_NAMES: Record<CardId, string> = {
  bulim: 'Carta Bulim',
  bulimDourado: 'Carta Bulim Dourado',
  novelo: 'Carta Novelo',
  noveloDourado: 'Carta Novelo Dourado',
  relojim: 'Carta Relojim',
  relojimDourado: 'Carta Relojim Dourado',
  valete: 'Carta Valete Rasgado',
  valeteDourado: 'Carta Valete Rasgado Dourado',
  lebre: 'Carta Lebre Remendada',
  lebreDourada: 'Carta Lebre Remendada Dourada',
  sopeira: 'Carta Sopeira de Garfos',
  sopeiraDourada: 'Carta Sopeira de Garfos Dourada',
  marionete: 'Carta Dona Fiapo',
  rei: 'Carta Rei Guarda-Roupa',
};

export const CREATURE_NAMES: Record<HordeKind, string> = {
  bulim: 'Bulim',
  novelo: 'Novelo',
  relojim: 'Relojim',
  valete: 'Valete Rasgado',
  lebre: 'Lebre Remendada',
  sopeira: 'Sopeira de Garfos',
};

export const KING_NAME = 'Rei Guarda-Roupa';
export const PUPPET_NAME = 'Dona Fiapo';
/** The bosses that came back. */
export const ECHO_NAMES: Record<EchoKind, string> = { fiapoDesfiada: 'Dona Fiapo Desfiada', reiDesmontado: 'Rei Desmontado' };
export const CHAMPION_NAME = 'Campeão';

/** The five steps of the streak, from tier 1. */
export const STREAK_NAMES = ['Embalo', 'Alinhavo', 'Costura Solta', 'Vendaval de Retalhos', 'Lenda do Sótão'];

/** The weapon of each class, the one the forge improves. */
export const WEAPON_NAMES: Record<Fighter, string> = {
  espadachim: 'Espada de Alfaiate',
  mago: 'Cajado da Lanterna',
  arqueiro: 'Arco de Varal',
};
