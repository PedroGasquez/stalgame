import { describe, expect, it } from 'vitest';
import { damageRoll, hitEnemy, updateBasicAttack } from '../src/sim/combat';
import { BASIC_ATTACK, CARD_CHANCE, DROPS } from '../src/sim/data';
import { dropItem, spawnDrops, updateDrops } from '../src/sim/drops';
import { spawnEnemy } from '../src/sim/enemies';
import type { CardId, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

function world(cards: CardId[] = []): World {
  const w = createWorld(1, cards);
  w.enemies.length = 0;
  return w;
}

const cardsOnGround = (w: World) => w.drops.filter((d) => d.kind === 'carta');
const found = (w: World) => w.events.filter((e) => e.type === 'cardFound');
const lay = (w: World, card: CardId, x: number) => dropItem(w, 'carta', 0, { x, z: 0 }, card);

describe('cartas no chão', () => {
  it('cada morte sorteia a dourada e a comum da espécie', () => {
    for (const [kind, golden, common] of [
      ['bulim', 'bulimDourado', 'bulim'],
      ['novelo', 'noveloDourado', 'novelo'],
      ['relojim', 'relojimDourado', 'relojim'],
    ] as const) {
      const w = world();
      // drop angle, no sucata, no potion, golden, common
      const rolls = [0, 0.99, 0.99, CARD_CHANCE.golden / 2, CARD_CHANCE.common / 2];
      w.rng = () => rolls.shift()!;
      spawnDrops(w, spawnEnemy(w, kind, { x: 10, z: 0 }));
      expect(cardsOnGround(w).map((d) => d.card)).toEqual([golden, common]);
      expect(w.events.filter((e) => e.type === 'cardDrop').map((e) => e.card)).toEqual([golden, common]);
    }
  });

  it('a chance é a da tabela', () => {
    const w = world();
    const rolls = [0, 0.99, 0.99, CARD_CHANCE.golden, CARD_CHANCE.common];
    w.rng = () => rolls.shift()!;
    spawnDrops(w, spawnEnemy(w, 'bulim', { x: 10, z: 0 }));
    expect(cardsOnGround(w)).toEqual([]);
  });

  it('o ímã não puxa a carta: só chegando perto', () => {
    const w = world();
    lay(w, 'novelo', DROPS.magnetRadius - 0.5);
    for (let i = 0; i < 600; i++) updateDrops(w, DT);
    expect(w.drops).toMatchObject([{ pulled: false, pos: { x: DROPS.magnetRadius - 0.5, z: 0 } }]);
    w.player.pos.x = w.drops[0].pos.x - DROPS.cardPickupRadius;
    updateDrops(w, DT);
    expect(w.drops).toEqual([]);
    expect(found(w)).toEqual([{ type: 'cardFound', card: 'novelo', equipped: true }]);
  });

  it('com o chão cheio, a carta mais velha não sai', () => {
    const w = world();
    lay(w, 'bulim', 30);
    for (let i = 0; i < DROPS.maxOnGround + 20; i++) dropItem(w, 'xp', 1, { x: 40, z: 0 });
    expect(cardsOnGround(w)).toHaveLength(1);
    expect(w.drops).toHaveLength(DROPS.maxOnGround);
    expect(w.player.cards).toEqual([]);
  });

  it('um chão só de cartas não perde nenhuma', () => {
    const w = world();
    for (let i = 0; i <= DROPS.maxOnGround; i++) lay(w, 'bulim', 30);
    expect(cardsOnGround(w)).toHaveLength(DROPS.maxOnGround + 1);
  });
});

describe('encaixar', () => {
  it('encaixa até 2, inclusive repetida; a terceira não entra', () => {
    const w = world();
    for (let i = 0; i < 3; i++) lay(w, 'bulim', 0);
    updateDrops(w, DT);
    expect(w.player.cards).toEqual(['bulim', 'bulim']);
    expect(found(w).map((e) => e.equipped)).toEqual([true, true, false]);
    expect(w.player).toMatchObject({ maxHp: 170, hp: 170 });
  });

  it('a partida começa com os efeitos ligados', () => {
    expect(createWorld(1, ['bulim']).player).toMatchObject({ maxHp: 140, hp: 140 });
    expect(createWorld(1, ['bulim', 'bulim', 'bulim']).player.cards).toHaveLength(2);
  });

  it('mesma semente e mesmas cartas, mesma partida', () => {
    const run = () => {
      const w = createWorld(9, ['noveloDourado', 'bulimDourado']);
      for (let i = 0; i < 900; i++) step(w, { ...still, move: { x: 1, z: 0 } }, DT);
      const { rng: _, ...state } = w;
      return JSON.stringify(state);
    };
    expect(run()).toBe(run());
  });
});

describe('efeitos', () => {
  it('Bulim Dourado recupera 1 de vida por morte, sem passar do máximo', () => {
    const w = world(['bulimDourado', 'bulimDourado']);
    w.player.hp = 50;
    hitEnemy(w, spawnEnemy(w, 'bulim', { x: 9, z: 0 }), 100, 'forca');
    expect(w.player.hp).toBe(52);
    w.player.hp = w.player.maxHp - 1;
    hitEnemy(w, spawnEnemy(w, 'bulim', { x: 9, z: 0 }), 100, 'forca');
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('Novelo anda 8% mais rápido', () => {
    const w = world(['novelo']);
    step(w, { ...still, move: { x: 1, z: 0 } }, 1);
    expect(w.player.pos.x).toBeCloseTo(5 * 1.02 * 1.08, 5);
  });

  it('Novelo Dourado ataca 20% mais rápido', () => {
    const w = world(['noveloDourado']);
    const e = spawnEnemy(w, 'bulim', { x: 3, z: 0 });
    e.hp = 1e9;
    let attacks = 0;
    for (let i = 0; i < 60 / DT; i++) {
      w.events.length = 0;
      updateBasicAttack(w, DT);
      attacks += w.events.filter((event) => event.type === 'attack').length;
    }
    const interval = BASIC_ATTACK.interval * (1 - BASIC_ATTACK.reductionPerAgilidade);
    expect(attacks).toBeCloseTo((60 * 1.2) / interval, -0.5);
  });

  it('Relojim dá 10% de dano e o dourado faz o crítico valer o triplo', () => {
    const roll = (cards: CardId[], chance: number) => {
      const w = world(cards);
      w.player.baseLevel = 20;
      const rolls = [0.5, chance];
      w.rng = () => rolls.shift()!;
      return damageRoll(w, 1, 'forca').amount;
    };
    expect(roll(['relojim'], 0.99) / roll([], 0.99)).toBeCloseTo(1.1, 2);
    expect(roll(['relojimDourado'], 0)).toBe(roll([], 0.99) * 3);
  });
});
