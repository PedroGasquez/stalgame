import { describe, expect, it } from 'vitest';
import { STRIDE } from '../scripts/bake/valete.mjs';
import { VALETE } from '../src/sim/data';
import type { Enemy, EnemyPhase } from '../src/sim/types';
import { type Act, tornAct, VALETE_STRIDE, VALETE_TALL } from '../src/view/tornacts';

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
