import { expect, it } from 'vitest';

// The project has no types of Node, so its name is only a string here.
const { readFileSync } = await import('node:fs' as string);
const read = (path: string) => readFileSync(new URL(`../src/view/${path}`, import.meta.url), 'utf8') as string;
const css = read('village.css');

it('toda peça escrita sobre a vila tem o seu estilo', () => {
  const written = [...read('villagehud.ts').matchAll(/class="([^"]*)"|'(v-[a-z-]+(?: v-[a-z-]+)*)'/g)]
    .flatMap(([, inMarkup, asKind]) => (inMarkup ?? asKind).split(/[\s${}?:']+/))
    .filter((name) => /^v-[a-z-]+$/.test(name));
  expect(new Set(written).size).toBeGreaterThan(30);
  // These only say to the code which one they are: the look comes from the piece around them, or from a second class.
  const bare = ['v-cost', 'v-sucata', 'v-retalhos', 'v-all', 'v-blow', 'v-price-line'];
  const all = css + read('hud.css');
  const missing = [...new Set(written)].filter((name) => !bare.includes(name) && !new RegExp(`\\.${name}(?![a-z-])`).test(all));
  expect(missing).toEqual([]);
});

it('a cortina passa por cima dos painéis da partida, e os painéis por cima da vila', () => {
  const layerOf = (selector: string, from: string) => Number(new RegExp(`${selector} \\{[^}]*z-index: (\\d+)`).exec(from)?.[1]);
  expect(layerOf('\\.v-curtain', css)).toBeGreaterThan(layerOf('#hud', read('hud.css')));
  // A z-index in #village would keep the curtain inside of it.
  expect(/#village \{[^}]*\}/.exec(css)![0]).not.toContain('z-index');
});
