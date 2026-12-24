import { describe, expect, it } from 'vitest';
import { STRIDE } from '../scripts/bake/marionete.mjs';
import { PUPPET } from '../src/sim/data';
import { DESCENT, FOLDED, PLUNGE, PUPPET_END, PUPPET_HEAP, PUPPET_STRIDE, PUPPET_TALL, puppetAct, type PuppetPose, SNAPS, TAKEN, THREADS, UNSEEN } from '../src/view/puppetacts';
import { hangOf, placeOf, PUPPET_SHEETS } from '../src/view/puppetsprite';

const POSE: PuppetPose = { x: 0, z: 0, yaw: 0, move: 'anda', age: 1, time: 2, walked: 0, rage: false, fallen: Infinity, flash: 0 };
const act = (pose: Partial<PuppetPose>) => puppetAct({ ...POSE, ...pose });
/** Everything she shows in a move, from its start to its end. */
const film = (move: PuppetPose['move'], time: number, more: Partial<PuppetPose> = {}) =>
  Array.from({ length: Math.round(time * 60) }, (_, i) => ({ age: i / 60, ...act({ move, time, age: i / 60, ...more }) }));

describe('Dona Fiapo anda', () => {
  it('pelo chão que andou, e o pé que está no chão não desliza', () => {
    expect(PUPPET_STRIDE).toBeCloseTo(STRIDE * PUPPET_TALL, 6);
    const one = PUPPET_STRIDE / 8;
    let planted: number | undefined;
    for (let walked = 0; walked < 2 * PUPPET_STRIDE; walked += one / 7) {
      const { walk, behind } = act({ walked });
      // The feet of a picture are where the body was in the middle of that step.
      const feet = walked - behind;
      expect(Math.abs(behind)).toBeLessThanOrEqual(one / 2 + 1e-9);
      expect(feet / one).toBeCloseTo(Math.round(feet / one), 6);
      expect(walk!.frame).toBe(Math.round(feet / one) % 8);
      if (planted !== undefined) expect([0, 1].some((steps) => Math.abs(feet - planted! - steps * one) < 1e-6)).toBe(true);
      planted = feet;
    }
  });

  it('em fúria, arrasta o braço que perdeu o fio', () => {
    expect(act({ walked: 3 }).walk!.sheet).toBe('anda');
    expect(act({ walked: 3 }).threads).toEqual([1, 1, 1, 1, 1, 1, 1]);
    const limping = act({ walked: 3, rage: true });
    expect(limping.walk!.sheet).toBe('manca');
    expect(limping.threads[THREADS.rightWrist]).toBeNull();
    for (const move of ['fios', 'corta', 'prende', 'sobe', 'tonta', 'desce', 'fim'] as const) {
      for (const { threads, age } of film(move, 1, { rage: true })) expect(threads[THREADS.rightWrist], `${move} ${age}`).toBeNull();
    }
  });
});

describe('Dona Fiapo é puxada', () => {
  const lift = film('sobe', PUPPET.yank.time);

  it('some para cima antes da metade, e volta a tempo de bater no chão na hora da regra', () => {
    const half = PUPPET.yank.time / 2;
    expect(lift.find(({ age }) => age > 0.02)!.high).toBeGreaterThan(0.1);
    // In the middle she goes from over one place to over the other, and nobody may see it.
    for (const { age, high } of lift) if (Math.abs(age - half) < 1 / 60) expect(high).toBeGreaterThanOrEqual(UNSEEN);
    const rising = lift.filter(({ age }) => age < half).map(({ high }) => high);
    expect(rising).toEqual([...rising].sort((a, b) => a - b));
    const falling = lift.filter(({ age }) => age > PUPPET.yank.time - PLUNGE).map(({ high }) => high);
    expect(falling).toEqual([...falling].sort((a, b) => b - a));
    expect(act({ move: 'sobe', time: 1, age: 1 }).high).toBeCloseTo(0, 6);
  });

  it('a segunda vez da fúria também some antes de trocar de lugar', () => {
    const { time, lock } = PUPPET.yank.chase;
    expect(PLUNGE).toBeLessThan(lock);
    // She is still folded where she fell when it starts.
    for (const { age, high } of film('sobe', time)) if (Math.abs(age - time / 2) < 1 / 60) expect(high).toBeGreaterThanOrEqual(UNSEEN);
    const again = (age: number) => act({ move: 'sobe', time, age, fallen: age, rage: true });
    expect(again(0.05).picture).toBe('bate');
    expect(again(time / 2).high).toBeGreaterThanOrEqual(UNSEEN);
  });

  it('achata onde caiu e fica tonta com os fios frouxos até o fim', () => {
    expect(act({ move: 'tonta', age: 0.02, fallen: 0.02 }).tall).toBeLessThan(0.85);
    const dizzy = film('tonta', PUPPET.dizzy.time).filter(({ age }) => age > FOLDED && age < PUPPET.dizzy.time - 0.25);
    expect(new Set(dizzy.map(({ picture }) => picture))).toEqual(new Set(['tonta', 'tonta2', 'tonta3', 'tonta4']));
    expect(dizzy.every(({ threads }) => threads.every((tight) => tight! < 0.6))).toBe(true);
    expect(act({ move: 'tonta', age: PUPPET.dizzy.time - 0.01 }).threads[THREADS.head]).toBe(1);
  });
});

describe('Dona Fiapo chega e vai embora', () => {
  it('desce mole do escuro, acorda no alto e cai na hora', () => {
    const coming = film('desce', DESCENT);
    expect(coming[0].high).toBeGreaterThanOrEqual(UNSEEN - 0.01);
    const limp = coming.filter(({ age }) => age < DESCENT - 0.65);
    expect(limp.every(({ picture }) => picture === 'pende' || picture === 'pende2')).toBe(true);
    expect(limp.at(-1)!.high).toBeGreaterThan(1.5);
    expect(coming.at(-1)!.picture).toBe('cai');
    expect(act({ move: 'desce', age: DESCENT, time: DESCENT }).high).toBeCloseTo(0, 6);
  });

  it('na derrota os fios arrebentam um a um, e só depois ela desaba num monte que apaga', () => {
    const end = film('fim', PUPPET_END);
    const held = end.map(({ threads }) => threads.filter((thread) => thread !== null).length);
    expect(held[0]).toBe(SNAPS.length);
    for (let i = 1; i < held.length; i++) expect(held[i]).toBeLessThanOrEqual(held[i - 1]);
    expect(end.filter(({ age }) => age > PUPPET_HEAP).every(({ picture, threads }) => picture!.startsWith('monte') && threads.every((thread) => thread === null))).toBe(true);
    // The ember is out before she turns to dust.
    expect(end.filter(({ shown }) => shown < 1).every(({ picture }) => picture === 'monte2')).toBe(true);
    expect(end.at(-1)!.shown).toBeLessThan(0.1);
  });

  it('recolhida, sobe inteira até sumir', () => {
    const taken = film('leva', TAKEN);
    expect(taken.at(-1)!.high).toBeGreaterThanOrEqual(UNSEEN);
    expect(taken.every(({ threads, shown }) => shown === 1 && threads.every((tight) => tight === 1))).toBe(true);
  });

  it('com "Sem tremor" nada nela treme, e os golpes têm os mesmos desenhos e a mesma altura', () => {
    const trembles = (steady: boolean) => [...film('fios', 1, { steady }), ...film('furia', 1.2, { steady }), ...film('fim', 1, { steady })];
    const [usual, calm] = [trembles(false), trembles(true)];
    expect(Math.max(...usual.map(({ shake }) => shake))).toBeGreaterThan(0.04);
    expect(calm.every(({ shake }) => shake === 0)).toBe(true);
    expect(calm.map(({ picture, high }) => [picture, high])).toEqual(usual.map(({ picture, high }) => [picture, high]));
  });
});

describe('figuras de Dona Fiapo', () => {
  it('há uma para tudo o que ela faz, com o lugar de cada fio', () => {
    const moves: [PuppetPose['move'], number][] = [['anda', 2], ['fios', 1], ['corta', 0.35], ['sobe', 1.1], ['tonta', 2], ['prende', 1.6], ['furia', 1.4], ['desce', DESCENT], ['fim', PUPPET_END], ['leva', TAKEN]];
    for (const [move, time] of moves) {
      for (const rage of [false, true]) {
        for (const { age, ...shown } of film(move, time, { rage, walked: 1 })) {
          const { sheet, column, row, told } = placeOf(shown, 3);
          const { frames, directions } = PUPPET_SHEETS[sheet];
          const where = `${move} ${age}`;
          expect(column, where).toBeGreaterThanOrEqual(0);
          expect(column, where).toBeLessThan(frames);
          expect(row, where).toBeLessThan(directions);
          expect(told.length, where).toBe((SNAPS.length + 1) * 3);
        }
      }
    }
  });

  it('ao balançar, o alto dos fios fica no lugar e os pés é que vão', () => {
    const [x, y] = hangOf({ tall: 1, swing: 0.1 });
    const put = (right: number, up: number) => [x[0] * right + x[1] * up + x[2], y[0] * right + y[1] * up + y[2]];
    expect(Math.abs(put(0, 10)[0])).toBeLessThan(0.05);
    expect(Math.abs(put(0, 0)[0])).toBeGreaterThan(0.8);
  });
});
