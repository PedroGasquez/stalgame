import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/sim/types';
import { clearingAlpha, DamageNumbers, formatNumber, type NumberItem } from '../src/view/numbers';

type Damage = GameEvent & { type: 'damage' };

const hit = (enemyId: number, amount: number, extra: Partial<Damage> = {}): Damage => ({
  type: 'damage',
  enemyId,
  pos: { x: enemyId, z: 0 },
  amount,
  crit: false,
  ...extra,
});

const shownTotal = (items: NumberItem[]) =>
  items.reduce((sum, item) => sum + Number(item.text.replaceAll('.', '')), 0);

describe('limite de números', () => {
  it('81º número comum soma no mesmo alvo', () => {
    const numbers = new DamageNumbers();
    for (let id = 1; id <= 80; id++) numbers.push(hit(id, 10));
    numbers.push(hit(37, 15));
    const items = numbers.update(0);
    expect(items).toHaveLength(80);
    expect(items.find((item) => item.pos.x === 37)!.text).toBe('25');
    expect(shownTotal(items)).toBe(815);
  });

  it('alvo novo com a tela cheia junta os repetidos, sem perder dano', () => {
    const numbers = new DamageNumbers();
    for (let i = 0; i < 80; i++) numbers.push(hit(1 + (i % 40), 10));
    numbers.push(hit(99, 7));
    const items = numbers.update(0);
    expect(items.length).toBeLessThanOrEqual(80);
    expect(items.some((item) => item.pos.x === 99)).toBe(true);
    expect(shownTotal(items)).toBe(807);
  });

  it('crítico sobrevive ao limite', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(1000, 500, { crit: true }));
    numbers.push(hit(2000, 70, { total: 70 }));
    for (let id = 1; id <= 200; id++) numbers.push(hit(id, 10));
    const items = numbers.update(0);
    expect(items).toHaveLength(80);
    expect(items.filter((item) => item.crit).map((item) => item.text)).toEqual(['500']);
    expect(items.filter((item) => item.combo).map((item) => item.text)).toEqual(['70']);
  });

  it('um comum não tira o lugar de um crítico, e um crítico tira o de um comum', () => {
    const numbers = new DamageNumbers(3);
    for (let id = 1; id <= 3; id++) numbers.push(hit(id, 100, { crit: true }));
    numbers.push(hit(4, 5));
    expect(numbers.update(0).every((item) => item.crit)).toBe(true);

    const mixed = new DamageNumbers(3);
    for (let id = 1; id <= 3; id++) mixed.push(hit(id, 5));
    mixed.push(hit(4, 100, { crit: true }));
    const items = mixed.update(0);
    expect(items).toHaveLength(3);
    expect(items.some((item) => item.crit)).toBe(true);
  });
});

describe('combo', () => {
  it('combo atualiza um único número', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(5, 10, { total: 10 }));
    const [{ key }] = numbers.update(0.1);
    numbers.push(hit(5, 12, { total: 22 }));
    numbers.push(hit(5, 8, { total: 30 }));
    const items = numbers.update(0);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ key, text: '30', combo: true });
  });

  it('o combo segue o novo alvo quando o primeiro morre', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(5, 10, { total: 10 }));
    numbers.push(hit(6, 12, { total: 22 }));
    const items = numbers.update(0);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ text: '22', pos: { x: 6 } });
  });

  it('uma nova rajada começa outro número', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(5, 10, { total: 10 }));
    numbers.push(hit(5, 11, { total: 11 }));
    expect(numbers.update(0).map((item) => item.text)).toEqual(['10', '11']);
  });
});

describe('clareira em volta do herói', () => {
  it('perto do herói o número fica fraco, longe fica inteiro', () => {
    for (const [dx, dy] of [[0, 0], [44, 0], [-44, 54], [0, -54]]) {
      expect(clearingAlpha(dx, dy)).toBeCloseTo(0.2);
    }
    for (const [dx, dy] of [[60, 0], [0, 75], [-60, -75], [400, 10]]) {
      expect(clearingAlpha(dx, dy)).toBe(1);
    }
  });

  it('a passagem é gradual', () => {
    expect(clearingAlpha(52, 0)).toBeGreaterThan(0.3);
    expect(clearingAlpha(52, 0)).toBeLessThan(0.9);
  });
});

describe('texto e tempo', () => {
  it('1248 aparece como 1.248', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(1, 1248));
    expect(numbers.update(0)[0].text).toBe('1.248');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1234567)).toBe('1.234.567');
  });

  it('os números envelhecem e somem', () => {
    const numbers = new DamageNumbers();
    numbers.push(hit(1, 10));
    expect(numbers.update(0.1)[0].age).toBeCloseTo(0.1);
    expect(numbers.update(5)).toHaveLength(0);
  });
});
