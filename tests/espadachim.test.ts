import { describe, expect, it } from 'vitest';
import { CASTING, CLASSES, DAMAGE, ENEMIES, SKILLS } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { updateSkills } from '../src/sim/skills';
import type { EnemyKind, GameEvent, Intent, SkillId, World } from '../src/sim/types';
import { createWorld as newMatch, step } from '../src/sim/world';

// What each skill does, without the preparation: that is casting.test.ts.
Object.assign(CASTING.time, { pancada: 0, chuvaDeBrasas: 0, circuloDeVelas: 0, tempestadeDeFlechas: 0 });

/** A match on an empty field: the tests put their own creatures. */
function createWorld(seed: number): World {
  const w = newMatch(seed);
  w.enemies.length = 0;
  return w;
}

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };
const pressQ: Intent = { ...still, cast: [true, false] };
const pressE: Intent = { ...still, cast: [false, true] };

/** An Espadachim who knows exactly the given skills. Every roll is 1 and never critical. */
function world(skills: Partial<Record<SkillId, number>>): World {
  const w = createWorld(1);
  w.player.classId = 'espadachim';
  w.player.skills = skills;
  w.rng = () => 0.5;
  return w;
}

/** A creature that will not die during the test. */
function sturdy(w: World, x: number, z = 0, kind: EnemyKind = 'bulim') {
  const e = spawnEnemy(w, kind, { x, z });
  e.hp = e.maxHp = 1e9;
  return e;
}

/** Runs only the skills, so nothing walks or attacks. Returns every event emitted. */
function run(w: World, seconds: number, intent = still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    w.events.length = 0;
    updateSkills(w, intent, DT);
    events.push(...w.events);
  }
  return events;
}

const damage = (events: GameEvent[]) => events.filter((e) => e.type === 'damage');
const casts = (events: GameEvent[]) => events.filter((e) => e.type === 'cast');
const hitIds = (events: GameEvent[]) => damage(events).map((h) => h.enemyId);

/** Damage of one hit at the given level, with the numbers of data.ts. */
const amountAt = (skill: 'redemoinho' | 'corteDeVento' | 'pancada' | 'muralha', level: number) =>
  Math.round(DAMAGE.base * (SKILLS[skill].mult + SKILLS[skill].multPerLevel * (level - 1)));

const LEVELS = [1, 2, 3, 4, 5];
const BODY = ENEMIES.bulim.radius;
const { redemoinho, corteDeVento, pancada, muralha } = SKILLS;

/** The steps, out of `count` cooldowns or intervals, in which something repeats. */
const everyStep = (seconds: number, count: number) =>
  Array.from({ length: count }, (_, i) => i * Math.ceil(seconds / DT - 1e-6));

describe('Redemoinho', () => {
  it('acerta uma vez cada criatura em volta, de todos os lados, e empurra um pouco', () => {
    const w = world({ redemoinho: 1 });
    const { radius, push } = redemoinho;
    const near = [[1, 0], [-1, 0], [0, radius], [0, -radius]].map(([x, z]) => sturdy(w, x, z));
    const far = sturdy(w, radius + BODY + 1);
    const events = run(w, DT);
    expect(casts(events)).toEqual([{ type: 'cast', skill: 'redemoinho', pos: { x: 0, z: 0 } }]);
    expect(hitIds(events)).toEqual(near.map((e) => e.id));
    const distances = near.map((e) => Math.hypot(e.pos.x, e.pos.z));
    [1, 1, radius, radius].forEach((d, i) => expect(distances[i]).toBeCloseTo(d + push));
    expect(push).toBeGreaterThan(0);
    expect(far.pos).toEqual({ x: radius + BODY + 1, z: 0 });
  });

  it('o corpo de quem está na beira conta', () => {
    const w = world({ redemoinho: 1 });
    const close = sturdy(w, 1);
    const edge = sturdy(w, 0, redemoinho.radius + BODY - 0.1);
    const out = sturdy(w, 0, -redemoinho.radius - BODY - 0.1);
    const hit = hitIds(run(w, DT));
    expect(hit).toEqual([close.id, edge.id]);
    expect(hit).not.toContain(out.id);
  });

  it('dispara assim que o corpo de alguém vivo entra no giro, nem antes', () => {
    for (const kind of ['bulim', 'novelo', 'relojim'] as const) {
      const w = world({ redemoinho: 1 });
      const reach = SKILLS.redemoinho.radius + ENEMIES[kind].radius;
      const e = sturdy(w, reach + 0.01, 0, kind);
      sturdy(w, 1).hp = 0;
      expect(run(w, 1)).toEqual([]);
      expect(w.player.cooldowns.redemoinho ?? 0).toBe(0);
      e.pos.x = reach - 0.01;
      expect(hitIds(run(w, DT))).toEqual([e.id]);
    }
  });

  it('bate mais forte a cada nível, uma vez por recarga', () => {
    for (const level of LEVELS) {
      const w = world({ redemoinho: level });
      const e = sturdy(w, 1);
      const times: number[] = [];
      for (let i = 0; i < (redemoinho.cooldown * 2.5) / DT; i++) {
        e.pos.x = 1;
        const hits = damage(run(w, DT));
        hits.forEach((h) => expect(h.amount).toBe(amountAt('redemoinho', level)));
        if (hits.length) times.push(i);
      }
      expect(times).toEqual(everyStep(redemoinho.cooldown, 3));
    }
    expect(amountAt('redemoinho', 5)).toBeGreaterThan(amountAt('redemoinho', 1));
  });

  it('sem ninguém perto, fica pronto', () => {
    const w = world({ redemoinho: 1 });
    const e = sturdy(w, redemoinho.radius + BODY + 1);
    expect(run(w, 5)).toEqual([]);
    expect(w.player.cooldowns.redemoinho ?? 0).toBe(0);
    e.pos.x = redemoinho.radius;
    expect(damage(run(w, DT))).toHaveLength(1);
  });
});

describe('Corte de Vento', () => {
  it('vai na direção da mais próxima e atravessa tudo no caminho, uma vez cada', () => {
    const w = world({ corteDeVento: 1 });
    w.player.pos = { x: 10, z: 5 };
    const line = [0.3, 0.6, 0.9].map((part) => sturdy(w, 10, 5 + corteDeVento.range * part));
    const side = sturdy(w, 10 + corteDeVento.range * 0.6, 5);
    const behind = sturdy(w, 10, 5 - corteDeVento.range * 0.6);
    const events = run(w, 1);
    const [cast] = casts(events);
    expect(casts(events)).toHaveLength(1);
    expect(cast).toMatchObject({ skill: 'corteDeVento', pos: { x: 10, z: 5 } });
    expect(cast.dir!.x).toBeCloseTo(0);
    expect(cast.dir!.z).toBeCloseTo(1);
    const hit = hitIds(events);
    expect(hit).toEqual(line.map((e) => e.id));
    expect(hit).not.toContain(side.id);
    expect(hit).not.toContain(behind.id);
    expect(w.projectiles).toEqual([]);
  });

  it('é largo: pega quem está ao lado da linha', () => {
    const w = world({ corteDeVento: 1 });
    const aimed = sturdy(w, 3);
    const beside = sturdy(w, 5, corteDeVento.radius + BODY - 0.1);
    const away = sturdy(w, 5, -corteDeVento.radius - BODY - 0.1);
    const hit = hitIds(run(w, 1));
    expect(hit).toEqual([aimed.id, beside.id]);
    expect(hit).not.toContain(away.id);
  });

  it('acerta também quem está encostado no herói', () => {
    for (const [kind, x] of [['bulim', 1], ['novelo', 0.9], ['relojim', 1.2]] as const) {
      const w = world({ corteDeVento: 1 });
      sturdy(w, x, 0, kind);
      expect(damage(run(w, 1))).toHaveLength(1);
    }
  });

  it('bate mais forte a cada nível, uma vez por recarga', () => {
    for (const level of LEVELS) {
      const w = world({ corteDeVento: level });
      sturdy(w, 4);
      const events = run(w, corteDeVento.cooldown * 2 + 1);
      expect(casts(events)).toHaveLength(3);
      expect(damage(events).map((h) => h.amount)).toEqual(Array(3).fill(amountAt('corteDeVento', level)));
    }
    expect(amountAt('corteDeVento', 5)).toBeGreaterThan(amountAt('corteDeVento', 1));
  });

  it('sem ninguém no alcance, fica pronto', () => {
    const w = world({ corteDeVento: 1 });
    const e = sturdy(w, corteDeVento.range + 0.5);
    expect(run(w, 5)).toEqual([]);
    expect(w.projectiles).toEqual([]);
    expect(w.player.cooldowns.corteDeVento ?? 0).toBe(0);
    e.pos.x = corteDeVento.range - 0.2;
    expect(damage(run(w, 1))).toHaveLength(1);
  });
});

describe('Pancada no Chão', () => {
  it('um golpe forte em todos em volta, que empurra', () => {
    for (const level of LEVELS) {
      const w = world({ pancada: level });
      const edge = pancada.radius + BODY - 0.2;
      const near = [sturdy(w, 1), sturdy(w, -2), sturdy(w, 0, edge)];
      const far = sturdy(w, 0, -edge - 0.4);
      const events = run(w, 1, pressQ);
      expect(casts(events)).toEqual([{ type: 'cast', skill: 'pancada', pos: { x: 0, z: 0 } }]);
      expect(hitIds(events)).toEqual(near.map((e) => e.id));
      expect(damage(events).every((h) => h.amount === amountAt('pancada', level))).toBe(true);
      near.forEach((e, i) =>
        expect(Math.hypot(e.pos.x, e.pos.z)).toBeCloseTo([1, 2, edge][i] + pancada.push));
      expect(far.pos.z).toBe(-edge - 0.4);
    }
  });

  it('sem alvo não gasta recarga, e com alvo sempre acerta alguém', () => {
    const w = world({ pancada: 1 });
    const e = sturdy(w, SKILLS.pancada.range + 0.1);
    expect(run(w, 1, pressQ)).toEqual([]);
    expect(w.player.cooldowns.pancada ?? 0).toBe(0);
    e.pos.x = SKILLS.pancada.range;
    expect(damage(run(w, DT, pressQ))).toHaveLength(1);
    expect(pancada.push).toBeGreaterThan(redemoinho.push);
    expect(w.player.cooldowns.pancada).toBe(SKILLS.pancada.cooldown);
  });

  it('segurar o botão espera a recarga', () => {
    const w = world({ pancada: 1 });
    const e = sturdy(w, 2);
    let count = 0;
    for (let i = 0; i < (pancada.cooldown * 2.5) / DT; i++) {
      e.pos.x = 2;
      count += casts(run(w, DT, pressQ)).length;
    }
    expect(count).toBe(3);
  });

  it('o empurrão não tira ninguém da arena', () => {
    const w = world({ redemoinho: 1, pancada: 1 });
    w.player.pos.x = 58;
    const pinned = [sturdy(w, 59.8), sturdy(w, 58, 14)];
    pinned[1].pos.z = 3;
    run(w, DT, pressQ);
    for (const e of pinned) expect(Math.hypot(e.pos.x, e.pos.z)).toBeLessThanOrEqual(60 + 1e-9);
    expect(pinned[0].pos.x).toBeCloseTo(60);
  });
});

describe('Muralha de Pano', () => {
  /** The first on the cast, and none when it ends. */
  const HITS = Math.ceil(muralha.duration / muralha.interval - 1e-6);

  it('não precisa de alvo, dura o tempo dela e recarrega', () => {
    const w = world({ muralha: 1 });
    const events = run(w, DT, pressE);
    expect(events).toEqual([{ type: 'cast', skill: 'muralha', pos: { x: 0, z: 0 } }]);
    const { duration, cooldown } = muralha;
    expect(w.buffs.muralha).toBe(duration);
    run(w, duration - 0.05, pressE);
    expect(w.buffs.muralha).toBeGreaterThan(0);
    run(w, 0.05);
    expect(w.buffs.muralha).toBe(0);
    expect(casts(run(w, cooldown - duration - 0.05, pressE))).toHaveLength(0);
    expect(casts(run(w, 0.1, pressE))).toHaveLength(1);
  });

  it('machuca quem está perto no ritmo exato, do início ao fim, em todos os níveis', () => {
    for (const level of LEVELS) {
      const w = world({ muralha: level });
      const near = sturdy(w, 1);
      sturdy(w, muralha.radius + BODY + 0.1);
      const steps: number[] = [];
      for (let i = 0; i < (muralha.duration + 2) / DT; i++) {
        for (const hit of damage(run(w, DT, i === 0 ? pressE : still))) {
          expect(hit).toMatchObject({ enemyId: near.id, amount: amountAt('muralha', level) });
          steps.push(i);
        }
      }
      expect(steps).toEqual(everyStep(muralha.interval, HITS));
      expect(near.pos.x).toBe(1); // it holds them there, without a push
    }
    expect(amountAt('muralha', 5)).toBeGreaterThan(amountAt('muralha', 1));
  });

  it('mantém o ritmo com passos de outro tamanho', () => {
    const w = world({ muralha: 1 });
    sturdy(w, 1);
    let hits = 0;
    for (let i = 0; i < (muralha.duration + 1) / 0.007; i++) {
      w.events.length = 0;
      updateSkills(w, i === 0 ? pressE : still, 0.007);
      hits += damage(w.events).length;
    }
    expect(hits).toBe(HITS);
  });

  it('acompanha o herói', () => {
    const w = world({ muralha: 1 });
    const e = sturdy(w, 20);
    expect(damage(run(w, 1, pressE))).toEqual([]);
    w.player.pos.x = 19;
    expect(hitIds(run(w, muralha.interval))).toEqual([e.id]);
  });

  it('corta o dano recebido na partida, só enquanto dura', () => {
    const lost = (skills: Partial<Record<SkillId, number>>) => {
      const w = world(skills);
      w.player.attackTimer = Infinity;
      sturdy(w, 0.9);
      step(w, pressE, DT); // the contact comes before the cast
      const start = w.player.hp;
      for (let i = 0; i < (muralha.duration - 0.1) / DT; i++) step(w, still, DT);
      return start - w.player.hp;
    };
    const without = lost({});
    expect(without).toBeGreaterThan(ENEMIES.bulim.damage * CLASSES.espadachim.damageTaken * 5); // many contacts
    expect(muralha.damageTaken).toBeLessThan(1);
    expect(lost({ muralha: 1 })).toBeCloseTo(without * muralha.damageTaken);
  });
});

describe('skills do Espadachim juntas', () => {
  it('usam a Força', () => {
    const w = world({ redemoinho: 1 });
    w.player.stats.mente = 100;
    sturdy(w, 1);
    expect(damage(run(w, DT))[0].amount).toBe(amountAt('redemoinho', 1));
    w.player.stats.forca = 1 + 1 / DAMAGE.perStat; // twice the damage
    w.player.cooldowns = {};
    expect(damage(run(w, DT))[0].amount).toBe(Math.round(DAMAGE.base * redemoinho.mult * 2));
  });

  it('só disparam as que o herói tem', () => {
    const w = world({});
    sturdy(w, 1);
    expect(run(w, 5, { ...still, cast: [true, true] })).toEqual([]);
    expect(w.player.cooldowns).toEqual({});
    expect(w.buffs).toEqual({});
  });

  it('o estado sobrevive a JSON', () => {
    const w = world({ redemoinho: 1, corteDeVento: 1, pancada: 1, muralha: 1 });
    sturdy(w, 2.5);
    run(w, DT, { ...still, cast: [true, true] });
    expect(w.projectiles).toHaveLength(1);
    const { rng: _, ...state } = w;
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('desempenho', () => {
  it('300 criaturas com as quatro skills ficam abaixo de 4 ms por passo', () => {
    const w = world({ redemoinho: 5, corteDeVento: 5, pancada: 5, muralha: 5 });
    w.player.hp = Infinity;
    for (let i = 0; i < 300; i++) {
      const angle = (i / 300) * Math.PI * 2;
      const r = 2 + (i % 10);
      const kind = (['bulim', 'novelo', 'relojim'] as const)[i % 3];
      sturdy(w, r * Math.cos(angle), r * Math.sin(angle), kind);
    }
    for (let i = 0; i < 60; i++) step(w, still, DT); // warm up
    const both: Intent = { ...still, cast: [true, true] };
    const cast = new Set<string>();
    const start = performance.now();
    for (let i = 0; i < 300; i++) {
      step(w, both, DT);
      for (const c of casts(w.events)) cast.add(c.skill);
    }
    const average = (performance.now() - start) / 300;
    expect(cast.size).toBe(4);
    expect(w.enemies).toHaveLength(300);
    expect(average).toBeLessThan(4);
  });
});
