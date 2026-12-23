// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { CARDS } from '../src/sim/data';
import type { CardId } from '../src/sim/types';
import { cardArt, cardFace } from '../src/view/cardart';

const IDS = Object.keys(CARDS) as CardId[];

/** The drawing as a page, or an error if it is not well formed. */
function parse(text: string): Document {
  const page = new DOMParser().parseFromString(text, 'image/svg+xml');
  expect(page.querySelector('parsererror')).toBeNull();
  return page;
}
const names = (page: Document) => [...page.querySelectorAll('[id]')].map((element) => element.id);

it('cada carta tem o seu desenho, e a que falta é só um molde', () => {
  const plain = (text: string) => text.replace(/card\d+/g, '');
  const drawings = IDS.flatMap((card) => [plain(cardArt(card, true)), plain(cardArt(card, false))]);
  expect(new Set(drawings).size).toBe(IDS.length * 2);
  for (const card of IDS) {
    // The pattern flattens the creature to a single colour.
    expect(parse(cardArt(card, false)).querySelectorAll('filter')).toHaveLength(1);
    expect(parse(cardArt(card, true)).querySelectorAll('filter')).toHaveLength(0);
  }
});

it('todo desenho encontra as cores que usa, sem dividir nomes com outro da mesma página', () => {
  const taken = new Set<string>();
  for (const card of [...IDS, ...IDS]) {
    for (const found of [true, false]) {
      const text = cardArt(card, found);
      const own = names(parse(text));
      for (const [, used] of text.matchAll(/url\(#([^)]+)\)/g)) expect(own).toContain(used);
      for (const name of own) {
        expect(taken).not.toContain(name);
        taken.add(name);
      }
    }
  }
});

it('o rosto da carta encaixada é bem formado, e só o da dourada pede a borda dourada', () => {
  for (const card of IDS) {
    const face = parse(cardFace(card)).documentElement;
    expect(face.classList.contains('golden')).toBe(CARDS[card].golden);
  }
});
