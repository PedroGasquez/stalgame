import { describe, expect, it } from 'vitest';
import { hitEnemy } from '../src/sim/combat';
import { spawnEnemy } from '../src/sim/enemies';
import { dropItem, updateDrops } from '../src/sim/drops';
import { CLASSES, LEVELING, MATCH_DURATION } from '../src/sim/data';
import { baseXpToNext, choose, classXpToNext, gainXp } from '../src/sim/progression';
import type { ClassId, SkillId, Stat, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

/** Total XP that takes a track from level 1 to `level`. */
const xpFor = (toNext: (l: number) => number, level: number) =>
  Array.from({ length: level - 1 }, (_, i) => toNext(i + 1)).reduce((a, b) => a + b, 0);

const ids = (w: World, entry = 0) => w.pending[entry].map((c) => c.id);

const NEW_CLASSES: ClassId[] = ['espadachim', 'mago', 'arqueiro'];

/** Picks the first option until the queue is empty. */
function chooseAll(w: World): void {
  while (w.pending.length) choose(w, 0);
}

/** An Aprendiz who only gains class levels, already at the given one. */
function aprendiz(seed: number, classLevel = 1): World {
  const w = createWorld(seed);
  w.player.classLevel = classLevel;
  w.player.baseLevel = 30; // out of the way
  return w;
}

/** A hero of the given class at class level 10, with nothing left to choose. */
function hero(seed: number, classId: ClassId, skills: World['player']['skills'] = {}): World {
  const w = aprendiz(seed, 10);
  w.player.classId = classId;
  w.player.skills = { [CLASSES[classId].buttons[0]]: 1, ...skills };
  return w;
}

/** Gains class levels until the given one, all with a single amount of XP. */
function classLevelTo(w: World, level: number): void {
  const { classLevel, classXp } = w.player;
  gainXp(w, xpFor(classXpToNext, level) - xpFor(classXpToNext, classLevel) - classXp);
  expect(w.player.classLevel).toBe(level);
}

/** Answers everything before the class change, then picks that class. */
function changeTo(w: World, classId: ClassId): void {
  while (w.pendingKinds[0] !== 'class') choose(w, 0);
  choose(w, ids(w).indexOf(`class:${classId}`));
  expect(w.player.classId).toBe(classId);
}

describe('níveis', () => {
  it('curvas de XP', () => {
    expect([1, 2, 3, 4, 5].map(baseXpToNext)).toEqual([25, 34, 46, 62, 83]);
    expect(classXpToNext(1)).toBe(LEVELING.classXp);
    for (let level = 1; level < 30; level++) {
      expect(classXpToNext(level + 1)).toBeGreaterThan(classXpToNext(level));
    }
  });

  it('o XP que sobra passa para o próximo nível, nas duas trilhas', () => {
    const w = createWorld(1);
    const amount = Math.max(baseXpToNext(1), classXpToNext(1)) + 1;
    gainXp(w, amount);
    expect(w.player).toMatchObject({
      baseLevel: 2,
      baseXp: amount - baseXpToNext(1),
      classLevel: 2,
      classXp: amount - classXpToNext(1),
    });
    expect(w.status).toBe('choosing');
  });

  it('sem XP para o próximo nível, o jogo segue', () => {
    const w = createWorld(1);
    gainXp(w, Math.min(baseXpToNext(1), classXpToNext(1)) - 1);
    expect(w.player).toMatchObject({ baseLevel: 1, classLevel: 1 });
    expect(w.pending).toEqual([]);
    expect(w.status).toBe('playing');
  });

  it('vários níveis de base de uma vez', () => {
    const w = createWorld(1);
    w.player.classXp = -1e6; // out of the way
    gainXp(w, xpFor(baseXpToNext, 6) + 2);
    expect(w.player).toMatchObject({ baseLevel: 6, baseXp: 2 });
    expect(w.pendingKinds).toEqual(Array(5).fill('attribute')); // no class at base level 5
    expect(w.events.filter((e) => e.type === 'levelUp' && e.track === 'base')).toHaveLength(5);
    for (let left = 5; left > 0; left--) {
      expect(w.status).toBe('choosing');
      expect(w.pending).toHaveLength(left);
      choose(w, 0);
    }
    expect(w.player.stats.forca).toBe(6);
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

  it('escolha de base oferece os atributos que a classe usa; Vigor aumenta o HP', () => {
    const w = createWorld(1);
    w.player.classXp = -1e6; // out of the way
    gainXp(w, 25);
    expect(ids(w)).toEqual([
      'stat:forca',
      'stat:agilidade',
      'stat:vigor',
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

describe('Aprendiz', () => {
  it('cada nível de classe de 2 a 9 dá uma escolha de 3, entre atributos e Lampejo', () => {
    const offered = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      const w = aprendiz(seed);
      for (let level = 2; level <= 9; level++) {
        classLevelTo(w, level);
        expect(w.pendingKinds).toEqual(['classLevel']);
        expect(w.pending[0]).toHaveLength(3);
        for (const id of ids(w)) offered.add(id);
        const lampejo = ids(w).findIndex((id) => id.endsWith(':lampejo'));
        choose(w, Math.max(0, lampejo));
      }
    }
    expect([...offered].sort()).toEqual([
      'skill:lampejo',
      'stat:agilidade',
      'stat:forca',
      'stat:sorte',
      'stat:vigor',
      'upgrade:lampejo',
    ]);
  });

  it('aprende e melhora Lampejo', () => {
    const w = aprendiz(1);
    const pick = (id: string) => {
      while (!w.pending.length || !ids(w).includes(id)) {
        // Asks again without answering, so nothing else is learned along the way.
        w.pending = [];
        w.pendingKinds = [];
        w.player.classLevel = 1;
        classLevelTo(w, 2);
      }
      const { label } = w.pending[0][ids(w).indexOf(id)];
      choose(w, ids(w).indexOf(id));
      return label;
    };
    expect(pick('skill:lampejo')).toBe('Aprender Lampejo');
    expect(w.player.skills).toEqual({ lampejo: 1 });
    expect(pick('upgrade:lampejo')).toBe('Lampejo nv. 2');
    expect(w.player.skills).toEqual({ lampejo: 2 });
  });
});

describe('troca de classe', () => {
  it('o nível de classe 10 oferece as 3 classes, em ordem, e só isso', () => {
    const w = aprendiz(1, 9);
    classLevelTo(w, 10);
    expect(w.pendingKinds).toEqual(['class']);
    expect(w.pending[0]).toEqual([
      { id: 'class:espadachim', kind: 'class', label: 'Virar Espadachim' },
      { id: 'class:mago', kind: 'class', label: 'Virar Mago' },
      { id: 'class:arqueiro', kind: 'class', label: 'Virar Arqueiro' },
    ]);
    expect(w.status).toBe('choosing');
  });

  it.each([
    ['espadachim', 'pancada', ['skill:redemoinho', 'skill:corteDeVento']],
    ['mago', 'chuvaDeBrasas', ['skill:fagulhas', 'skill:vagalumes']],
    ['arqueiro', 'tempestadeDeFlechas', ['skill:flechaPerfurante', 'skill:lequeDeFlechas']],
  ] as [ClassId, SkillId, string[]][])('%s ganha a skill do Q e escolhe uma automática', (classId, button, autos) => {
    const w = aprendiz(1, 9);
    w.player.skills = { lampejo: 2 };
    classLevelTo(w, 10);
    changeTo(w, classId);
    expect(w.player.skills).toEqual({ lampejo: 2, [button]: 1 });
    expect(w.pendingKinds).toEqual(['classSkill']);
    expect(ids(w)).toEqual(autos);
    expect(w.pending[0].map((c) => c.kind)).toEqual(['skill', 'skill']);
    expect(w.status).toBe('choosing');
    choose(w, 1);
    expect(w.player.skills).toEqual({ lampejo: 2, [button]: 1, [autos[1].split(':')[1]]: 1 });
    expect(w.status).toBe('playing');
  });

  it('vários níveis de uma vez ficam na ordem natural', () => {
    const w = aprendiz(1, 7);
    classLevelTo(w, 12);
    expect(w.pendingKinds).toEqual(['classLevel', 'classLevel', 'class', 'classLevel', 'classLevel']);
    expect(w.pending).toHaveLength(5);
    expect(w.events.filter((e) => e.type === 'levelUp' && e.track === 'class')).toHaveLength(5);
    changeTo(w, 'arqueiro');
    expect(w.pendingKinds).toEqual(['classSkill', 'classLevel', 'classLevel']);
    expect(w.pending).toHaveLength(3);
    chooseAll(w);
    expect(w.status).toBe('playing');
  });

  it('a automática vem antes dos atributos que já esperavam', () => {
    const w = createWorld(1);
    w.player.classLevel = 9;
    gainXp(w, classXpToNext(9));
    w.player.classXp = -1e6;
    gainXp(w, xpFor(baseXpToNext, w.player.baseLevel + 2)); // more base levels behind the class
    while (w.pendingKinds[0] !== 'class') choose(w, 0);
    const waiting = w.pendingKinds.slice(1);
    expect(waiting).toContain('attribute');
    changeTo(w, 'mago');
    expect(w.pendingKinds).toEqual(['classSkill', ...waiting]);
  });

  it('opções feitas antes da troca são refeitas para a classe nova', () => {
    for (const classId of NEW_CLASSES) {
      const learned = new Set<string>();
      for (let seed = 0; seed < 30; seed++) {
        const w = aprendiz(seed, 9);
        classLevelTo(w, 14);
        // Made for the Aprendiz: any of these could be the stale one.
        w.pending = w.pending.map((entry, i) =>
          i ? [{ id: 'stat:forca', kind: 'stat', label: '' }, { id: 'skill:lampejo', kind: 'skill', label: '' }] : entry,
        );
        changeTo(w, classId);
        choose(w, 0);
        while (w.pending.length) {
          expect(w.pendingKinds[0]).toBe('classLevel');
          expect(w.pending[0]).toHaveLength(3);
          expect(ids(w)).not.toContain('skill:lampejo');
          if (classId !== 'espadachim') expect(ids(w)).not.toContain('stat:forca');
          for (const { id, kind } of w.pending[0]) if (kind === 'skill') learned.add(id);
          choose(w, 0);
        }
      }
      expect([...learned]).toEqual([`skill:${CLASSES[classId].autos[1]}`]);
    }
  });

  it.each([
    ['espadachim', { forca: 7, agilidade: 2, vigor: 3, mente: 1, sorte: 5 }],
    ['mago', { forca: 1, agilidade: 2, vigor: 3, mente: 7, sorte: 5 }],
    ['arqueiro', { forca: 1, agilidade: 8, vigor: 3, mente: 1, sorte: 5 }],
  ] as [ClassId, Record<Stat, number>][])('%s recebe no atributo principal os pontos que não usa', (classId, stats) => {
    const w = aprendiz(1, 9);
    w.player.stats = { forca: 4, agilidade: 2, vigor: 3, mente: 4, sorte: 5 };
    classLevelTo(w, 10);
    changeTo(w, classId);
    expect(w.player.stats).toEqual(stats);
  });
});

describe('skill do E', () => {
  it.each(NEW_CLASSES)('%s ganha no nível de classe 15, sem gastar a escolha', (classId) => {
    const second = CLASSES[classId].buttons[1];
    const w = hero(1, classId);
    classLevelTo(w, 14);
    expect(w.player.skills[second]).toBeUndefined();
    chooseAll(w);
    classLevelTo(w, 15);
    expect(w.player.skills[second]).toBe(1);
    expect(w.pendingKinds).toEqual(['classLevel']);
    w.player.skills[second] = 3;
    w.pending = [];
    w.pendingKinds = [];
    classLevelTo(w, 16);
    expect(w.player.skills[second]).toBe(3); // given only once
  });

  it.each(NEW_CLASSES)('%s também ganha quando pula o 15 ou troca de classe depois dele', (classId) => {
    const second = CLASSES[classId].buttons[1];
    const jumped = hero(1, classId);
    classLevelTo(jumped, 17);
    expect(jumped.player.skills[second]).toBe(1);

    const late = aprendiz(1);
    classLevelTo(late, 17);
    expect(late.player.skills).toEqual({});
    changeTo(late, classId);
    expect(late.player.skills[second]).toBe(1);
    expect(late.pendingKinds).toEqual(['classSkill', ...Array(7).fill('classLevel')]);
  });
});

describe('escolhas da classe', () => {
  it.each(NEW_CLASSES)('%s: opções nunca se repetem, nem passam do nível 5, nem são de outra classe', (classId) => {
    const { autos, buttons } = CLASSES[classId];
    const offered = new Set<string>();
    for (let seed = 0; seed < 150; seed++) {
      const w = aprendiz(seed, 9);
      w.player.skills = { lampejo: 1 };
      classLevelTo(w, 25); // many choices queued at once
      changeTo(w, classId);
      while (w.pending.length) {
        const options = w.pending[0];
        expect(new Set(ids(w)).size).toBe(options.length);
        for (const { id, kind } of options) {
          const level = w.player.skills[id.split(':')[1] as SkillId];
          if (kind === 'upgrade') expect(level).toBeLessThan(5);
          if (kind === 'skill') expect(level).toBeUndefined();
          offered.add(id);
        }
        choose(w, Math.floor(w.rng() * options.length));
      }
      for (const level of Object.values(w.player.skills)) expect(level).toBeLessThanOrEqual(5);
    }
    const main = CLASSES[classId].stat;
    expect([...offered].sort()).toEqual(
      [
        ...autos.map((id) => `skill:${id}`),
        ...['lampejo', ...autos, ...buttons].map((id) => `upgrade:${id}`),
        ...new Set([main, 'agilidade', 'vigor', 'sorte'].map((id) => `stat:${id}`)),
      ].sort(),
    );
  });

  it('sem skills para aprender ou melhorar, oferece 3 atributos', () => {
    for (const classId of NEW_CLASSES) {
      const { autos, buttons } = CLASSES[classId];
      const all = Object.fromEntries([...autos, ...buttons].map((id) => [id, 5]));
      const w = hero(1, classId, all);
      classLevelTo(w, 11);
      expect(w.pending[0].map((c) => c.kind)).toEqual(['stat', 'stat', 'stat']);
    }
  });

  it.each([
    ['aprendiz', ['forca', 'agilidade', 'vigor', 'sorte']],
    ['espadachim', ['forca', 'agilidade', 'vigor', 'sorte']],
    ['mago', ['agilidade', 'vigor', 'mente', 'sorte']],
    ['arqueiro', ['agilidade', 'vigor', 'sorte']],
  ] as [ClassId, Stat[]][])('%s só recebe os atributos que usa', (classId, stats) => {
    const w = createWorld(1);
    w.player.classId = classId;
    w.player.classXp = -1e6;
    gainXp(w, baseXpToNext(1));
    expect(ids(w)).toEqual(stats.map((stat) => `stat:${stat}`));
  });

  it('a mesma semente dá as mesmas opções', () => {
    const play = (seed: number) => {
      const w = createWorld(seed);
      gainXp(w, xpFor(classXpToNext, 18));
      const seen: string[][] = [];
      while (w.pending.length) {
        seen.push(ids(w));
        choose(w, seen.length % w.pending[0].length);
      }
      return JSON.stringify([seen, w.player]);
    };
    expect(play(7)).toBe(play(7));
    expect(play(7)).not.toBe(play(8));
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
    w.time = MATCH_DURATION - 0.001;
    w.player.baseXp = 24;
    dropItem(w, 'xp', 3, { x: 0, z: 0 });
    step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, 1 / 60);
    expect(w.player.baseLevel).toBe(2);
    expect(w.status).toBe('won');
  });
});

describe('aviso de troca de classe', () => {
  it('choose() deixa em w.events o classChange e nada do passo anterior', () => {
    const w = aprendiz(1, 9);
    classLevelTo(w, 10);
    w.player.pos = { x: 3, z: -2 };
    while (w.pendingKinds[0] !== 'class') choose(w, 0);
    w.events.push({ type: 'levelUp', track: 'class' });
    choose(w, ids(w).indexOf('class:mago'));
    expect(w.events).toEqual([{ type: 'classChange', classId: 'mago', pos: { x: 3, z: -2 } }]);
    choose(w, 0);
    expect(w.events).toEqual([]);
  });
});
