import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import type { ItemId } from '../src/sim/types';
import { describeItem } from '../src/view/itemtext';

const ids = Object.keys(ITEMS) as ItemId[];
const decimal = (value: number) => Number(value.toFixed(2)).toLocaleString('pt-BR');

/** Every number of an effect, however deep. The width of the skates' trail is only seen. */
const numbers = (value: object, path = ''): [string, number][] =>
  Object.entries(value).flatMap(([key, v]) =>
    typeof v === 'number' ? [[path + key, v] as [string, number]] : numbers(v as object, `${key}.`),
  ).filter(([key]) => key !== 'trail.radius');

/** A share is written as a percentage. */
const written = (text: string, value: number) =>
  text.includes(decimal(value)) || text.includes(`${decimal(value * 100)}%`);

describe('o que cada item faz', () => {
  it('cobre os 15 itens', () => expect(ids).toHaveLength(15));

  it('diz em cada um dos 3 níveis os números da regra', () => {
    for (const id of ids) {
      for (const level of [1, 2, 3]) {
        const text = describeItem(id, level);
        expect(text, id).toMatch(/^[\p{Lu}+]/u);
        expect(text).not.toMatch(/undefined|NaN| de \S+ para /);
        for (const [key, value] of numbers(ITEMS[id].levels[level - 1])) {
          expect(written(text, value), `${id} ${level} ${key}: ${text}`).toBe(true);
        }
      }
      expect(new Set([1, 2, 3].map((level) => describeItem(id, level))).size, id).toBe(3);
    }
  });

  it('os Óculos de Lupa dizem quantos o golpe alcança', () => {
    for (const level of [1, 2, 3]) {
      expect(describeItem('oculosDeLupa', level)).toContain(`alvos: até ${ITEMS.oculosDeLupa.levels[level - 1].lupa!.most}`);
    }
  });

  it('numa melhoria mostra de que valor para qual', () => {
    for (const id of ids) {
      for (const level of [2, 3]) {
        const text = describeItem(id, level, level - 1);
        expect(text, id).toMatch(/de \S+ para \S+/i);
        for (const [key, value] of numbers(ITEMS[id].levels[level - 1])) {
          expect(written(text, value), `${id} ${level} ${key}: ${text}`).toBe(true);
        }
      }
    }
    const { chapeuDeDedal, coleteAcolchoado, dedeiras } = ITEMS;
    const percent = (share: number) => `${decimal(share * 100)}%`;
    expect(describeItem('chapeuDeDedal', 2, 1)).toBe(
      `Recebe de ${percent(chapeuDeDedal.levels[0].guard!)} para ${percent(chapeuDeDedal.levels[1].guard!)} menos dano`,
    );
    expect(describeItem('coleteAcolchoado', 3, 2)).toBe(
      `De +${coleteAcolchoado.levels[1].maxHp} para +${coleteAcolchoado.levels[2].maxHp} de vida máxima`,
    );
    // The Rei's parcel may jump two levels.
    expect(describeItem('dedeiras', 3, 1)).toBe(
      `Ataca de ${percent(dedeiras.levels[0].attackSpeed!)} para ${percent(dedeiras.levels[2].attackSpeed!)} mais rápido`,
    );
  });
});
