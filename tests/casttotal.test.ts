import { describe, expect, it } from 'vitest';
import { CASTING } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { updateSkills } from '../src/sim/skills';
import type { ButtonSkillId, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
Object.assign(CASTING.time, { pancada: 0, chuvaDeBrasas: 0, circuloDeVelas: 0, tempestadeDeFlechas: 0 });

/** Casts one button skill on two creatures that do not die, and runs it to the end. */
function castOnce(skill: ButtonSkillId, seconds = 8): { w: World; steps: GameEvent[][] } {
  const w = createWorld(1);
  w.enemies.length = 0;
  w.player.classId = skill === 'pancada' || skill === 'muralha' ? 'espadachim'
    : skill === 'tempestadeDeFlechas' ? 'arqueiro' : 'mago';
  w.player.skills = { [skill]: 1 };
  for (const x of [1, -1]) {
    const e = spawnEnemy(w, 'bulim', { x, z: 0 });
    e.hp = e.maxHp = 1e9;
  }
  const cast: Intent = {
    ...still,
    cast: [['pancada', 'chuvaDeBrasas', 'tempestadeDeFlechas'].includes(skill), ['muralha', 'circuloDeVelas'].includes(skill)],
  };
  const steps: GameEvent[][] = [];
  for (let i = 0; i < seconds / DT; i++) {
    w.events.length = 0;
    updateSkills(w, i ? still : cast, DT);
    steps.push([...w.events]);
  }
  return { w, steps };
}

describe('total da conjuração', () => {
  it('soma todo o dano de um lance, no máximo um aviso por passo', () => {
    for (const skill of ['pancada', 'muralha', 'chuvaDeBrasas', 'circuloDeVelas', 'tempestadeDeFlechas'] as const) {
      const { steps } = castOnce(skill);
      let sum = 0;
      const ids = new Set<number>();
      let totals = 0;
      for (const events of steps) {
        const hits = events.filter((e) => e.type === 'damage');
        const told = events.filter((e) => e.type === 'castTotal');
        sum += hits.reduce((a, h) => a + h.amount, 0);
        expect(told.length, skill).toBe(hits.length ? 1 : 0);
        for (const t of told) {
          expect(t).toMatchObject({ skill, total: sum });
          ids.add(t.castId);
          totals++;
        }
      }
      expect(totals, skill).toBeGreaterThan(0);
      expect(ids.size, skill).toBe(1);
    }
  });

  it('cada lance tem o seu número', () => {
    const { w, steps } = castOnce('pancada', DT);
    w.player.cooldowns.pancada = 0;
    w.events.length = 0;
    updateSkills(w, { ...still, cast: [true, false] }, DT);
    const id = (events: GameEvent[]) => events.find((e) => e.type === 'castTotal')!.castId;
    expect(id(w.events)).not.toBe(id(steps[0]));
  });
});
