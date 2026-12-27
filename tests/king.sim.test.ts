import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy, nearestEnemy } from '../src/sim/combat';
import { ARENA_RADIUS, CARDS, CONTACT_COOLDOWN, DROPS, ENEMIES, HERO, KING, MATCH_DURATION, SPAWN } from '../src/sim/data';
import { spawnEnemy, updateEnemies } from '../src/sim/enemies';
import { startMove } from '../src/sim/king';
import { pushAway, tickZone } from '../src/sim/skills/shared';
import type { Enemy, GameEvent, Intent, KingMove, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

/** A hero who cannot strike, so only the Rei acts. */
function quiet(seed = 1): World {
  const w = createWorld(seed);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.next = { valete: Infinity, lebre: Infinity, sopeira: Infinity, champion: Infinity, magnet: Infinity };
  w.puppetStage = 'derrotada';
  w.player.attackTimer = 1e9;
  return w;
}

/** Steps for some seconds and returns every event of them. */
function run(w: World, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    step(w, still, STEP);
    events.push(...w.events);
  }
  return events;
}

/** The fight just begun, with the Rei at pos. */
function fight(seed = 1, pos = { x: 9, z: 0 }, cards: World['player']['cards'] = []): { w: World; rei: Enemy } {
  const w = quiet(seed);
  w.player.cards = cards;
  w.time = KING.warnAt;
  step(w, still, STEP);
  w.kingFall!.pos = { ...pos };
  w.time = KING.arriveAt;
  step(w, still, STEP);
  return { w, rei: w.enemies.find((e) => e.kind === 'rei')! };
}

/** The fight, with the Rei starting a move. */
function doing(move: KingMove, seed = 1) {
  const f = fight(seed);
  startMove(f.w, f.rei, move);
  return f;
}

const hits = (events: GameEvent[]) => events.filter((e) => e.type === 'playerHit').map((e) => e.amount);
const moves = (events: GameEvent[]) => events.filter((e) => e.type === 'kingMove').map((e) => e.move);
const immortal = (w: World) => (w.player.maxHp = w.player.hp = 1e9);

describe('a chegada do Rei', () => {
  it('avisa aos 7:50 o lugar da queda, perto do herói e dentro da arena', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const w = quiet(seed);
      w.player.pos = { x: ARENA_RADIUS - 1, z: 0 };
      w.time = KING.warnAt - 1;
      expect(run(w, 0.5).some((e) => e.type === 'kingWarning')).toBe(false);
      expect(run(w, 1).some((e) => e.type === 'kingWarning')).toBe(true);
      expect(w.kingStage).toBe('aviso');
      const { pos } = w.kingFall!;
      expect(Math.hypot(pos.x, pos.z)).toBeLessThanOrEqual(ARENA_RADIUS - ENEMIES.rei.radius);
      expect(Math.hypot(pos.x - w.player.pos.x, pos.z - w.player.pos.z)).toBeCloseTo(KING.fall.distance, 1);
    }
  });

  it('cai aos 8:00, com a vida de data.ts, e a luta começa', () => {
    const { w, rei } = fight();
    expect(w.kingStage).toBe('luta');
    expect(w.kingFall).toBeNull();
    expect(w.king!.enemyId).toBe(rei.id);
    expect(rei.hp).toBe(ENEMIES.rei.hp);
    expect(w.events.some((e) => e.type === 'kingArrived')).toBe(true);
  });

  it('a queda machuca só quem está embaixo', () => {
    expect(fight(1, { x: KING.fall.radius + 0.5, z: 0 }).w.player.hp).toBe(110);
    expect(fight(1, { x: KING.fall.radius - 0.5, z: 0 }).w.player.hp).toBe(110 - KING.fall.damage);
  });

  it('a horda vem mais devagar enquanto ele vive', () => {
    const born = (w: World) => {
      w.time = 100;
      w.spawnBudget = 0;
      w.enemies = w.enemies.filter((e) => e.kind === 'rei');
      for (let i = 0; i < 600; i++) updateEnemies(w, STEP);
      return w.enemies.filter((e) => e.kind !== 'rei').length;
    };
    expect(born(fight().w) / born(quiet())).toBeCloseTo(KING.spawnShare, 1);
  });
});

describe('os golpes do Rei', () => {
  it('anda até o herói, mais depressa quando está longe', () => {
    const speed = (x: number) => {
      const { w, rei } = fight(1, { x, z: 0 });
      run(w, 1);
      return x - rei.pos.x;
    };
    expect(speed(9)).toBeCloseTo(ENEMIES.rei.speed, 1);
    expect(speed(30)).toBeCloseTo(ENEMIES.rei.speed * KING.far.speed, 1);
  });

  it('nunca repete o mesmo golpe duas vezes seguidas, e usa os três', () => {
    const { w } = fight();
    immortal(w);
    const attacks = moves(run(w, 120)).filter((move) => move === 'mira' || move === 'cabides' || move === 'invoca');
    expect(new Set(attacks).size).toBe(3);
    attacks.forEach((move, i) => expect(move).not.toBe(attacks[i + 1]));
  });

  it('a faixa fica presa quando ele mira, e a investida corre por ela e acaba tonto', () => {
    const { w, rei } = doing('mira');
    const { from, dir, length } = w.king!;
    w.player.pos = { x: 0, z: 20 };
    run(w, KING.charge.aim);
    expect(w.king!.move).toBe('investe');
    expect(w.king!.dir).toEqual(dir);
    run(w, KING.charge.length / KING.charge.speed + STEP);
    expect(w.king!.move).toBe('tonto');
    expect(rei.pos.x).toBeCloseTo(from.x + dir.x * length, 5);
    expect(rei.pos.z).toBeCloseTo(from.z + dir.z * length, 5);
  });

  it('a investida machuca uma vez só quem fica na faixa', () => {
    const { w } = doing('mira');
    expect(hits(run(w, KING.charge.aim + 1.5))).toEqual([KING.charge.damage]);
  });

  it('quem sai de lado da faixa não se machuca', () => {
    const { w } = doing('mira');
    w.player.pos = { x: 0, z: KING.charge.width / 2 + 0.1 };
    expect(hits(run(w, KING.charge.aim + 1.5))).toEqual([]);
  });

  it('a investida para na borda da arena', () => {
    const { w, rei } = fight(1, { x: ARENA_RADIUS - 12, z: 0 });
    w.player.pos = { x: ARENA_RADIUS - 3, z: 0 };
    startMove(w, rei, 'mira');
    expect(w.king!.length).toBeCloseTo(12 - ENEMIES.rei.radius, 5);
    run(w, KING.charge.aim + 1);
    expect(rei.pos.x).toBeCloseTo(ARENA_RADIUS - ENEMIES.rei.radius, 5);
  });

  it('os cabides caem em sequência', () => {
    const { w } = doing('cabides');
    immortal(w);
    const counts: number[] = [];
    run(w, KING.hangers.every / 2);
    for (let i = 0; i < 3; i++) {
      counts.push(w.hangers.length);
      run(w, KING.hangers.every);
    }
    expect(counts).toEqual([1, 2, 3]);
    expect(run(w, 3).filter((e) => e.type === 'hangerFell')).toHaveLength(KING.hangers.count);
  });

  it('o cabide machuca quem fica no círculo', () => {
    const { w } = doing('cabides');
    expect(hits(run(w, KING.hangers.fall + STEP))[0]).toBe(KING.hangers.damage);
  });

  it('os cabides sempre deixam uma saída: quem corre para ela não é acertado', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { w, rei } = fight(seed);
      immortal(w);
      w.king!.rage = true;
      startMove(w, rei, 'cabides');
      // It takes 0.3 s to notice the first circle, then runs where every circle can still be left.
      let noticed = run(w, 0.3);
      while (w.king!.move === 'cabides') {
        const way = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).find((a) =>
          w.hangers.every((h) => {
            const x = w.player.pos.x + Math.cos(a) * HERO.speed * h.left;
            const z = w.player.pos.z + Math.sin(a) * HERO.speed * h.left;
            return Math.hypot(x - h.pos.x, z - h.pos.z) > h.radius;
          }),
        );
        expect(way).toBeDefined();
        step(w, { ...still, move: { x: Math.cos(way!), z: Math.sin(way!) } }, STEP);
        noticed = noticed.concat(w.events);
      }
      expect(hits(noticed)).not.toContain(KING.hangers.damage);
    }
  });

  it('invoca criaturas na frente das portas quando elas abrem, e elas ainda não machucam', () => {
    const { w, rei } = doing('invoca');
    run(w, KING.summon.time / 2 - 2 * STEP);
    expect(w.enemies).toHaveLength(1);
    run(w, 3 * STEP);
    const born = w.enemies.filter((e) => e.kind === KING.summon.kind);
    expect(born).toHaveLength(KING.summon.count);
    for (const e of born) {
      expect(Math.hypot(e.pos.x - rei.pos.x, e.pos.z - rei.pos.z)).toBeLessThan(4.5);
      expect(e.contactTimer).toBeGreaterThan(0);
    }
  });

  it('a invocação respeita o limite de criaturas vivas', () => {
    const { w } = doing('invoca');
    for (let i = 0; i < SPAWN.maxAlive - 3; i++) spawnEnemy(w, 'bulim', { x: -30, z: -30 });
    run(w, KING.summon.time);
    expect(w.enemies.length).toBe(SPAWN.maxAlive);
  });

  it('com metade da vida ruge, uma vez só, e passa aos números da fúria', () => {
    const { w, rei } = fight();
    immortal(w);
    rei.hp = rei.maxHp * KING.rage.at;
    const events = run(w, 60);
    expect(moves(events).filter((move) => move === 'furia')).toHaveLength(1);
    expect(w.king!.rage).toBe(true);
    const walks = events.filter((e) => e.type === 'kingMove' && e.move === 'anda');
    expect(walks.at(-1)).toMatchObject({ time: KING.pause.rage });
  });

  it('na fúria investe duas vezes seguidas antes de ficar tonto', () => {
    const { w } = fight();
    immortal(w);
    w.king!.rage = true;
    expect(moves(run(w, 60)).join(' ')).toContain('mira investe mira investe tonto');
  });

  it('o rugido espera a investida e a tontura acabarem', () => {
    const { w, rei } = doing('mira');
    w.player.pos = { x: 0, z: 30 };
    rei.hp = 1;
    expect(moves(run(w, 4.5)).slice(0, 3)).toEqual(['investe', 'tonto', 'furia']);
  });
});

describe('o corpo e os golpes contra o Rei', () => {
  it('tonto leva 50% a mais de dano', () => {
    const dealt = (move: KingMove) => {
      const { w, rei } = doing(move);
      return hitEnemy(w, rei, 1, 'forca');
    };
    expect(dealt('tonto')).toBe(Math.round(dealt('anda') * KING.dizzy.damageTaken));
  });

  it('não é empurrado por skill nem por criatura, e tira as outras do caminho', () => {
    const { w, rei } = fight();
    const before = { ...rei.pos };
    pushAway(rei, { x: 0, z: 0 }, 3);
    const e = spawnEnemy(w, 'bulim', { x: rei.pos.x + 0.3, z: rei.pos.z });
    updateEnemies(w, STEP);
    expect(rei.pos).toEqual(before);
    expect(Math.hypot(e.pos.x - rei.pos.x, e.pos.z - rei.pos.z)).toBeGreaterThanOrEqual(
      ENEMIES.rei.radius + ENEMIES.bulim.radius - 1e-9,
    );
  });

  it('o alcance chega ao corpo dele, não ao centro', () => {
    const { w, rei } = fight();
    expect(nearestEnemy(w, { x: rei.pos.x - 4.5, z: 0 }, 3)).toBe(rei);
    expect(nearestEnemy(w, { x: rei.pos.x - 4.8, z: 0 }, 3)).toBeNull();
    const pos = { x: rei.pos.x - 5, z: 0 };
    tickZone(w, { skill: 'circuloDeVelas', pos, radius: 3.5, left: 5, tick: 0, castId: 1, total: 0 });
    expect(rei.hp).toBeLessThan(rei.maxHp);
  });

  it('o toque dele respeita o intervalo de contato', () => {
    const { w, rei } = fight();
    w.player.pos = { x: rei.pos.x - 1, z: 0 };
    immortal(w);
    expect(hits(run(w, CONTACT_COOLDOWN * 3))).toEqual(Array(3).fill(ENEMIES.rei.damage));
  });

  it('a Carta Rei poupa parte de todo golpe', () => {
    const { w } = fight(1, { x: 1, z: 0 }, ['rei']);
    expect(w.player.hp).toBeCloseTo(110 - KING.fall.damage * (1 - CARDS.rei.effect.guard!), 5);
  });

  it('nenhum golpe sozinho mata um herói com vida cheia', () => {
    const blows = [KING.fall.damage, KING.charge.damage, KING.hangers.damage, ENEMIES.rei.damage];
    for (const damage of blows) expect(damage).toBeLessThan(HERO.hp);
  });
});

describe('o fim do Rei', () => {
  const slay = (seed: number) => {
    const { w, rei } = fight(seed);
    w.hangers.push({ id: 999, pos: { x: 0, z: 0 }, radius: 2, left: 1, time: 1 });
    w.events.length = 0;
    rei.hp = 1;
    hitEnemy(w, rei, 1, 'forca');
    const events = [...w.events];
    // The reward falls a little later.
    const later = run(w, KING.reward.after + STEP);
    return { w, events: events.concat(later) };
  };

  it('derrotado, ele avisa e some, e os cabides com ele', () => {
    const { w, events } = slay(1);
    expect(events.some((e) => e.type === 'kingDefeated')).toBe(true);
    expect(w.kingStage).toBe('derrotado');
    expect(w.king).toBeNull();
    expect(w.hangers).toEqual([]);
    expect(w.enemies.some((e) => e.kind === 'rei')).toBe(false);
  });

  it('o prêmio só cai depois que ele se desfaz', () => {
    const { w, rei } = fight();
    rei.hp = 1;
    hitEnemy(w, rei, 1, 'forca');
    run(w, KING.reward.after - 2 * STEP);
    expect(w.drops).toEqual([]);
    expect(run(w, 3 * STEP).filter((e) => e.type === 'cardDrop')).toHaveLength(1);
  });

  it('a carta dele só pode ser pega depois de pousar', () => {
    const { w } = slay(1);
    // Only the card stays: the XP would stop the match at a level up.
    w.drops = w.drops.filter((d) => d.kind === 'carta');
    w.player.pos = { ...w.drops[0].pos };
    const found = (seconds: number) => run(w, seconds).some((e) => e.type === 'cardFound');
    expect(found(KING.reward.cardWait - 0.1)).toBe(false);
    expect(found(0.2)).toBe(true);
  });

  /** Beats him and ends the match the given seconds later, with the hero alive or not. */
  const end = (after: number, how: 'won' | 'lost' = 'won') => {
    const { w, rei } = fight();
    rei.hp = 1;
    hitEnemy(w, rei, 1, 'forca');
    run(w, after);
    if (how === 'won') w.time = MATCH_DURATION;
    else w.player.hp = 0;
    step(w, still, STEP);
    expect(w.status).toBe(how);
    return w;
  };
  const found = (w: World) => w.events.filter((e) => e.type === 'cardFound');

  it('vencer antes de o prêmio cair entrega a carta e a sucata dele', () => {
    const w = end(0.5);
    expect(found(w)).toHaveLength(1);
    expect(w.player.cards).toHaveLength(1);
    expect(w.player.sucata).toBe(KING.reward.sucata);
    expect(w.events).toContainEqual({ type: 'pickup', kind: 'sucata', value: KING.reward.sucata });
    expect(w.kingReward).toBeNull();
  });

  it('vencer com a carta dele no chão a entrega, uma vez só', () => {
    const w = end(KING.reward.after + STEP);
    expect(found(w)).toHaveLength(1);
    expect(w.drops.filter((d) => d.kind === 'carta')).toEqual([]);
  });

  it('cair depois de derrotá-lo não entrega o prêmio', () => {
    for (const after of [0.5, KING.reward.after + STEP]) {
      const w = end(after, 'lost');
      expect(found(w)).toEqual([]);
      expect(w.player.sucata).toBe(0);
    }
  });

  it('vencer não entrega a carta de uma criatura da horda que ficou no chão', () => {
    const w = quiet();
    w.drops.push({ id: 1, kind: 'carta', card: 'bulim', pos: { x: 30, z: 0 }, value: 0, pulled: false });
    w.time = MATCH_DURATION;
    step(w, still, STEP);
    expect(found(w)).toEqual([]);
    expect(w.drops).toHaveLength(1);
  });

  it('deixa XP, sucata em montes, uma poção e uma carta', () => {
    const { w } = slay(1);
    const of = (kind: string) => w.drops.filter((d) => d.kind === kind);
    const sum = (kind: string) => of(kind).reduce((total, d) => total + d.value, 0);
    expect(sum('xp')).toBe(ENEMIES.rei.xp);
    expect(sum('sucata')).toBe(KING.reward.sucata);
    expect(of('sucata')).toHaveLength(KING.reward.piles);
    expect(of('pocao')).toHaveLength(1);
    expect(of('carta')).toHaveLength(1);
  });

  it('a carta cai ao lado dele, do lado do herói', () => {
    const { w, events } = slay(1);
    const card = w.drops.find((d) => d.kind === 'carta')!;
    // He was at (9, 0) and the hero at the middle.
    expect(card.pos.x).toBeCloseTo(9 - KING.reward.cardAt, 5);
    expect(card.pos.z).toBeCloseTo(0, 5);
    expect(events.find((e) => e.type === 'cardDrop')).toMatchObject({ pos: card.pos });
  });

  it('a carta dele não cai fora da arena', () => {
    const { w, rei } = fight();
    rei.pos = { x: ARENA_RADIUS - ENEMIES.rei.radius, z: 0 };
    w.player.pos = { x: ARENA_RADIUS, z: 0 };
    rei.hp = 1;
    hitEnemy(w, rei, 1, 'forca');
    run(w, KING.reward.after + STEP);
    const { pos } = w.drops.find((d) => d.kind === 'carta')!;
    expect(Math.hypot(pos.x, pos.z)).toBeLessThanOrEqual(ARENA_RADIUS - DROPS.scatter + 1e-9);
  });

  it('a carta é a do Rei na chance dele, senão uma comum', () => {
    const cards = Array.from({ length: 300 }, (_, i) => slay(i + 1).w.drops.find((d) => d.kind === 'carta')!.card!);
    const own = cards.filter((c) => c === 'rei').length / cards.length;
    expect(own).toBeGreaterThan(KING.reward.cardChance - 0.08);
    expect(own).toBeLessThan(KING.reward.cardChance + 0.08);
    expect(new Set(cards)).toEqual(new Set(['rei', 'bulim', 'novelo', 'relojim']));
  });

  it('só há um Rei por partida', () => {
    const { w } = slay(1);
    const events = run(w, 2);
    expect(events.some((e) => e.type === 'kingWarning' || e.type === 'kingArrived')).toBe(false);
  });

  it('se o herói cai ou o tempo acaba, nada fica para cair', () => {
    for (const end of ['lost', 'won'] as const) {
      const { w } = doing('cabides');
      run(w, 0.5);
      expect(w.hangers.length).toBeGreaterThan(0);
      if (end === 'lost') w.player.hp = 0;
      else w.time = MATCH_DURATION;
      step(w, still, STEP);
      expect(w.status).toBe(end);
      expect(w.hangers).toEqual([]);
    }
  });
});
