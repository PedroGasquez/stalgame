// Dona Fiapo.
import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy, hurtByHer, hurtHero } from '../src/sim/combat';
import { HERO, PUPPET, VALETE } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { onThread, waysOut } from '../src/sim/puppet';
import type { ClassId, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

function run(w: World, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(w, still, STEP);
    events.push(...w.events);
  }
  return events;
}

function fight(seed = 1) {
  const w = createWorld(seed);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.next = { valete: Infinity, lebre: Infinity, sopeira: Infinity, champion: Infinity, magnet: Infinity };
  w.player.attackTimer = 1e9;
  w.player.maxHp = w.player.hp = 1e9;
  w.time = PUPPET.warnAt;
  step(w, still, STEP);
  w.time = PUPPET.arriveAt;
  step(w, still, STEP);
  return { w, puppet: w.puppet!, body: w.enemies.find((e) => e.kind === 'marionete')! };
}

/** Makes this her next attack, right now. */
function doing(w: World, move: 'sobe' | 'prende'): GameEvent[] {
  // With the one before out of the choice, the roll picks between the two left.
  w.puppet!.last = 'fios';
  const rng = w.rng;
  w.rng = () => (move === 'sobe' ? 0 : 0.99);
  w.puppet!.left = STEP;
  const events = run(w, STEP);
  w.rng = rng;
  return events;
}

describe('Dona Fiapo', () => {
  it('é anunciada às 4:50 e desce às 5:00', () => {
    const { w, body } = fight();
    expect([w.puppetStage, body.hp]).toEqual(['luta', body.maxHp]);
  });

  it('os fios aparecem antes, e só o corte fere quem está em cima', () => {
    const { w } = fight();
    w.puppet!.last = 'sobe';
    const rng = w.rng;
    // The first roll picks the attack; the pattern is rolled as usual.
    w.rng = () => ((w.rng = rng), 0);
    w.puppet!.left = STEP;
    const before = w.player.hp;
    const aim = run(w, STEP).find((e) => e.type === 'puppetThreads')!;
    expect(aim).toMatchObject({ phase: 'aim', time: PUPPET.threads.aim });
    expect(w.puppet!.threads).toHaveLength(2 * PUPPET.threads.pairs);
    // Few ways out, and never none.
    expect(waysOut(w.puppet!.threads, w.player.pos)).toBeGreaterThan(0);
    expect(w.puppet!.threads.some((t) => onThread(t, w.player.pos))).toBe(true);
    expect(w.player.hp).toBe(before);
    run(w, PUPPET.threads.aim + STEP);
    expect(w.player.hp).toBeLessThan(before);
  });

  it('puxada, cai na sombra marcada e fica tonta, levando mais dano', () => {
    const { w, body } = fight();
    const lift = doing(w, 'sobe').find((e) => e.type === 'puppetLift')!;
    expect(lift).toMatchObject({ target: w.player.pos, time: PUPPET.yank.time });
    const fall = run(w, PUPPET.yank.time + STEP);
    expect(fall.map((e) => e.type)).toEqual(expect.arrayContaining(['puppetFall', 'puppetDizzy', 'playerHit']));
    expect(body.pos).toEqual(w.puppet!.target);
    const hp = body.hp;
    w.rng = () => 0.5;
    const dealt = hitEnemy(w, body, 1, 'forca');
    body.hp = hp;
    w.puppet!.move = 'anda';
    expect(dealt / hitEnemy(w, body, 1, 'forca')).toBeCloseTo(PUPPET.dizzy.damageTaken, 1);
  });

  it('prende até 6 criaturas, que correm mais, até um golpe forte', () => {
    const { w, body } = fight();
    for (let i = 0; i < 9; i++) spawnEnemy(w, 'bulim', { x: body.pos.x + 2 + i * 0.3, z: body.pos.z });
    const bind = doing(w, 'prende').find((e) => e.type === 'puppetBind')!;
    expect(bind).toMatchObject({ type: 'puppetBind' });
    expect(w.enemies.filter((e) => e.bound > 0)).toHaveLength(PUPPET.bind.count);
    w.rng = () => 0; // a critical hit
    hitEnemy(w, body, 1, 'forca');
    expect(w.enemies.filter((e) => e.bound > 0)).toHaveLength(0);
  });

  it('na metade da vida um fio arrebenta, uma vez só', () => {
    const { w, body } = fight();
    body.hp = body.maxHp * PUPPET.rage.at;
    const events = run(w, 6);
    expect(events.filter((e) => e.type === 'puppetRage')).toHaveLength(1);
    expect(w.puppet!.rage).toBe(true);
  });

  it('não vencida até 7:30, é recolhida sem prêmio', () => {
    const { w } = fight();
    w.time = PUPPET.leaveAt;
    const events = run(w, STEP);
    expect(events.map((e) => e.type)).toContain('puppetLeaves');
    expect([w.puppetStage, w.puppet, w.drops]).toEqual(['recolhida', null, []]);
    expect(w.enemies.some((e) => e.kind === 'marionete')).toBe(false);
  });

  it('vencida, deixa sucata, poção e um embrulho melhorado', () => {
    const { w, body } = fight();
    body.hp = 1;
    hitEnemy(w, body, 1, 'forca');
    expect(w.puppetStage).toBe('derrotada');
    run(w, PUPPET.reward.after + STEP);
    expect(w.drops.filter((d) => d.kind === 'sucata').reduce((n, d) => n + d.value, 0)).toBe(PUPPET.reward.sucata);
    expect(w.drops.find((d) => d.kind === 'embrulho')).toMatchObject({ value: 1 });
  });
});

describe('os golpes novos da Dona Fiapo', () => {
  it('as criaturas presas miram uma linha e avançam de verdade', () => {
    const { w, body } = fight();
    for (let i = 0; i < 6; i++) spawnEnemy(w, 'bulim', { x: body.pos.x + 2 + i * 0.3, z: body.pos.z });
    const events = doing(w, 'prende');
    expect(events.filter((e) => e.type === 'lanceAim')).toHaveLength(6);
    const before = w.player.hp;
    expect(run(w, PUPPET.bind.aim + 0.8).filter((e) => e.type === 'lanceDash')).toHaveLength(6);
    expect(w.player.hp).toBeCloseTo(before - PUPPET.bind.share * w.player.maxHp, -1);
  });

  it('na fúria a segunda queda persegue o herói e para antes de cair', () => {
    const { w } = fight();
    w.puppet!.rage = true;
    doing(w, 'sobe');
    run(w, PUPPET.yank.time);
    expect(w.puppet!.lock).toBe(PUPPET.yank.chase.lock);
    w.player.pos = { x: 4, z: 4 };
    run(w, STEP);
    expect(w.puppet!.target).toEqual({ x: 4, z: 4 });
    run(w, w.puppet!.left - PUPPET.yank.chase.lock + STEP);
    const stopped = { ...w.puppet!.target };
    w.player.pos = { x: -4, z: -4 };
    run(w, STEP);
    expect(w.puppet!.target).toEqual(stopped);
  });
});

/** Where a person who sees everything goes: clear of every warned blow of hers, and at a good distance from her. */
function perfectDodge(w: World): { x: number; z: number } {
  const hero = w.player.pos;
  const puppet = w.puppet!;
  const body = w.enemies.find((e) => e.id === puppet.enemyId)!;
  const hazards: { time: number; hit: (p: { x: number; z: number }) => boolean }[] = [];
  const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  if (puppet.move === 'fios') {
    hazards.push({ time: puppet.left, hit: (p) => puppet.threads.some((t) => onThread(t, p, 0.1)) });
  }
  if (puppet.move === 'sobe' && (!puppet.lock || puppet.left <= puppet.lock)) {
    const radius = puppet.lock ? PUPPET.yank.chase.radius : PUPPET.yank.radius;
    hazards.push({ time: puppet.left, hit: (p) => near(p, puppet.target) <= radius + 0.1 });
  }
  for (const e of w.enemies) {
    if (e.phase !== 'mira' && e.phase !== 'avanca') continue;
    const length = e.phase === 'mira' ? VALETE.length : VALETE.dashSpeed * e.left;
    const from = e.phase === 'mira' ? e.from : e.pos;
    const lane = { from, to: { x: from.x + e.aim.x * length, z: from.z + e.aim.z * length }, width: VALETE.width };
    hazards.push({ time: e.left, hit: (p) => onThread(lane, p, 0.1) });
  }
  const soon = Math.min(1, ...hazards.map((h) => h.time));
  let best = { x: 0, z: 0 };
  let score = Infinity;
  for (let i = 0; i < 64; i++) {
    for (let share = 0; share <= 1; share += 0.05) {
      const way = { x: Math.cos((i / 64) * Math.PI * 2) * share, z: Math.sin((i / 64) * Math.PI * 2) * share };
      const at = (s: number) => ({ x: hero.x + way.x * HERO.speed * s, z: hero.z + way.z * HERO.speed * s });
      // Where it stands when each blow comes, going on until the first of them.
      if (hazards.some((h) => h.hit(at(Math.min(h.time, soon))))) continue;
      // Not a blow of hers, but no one walks into a creature that stands there.
      const crowded = w.enemies.some((e) => e !== body && e.phase !== 'avanca' && near(at(0.1), e.pos) < 1.3);
      const cost = Math.abs(near(at(soon), body.pos) - 8) + Math.hypot(at(soon).x, at(soon).z) / 20 + share / 10 + (crowded ? 100 : 0);
      if (cost < score) [best, score] = [way, cost];
    }
  }
  return best;
}

describe('quem se mexe bem', () => {
  it.each([[1, false], [2, false], [3, true], [4, true], [5, true], [6, false], [8, true], [9, false], [10, true], [11, true], [12, true]])(
    'semente %i (fúria: %s): 30 s sem levar nada dela',
    (seed, rage) => {
      const { w, body } = fight(seed);
      if (rage) body.hp = body.maxHp * PUPPET.rage.at;
      const hp = w.player.hp;
      const seen = new Set<string>();
      for (let i = 0; i < 30 / STEP; i++) {
        step(w, { move: perfectDodge(w), cast: [false, false] }, STEP);
        for (const e of w.events) seen.add(e.type);
        // Only hers: once their charge is over, the creatures are plain ones again.
        w.enemies = w.enemies.filter((e) => e === body || e.phase !== 'anda');
      }
      expect(w.player.hp).toBe(hp);
      expect([...seen]).toEqual(expect.arrayContaining(['puppetThreads', 'puppetLift', 'puppetBind']));
    },
    60_000,
  );
});

describe('os golpes dela são justos', () => {
  const at = (classId: ClassId) => {
    const w = createWorld(1);
    w.player.classId = classId;
    w.player.hp = w.player.maxHp = 200;
    return w;
  };
  const blows = [PUPPET.touch, PUPPET.fall.share, PUPPET.threads.share, PUPPET.yank.share, PUPPET.bind.share];

  it.each(['aprendiz', 'espadachim', 'mago', 'arqueiro'] as const)('um golpe tira no máximo 40%% da vida: %s', (classId) => {
    for (const share of blows) {
      const w = at(classId);
      hurtByHer(w, share, 'x');
      expect(200 - w.player.hp).toBeCloseTo(share * 200);
      expect(200 - w.player.hp).toBeLessThanOrEqual(0.4 * 200);
    }
  });

  it('com a vida cheia, são precisos pelo menos três erros', () => {
    const [worst, second] = [...blows].sort((a, b) => b - a);
    expect(worst + Math.max(worst, second)).toBeLessThan(1);
  });

  it('depois de um golpe, 0,8 s sem outro dela; a horda continua ferindo', () => {
    const { w, body } = fight();
    const max = w.player.maxHp;
    // Two threads crossing where the hero stands, then a fall on top of it at once.
    w.puppet!.move = 'fios';
    w.puppet!.left = STEP;
    const { x, z } = w.player.pos;
    w.puppet!.threads = [
      { from: { x: x - 9, z }, to: { x: x + 9, z }, width: 1.2 },
      { from: { x, z: z - 9 }, to: { x, z: z + 9 }, width: 1.2 },
    ];
    run(w, STEP);
    expect(max - w.player.hp).toBeCloseTo(PUPPET.threads.share * max, -1);
    const after = w.player.hp;
    w.puppet!.move = 'sobe';
    w.puppet!.left = STEP;
    w.puppet!.time = PUPPET.yank.time;
    w.puppet!.target = { ...w.player.pos };
    run(w, STEP);
    expect(w.player.hp).toBe(after);
    hurtHero(w, 10);
    expect(w.player.hp).toBeLessThan(after);
    body.pos = { x: 30, z: 0 };
    run(w, PUPPET.grace);
    const before = w.player.hp;
    hurtByHer(w, PUPPET.yank.share, 'puxao');
    expect(w.player.hp).toBeLessThan(before);
  });
});

describe('o que atravessa a porcelana', () => {
  it('as flechas do Arqueiro e, um pouco, a magia chegam menos a ela', () => {
    const dealt = (classId: ClassId) => {
      const { w, body } = fight();
      w.player.classId = classId;
      w.rng = () => 0.5;
      return hitEnemy(w, body, 20, 'forca');
    };
    const full = dealt('espadachim');
    for (const classId of ['mago', 'arqueiro'] as const) expect(dealt(classId) / full).toBeCloseTo(PUPPET.resist[classId], 2);
  });
});
