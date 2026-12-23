import { describe, expect, it } from 'vitest';
import { hitEnemy } from '../src/sim/combat';
import { spawnEnemy } from '../src/sim/enemies';
import { dropItem, updateDrops } from '../src/sim/drops';
import { baseXpToNext, choose, classXpToNext, gainXp } from '../src/sim/progression';
import type { SkillId, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

/** Total XP that takes a track from level 1 to `level`. */
const xpFor = (toNext: (l: number) => number, level: number) =>
  Array.from({ length: level - 1 }, (_, i) => toNext(i + 1)).reduce((a, b) => a + b, 0);

const ids = (w: World, entry = 0) => w.pending[entry].map((c) => c.id);

/** Picks the first option until the queue is empty. */
function chooseAll(w: World): void {
  while (w.pending.length) choose(w, 0);
}

/** An Acendedora at the given class level, with nothing left to choose. */
function acendedora(seed: number, classLevel = 1): World {
  const w = createWorld(seed);
  w.player.classId = 'acendedora';
  w.player.classLevel = classLevel;
  w.player.skills = { chuvaDeBrasas: 1 };
  w.player.baseLevel = 30; // out of the way: only class levels are gained
  return w;
}

/** Gains exactly one class level. */
function classLevelUp(w: World): void {
  gainXp(w, classXpToNext(w.player.classLevel) - w.player.classXp);
}

describe('níveis', () => {
  it('curvas de XP', () => {
    expect([1, 2, 3, 4, 5].map(baseXpToNext)).toEqual([25, 34, 46, 62, 83]);
    expect([1, 2, 3].map(classXpToNext)).toEqual([15, 20, 25]);
  });

  it('o XP que sobra passa para o próximo nível, nas duas trilhas', () => {
    const w = createWorld(1);
    gainXp(w, 24);
    expect(w.status).toBe('playing');
    expect(w.player).toMatchObject({ baseLevel: 1, baseXp: 24, classLevel: 2, classXp: 9 });
    expect(w.pending).toEqual([]); // the Aprendiz gets no class choices yet
    gainXp(w, 3);
    expect(w.player).toMatchObject({ baseLevel: 2, baseXp: 2, classLevel: 2, classXp: 12 });
    expect(w.status).toBe('choosing');
  });

  it('vários níveis de uma vez', () => {
    const w = createWorld(1);
    gainXp(w, 252);
    expect(w.player).toMatchObject({ baseLevel: 6, baseXp: 2, classLevel: 7 });
    expect(w.pending).toHaveLength(6); // 5 base levels and the class
    expect(w.events.filter((e) => e.type === 'levelUp' && e.track === 'base')).toHaveLength(5);
    expect(w.events.filter((e) => e.type === 'levelUp' && e.track === 'class')).toHaveLength(6);
    let chosen = 0;
    while (w.pending.length) {
      expect(w.status).toBe('choosing');
      choose(w, 0);
      chosen++;
    }
    expect(chosen).toBe(12); // plus the 6 class levels held back until the change
    expect(w.status).toBe('playing');
  });

  it('cada nível de base cura 20% do HP máximo, sem passar dele', () => {
    const w = createWorld(1);
    w.player.hp = 10;
    gainXp(w, 25);
    expect(w.player.hp).toBeCloseTo(10 + 22);
    w.player.hp = 100;
    gainXp(w, 34);
    expect(w.player.hp).toBe(110);
  });

  it('escolha de base oferece os 5 atributos; Vigor aumenta o HP', () => {
    const w = createWorld(1);
    gainXp(w, 25);
    expect(ids(w)).toEqual([
      'stat:forca',
      'stat:agilidade',
      'stat:vigor',
      'stat:mente',
      'stat:sorte',
    ]);
    expect(w.pending[0][0]).toMatchObject({ kind: 'stat', label: 'Força +1' });
    w.player.hp = 50;
    choose(w, 2);
    expect(w.player.stats.vigor).toBe(2);
    expect(w.player.maxHp).toBe(120);
    expect(w.player.hp).toBe(60);
    expect(w.status).toBe('playing');
  });

  it('índice inválido em choose não altera nada', () => {
    const w = createWorld(1);
    gainXp(w, 25);
    const before = JSON.stringify(w);
    for (const index of [-1, 5, 0.5, NaN]) choose(w, index);
    expect(JSON.stringify(w)).toBe(before);
    chooseAll(w);
    choose(w, 0); // empty queue
    expect(w.status).toBe('playing');
  });
});

describe('classe', () => {
  it('nível 5 oferece a classe antes do atributo', () => {
    const w = createWorld(1);
    gainXp(w, 252);
    expect(w.pending.map((entry) => entry[0].kind)).toEqual([
      'stat',
      'stat',
      'stat',
      'class',
      'stat',
      'stat',
    ]);
    for (let i = 0; i < 3; i++) choose(w, 0);
    expect(w.pending[0]).toEqual([
      { id: 'class:acendedora', kind: 'class', label: 'Virar Acendedora' },
    ]);
    choose(w, 0);
    expect(w.player.classId).toBe('acendedora');
    expect(w.player.skills).toEqual({ chuvaDeBrasas: 1 });
    expect(w.pending).toHaveLength(8); // 2 attributes and 6 class levels
  });

  it('depois da troca, cada nível de classe dá uma escolha de 3', () => {
    const w = acendedora(1);
    classLevelUp(w);
    expect(w.pending).toHaveLength(1);
    expect(w.pending[0]).toHaveLength(3);
    expect(w.status).toBe('choosing');
  });

  it('classe 10 dá circuloDeVelas', () => {
    const w = acendedora(1, 9);
    classLevelUp(w);
    expect(w.player.skills.circuloDeVelas).toBe(1);
    expect(w.pending).toHaveLength(1); // on top of the normal choice
    w.player.skills.circuloDeVelas = 3;
    chooseAll(w);
    const level = w.player.skills.circuloDeVelas;
    classLevelUp(w);
    expect(w.player.skills.circuloDeVelas).toBe(level); // granted only once
  });

  it('quem chega à classe 10 como Aprendiz ganha circuloDeVelas na troca', () => {
    const w = createWorld(1);
    gainXp(w, xpFor(classXpToNext, 10));
    expect(w.player.classLevel).toBe(10);
    expect(w.player.skills.circuloDeVelas).toBeUndefined();
    while (w.pending[0][0].kind !== 'class') choose(w, 0);
    const queued = w.pending.length - 1;
    choose(w, 0);
    expect(w.player.skills.circuloDeVelas).toBe(1);
    expect(w.pending).toHaveLength(queued + 9);
  });

  it('opções nunca se repetem nem passam do nível 5', () => {
    const offered = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const w = createWorld(seed);
      gainXp(w, xpFor(classXpToNext, 25)); // many choices queued at once
      while (w.pending.length) {
        const options = w.pending[0];
        expect(new Set(ids(w)).size).toBe(options.length);
        for (const { id, kind } of options) {
          const [, key] = id.split(':');
          const level = w.player.skills[key as SkillId];
          if (kind === 'upgrade') expect(level).toBeLessThan(5);
          if (kind === 'skill') {
            expect(['fagulhas', 'vagalumes']).toContain(key);
            expect(level).toBeUndefined();
          }
          offered.add(id);
        }
        choose(w, Math.floor(w.rng() * options.length));
      }
      for (const level of Object.values(w.player.skills)) expect(level).toBeLessThanOrEqual(5);
    }
    expect([...offered]).toEqual(
      expect.arrayContaining([
        'skill:fagulhas',
        'skill:vagalumes',
        'upgrade:fagulhas',
        'upgrade:vagalumes',
        'upgrade:chuvaDeBrasas',
        'upgrade:circuloDeVelas',
        'stat:sorte',
      ]),
    );
  });

  it('aprender e melhorar uma skill', () => {
    const w = acendedora(1);
    const pick = (id: string) => {
      while (!w.pending.length || !ids(w).includes(id)) {
        chooseAll(w);
        classLevelUp(w);
      }
      const choice = w.pending[0][ids(w).indexOf(id)];
      choose(w, ids(w).indexOf(id));
      return choice.label;
    };
    w.player.skills = { fagulhas: 1 };
    expect(pick('upgrade:fagulhas')).toBe('Fagulhas nv. 2');
    expect(w.player.skills.fagulhas).toBe(2);
    expect(pick('skill:vagalumes')).toBe('Aprender Vagalumes');
    expect(w.player.skills.vagalumes).toBe(1);
  });

  it('sem skills para melhorar, oferece 3 atributos', () => {
    const w = acendedora(1);
    w.player.skills = { fagulhas: 5, vagalumes: 5, chuvaDeBrasas: 5, circuloDeVelas: 5 };
    classLevelUp(w);
    expect(w.pending[0].map((c) => c.kind)).toEqual(['stat', 'stat', 'stat']);
  });
});

describe('Força e a Acendedora', () => {
  it('o Aprendiz recebe Força; a Acendedora não, em nenhum tipo de escolha', () => {
    const offered = { aprendiz: new Set<string>(), acendedora: new Set<string>() };
    for (let seed = 0; seed < 50; seed++) {
      const w = createWorld(seed);
      // Past the class change, with attributes and class levels already queued behind it.
      gainXp(w, 3000);
      while (w.pending.length) {
        for (const id of ids(w)) offered[w.player.classId].add(`${w.pendingKinds[0]} ${id}`);
        if (w.pendingKinds[0] === 'attribute') {
          expect(w.pending[0]).toHaveLength(w.player.classId === 'aprendiz' ? 5 : 4);
        }
        choose(w, 0);
        if (!w.pending.length && w.player.baseLevel < 14) gainXp(w, 3000); // new entries too
      }
      const skilled = acendedora(seed);
      skilled.player.skills = { fagulhas: 5, vagalumes: 5, chuvaDeBrasas: 5, circuloDeVelas: 5 };
      classLevelUp(skilled); // only attributes are left to offer
      for (const id of ids(skilled)) offered.acendedora.add(`classLevel ${id}`);
    }
    expect(offered.aprendiz).toContain('attribute stat:forca');
    expect([...offered.acendedora].filter((id) => id.includes('forca'))).toEqual([]);
    for (const id of ['attribute stat:mente', 'classLevel stat:mente']) {
      expect(offered.acendedora).toContain(id);
    }
  });

  it('na troca de classe, os pontos de Força acima do inicial viram Mente', () => {
    const w = createWorld(1);
    gainXp(w, 252);
    choose(w, 0);
    choose(w, 0);
    choose(w, 3); // Mente
    expect(w.player.stats).toMatchObject({ forca: 3, mente: 2 });
    choose(w, 0);
    expect(w.player.classId).toBe('acendedora');
    expect(w.player.stats).toEqual({ forca: 1, agilidade: 1, vigor: 1, mente: 4, sorte: 1 });
  });
});

describe('XP na partida', () => {
  it('matar solta o XP da criatura, que conta ao ser coletado', () => {
    const w = createWorld(1);
    hitEnemy(w, spawnEnemy(w, 'relojim', { x: 1.5, z: 0 }), 100, 'forca');
    for (let i = 0; i < 60; i++) updateDrops(w, 1 / 60);
    expect(w.player).toMatchObject({ baseXp: 8, classXp: 8 });
  });

  it('partida encerrada não muda com XP nem com escolha', () => {
    for (const status of ['won', 'lost'] as const) {
      const w = createWorld(1);
      w.player.hp = 0;
      w.status = status;
      gainXp(w, 252);
      expect(w.status).toBe(status);
      expect(w.player).toMatchObject({ hp: 0, baseLevel: 1, baseXp: 0 });
      expect(w.pending).toEqual([]);
    }
    const w = createWorld(1);
    gainXp(w, 25);
    w.status = 'won';
    choose(w, 0);
    expect(w.status).toBe('won');
    expect(w.player.stats.forca).toBe(1);
  });

  it('subir de nível no último passo não impede a vitória', () => {
    const w = createWorld(1);
    w.time = 599.999;
    w.player.baseXp = 24;
    dropItem(w, 'xp', 3, { x: 0, z: 0 });
    step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, 1 / 60);
    expect(w.player.baseLevel).toBe(2);
    expect(w.status).toBe('won');
  });
});
