import { describe, expect, it } from 'vitest';
import { playMatch } from '../scripts/autoplayer';
import { damageRoll } from '../src/sim/combat';
import { findCard } from '../src/sim/cards';
import { FORGE } from '../src/sim/data';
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

// Taken with the game of commit 60b4e1a, before there was any gear.
describe('sem nada comprado a partida é a mesma de antes da vila', () => {
  it.each<[number, ClassId, CardId[], object]>([
    [3, 'espadachim', [], {
      time: 322.23333333336893, baseLevel: 14, classLevel: 17, classTenAt: 123.18333333332762,
      classFifteenAt: 237.96666666674818, kills: 1022, maxHit: 1738, won: false, cardsFound: 0, kingFight: null,
    }],
    [5, 'mago', ['relojim', 'novelo'], {
      time: 587.5833333331276, baseLevel: 18, classLevel: 21, classTenAt: 146.40000000000865,
      classFifteenAt: 248.90000000009022, kills: 3109, maxHit: 1682, won: false, cardsFound: 3,
      kingBeaten: true, kingFight: 71.16666666660194,
    }],
    [7, 'arqueiro', ['bulimDourado', 'bulim', 'rei'], {
      time: 544.8666666664998, baseLevel: 17, classLevel: 20, classTenAt: 122.03333333332769,
      classFifteenAt: 250.5666666667582, kills: 2676, maxHit: 4802, won: false, cardsFound: 3,
      kingBeaten: false, kingFight: 64.86666666660767,
    }],
  ])('semente %i, %s', (seed, classId, cards, before) => {
    expect(playMatch(seed, classId, cards)).toMatchObject(before);
  }, 60_000);
});
