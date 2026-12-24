import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import { CASTING } from '../src/sim/data';
import type { ButtonSkillId, ClassId } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { createCastFx } from '../src/view/castfx';
import { createCeremony } from '../src/view/ceremony';
import { LOOK, MarkBatch } from '../src/view/marks';
import { RibbonBatch } from '../src/view/ribbons';
import type { Kit } from '../src/view/skillfx';

const HERO = { x: 3, z: -2 };
const marked = vi.spyOn(MarkBatch.prototype, 'add');
const ribboned = vi.spyOn(RibbonBatch.prototype, 'add');

let kit: Kit;
let glow: number;

beforeEach(() => {
  const scene = new THREE.Scene();
  glow = 1;
  kit = {
    solid: new THREE.MeshBasicMaterial(), marks: new MarkBatch(scene, 64, 3), behind: new MarkBatch(scene, 64, 8),
    over: new MarkBatch(scene, 64, 13), ribbons: new RibbonBatch(scene, 24), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z),
    burst: vi.fn(), ring: vi.fn(), shake: vi.fn(), shine: () => glow,
  };
  marked.mockClear();
  ribboned.mockClear();
});

type Mark = { look: number; at: number; strength: number; x: number; z: number; size: number };
const seen = (): Mark[] =>
  marked.mock.calls.map(([matrix, look, at, , strength]) => ({
    look, at, strength, x: matrix.elements[12], z: matrix.elements[14], size: matrix.elements[0],
  }));

describe('subir de nível', () => {
  /** Everything drawn in one frame, this long after the level. */
  const levelAt = (track: 'base' | 'class', seconds: number) => {
    const ceremony = createCeremony(kit);
    ceremony.levelUp(track, HERO);
    ceremony.draw(HERO, seconds);
    const now = { marks: seen(), ribbons: ribboned.mock.calls.length };
    marked.mockClear();
    ribboned.mockClear();
    return now;
  };

  it('o de base tem coluna de luz, fitas e centelhas, e o de classe é menor', () => {
    const base = levelAt('base', 0.5);
    const small = levelAt('class', 0.35);
    for (const { marks, ribbons } of [base, small]) {
      expect(marks.map(({ look }) => look)).toEqual(expect.arrayContaining([LOOK.lace, LOOK.beam, LOOK.star]));
      expect(ribbons).toBeGreaterThan(0);
    }
    expect(base.marks.length).toBeGreaterThan(small.marks.length);
    expect(base.ribbons).toBeGreaterThan(small.ribbons);
    const lace = ({ marks }: { marks: Mark[] }) => marks.find(({ look }) => look === LOOK.lace)!.size;
    expect(lace(base)).toBeGreaterThan(lace(small) * 1.3);
  });

  it('acaba sozinho, sem parar o jogo', () => {
    const ceremony = createCeremony(kit);
    ceremony.levelUp('base', HERO);
    expect(ceremony.celebrating()).toBe(false);
    ceremony.draw(HERO, 2);
    expect(seen()).toEqual([]);
  });

  it('com "Menos brilho" a luz é mais fraca', () => {
    const strongest = () => Math.max(...levelAt('base', 0.4).marks.map(({ strength }) => strength));
    const full = strongest();
    glow = 0.4;
    expect(strongest()).toBeLessThan(full * 0.85);
  });
});

describe('onda que empurra as criaturas', () => {
  const RADIUS = 5;
  const TIME = 0.4;
  /** The wave this long after the rules started the push. */
  const waveAt = (seconds: number) => {
    marked.mockClear();
    const ceremony = createCeremony(kit);
    ceremony.push(RADIUS, TIME);
    ceremony.draw(HERO, seconds);
    return marked.mock.contexts.flatMap((batch, i) => {
      const [matrix, look, at, , strength] = marked.mock.calls[i];
      return look === LOOK.gust ? [{ batch, at, strength, x: matrix.elements[12], z: matrix.elements[14], size: matrix.elements[0] }] : [];
    });
  };

  it('abre do herói até onde elas são empurradas, no mesmo tempo, e some logo depois', () => {
    const [half] = waveAt(TIME / 2);
    expect(half).toMatchObject({ ...HERO });
    expect(half.at).toBeCloseTo(0.5);
    const [whole] = waveAt(TIME);
    expect(whole.at).toBeCloseTo(1);
    // The formula stops its hem at 0.96 of the square.
    expect(whole.size * 0.96).toBeCloseTo(RADIUS);
    expect(waveAt(TIME + 0.3)).toEqual([]);
  });

  it('corre por cima da multidão, e com "Menos brilho" por baixo dela, mais fraca', () => {
    const [full] = waveAt(TIME / 2);
    expect(full.batch).toBe(kit.over);
    glow = 0.4;
    const [soft] = waveAt(TIME / 2);
    expect(soft.batch).toBe(kit.marks);
    expect(soft.strength).toBeLessThan(full.strength * 0.85);
  });
});

describe('conjuração', () => {
  const prepare = (classId: ClassId, skill: ButtonSkillId, share: number) => {
    const world = createWorld(1);
    world.player.classId = classId;
    const total = CASTING.time[skill];
    world.player.casting = { skill, pos: { x: 9, z: 4 }, left: total * (1 - share), total };
    const fx = createCastFx(kit);
    fx.draw(world, HERO, 1, STEP);
    fx.draw(world, HERO, 1, 0.2); // past the moment in which it appears
    const marks = seen();
    marked.mockClear();
    return marks;
  };
  const find = (marks: Mark[], look: number) => marks.filter((mark) => mark.look === look).at(-1)!;

  it('cada classe borda o seu bastidor no chão, em volta do herói', () => {
    const cases = [
      ['espadachim', 'pancada', LOOK.hoopSwords], ['mago', 'chuvaDeBrasas', LOOK.hoopFlames],
      ['arqueiro', 'tempestadeDeFlechas', LOOK.hoopFeathers],
    ] as const;
    for (const [classId, skill, look] of cases) {
      const hoop = find(prepare(classId, skill, 0.5), look);
      expect(hoop).toMatchObject(HERO);
      expect(hoop.at).toBeCloseTo(0.5);
    }
  });

  it('a marca fica onde a skill vai cair e enche até a hora certa', () => {
    const early = find(prepare('mago', 'chuvaDeBrasas', 0.2), LOOK.target);
    const late = find(prepare('mago', 'chuvaDeBrasas', 0.9), LOOK.target);
    expect(early).toMatchObject({ x: 9, z: 4 });
    expect(early.at).toBeCloseTo(0.2);
    expect(late.at).toBeCloseTo(0.9);
    expect(late.size).toBeCloseTo(4); // the reach of the skill
    // The ones that go off around the hero follow him.
    expect(find(prepare('espadachim', 'pancada', 0.5), LOOK.target)).toMatchObject(HERO);
  });

  it('sem nada em preparo não há desenho', () => {
    createCastFx(kit).draw(createWorld(1), HERO, 1, STEP);
    expect(seen()).toEqual([]);
  });
});
