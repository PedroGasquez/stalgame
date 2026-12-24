import { describe, expect, it } from 'vitest';
import { layOut } from '../src/view/lettering';
import { fitLines, labelOn, type Line, NEWS, placeLabel, placeShout, shoutSize, underTheBar } from '../src/view/kingsigns';
import { RIBBON } from '../src/view/overlay';

/** The three sizes, with what the life of the Rei takes at the foot, the corner of the skill buttons that hud.css puts on them and half of the Rei. */
const SCREENS = {
  computador: { width: 1280, height: 720, buttons: { left: 1052, top: 601 }, half: 113, foot: 40 },
  'celular em pé': { width: 390, height: 844, buttons: { left: 150, top: 715 }, half: 95, foot: 0 },
  'celular deitado': { width: 844, height: 390, buttons: { left: 604, top: 261 }, half: 72, foot: 32 },
};
/** Where the hero is on each screen, about. */
const heroOn = ({ width, height }: { width: number; height: number }) => {
  const tall = height < 480 ? 34 : 62;
  return { x: width / 2, head: height / 2 - tall * 0.75, feet: height / 2 + tall * 0.6, half: tall * 0.4 };
};
const AROUND = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2);

describe.each(Object.entries(SCREENS))('avisos do Rei no %s', (_name, screen) => {
  const hero = heroOn(screen);

  it('a seta fica na borda, na direção dele, fora da barra e dos botões', () => {
    const LABEL = labelOn(screen);
    for (const angle of AROUND) {
      const towards = { x: Math.cos(angle) * 20, y: Math.sin(angle) * 20 };
      const { x, y } = placeLabel(hero, towards, screen);
      const where = `${Math.round((angle * 180) / Math.PI)} graus: ${Math.round(x)}, ${Math.round(y)}`;
      expect(x, where).toBeGreaterThanOrEqual(LABEL);
      expect(x, where).toBeLessThanOrEqual(screen.width - LABEL);
      expect(y, where).toBeGreaterThanOrEqual(underTheBar(screen) + LABEL - 0.01);
      expect(y, where).toBeLessThanOrEqual(screen.height - LABEL - screen.foot);
      expect(x + LABEL <= screen.buttons.left || y + LABEL <= screen.buttons.top, where).toBe(true);
      // On the side where he is, and never over the hero.
      expect((x - hero.x) * towards.x + (y - (hero.head + hero.feet) / 2) * towards.y, where).toBeGreaterThan(0);
      expect(Math.abs(x - hero.x) >= LABEL + hero.half || y + LABEL <= hero.head || y - LABEL >= hero.feet, where).toBe(true);
    }
  });

  it('o "AGORA!" fica abaixo das barras, na tela, e nunca em cima do herói nem dos olhos tontos do Rei', () => {
    const size = shoutSize(screen);
    const { half } = screen;
    for (let x = 60; x < screen.width - 60; x += 40) {
      for (let y = 20; y < screen.height - 60; y += 25) {
        const at = placeShout({ x, y }, half, size, hero, screen);
        const where = `coroa em ${x}, ${y}`;
        expect(at.y - size.height / 2, where).toBeGreaterThanOrEqual(underTheBar(screen) - 0.01);
        expect(at.x - size.width / 2, where).toBeGreaterThanOrEqual(0);
        expect(at.x + size.width / 2, where).toBeLessThanOrEqual(screen.width);
        const beside = Math.abs(at.x - hero.x) >= size.width / 2;
        const over = at.y + size.height / 2 > hero.head + 1 && at.y - size.height / 2 < hero.feet - 1;
        // Between the bars and the head there may be no room for the letters on a phone held sideways.
        if (hero.head - underTheBar(screen) >= size.height) expect(over && !beside, where).toBe(false);
        // Neither is there for him, where the hero is inside of him.
        const eyes = { across: half * 0.45, top: y + half * 0.72, bottom: y + half * 1.08 };
        const inside = Math.abs(hero.x - x) < half * 0.6 + hero.half && hero.head < y + half * 1.7 && hero.feet > y;
        if (!inside && eyes.top > underTheBar(screen) + size.height) {
          const across = Math.abs(at.x - x) < size.width / 2 + eyes.across;
          expect(across && at.y + size.height / 2 > eyes.top && at.y - size.height / 2 < eyes.bottom, where).toBe(false);
        }
        if (at.arrow === 'left') expect(at.x, where).toBeGreaterThan(x);
        if (at.arrow === 'right') expect(at.x, where).toBeLessThan(x);
      }
    }
  });
});

describe('faixas do Rei', () => {
  it('cabem no lugar que têm, e em tela estreita usam mais linhas', () => {
    const lines = (room: { width: number; height: number }) => {
      const fit = fitLines(NEWS.rei.chegada!, room, 56);
      const tall = (share: number) => (fit.size * share * RIBBON.tall) / 100;
      expect(fit.lines.reduce((sum, [, share]) => sum + tall(share), 0)).toBeLessThanOrEqual(room.height + 0.01);
      for (const [words, share] of fit.lines) {
        expect(((layOut(words).width + RIBBON.ends) * fit.size * share) / 100).toBeLessThanOrEqual(room.width + 0.01);
      }
      return fit.lines.length;
    };
    expect(lines({ width: 860, height: 180 })).toBe(2);
    expect(lines({ width: 366, height: 230 })).toBe(3);
    expect(lines({ width: 280, height: 88 })).toBe(3);
  });

  it('dizem o combinado, com letras que existem', () => {
    const said = (ways: readonly (readonly Line[])[]) => ways.map((lines) => lines.map(([words]) => words).join(' '));
    expect(new Set(said(NEWS.rei.chegada!))).toEqual(new Set(['O REI GUARDA-ROUPA ESTÁ CHEGANDO']));
    expect(new Set(said(NEWS.rei.derrota!))).toEqual(new Set(['REI DERROTADO!']));
    const all = Object.values(NEWS).flatMap((news) => Object.values(news).flatMap(said));
    for (const words of [...all, 'AGORA!↓']) expect(() => layOut(words)).not.toThrow();
  });
});
