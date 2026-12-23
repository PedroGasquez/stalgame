import { describe, expect, it } from 'vitest';
import { CASTING, CLASSES, HERO, SKILLS } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { choose, gainXp } from '../src/sim/progression';
import type { ButtonSkillId, ClassId, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
const pressQ: Intent = { ...still, cast: [true, false] };
const pressE: Intent = { ...still, cast: [false, true] };
const walk: Intent = { move: { x: 1, z: 0 }, cast: [false, false] };

/** A hero with both buttons of the class, on an empty field where nothing arrives. */
function world(classId: ClassId): World {
  const w = createWorld(1);
  w.enemies.length = 0;
  w.time = -1e9;
  w.player.classId = classId;
  w.player.skills = Object.fromEntries(CLASSES[classId].buttons.map((id) => [id, 1]));
  w.player.hp = w.player.maxHp = 1e9;
  return w;
}

/** A creature that stays where it is and does not die. */
function post(w: World, x: number, z = 0) {
  const e = spawnEnemy(w, 'relojim', { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

function run(w: World, seconds: number, intent = still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(w, intent, DT);
    events.push(...w.events);
  }
  return events;
}

const of = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

const PREPARED: [ClassId, ButtonSkillId, Intent][] = [
  ['espadachim', 'pancada', pressQ],
  ['mago', 'chuvaDeBrasas', pressQ],
  ['mago', 'circuloDeVelas', pressE],
  ['arqueiro', 'tempestadeDeFlechas', pressQ],
];

describe('conjuração', () => {
  it('skill com preparo avisa, espera o tempo e só então sai e recarrega', () => {
    for (const [classId, skill, press] of PREPARED) {
      const w = world(classId);
      post(w, 3);
      const time = CASTING.time[skill];
      const start = run(w, DT, press);
      expect(of(start, 'castStart')).toMatchObject([{ skill, time }]);
      expect(w.player.casting).toMatchObject({ skill, left: time, total: time });
      expect(of(start, 'cast')).toEqual([]);
      expect(of(run(w, time - DT), 'cast')).toEqual([]);
      expect(w.player.cooldowns[skill] ?? 0).toBe(0);
      expect(of(run(w, 2 * DT), 'cast')).toMatchObject([{ skill }]);
      expect(w.player.casting).toBeNull();
      expect(w.player.cooldowns[skill]).toBeGreaterThan(5);
    }
  });

  it('sem alvo nada acontece e a recarga fica guardada', () => {
    for (const [classId, skill, press] of PREPARED) {
      const w = world(classId);
      post(w, 30);
      expect(run(w, DT, press)).toEqual([]);
      expect(w.player.casting).toBeNull();
      expect(w.player.cooldowns[skill] ?? 0).toBe(0);
    }
  });

  it('Pancada e Círculo saem onde o herói está no fim', () => {
    for (const [classId, , press] of PREPARED.filter(([, skill]) => skill === 'pancada' || skill === 'circuloDeVelas')) {
      const w = world(classId);
      post(w, 3);
      run(w, DT, press);
      const events = run(w, 1, walk);
      const [cast] = of(events, 'cast');
      expect(cast.pos.x).toBeGreaterThan(0.5);
    }
  });

  it('Chuva e Tempestade caem onde foram miradas', () => {
    for (const [classId, , press] of PREPARED.filter(([, skill]) => skill === 'chuvaDeBrasas' || skill === 'tempestadeDeFlechas')) {
      const w = world(classId);
      const e = post(w, 8);
      const aimed = { ...e.pos };
      run(w, DT, press);
      expect(w.player.casting!.pos).toEqual(aimed);
      e.pos.x = 30;
      expect(of(run(w, 1), 'cast')[0].pos).toEqual(aimed);
    }
  });

  it('conjurando, anda a 60%, não ataca e dano não interrompe', () => {
    const w = world('mago');
    const e = post(w, 1.2);
    run(w, DT, pressQ);
    w.player.attackTimer = e.contactTimer = 0;
    const events = run(w, CASTING.time.chuvaDeBrasas - 2 * DT, { ...walk, move: { x: 0, z: 1 } });
    expect(of(events, 'attack')).toEqual([]);
    expect(of(events, 'playerHit').length).toBeGreaterThan(0);
    expect(w.player.casting).not.toBeNull();
    const speed = HERO.speed * (1 + HERO.speedPerAgilidade);
    expect(w.player.pos.z).toBeCloseTo(speed * CASTING.moveSpeed * (CASTING.time.chuvaDeBrasas - 2 * DT), 5);
    expect(of(run(w, 1), 'attack').length).toBeGreaterThan(0);
  });

  it('skills automáticas continuam', () => {
    const w = world('mago');
    w.player.skills.fagulhas = 1;
    post(w, 3);
    run(w, DT, pressQ);
    w.player.cooldowns.fagulhas = 0;
    expect(of(run(w, 0.2), 'damage').length).toBeGreaterThan(0);
    expect(w.player.casting).not.toBeNull();
  });

  it('uma conjuração por vez: outro botão é ignorado', () => {
    const w = world('mago');
    post(w, 3);
    run(w, DT, pressQ);
    const events = run(w, 0.3, pressE);
    expect(of(events, 'castStart')).toEqual([]);
    expect(w.player.casting!.skill).toBe('chuvaDeBrasas');
  });

  it('a escolha de cartão pausa a conjuração', () => {
    const w = world('mago');
    post(w, 3);
    run(w, DT, pressQ);
    gainXp(w, 30);
    run(w, 2);
    expect(w.player.casting!.left).toBe(CASTING.time.chuvaDeBrasas);
    while (w.pending.length) choose(w, 0);
    expect(of(run(w, 1), 'cast').map((e) => e.skill)).toContain('chuvaDeBrasas');
  });

  it('tempo zero sai na hora', () => {
    for (const [classId, skill] of [['espadachim', 'muralha'], ['arqueiro', 'ventoAFavor']] as const) {
      const w = world(classId);
      const events = run(w, DT, pressE);
      expect(of(events, 'cast')).toMatchObject([{ skill }]);
      expect(of(events, 'castStart')).toEqual([]);
      expect(w.player.casting).toBeNull();
      expect(w.player.cooldowns[skill]).toBe(SKILLS[skill].cooldown);
    }
  });
});
