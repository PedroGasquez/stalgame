import { CARD_SLOTS, CARDS } from './data';
import type { CardEffect, CardId, EnemyKind, Player, World } from './types';

/** What the equipped cards add to one effect. */
export function cardBonus({ cards }: Player, effect: keyof CardEffect): number {
  let sum = 0;
  for (const card of cards) sum += CARDS[card].effect[effect] ?? 0;
  return sum;
}

export function cardOf(kind: EnemyKind, golden: boolean): CardId {
  return (Object.keys(CARDS) as CardId[]).find((id) => CARDS[id].from === kind && CARDS[id].golden === golden)!;
}

/** The hero takes a card: with a free slot it counts from now on. */
export function findCard(w: World, card: CardId): void {
  const { player } = w;
  const equipped = player.cards.length < CARD_SLOTS;
  if (equipped) {
    player.cards.push(card);
    const hp = CARDS[card].effect.maxHp ?? 0;
    player.maxHp += hp;
    player.hp += hp;
  }
  w.events.push({ type: 'cardFound', card, equipped });
}
