// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import { PLACE_NAMES } from '../src/sim/names';
import type { ItemId, ItemPlace } from '../src/sim/types';
import { FETCHED, fetchedOf, itemArt, placeArt } from '../src/view/itemart';

const IDS = Object.keys(ITEMS) as ItemId[];
const PLACES = Object.keys(PLACE_NAMES) as ItemPlace[];

/** The drawing as a page, or an error if it is not well formed. */
function parse(text: string): Document {
  const page = new DOMParser().parseFromString(text.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml');
  expect(page.querySelector('parsererror')).toBeNull();
  return page;
}

it('cada item tem o seu desenho, e cada lugar vazio o seu risco de giz', () => {
  const plain = (text: string) => text.replace(/item\d+/g, '');
  const drawings = [...IDS.map((id) => plain(itemArt(id))), ...PLACES.map((place) => plain(placeArt(place)))];
  expect(new Set(drawings).size).toBe(15 + 5);
  for (const text of drawings) {
    parse(text);
    expect(text).not.toMatch(/NaN|undefined/);
  }
});

it('no campo, cada embrulho e o ímã dourado têm o seu desenho, e a fita dourada diz quantos itens dá', () => {
  const plain = (text: string) => text.replace(/item\d+/g, '');
  const drawings = [
    ...[0, 1].flatMap((value) => [undefined, 2, 3].map((takes) => ({ kind: 'embrulho', value, takes }) as const)),
    { kind: 'imaDourado', value: 0 } as const,
  ].map((drop) => plain(FETCHED[fetchedOf(drop)]()));
  expect(new Set(drawings).size).toBe(FETCHED.length);
  for (const text of drawings) {
    parse(text.replace(' xmlns="http://www.w3.org/2000/svg"', ''));
    expect(text).not.toMatch(/NaN|undefined/);
  }
  /** The pips of the card that hangs from the bow. */
  const pips = (text: string) => text.split('#d8324a').length - 1;
  expect(drawings.map(pips)).toEqual([0, 2, 3, 0, 2, 3, 0]);
});

it('todo desenho encontra as cores que usa, sem dividir nomes com outro da mesma página', () => {
  const taken = new Set<string>();
  // The same item is on the card, in the row of the match and in the pause.
  for (const id of [...IDS, ...IDS]) {
    const text = itemArt(id);
    const own = [...parse(text).querySelectorAll('[id]')].map((element) => element.id);
    expect(own.length).toBeGreaterThan(0);
    for (const [, used] of text.matchAll(/url\(#([^)]+)\)/g)) expect(own).toContain(used);
    for (const name of own) {
      expect(taken).not.toContain(name);
      taken.add(name);
    }
  }
});
