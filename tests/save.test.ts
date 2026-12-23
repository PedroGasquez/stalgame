// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { compareRuns, createSave, SAVE_KEY, type Run } from '../src/save';

beforeEach(() => localStorage.clear());

describe('o que fica guardado', () => {
  it('carta e sucata continuam depois de abrir de novo', () => {
    const save = createSave();
    save.found('bulim', true);
    save.found('bulim', false);
    save.addSucata(3);
    save.addSucata(2);
    const again = createSave();
    expect([again.count('bulim'), again.equipped, again.sucata, again.persistent]).toEqual([2, ['bulim'], 5, true]);
  });

  it('só encaixa carta achada, com no máximo duas', () => {
    const save = createSave();
    save.equip('relojim');
    expect(save.equipped).toEqual([]);
    for (const card of ['bulim', 'novelo', 'relojim'] as const) save.found(card, false);
    save.equip('bulim');
    save.equip('bulim');
    save.equip('novelo');
    save.equip('relojim');
    expect(save.equipped).toEqual(['bulim', 'novelo']);
    save.unequip('bulim');
    save.equip('relojim');
    expect(createSave().equipped).toEqual(['novelo', 'relojim']);
  });

  it('a mesma carta ocupa os dois espaços só com duas cópias', () => {
    const save = createSave();
    save.found('bulim', false);
    save.equip('bulim');
    save.equip('bulim');
    expect(save.equipped).toEqual(['bulim']);
    save.found('bulim', true);
    expect(createSave().equipped).toEqual(['bulim', 'bulim']);
    save.unequip('bulim');
    expect(save.equipped).toEqual(['bulim']);
  });

  it.each([
    ['texto quebrado', '{{{'],
    ['outro tipo', 'null'],
    ['campos errados', '{"album":{"dragao":3,"bulim":"x","novelo":-1},"equipped":["dragao","bulim",7],"sucata":"muita"}'],
  ])('save com %s começa vazio, sem quebrar', (_, text) => {
    localStorage.setItem(SAVE_KEY, text);
    const save = createSave();
    expect([save.count('bulim'), save.count('novelo'), save.equipped, save.sucata]).toEqual([0, 0, [], 0]);
    save.found('novelo', true);
    expect(createSave().equipped).toEqual(['novelo']);
  });

  it('grava a versão', () => {
    createSave().addSucata(1);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).version).toBe(2);
  });

  it('sem armazenamento vale até fechar a página, e avisa', () => {
    const save = createSave(() => {
      throw new Error('SecurityError');
    });
    save.found('bulim', true);
    save.addSucata(4);
    expect([save.persistent, save.count('bulim'), save.equipped, save.sucata]).toEqual([false, 1, ['bulim'], 4]);
  });

  it('armazenamento que só deixa ler também avisa', () => {
    const readOnly = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    } as unknown as Storage;
    expect(createSave(() => readOnly).persistent).toBe(false);
  });
});

const run = (over: Partial<Run> = {}): Run => ({ classId: 'mago', time: 100, kills: 10, maxHit: 50, date: 1, ...over });

describe('ranking de tempo', () => {
  it('ordena por tempo, depois mortes, depois maior golpe', () => {
    const runs = [
      run({ time: 600, kills: 500, maxHit: 9 }),
      run({ time: 90, kills: 999 }),
      run({ time: 600, kills: 800 }),
      run({ time: 600, kills: 500, maxHit: 70 }),
    ];
    expect([...runs].sort(compareRuns)).toEqual([runs[2], runs[3], runs[0], runs[1]]);
  });

  it('guarda os 10 melhores de cada classe e os 10 melhores no geral', () => {
    const save = createSave();
    for (let i = 1; i <= 12; i++) save.addRun(run({ time: 100 + i }));
    for (let i = 1; i <= 3; i++) save.addRun(run({ classId: 'arqueiro', time: i }));
    const again = createSave();
    expect(again.ranking('mago').map(({ time }) => time)).toEqual([112, 111, 110, 109, 108, 107, 106, 105, 104, 103]);
    expect(again.ranking('arqueiro')).toHaveLength(3);
    expect(again.ranking()).toEqual(again.ranking('mago'));
  });

  it('diz a posição da partida nova, ou que ficou de fora', () => {
    const save = createSave();
    expect(save.addRun(run({ time: 200 }))).toMatchObject({ overall: 1, ofClass: 1 });
    expect(save.addRun(run({ classId: 'arqueiro', time: 50 }))).toMatchObject({ overall: 2, ofClass: 1 });
    for (let i = 0; i < 10; i++) save.addRun(run({ time: 150 }));
    expect(save.addRun(run({ time: 10 }))).toMatchObject({ overall: 0, ofClass: 0 });
  });

  it('uma vitória vale 10 minutos, mesmo que o passo tenha passado um pouco', () => {
    const save = createSave();
    expect(save.addRun(run({ time: 600.01 })).run.time).toBe(600);
  });

  it('um save antigo continua com as cartas e ganha o ranking vazio', () => {
    localStorage.setItem(SAVE_KEY, '{"version":1,"album":{"bulim":2},"equipped":["bulim"],"sucata":7}');
    const save = createSave();
    expect([save.count('bulim'), save.equipped, save.sucata, save.ranking()]).toEqual([2, ['bulim'], 7, []]);
  });

  it('quem derrotou o Rei vem antes, no mesmo tempo, e o tempo continua valendo mais', () => {
    const runs = [
      run({ time: 600, kills: 900 }),
      run({ time: 600, kills: 100, king: true }),
      run({ time: 600, kills: 200, king: true }),
      run({ time: 500, kills: 999 }),
      run({ time: 550, king: true }),
      run({ time: 560 }),
    ];
    expect([...runs].sort(compareRuns)).toEqual([runs[2], runs[1], runs[0], runs[5], runs[4], runs[3]]);
    const save = createSave();
    for (const one of runs) save.addRun(one);
    expect(createSave().ranking()[0]).toMatchObject({ kills: 200, king: true });
  });

  it('um save da versão 2, de hoje, carrega sem mudar e sem coroa', () => {
    // As the game of 23/12, before the Rei, wrote it.
    const stored =
      '{"version":2,"album":{"bulim":3,"novelo":1,"bulimDourado":1},"equipped":["bulimDourado","bulim"],"sucata":214,' +
      '"runs":[{"classId":"mago","time":600,"kills":1893,"maxHit":412,"date":1798048800000},' +
      '{"classId":"espadachim","time":600,"kills":1710,"maxHit":388,"date":1798045200000},' +
      '{"classId":"arqueiro","time":341.2166666666,"kills":702,"maxHit":150,"date":1798041600000}]}';
    localStorage.setItem(SAVE_KEY, stored);
    const save = createSave();
    expect(save.ranking()).toEqual(JSON.parse(stored).runs);
    expect(save.ranking().some((one) => 'king' in one)).toBe(false);
    // Opening it writes it back just as it was.
    expect(localStorage.getItem(SAVE_KEY)).toBe(stored);
  });

  it('uma coroa estragada é ignorada, e a linha fica', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ runs: [{ ...run(), king: 'sim' }] }));
    expect(createSave().ranking()).toEqual([run()]);
  });

  it('linhas estragadas são deixadas de lado', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ runs: [run(), { classId: 'ninja' }, null, run({ time: -1 })] }));
    expect(createSave().ranking()).toEqual([run()]);
  });
});
