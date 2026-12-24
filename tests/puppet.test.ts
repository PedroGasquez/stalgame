// Dona Fiapo.
import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import { PUPPET } from '../src/sim/data';
import { spawnEnemy } from '../src/sim/enemies';
import { onThread } from '../src/sim/puppet';
import type { GameEvent, Intent, World } from '../src/sim/types';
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
    w.rng = () => 0;
    w.puppet!.left = STEP;
    const before = w.player.hp;
    const aim = run(w, STEP).find((e) => e.type === 'puppetThreads')!;
    expect(aim).toMatchObject({ phase: 'aim', time: PUPPET.threads.aim });
    expect(w.puppet!.threads).toHaveLength(PUPPET.threads.count);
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
