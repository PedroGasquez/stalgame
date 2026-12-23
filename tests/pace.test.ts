import { describe, expect, it } from 'vitest';
import { Pace, SHARPNESS } from '../src/view/pace';

/** Draws frames that take what cost says for the sharpness of the moment. */
function draw(pace: Pace, frames: number, cost: (sharpness: number, i: number) => number, start = 0) {
  let now = start;
  let changes = 0;
  for (let i = 0; i < frames; i++) if (pace.frame((now += cost(pace.sharpness, i)))) changes++;
  return { now, changes };
}

describe('nitidez automática', () => {
  it('não mexe em nada quando o jogo está fluido', () => {
    const pace = new Pace();
    expect(draw(pace, 2000, () => 16.7).changes).toBe(0);
    expect(pace.sharpness).toBe(1);
  });

  it('baixa até ficar fluido, e para ali', () => {
    const pace = new Pace();
    // Tudo é pintura: metade dos pontos de cada lado custa um quarto.
    draw(pace, 2000, (sharpness) => 45 * sharpness ** 2);
    expect(pace.sharpness).toBe(0.65);
  });

  it('num aparelho muito fraco fica na mais leve', () => {
    const pace = new Pace();
    draw(pace, 2000, (sharpness) => 400 * sharpness ** 2);
    expect(pace.sharpness).toBe(SHARPNESS.at(-1));
  });

  it('se desenhar menos não ajuda, volta e não tenta de novo', () => {
    const pace = new Pace();
    // Como um celular que economiza bateria e só mostra 30 quadros por segundo.
    expect(draw(pace, 2000, () => 33.3).changes).toBe(2);
    expect(pace.sharpness).toBe(1);
  });

  it('um engasgo ou a aba escondida não contam', () => {
    const pace = new Pace();
    expect(draw(pace, 2000, (_, i) => (i % 40 === 0 ? 5000 : 16.7)).changes).toBe(0);
  });

  it('percebe quando a horda cresce no meio da partida', () => {
    const pace = new Pace();
    const { now } = draw(pace, 500, () => 16.7);
    draw(pace, 500, (sharpness) => 40 * sharpness ** 2, now);
    expect(pace.sharpness).toBeLessThan(1);
  });
});
