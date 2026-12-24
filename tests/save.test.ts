// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { compareRuns, createSave, SAVE_KEY, type Run, type Save } from '../src/save';
import { FORGE, MAX_CARD_SLOTS, SCRAP, SLOT_PRICES } from '../src/sim/data';
import { createWorld } from '../src/sim/world';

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
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).version).toBe(3);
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
    // Opening it loses nothing: it is written back with the new fields, empty.
    expect([save.count('bulim'), save.count('bulimDourado'), save.equipped, save.sucata]).toEqual([3, 1, ['bulimDourado', 'bulim'], 214]);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!)).toEqual({
      ...JSON.parse(stored),
      version: 3,
      retalhos: 0,
      slots: 2,
      weapons: { espadachim: 0, mago: 0, arqueiro: 0 },
      visits: 0,
    });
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

/** A save with these fields, opened. */
function stored(fields: object): Save {
  localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 3, ...fields }));
  return createSave();
}
const onDisk = () => JSON.parse(localStorage.getItem(SAVE_KEY)!);
const rich = { sucata: 100_000, retalhos: 500 };
const weapons = (mago: number) => ({ espadachim: 0, mago, arqueiro: 0 });
/** Rolls that always and never succeed. */
const LUCKY = () => 0;
const UNLUCKY = () => 0.999999;

describe('a forja', () => {
  it('até +4 nunca falha e custa só sucata', () => {
    const save = stored({ sucata: FORGE.sucata.slice(0, FORGE.safeLevel).reduce((sum, price) => sum + price) });
    for (let level = 1; level <= FORGE.safeLevel; level++) {
      expect(save.forge('mago', UNLUCKY)).toEqual({ ok: true, level });
    }
    expect([save.sucata, save.retalhos, save.weapons]).toEqual([0, 0, weapons(4)]);
    expect(createSave().weapons).toEqual(weapons(4));
  });

  it('a chance e o preço são os do nível antes da batida', () => {
    for (let from = 0; from < FORGE.maxLevel; from++) {
      const win = stored({ ...rich, weapons: weapons(from) });
      expect(win.forge('mago', () => FORGE.chance[from] - 1e-9)).toEqual({ ok: true, level: from + 1 });
      expect([win.sucata, win.retalhos]).toEqual([rich.sucata - FORGE.sucata[from], rich.retalhos - FORGE.retalhos[from]]);
      if (FORGE.chance[from] === 1) continue;
      const lose = stored({ ...rich, weapons: weapons(from) });
      const level = Math.max(FORGE.safeLevel, from - 1);
      expect(lose.forge('mago', () => FORGE.chance[from])).toEqual({ ok: false, level });
      // Paid all the same.
      expect([lose.sucata, lose.retalhos]).toEqual([win.sucata, win.retalhos]);
      expect(onDisk().weapons.mago).toBe(level);
    }
  });

  it('sem dinheiro ou no topo nada acontece', () => {
    for (const fields of [
      { sucata: FORGE.sucata[0] - 1 },
      { sucata: 100_000, retalhos: FORGE.retalhos[5] - 1, weapons: weapons(5) },
      { ...rich, weapons: weapons(FORGE.maxLevel) },
    ]) {
      const save = stored(fields);
      const before = onDisk();
      expect(save.forge('mago', LUCKY)).toBeNull();
      expect(onDisk()).toEqual(before);
    }
  });

  it('o preço e o resultado são gravados de uma vez só', () => {
    const writes: string[] = [];
    const storage = {
      getItem: () => JSON.stringify({ ...rich, weapons: weapons(6) }),
      setItem: (_: string, text: string) => writes.push(text),
    } as unknown as Storage;
    const save = createSave(() => storage);
    writes.length = 0;
    save.forge('mago', UNLUCKY);
    expect(writes.map((text) => JSON.parse(text))).toMatchObject([
      { sucata: rich.sucata - FORGE.sucata[6], retalhos: rich.retalhos - FORGE.retalhos[6], weapons: weapons(5) },
    ]);
    writes.length = 0;
    save.sewSlot();
    expect(writes).toHaveLength(1);
  });
});

describe('o ateliê costura espaços', () => {
  it('o 3º e o 4º, pelo preço de cada um, e não há 5º', () => {
    const [third, fourth] = SLOT_PRICES;
    const save = stored({ sucata: third.sucata + fourth.sucata, retalhos: third.retalhos + fourth.retalhos });
    expect([save.sewSlot(), save.slots, save.sucata]).toEqual([true, 3, fourth.sucata]);
    expect([save.sewSlot(), save.slots, save.sucata, save.retalhos]).toEqual([true, 4, 0, 0]);
    expect(createSave().slots).toBe(MAX_CARD_SLOTS);
    const full = stored({ ...rich, slots: 4 });
    expect([full.sewSlot(), full.slots, full.sucata]).toEqual([false, 4, rich.sucata]);
  });

  it('sem dinheiro não costura', () => {
    const [third] = SLOT_PRICES;
    for (const fields of [{ sucata: third.sucata - 1, retalhos: third.retalhos }, { sucata: third.sucata, retalhos: third.retalhos - 1 }]) {
      const save = stored(fields);
      expect([save.sewSlot(), save.slots, save.sucata]).toEqual([false, 2, fields.sucata]);
    }
  });

  it('o espaço novo aceita carta', () => {
    const save = stored({ album: { bulim: 4 }, slots: 3 });
    for (let i = 0; i < 4; i++) save.equip('bulim');
    expect(createSave().equipped).toEqual(['bulim', 'bulim', 'bulim']);
  });
});

describe('a banca troca cartas repetidas', () => {
  it('nunca a última nem uma encaixada', () => {
    const save = stored({ album: { bulim: 5, novelo: 1, rei: 2 }, equipped: ['bulim', 'bulim', 'rei'], slots: 3 });
    expect([save.spare('bulim'), save.spare('novelo'), save.spare('rei'), save.spare('relojim')]).toEqual([3, 0, 1, 0]);
    expect(save.scrap('bulim', 99)).toBe(3 * SCRAP.common);
    expect(save.scrap('novelo', 1)).toBe(0);
    expect(save.scrap('rei', 1)).toBe(SCRAP.rei);
    const again = createSave();
    expect([again.count('bulim'), again.count('novelo'), again.count('rei')]).toEqual([2, 1, 1]);
    expect([again.retalhos, again.equipped]).toEqual([3 * SCRAP.common + SCRAP.rei, ['bulim', 'bulim', 'rei']]);
  });

  it('a Dourada vale a dela, e troca uma de cada vez', () => {
    const save = stored({ album: { bulimDourado: 3 } });
    expect([save.scrap('bulimDourado', 1), save.count('bulimDourado'), save.retalhos]).toEqual([SCRAP.golden, 2, SCRAP.golden]);
    expect([save.scrap('bulimDourado', -2), save.scrap('bulimDourado', 0.5), save.count('bulimDourado')]).toEqual([0, 0, 2]);
  });
});

describe('o que a vila guarda', () => {
  it('um save novo ou antigo começa sem nada comprado', () => {
    const save = stored({ version: 2, sucata: 9 });
    expect([save.retalhos, save.slots, save.weapons, save.visits, save.sucata]).toEqual([0, 2, weapons(0), 0, 9]);
  });

  it('conta as visitas', () => {
    const save = createSave();
    save.visit();
    save.visit();
    expect([save.visits, createSave().visits]).toEqual([2, 2]);
  });

  it('o que está estragado é ajeitado', () => {
    const save = stored({ slots: 40, retalhos: -3, visits: 'mil', weapons: { mago: 99, arqueiro: -1, espadachim: 2.7 } });
    expect([save.slots, save.retalhos, save.visits, save.weapons]).toEqual([4, 0, 0, { espadachim: 2, mago: 10, arqueiro: 0 }]);
    expect(stored({ slots: 1, weapons: null }).slots).toBe(2);
    expect(stored({ weapons: 7 }).weapons).toEqual(weapons(0));
  });

  it('cartas encaixadas além dos espaços ficam só no álbum', () => {
    const save = stored({ album: { bulim: 4 }, equipped: ['bulim', 'bulim', 'bulim', 'bulim'], slots: 3 });
    expect([save.equipped.length, save.count('bulim')]).toEqual([3, 4]);
  });

  it('serve de gear para a partida', () => {
    const save = stored({ album: { bulim: 3 }, equipped: ['bulim', 'bulim', 'bulim'], slots: 3, weapons: weapons(4) });
    const { player } = createWorld(1, [...save.equipped], save);
    expect([player.slots, player.weapons, player.cards.length]).toEqual([3, weapons(4), 3]);
  });
});

describe('o save de antes do baralho', () => {
  it('continua valendo, e as cartas novas começam do zero', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 3, album: { bulim: 2, rei: 1 }, equipped: ['rei'], sucata: 40 }));
    const save = createSave();
    expect([save.count('bulim'), save.count('rei'), save.count('valete'), save.count('marionete'), save.sucata])
      .toEqual([2, 1, 0, 0, 40]);
    expect(save.equipped).toEqual(['rei']);
    save.found('marionete', false);
    save.found('marionete', false);
    expect(createSave().count('marionete')).toBe(2);
    expect(save.scrap('marionete', 1)).toBe(SCRAP.marionete);
  });
});
