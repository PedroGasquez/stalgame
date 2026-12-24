// The creatures and the rewards of the torn deck.
import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import {
  CHAMPION, ENEMIES, HORDE_DAMAGE_GROWTH, LEBRE, LEVEL_PUSH, LUCK, MAGNET, PUDDLE, radiusOf, SOPEIRA, STREAK, VALETE,
} from '../src/sim/data';
import { dropMagnet } from '../src/sim/drops';
import { addPuddle, spawnChampion, spawnEnemy, spawnRow } from '../src/sim/enemies';
import { dropParcel } from '../src/sim/items';
import { choose, gainXp } from '../src/sim/progression';
import type { GameEvent, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

/** A hero who cannot strike, and nothing comes on its own. */
function quiet(seed = 1): World {
  const w = createWorld(seed);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.next = { valete: Infinity, lebre: Infinity, sopeira: Infinity, champion: Infinity, magnet: Infinity };
  w.puppetStage = 'derrotada';
  w.player.attackTimer = 1e9;
  w.player.maxHp = w.player.hp = 1000;
  return w;
}

function run(w: World, seconds: number, intent = still): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(w, intent, STEP);
    events.push(...w.events);
  }
  return events;
}

const of = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
const lost = (w: World) => w.player.maxHp - w.player.hp;

describe('o Valete Rasgado', () => {
  it('marcha em fileira, para, avisa as linhas, avança reto e descansa', () => {
    const w = quiet();
    spawnRow(w, { x: 10, z: 0 });
    const events = run(w, 3.4);
    const aims = of(events, 'lanceAim');
    expect(aims).toHaveLength(VALETE.row);
    expect(aims[0].time).toBe(VALETE.aim);
    // All the same way, side by side.
    for (const a of aims) expect(a.dir).toEqual(aims[0].dir);
    expect(of(events, 'lanceDash')).toHaveLength(VALETE.row);
    // A hero standing still is hit once by the whole row.
    expect(of(events, 'playerHit')).toHaveLength(1);
    expect(w.enemies.every((e) => e.phase === 'para')).toBe(true);
  });

  it('quem sai da linha depois do aviso não leva o golpe', () => {
    const w = quiet();
    spawnRow(w, { x: 8, z: 0 });
    let events: GameEvent[] = [];
    while (!of(events, 'lanceAim').length) events = run(w, STEP);
    w.player.pos = { x: 0, z: 4 };
    expect(of(run(w, VALETE.aim + 1), 'playerHit')).toEqual([]);
  });
});

describe('a Lebre Remendada', () => {
  it('mostra o círculo antes e fere quem fica nele', () => {
    const w = quiet();
    spawnEnemy(w, 'lebre', { x: 7, z: 0 });
    let events: GameEvent[] = [];
    while (!of(events, 'leapAim').length) events = run(w, STEP);
    expect(lost(w)).toBe(0);
    const landed = run(w, LEBRE.warn + STEP);
    expect(of(landed, 'leapLand')).toHaveLength(1);
    expect(lost(w)).toBeGreaterThan(0);
    expect(w.enemies[0].phase).toBe('descansa');
  });

  it('quem sai do círculo não leva nada', () => {
    const w = quiet();
    spawnEnemy(w, 'lebre', { x: 7, z: 0 });
    let events: GameEvent[] = [];
    while (!of(events, 'leapAim').length) events = run(w, STEP);
    w.player.pos = { x: -5, z: 0 };
    run(w, LEBRE.warn + STEP);
    expect(lost(w)).toBe(0);
  });
});

describe('a Sopeira de Garfos', () => {
  it('deixa poças que só fervem depois de um instante e somem', () => {
    const w = quiet();
    spawnEnemy(w, 'sopeira', { x: 30, z: 0 });
    expect(of(run(w, SOPEIRA.puddle + STEP), 'puddle')).toHaveLength(1);
    w.enemies = [];
    w.puddles = [];
    addPuddle(w, w.player.pos, PUDDLE.radius);
    run(w, PUDDLE.arm - 2 * STEP);
    expect(lost(w)).toBe(0);
    run(w, PUDDLE.every);
    expect(lost(w)).toBeGreaterThan(0);
    run(w, PUDDLE.time);
    expect(w.puddles).toEqual([]);
  });
});

describe('os golpes da horda', () => {
  it('são mansos no começo e crescem a partir do quarto minuto', () => {
    const touch = (time: number) => {
      const w = quiet();
      w.time = time;
      spawnEnemy(w, 'bulim', { x: 0.6, z: 0 });
      run(w, STEP);
      return lost(w);
    };
    expect(touch(60)).toBeCloseTo(touch(HORDE_DAMAGE_GROWTH.from - 1));
    expect(touch(HORDE_DAMAGE_GROWTH.from + 120) / touch(60)).toBeCloseTo(1 + 2 * HORDE_DAMAGE_GROWTH.perMinute, 2);
  });
});

describe('os campeões', () => {
  it('são maiores, têm muito mais vida e caem numa chuva, com um embrulho a cada dois', () => {
    const w = quiet();
    const plain = spawnEnemy(w, 'bulim', { x: 20, z: 0 });
    const first = spawnChampion(w, 'bulim', { x: 25, z: 0 });
    expect(first.maxHp).toBe(plain.maxHp * CHAMPION.hp);
    expect(radiusOf(first)).toBeCloseTo(ENEMIES.bulim.radius * CHAMPION.size);
    const fell = (e: typeof first) => {
      e.hp = 1;
      w.events.length = 0;
      hitEnemy(w, e, 1, 'forca');
      return [...w.events];
    };
    expect(of(fell(first), 'championDown')).toHaveLength(1);
    expect(w.drops.filter((d) => d.kind === 'xp').reduce((n, d) => n + d.value, 0)).toBe(ENEMIES.bulim.xp * CHAMPION.xp);
    expect(w.drops.filter((d) => d.kind === 'sucata').reduce((n, d) => n + d.value, 0)).toBe(CHAMPION.sucata);
    expect(w.drops.some((d) => d.kind === 'embrulho')).toBe(false);
    expect(of(fell(spawnChampion(w, 'bulim', { x: 25, z: 5 })), 'parcelDrop')).toHaveLength(1);
  });
});

describe('a sequência', () => {
  const kill = (w: World) => {
    const e = spawnEnemy(w, 'bulim', { x: 30, z: 0 });
    e.hp = 1;
    hitEnemy(w, e, 1, 'forca');
  };

  it('sobe um degrau aos 25 e acaba sem derrotas a tempo', () => {
    const w = quiet();
    w.events.length = 0;
    for (let i = 0; i < STREAK.steps[0]; i++) kill(w);
    expect(of(w.events, 'streakUp')).toEqual([expect.objectContaining({ tier: 1, count: 25 })]);
    expect(of(run(w, STREAK.window + 2 * STEP), 'streakEnd')).toEqual([{ type: 'streakEnd', tier: 1, count: 25 }]);
    expect(w.streak.count).toBe(0);
  });

  it('para no quinto degrau', () => {
    const w = quiet();
    for (let i = 0; i < STREAK.steps.at(-1)! + 50; i++) kill(w);
    expect(w.streak.tier).toBe(STREAK.steps.length);
  });

  it('cada degrau vale mais 10% de XP', () => {
    const w = quiet();
    w.streak = { count: 60, tier: 2, left: 10, xpRest: 0 };
    w.player.baseXp = 0;
    for (let i = 0; i < 5; i++) w.drops.push({ id: 900 + i, kind: 'xp', value: 3, pos: { x: 0, z: 0 }, pulled: false });
    run(w, STEP);
    expect(w.player.baseXp).toBe(18);
  });
});

describe('o ímã dourado', () => {
  it('puxa todo o XP do campo, de onde estiver', () => {
    const w = quiet();
    for (let i = 0; i < 5; i++) w.drops.push({ id: 900 + i, kind: 'xp', value: 1, pos: { x: 30, z: i }, pulled: false });
    dropMagnet(w, { x: MAGNET.pickupRadius / 2, z: 0 });
    const events = run(w, STEP);
    expect(of(events, 'magnetGold')).toEqual([expect.objectContaining({ pulled: 5 })]);
    run(w, 40 / MAGNET.speed);
    expect(w.drops).toEqual([]);
  });

  it('cai no chão de tempos em tempos, um de cada vez', () => {
    const w = quiet();
    w.next.magnet = 0;
    run(w, STEP);
    w.next.magnet = 0;
    run(w, STEP);
    expect(w.drops.filter((d) => d.kind === 'imaDourado')).toHaveLength(1);
  });
});

describe('o embrulho de sorte', () => {
  it('sai com fita dourada em cerca de um a cada dez, e raramente com os três', () => {
    const w = quiet();
    for (let i = 0; i < 4000; i++) dropParcel(w, { x: 10, z: 0 }, 0, -1 - i);
    const share = (n: number) => w.drops.filter((d) => d.takes === n).length / w.drops.length;
    expect(share(2)).toBeCloseTo(LUCK.two, 1);
    expect(share(3)).toBeGreaterThan(0.005);
    expect(share(3)).toBeLessThan(0.05);
  });

  it.each([2, 3])('com %i, leva-se um de cada vez, de lugares diferentes', (takes) => {
    const w = quiet();
    dropParcel(w, { x: 0, z: 0 }, 0, -1, takes);
    run(w, 1);
    expect(w.status).toBe('choosing');
    expect(w.parcelTakes).toEqual([takes]);
    for (let left = takes; left > 0; left--) {
      expect(w.pending[0]).toHaveLength(3 - (takes - left));
      choose(w, 0);
    }
    expect(w.status).toBe('playing');
    expect(Object.keys(w.player.items)).toHaveLength(takes);
    expect([w.parcelTakes, w.parcelBonus]).toEqual([[], []]);
  });
});

describe('subir de nível', () => {
  it('empurra quem está perto', () => {
    const w = quiet();
    const near = spawnEnemy(w, 'bulim', { x: 1.5, z: 0 });
    const far = spawnEnemy(w, 'bulim', { x: LEVEL_PUSH.radius + 4, z: 0 });
    near.calm = far.calm = true;
    gainXp(w, 25);
    while (w.status === 'choosing') choose(w, 0);
    const events = run(w, LEVEL_PUSH.time + STEP);
    expect(of(events, 'levelPush')).toHaveLength(1);
    expect(near.pos.x).toBeGreaterThan(1.5 + LEVEL_PUSH.distance * 0.8);
    expect(far.pos.x).toBeLessThan(LEVEL_PUSH.radius + 4.5);
  });
});
