import { ITEMS } from '../sim/data';
import type { ItemEffect, ItemId } from '../sim/types';

// What each item does, built from the numbers in data.ts.

const decimal = (value: number) => Number(value.toFixed(2)).toLocaleString('pt-BR');
const percent = (share: number) => `${decimal(share * 100)}%`;
const more = (share: number) => `+${percent(share)}`;

/** A number of the item: at this level alone, or "de X para Y" from the level it has now. */
type Value = <T>(read: (effect: T & ItemEffect) => number, write: (value: number) => string) => string;

const LINES: Record<keyof ItemEffect, (v: Value) => string> = {
  maxHp: (v) => `${v((e) => e.maxHp!, (n) => `+${decimal(n)}`)} de vida máxima`,
  lifeOnKill: (v) => `${v((e) => e.lifeOnKill!, decimal)} de vida a cada criatura derrotada`,
  moveSpeed: (v) => `anda ${v((e) => e.moveSpeed!, percent)} mais rápido`,
  attackSpeed: (v) => `ataca ${v((e) => e.attackSpeed!, percent)} mais rápido`,
  damage: (v) => `${v((e) => e.damage!, more)} de dano`,
  guard: (v) => `recebe ${v((e) => e.guard!, percent)} menos dano`,
  critMultiplier: (v) => `${v((e) => e.critMultiplier!, decimal)} a mais no golpe crítico`,
  critChance: (v) => `${v((e) => e.critChance!, more)} de chance de crítico`,
  regen: (v) => `recupera ${v((e) => e.regen!, decimal)} de vida por segundo`,
  contactGuard: (v) => `recebe ${v((e) => e.contactGuard!, percent)} menos dano de quem encosta`,
  haste: (v) => `skills esperam ${v((e) => e.haste!, percent)} menos`,
  xpGain: (v) => `${v((e) => e.xpGain!, more)} de experiência`,
  magnet: (v) => `alcance para puxar itens do chão: ${v((e) => e.magnet!, (n) => `+${decimal(n)}`)}`,
  lupa: (v) =>
    `o golpe crítico também fere quem está perto (raio: ${v((e) => e.lupa!.radius, decimal)} passos; ` +
    `força: ${v((e) => e.lupa!.share, percent)}; alvos: até ${v((e) => e.lupa!.most, decimal)})`,
  recharge: (v) => `cada poção pega encurta a espera das skills: ${v((e) => e.recharge!, percent)}`,
  trail: (v) =>
    `deixa um rastro que fere (força: ${v((e) => e.trail!.mult, percent)} do golpe; ` +
    `duração: ${v((e) => e.trail!.time, decimal)} s)`,
  needle: (v) =>
    `a cada ${v((e) => e.needle!.kills, decimal)} derrotas, um golpe em área ` +
    `(força: ${v((e) => e.needle!.mult, percent)} do golpe; raio: ${v((e) => e.needle!.radius, decimal)} passos)`,
};

/**
 * What an item does at a level. With from, the level worn now, each number that changes
 * says from which value to which.
 */
export function describeItem(id: ItemId, level: number, from?: number): string {
  const { levels } = ITEMS[id];
  const effect = levels[level - 1];
  const value: Value = (read, write) => {
    const next = write(read(effect as never));
    const now = from === undefined ? next : write(read(levels[from - 1] as never));
    return now === next ? next : `de ${now} para ${next}`;
  };
  return (Object.keys(effect) as (keyof ItemEffect)[])
    .map((key) => LINES[key](value))
    .map((line) => line[0].toUpperCase() + line.slice(1))
    .join('. ');
}
