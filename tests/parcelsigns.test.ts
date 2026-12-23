import { describe, expect, it } from 'vitest';
import { labelOn, placeLabel, screenKind, underTheBar, WORN_ROW } from '../src/view/kingsigns';
import { placeTag, tagOn } from '../src/view/parcelsigns';

/** The three sizes, with what the life of the Rei takes at the foot and the corner of the skill buttons in hud.css. */
const SCREENS = {
  computador: { width: 1280, height: 720, buttons: { left: 1052, top: 601 }, foot: 40 },
  'celular em pé': { width: 390, height: 844, buttons: { left: 150, top: 715 }, foot: 0 },
  'celular deitado': { width: 844, height: 390, buttons: { left: 604, top: 261 }, foot: 32 },
};
const heroOn = ({ width, height }: { width: number; height: number }) => {
  const tall = height < 480 ? 34 : 62;
  return { x: width / 2, head: height / 2 - tall * 0.75, feet: height / 2 + tall * 0.6, half: tall * 0.4 };
};
const AROUND = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2);
const way = (angle: number) => ({ x: Math.cos(angle) * 20, y: Math.sin(angle) * 20 });

describe.each(Object.entries(SCREENS))('etiqueta do embrulho no %s', (_name, screen) => {
  const hero = heroOn(screen);
  const size = tagOn(screen);
  const row = WORN_ROW[screenKind(screen)];

  const expectFree = ({ x, y }: { x: number; y: number }, where: string) => {
    expect(x, where).toBeGreaterThanOrEqual(size);
    expect(x, where).toBeLessThanOrEqual(screen.width - size);
    expect(y, where).toBeGreaterThanOrEqual(underTheBar(screen) + size);
    expect(y, where).toBeLessThanOrEqual(screen.height - size - screen.foot);
    expect(x + size <= screen.buttons.left || y + size <= screen.buttons.top, `botões, ${where}`).toBe(true);
    expect(x - size >= row.width || y - size >= row.height, `itens, ${where}`).toBe(true);
    expect(Math.abs(x - hero.x) >= size + hero.half || y + size <= hero.head || y - size >= hero.feet, `herói, ${where}`).toBe(true);
  };

  it('fica na borda, na direção dele, longe do herói, das barras, dos itens e dos botões', () => {
    for (const angle of AROUND) {
      const at = placeTag(hero, way(angle), screen);
      const where = `${Math.round((angle * 180) / Math.PI)} graus: ${Math.round(at.x)}, ${Math.round(at.y)}`;
      expectFree(at, where);
      expect((at.x - hero.x) * way(angle).x + (at.y - (hero.head + hero.feet) / 2) * way(angle).y, where).toBeGreaterThan(0);
    }
  });

  it('é menor que a do Rei e nunca fica em cima dela', () => {
    expect(size).toBeLessThan(labelOn(screen));
    for (const angle of AROUND) {
      const king = placeLabel(hero, way(angle), screen);
      for (const by of [0, 0.2, -0.5]) {
        const at = placeTag(hero, way(angle + by), screen, king);
        const where = `${Math.round((angle * 180) / Math.PI)} graus: ${Math.round(at.x)}, ${Math.round(at.y)}`;
        expect(Math.hypot(at.x - king.x, at.y - king.y), where).toBeGreaterThanOrEqual(size + labelOn(screen));
        expectFree(at, where);
      }
    }
  });
});
