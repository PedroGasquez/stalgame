import { describe, expect, it } from 'vitest';
import { DOWN as HOP_DOWN, STRIDE as HOP } from '../scripts/bake/lebre.mjs';
import { STRIDE as CRAWL } from '../scripts/bake/sopeira.mjs';
import { STRIDE } from '../scripts/bake/valete.mjs';
import { LEBRE, PUPPET, SOPEIRA, VALETE } from '../src/sim/data';
import type { Enemy, EnemyPhase } from '../src/sim/types';
import {
  type Act, LEBRE_DOWN, LEBRE_STRIDE, LEBRE_TALL, SOPEIRA_STRIDE, SOPEIRA_TALL, tornAct, VALETE_STRIDE, VALETE_TALL,
} from '../src/view/tornacts';

const creature = (kind: 'valete' | 'lebre' | 'sopeira', phase: EnemyPhase, time = 0, left = time): Enemy =>
  ({ id: 4, kind, phase, time, left, timer: 0, calm: false, champion: false, aim: { x: 0, z: 0 }, pos: { x: 0, z: 0 }, from: { x: 0, z: 0 } }) as Enemy;

/** Everything it shows in a phase, from its start to its end. */
const phaseOf = (kind: 'valete' | 'lebre' | 'sopeira', phase: EnemyPhase, time: number, still = false): Act[] =>
  Array.from({ length: Math.round(time * 60) }, (_, i) => tornAct(creature(kind, phase, time, time - i / 60), 0, still));

describe('Valete', () => {
  it('marcha pelo chão que andou: na mesma distância, o mesmo passo, em qualquer velocidade', () => {
    expect(VALETE_STRIDE).toBeCloseTo(STRIDE * VALETE_TALL, 6);
    const walk = creature('valete', 'anda');
    const frames = Array.from({ length: 16 }, (_, i) => tornAct(walk, (i + 0.5) * (VALETE_STRIDE / 8), false).frame);
    const first = frames[0];
    expect(frames.map((frame) => (frame - first + 16) % 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]);
    expect(tornAct(walk, 3.3, false)).toEqual(tornAct({ ...walk, bound: 3 }, 3.3, false));
  });

  it('abaixa a agulha, mira, avança com o corpo todo e termina sem fôlego', () => {
    const aim = phaseOf('valete', 'mira', VALETE.aim);
    expect(aim.every(({ sheet }) => sheet === 1)).toBe(true);
    expect([aim[0].frame, aim.at(-1)!.frame]).toEqual([0, 1]);
    const dash = phaseOf('valete', 'avanca', VALETE.length / VALETE.dashSpeed).map(({ frame }) => frame);
    expect(dash[0]).toBe(2);
    expect(new Set(dash.slice(8))).toEqual(new Set([3, 4]));
    const rest = phaseOf('valete', 'para', VALETE.rest).map(({ frame }) => frame);
    expect(rest[0]).toBe(5);
    expect(new Set(rest)).toEqual(new Set([5, 6, 7]));
  });

  it('só treme na mira para quem deixa a tela tremer', () => {
    const shaken = (still: boolean) => new Set(phaseOf('valete', 'mira', VALETE.aim, still).map(({ aside }) => aside)).size;
    expect(shaken(false)).toBeGreaterThan(1);
    expect(shaken(true)).toBe(1);
  });
});

describe('Lebre', () => {
  it('pula com os dois pés: no chão enquanto as botas pisam, no ar no resto do pulo', () => {
    expect(LEBRE_STRIDE).toBeCloseTo(HOP * LEBRE_TALL, 6);
    expect(LEBRE_DOWN).toBe(HOP_DOWN);
    const hop = Array.from({ length: 80 }, (_, i) => tornAct(creature('lebre', 'anda'), (i / 80) * LEBRE_STRIDE, false));
    expect(new Set(hop.map(({ frame }) => frame))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(hop.every(({ sheet }) => sheet === 0)).toBe(true);
    // The pictures with the boots on the ground are never lifted, and the others always are.
    const planted = Math.floor(HOP_DOWN * 8);
    for (const { frame, high } of hop) if (frame < planted) expect(high).toBe(0);
    for (const { frame, high } of hop) if (frame > planted) expect(high).toBeGreaterThan(0);
  });

  it('encolhe enquanto o círculo avisa, só sai do chão quando as regras a fazem voar e volta a ele no fim', () => {
    const leap = phaseOf('lebre', 'salta', LEBRE.warn);
    const flies = Math.round((LEBRE.warn - LEBRE.flight) * 60);
    expect(leap.slice(0, flies).every(({ high, frame }) => high === 0 && frame < 2)).toBe(true);
    const air = leap.slice(flies + 1);
    expect(air.every(({ high }) => high > 0)).toBe(true);
    expect(Math.max(...air.map(({ high }) => high))).toBeGreaterThan(2);
    expect(air.at(-1)!.high).toBeLessThan(0.6);
    expect([air[0].frame, air.at(-1)!.frame]).toEqual([2, 3]);
  });

  it('cai achatada, com os ganchos no chão, e descansa sem fôlego', () => {
    const rest = phaseOf('lebre', 'descansa', LEBRE.rest);
    expect(rest[0].frame).toBe(4);
    expect(rest[0].tall).toBeLessThan(rest[0].wide);
    expect(new Set(rest.map(({ frame }) => frame))).toEqual(new Set([4, 5, 6]));
  });

  it('só treme encolhida para quem deixa a tela tremer', () => {
    const shaken = (still: boolean) => new Set(phaseOf('lebre', 'salta', LEBRE.warn, still).map(({ aside }) => aside)).size;
    expect(shaken(false)).toBeGreaterThan(1);
    expect(shaken(true)).toBe(1);
  });
});

describe('Sopeira', () => {
  /** What it shows at a time of its clock, in seconds, without leaving its place. */
  const at = (timer: number, still = false) => tornAct({ ...creature('sopeira', 'anda'), timer }, 0, still);

  it('anda pelo chão que cobriu, com os 8 quadros das seis pernas', () => {
    expect(SOPEIRA_STRIDE).toBeCloseTo(CRAWL * SOPEIRA_TALL, 6);
    const walk = creature('sopeira', 'anda');
    const frames = Array.from({ length: 8 }, (_, i) => tornAct(walk, (i + 0.5) * (SOPEIRA_STRIDE / 8), false).frame);
    expect(new Set(frames)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  });

  it('incha antes de cada poça, salta quando ela cai e volta a andar com o peso no chão', () => {
    for (const turn of [1, 2, 5]) {
      const spill = turn * SOPEIRA.puddle;
      expect(at(spill - 1)).toMatchObject({ wide: 1, high: 0 });
      expect(at(spill - 0.1).wide).toBeGreaterThan(1.05);
      expect(at(spill - 0.1).frame).toBeLessThan(8); // it goes on walking, as in the rules
      expect(at(spill + 0.13)).toMatchObject({ frame: 8 });
      expect(at(spill + 0.13).high).toBeGreaterThan(0.3);
      expect(at(spill + 0.3)).toMatchObject({ frame: 9, high: 0 });
      expect(at(spill + 0.6).frame).toBeLessThan(8);
    }
    expect(at(0.1).frame).toBeLessThan(8); // nothing boils over when it is born
  });

  it('só treme antes da poça para quem deixa a tela tremer', () => {
    const shaken = (still: boolean) => new Set(Array.from({ length: 20 }, (_, i) => at(SOPEIRA.puddle - i / 60, still).aside)).size;
    expect(shaken(false)).toBeGreaterThan(10);
    expect(shaken(true)).toBe(1);
  });

  it('presa nos fios, mira com as garras, corre de pernas trocadas e para agachada', () => {
    const dash = phaseOf('sopeira', 'avanca', VALETE.length / VALETE.dashSpeed).map(({ frame }) => frame);
    expect(phaseOf('sopeira', 'mira', PUPPET.bind.aim).every(({ frame }) => frame === 10)).toBe(true);
    expect(new Set(dash).size).toBe(8);
    expect(phaseOf('sopeira', 'para', VALETE.rest).every(({ frame }) => frame === 9)).toBe(true);
  });
});
