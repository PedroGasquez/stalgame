// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { CARDS, ITEMS } from '../src/sim/data';
import type { CardId, ItemId } from '../src/sim/types';
import { cardArt, cardFace } from '../src/view/cardart';
import { crownIcon, kingFace, noticeIcon, puppetFace } from '../src/view/hudart';
import { FETCHED, itemArt } from '../src/view/itemart';

const IDS = Object.keys(CARDS) as CardId[];

/** The drawing as a page, or an error if it is not well formed. */
function parse(text: string): Document {
  const page = new DOMParser().parseFromString(text, 'image/svg+xml');
  expect(page.querySelector('parsererror')).toBeNull();
  return page;
}
const names = (page: Document) => [...page.querySelectorAll('[id]')].map((element) => element.id);

/** Numbers that each command of a path takes. */
const TAKES: Record<string, number> = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
/** The paths of a drawing that a browser would cut short: with a number missing, or two of them joined. */
function broken(text: string): string[] {
  return [...text.matchAll(/\sd="([^"]*)"/g)].map(([, d]) => d).filter((d) => {
    const pieces = d.match(/[a-z][^a-z]*/gi) ?? [];
    return pieces.join('') !== d.trim() || pieces.some((piece) => {
      const takes = TAKES[piece[0].toUpperCase()];
      const numbers = piece.slice(1).match(/[-+]?(\d+\.?\d*|\.\d+)/g) ?? [];
      const clean = numbers.join('').length === piece.slice(1).replace(/[\s,]/g, '').length;
      return !clean || (takes ? !numbers.length || numbers.length % takes > 0 : numbers.length > 0);
    });
  });
}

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

it('nenhum traço dos desenhos está quebrado', () => {
  const drawings = [
    ...IDS.flatMap((card) => [cardArt(card, true), cardArt(card, false), cardFace(card)]),
    ...FETCHED.map((draw) => draw()),
    ...(['calm', 'mad', 'dizzy'] as const).flatMap((mood) => [kingFace(mood), puppetFace(mood)]),
    ...(['sucata', 'pocao', 'ima', 'carta', 'embrulho'] as const).map(noticeIcon),
    ...(Object.keys(ITEMS) as ItemId[]).map(itemArt),
    crownIcon(),
  ];
  expect(broken('<path d="M0 0H6C5 94 9 929 86z"/>')).toHaveLength(1);
  expect(drawings.flatMap(broken)).toEqual([]);
});
