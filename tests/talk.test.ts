import { describe, expect, it } from 'vitest';
import { PLACES, type PlaceId } from '../src/village/map';
import { createTalk, LINES, NAMES, type Facts } from '../src/village/talk';

const facts = (more: Partial<Facts> = {}): Facts => ({
  visits: 3, kingBeaten: false, maxed: false, last: null, canForge: false, canSew: false, spare: false, ...more,
});
/** The same numbers every run. */
const lot = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const speakers = PLACES.map((p) => p.id).filter((id) => id !== 'mural' && id !== 'portao');
const heard = (who: PlaceId, about: Facts, times = 60) => {
  const talk = createTalk(lot());
  return Array.from({ length: times }, () => talk.say(who, about)).flat();
};

describe('as falas', () => {
  it('toda fala tem até 90 letras', () => {
    expect(LINES.filter((line) => line.length > 90 || line.length < 4)).toEqual([]);
    expect(LINES.length).toBeGreaterThan(60);
  });

  it('cada lugar tem nome', () => {
    for (const { id } of PLACES) expect(NAMES[id]).toBeTruthy();
  });

  it.each(speakers)('%s nunca repete a mesma fala duas vezes seguidas', (who) => {
    for (const about of [facts(), facts({ kingBeaten: true, maxed: true, last: 'lost', canForge: true, canSew: true, spare: true })]) {
      const lines = heard(who, about, 200);
      expect(lines.filter((line, i) => line === lines[i - 1])).toEqual([]);
      expect(new Set(lines).size).toBeGreaterThanOrEqual(4);
    }
  });

  it.each([['dedal', /arma/], ['alfinete', /cart/i], ['retros', /retalho/i]] as const)(
    'na primeira visita %s explica o serviço em duas ou três falas, uma vez',
    (who, about) => {
      const talk = createTalk(lot());
      const first = talk.say(who, facts({ visits: 1 }));
      expect(first.length).toBeGreaterThanOrEqual(2);
      expect(first.length).toBeLessThanOrEqual(3);
      expect(first.join(' ')).toMatch(about);
      expect(talk.say(who, facts({ visits: 1 }))).toHaveLength(1);
      expect(createTalk(lot()).say(who, facts())).toHaveLength(1);
    },
  );

  it.each([
    ['o Rei derrotado', { kingBeaten: true }],
    ['a arma no máximo', { maxed: true }],
    ['a última partida vencida', { last: 'won' }],
    ['a última partida perdida', { last: 'lost' }],
    ['sucata para a forja', { canForge: true }],
    ['o que costurar', { canSew: true }],
    ['cartas sobrando', { spare: true }],
  ] as const)('quem sabe comenta %s, e só quando é verdade', (_, more) => {
    const plain = new Set(speakers.flatMap((who) => heard(who, facts(), 200)));
    const told = speakers.filter((who) => !plain.has(createTalk(lot()).say(who, facts(more))[0]));
    expect(told.length).toBeGreaterThan(0);
  });
});
