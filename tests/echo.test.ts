// The beaten bosses that come back in the same match.
import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import { ECHO, ENEMIES, HIS_LANE, KING, leapOf, PUPPET } from '../src/sim/data';
import { spawnEcho } from '../src/sim/enemies';
import type { EchoKind, GameEvent, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

function run(w: World, seconds: number, move = still.move): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(w, { ...still, move }, STEP);
    events.push(...w.events);
  }
  return events;
}

/** A match with nobody else in it, and a hero that neither hits nor dies. */
function quiet(seed = 1): World {
  const w = createWorld(seed);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.next = { valete: Infinity, lebre: Infinity, sopeira: Infinity, champion: Infinity, magnet: Infinity };
  w.player.attackTimer = 1e9;
  w.player.maxHp = w.player.hp = 1e9;
  w.player.baseXp = w.player.classXp = -1e9; // no level stops the match
  return w;
}

function fight(at: { warnAt: number; arriveAt: number }): World {
  const w = quiet();
  w.time = at.warnAt;
  step(w, still, STEP);
  w.time = at.arriveAt;
  step(w, still, STEP);
  return w;
}

const kill = (w: World, kind: string) => {
  const e = w.enemies.find((one) => one.kind === kind)!;
  e.hp = 1;
  hitEnemy(w, e, 1, 'forca');
};
const count = (w: World, kind: EchoKind) => w.enemies.filter((e) => e.kind === kind).length;
const hits = (events: GameEvent[]) => events.filter((e) => e.type === 'playerHit').map((e) => e.source);

describe('chefes que voltam', () => {
  it.each([
    ['marionete', 'fiapoDesfiada', PUPPET],
    ['rei', 'reiDesmontado', KING],
  ] as const)('%s vencido volta como %s, um por vez, e de novo a cada queda', (boss, kind, at) => {
    const w = fight(at);
    expect(w.returns[kind]).toBeNull();
    kill(w, boss);
    run(w, ECHO.first - 0.5);
    expect(count(w, kind)).toBe(0);
    const events = run(w, 1);
    expect(events.filter((e) => e.type === 'echoSpawn')).toHaveLength(1);
    expect(count(w, kind)).toBe(1);
    run(w, ECHO.again * 1.5);
    expect(count(w, kind)).toBe(1);
    kill(w, kind);
    run(w, ECHO.again - 0.5);
    expect(count(w, kind)).toBe(0);
    run(w, 1);
    expect(count(w, kind)).toBe(1);
  });

  it('sem vencer o chefe, ninguém volta', () => {
    const w = fight(PUPPET);
    w.time = PUPPET.leaveAt;
    step(w, still, STEP);
    expect(w.puppetStage).toBe('recolhida');
    expect(w.returns.fiapoDesfiada).toBeNull();
  });

  it('espera a luta com um chefe acabar', () => {
    const w = fight(KING);
    w.returns.fiapoDesfiada = 0;
    run(w, 1);
    expect(count(w, 'fiapoDesfiada')).toBe(0);
    kill(w, 'rei');
    run(w, 0.1);
    expect(count(w, 'fiapoDesfiada')).toBe(1);
  });

  it('é menor e bem mais fraco que o chefe, e fica mais forte com o tempo', () => {
    const w = quiet();
    w.time = KING.arriveAt;
    const late = spawnEcho(w, 'reiDesmontado', { x: 15, z: 0 });
    w.time = PUPPET.arriveAt;
    const early = spawnEcho(w, 'reiDesmontado', { x: -15, z: 0 });
    expect(late.maxHp).toBeGreaterThan(early.maxHp);
    expect(late.maxHp).toBeLessThan(ENEMIES.rei.hp / 4);
  });

  it('a Fiapo Desfiada marca a sombra antes de cair, e quem sai dela não se fere', () => {
    for (const leaves of [true, false]) {
      const w = quiet();
      spawnEcho(w, 'fiapoDesfiada', { x: 7, z: 0 });
      let aimed: GameEvent | undefined;
      for (let i = 0; i < 600 && !aimed; i++) aimed = run(w, STEP).find((e) => e.type === 'leapAim');
      expect(aimed).toMatchObject({ echo: 'fiapoDesfiada', radius: leapOf('fiapoDesfiada').radius });
      const events = run(w, leapOf('fiapoDesfiada').warn + 0.1, leaves ? { x: 0, z: 1 } : undefined);
      expect(events.some((e) => e.type === 'leapLand')).toBe(true);
      expect(hits(events)).toEqual(leaves ? [] : ['saltoDela']);
    }
  });

  it('o Rei Desmontado marca a faixa antes de correr, fere uma vez só e depois descansa', () => {
    for (const leaves of [true, false]) {
      const w = quiet();
      const e = spawnEcho(w, 'reiDesmontado', { x: 9, z: 0 });
      let aimed: GameEvent | undefined;
      for (let i = 0; i < 600 && !aimed; i++) aimed = run(w, STEP).find((one) => one.type === 'lanceAim');
      expect(aimed).toMatchObject({ echo: 'reiDesmontado', width: HIS_LANE.width });
      const events = run(w, HIS_LANE.aim + HIS_LANE.length / HIS_LANE.dashSpeed + 0.1, leaves ? { x: 0, z: 1 } : undefined);
      expect(hits(events)).toEqual(leaves ? [] : ['avancoDoRei']);
      expect(e.phase).toBe('para');
    }
  });

  it('deixa sucata e XP a cada queda, e às vezes a carta do chefe', () => {
    for (const [roll, cards] of [[0.99, 0], [0, 1]]) {
      const w = quiet();
      spawnEcho(w, 'reiDesmontado', { x: 20, z: 0 });
      w.rng = () => roll;
      kill(w, 'reiDesmontado');
      const sum = (kind: string) => w.drops.filter((d) => d.kind === kind).reduce((n, d) => n + d.value, 0);
      expect([sum('sucata'), sum('xp')]).toEqual([ECHO.sucata, ENEMIES.reiDesmontado.xp]);
      expect(w.drops.filter((d) => d.kind === 'pocao')).toHaveLength(1);
      expect(w.drops.filter((d) => d.card === 'rei')).toHaveLength(cards);
    }
  });
});
