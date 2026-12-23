import { CARDS } from '../sim/data';
import type { CardId } from '../sim/types';

/** The picture of a card, as inline SVG. The ones not found yet are only a silhouette. */
export function cardArt(card: CardId, found: boolean): string {
  const { golden } = CARDS[card];
  const paper = !found ? '#8c9a86' : golden ? '#f2c14e' : '#f7e8c8';
  return `<svg class="card-art" viewBox="0 0 200 280" aria-hidden="true">
    <rect x="4" y="4" width="192" height="272" rx="16" fill="${paper}" stroke="#2a1420" stroke-width="6"/>
  </svg>`;
}
