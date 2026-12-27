import { describe, expect, it } from 'vitest';
import { playMatch } from '../scripts/autoplayer';
import { damageRoll } from '../src/sim/combat';
import { findCard } from '../src/sim/cards';
import { FORGE, SLOT_PRICES } from '../src/sim/data';
import type { CardId, ClassId, Gear } from '../src/sim/types';
import { createWorld } from '../src/sim/world';

const NONE = { espadachim: 0, mago: 0, arqueiro: 0 };
const gear = (over: Partial<Gear> = {}): Gear => ({ slots: 2, weapons: NONE, ...over });
const FOUR: CardId[] = ['bulim', 'novelo', 'relojim', 'rei'];

/** The same roll with a hero of a class, with and without gear. */
function blow(classId: ClassId, worn?: Gear): number {
  const w = createWorld(1, [], worn);
  w.player.classId = classId;
  return damageRoll(w, 100, 'forca').amount;
}

describe('o que se compra na vila', () => {
  it('sem compras o herói tem 2 espaços e arma +0', () => {
    const { player } = createWorld(1, FOUR);
    expect([player.slots, player.weapons, player.cards]).toEqual([2, NONE, ['bulim', 'novelo']]);
  });

  it('com 4 espaços as 4 cartas valem, e uma achada ocupa o espaço livre', () => {
    expect(createWorld(1, FOUR, gear({ slots: 4 })).player.cards).toEqual(FOUR);
    const w = createWorld(1, ['bulim', 'novelo'], gear({ slots: 3 }));
    findCard(w, 'relojim');
    findCard(w, 'rei');
    expect(w.player.cards).toEqual(['bulim', 'novelo', 'relojim']);
  });

  it('cada nível da arma soma dano só na classe dela', () => {
    const worn = gear({ weapons: { espadachim: 0, mago: 10, arqueiro: 4 } });
    for (const classId of ['aprendiz', 'espadachim'] as const) expect(blow(classId, worn)).toBe(blow(classId));
    expect(blow('mago', worn) / blow('mago')).toBeCloseTo(1 + 10 * FORGE.damagePerLevel, 2);
    expect(blow('arqueiro', worn) / blow('arqueiro')).toBeCloseTo(1 + 4 * FORGE.damagePerLevel, 2);
  });

  it('o que vem de fora é conferido', () => {
    const odd = { slots: 99, weapons: { mago: -3, arqueiro: 2.9, espadachim: 'x' } } as unknown as Gear;
    const { player } = createWorld(1, [], odd);
    expect([player.slots, player.weapons]).toEqual([4, { espadachim: 0, mago: 0, arqueiro: 2 }]);
    const high = createWorld(1, [], { slots: NaN, weapons: { ...NONE, mago: 40 } }).player;
    expect([high.slots, high.weapons.mago]).toEqual([2, FORGE.maxLevel]);
    expect(createWorld(1, [], {} as Gear).player.slots).toBe(2);
  });
});

// Taken with no gear and no parcel taken, with the creatures and the balance of the torn deck, the bosses that come back and the match of 15 minutes. It guards against
// a change to the match that nobody meant: record it again only after one that was.
describe('sem nada comprado a partida não muda sem se perceber', () => {
  it.each<[number, ClassId, CardId[], object]>([
    [3, 'espadachim', [], {
      time: 366.49999999999534, baseLevel: 16, classLevel: 19, classTenAt: 121.41666666666106,
      classFifteenAt: 209.5500000000589, kills: 1221, maxHit: 2958, won: false, cardsFound: 2,
      kingBeaten: false, kingFight: null,
    }],
    [6, 'mago', ['relojim', 'novelo'], {
      time: 900.0166666661768, baseLevel: 22, classLevel: 25, classTenAt: 109.03333333332843,
      classFifteenAt: 201.9166666667195, kills: 5396, maxHit: 3168, won: true, cardsFound: 5,
      kingBeaten: true, kingFight: 74.93333333326518,
    }],
    [7, 'arqueiro', ['bulimDourado', 'bulim', 'rei'], {
      time: 484.2666666665549, baseLevel: 18, classLevel: 21, classTenAt: 112.68333333332822,
      classFifteenAt: 202.10000000005297, kills: 2247, maxHit: 4324, won: false, cardsFound: 0,
      kingBeaten: false, kingFight: 4.266666666662786,
    }],
  ])('semente %i, %s', (seed, classId, cards, before) => {
    expect(playMatch(seed, classId, cards, undefined, { parcels: false })).toMatchObject(before);
  }, 60_000);
});

describe('o preço de tudo', () => {
  /** Expected price of going from +0 to `top`, failures counted. */
  function expected(price: number[], top: number): number {
    let total = 0;
    let last = 0;
    for (let level = 0; level < top; level++) {
      // A failure above the safe level has the level below to climb again.
      const fall = level > FORGE.safeLevel ? (1 - FORGE.chance[level]) * last : 0;
      last = (price[level] + fall) / FORGE.chance[level];
      total += last;
    }
    return total;
  }
  // What a match gives at least: measured with the auto-player.
  const MATCH = 850;

  it('a primeira melhoria cabe na primeira partida, e +4 leva de 3 a 5', () => {
    expect(FORGE.sucata[0]).toBeLessThanOrEqual(MATCH / 2);
    const matches = Math.ceil(expected(FORGE.sucata, FORGE.safeLevel) / MATCH);
    expect(matches).toBeGreaterThanOrEqual(3);
    expect(matches).toBeLessThanOrEqual(5);
  });

  it('uma classe no máximo, com os 4 espaços, leva de 25 a 45 partidas', () => {
    const slots = SLOT_PRICES.reduce((sum, p) => sum + p.sucata, 0);
    const matches = (expected(FORGE.sucata, FORGE.maxLevel) + slots) / MATCH;
    expect(matches).toBeGreaterThan(25);
    expect(matches).toBeLessThan(45);
  });

  it('os retalhos não seguram: cabem nas cartas repetidas das partidas que a sucata pede', () => {
    const slots = SLOT_PRICES.reduce((sum, p) => sum + p.retalhos, 0);
    // At least 4 retalhos a match over some 34, less the first copy of each card (28), which is kept.
    expect(expected(FORGE.retalhos, FORGE.maxLevel) + slots).toBeLessThan(34 * 4 - 28);
  });
});
