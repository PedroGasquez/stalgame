// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { createSave, SAVE_KEY } from '../src/save';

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
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).version).toBe(1);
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
