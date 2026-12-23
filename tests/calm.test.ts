import { describe, expect, it } from 'vitest';
import { hitEnemy } from '../src/sim/combat';
import { ARENA_RADIUS, CALM, SPAWN } from '../src/sim/data';
import { spawnEnemy, updateEnemies } from '../src/sim/enemies';
import type { EnemyKind, Intent, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';

const DT = 1 / 60;
const still: Intent = { move: { x: 0, z: 0 }, cast: [false, false] };

/** An empty field, where nothing else arrives. */
function world(): World {
  const w = createWorld(1);
  w.enemies.length = 0;
  w.time = -1e9;
  return w;
}

function calm(w: World, x: number, z = 0, kind: EnemyKind = 'bulim') {
  const e = spawnEnemy(w, kind, { x, z });
  e.calm = true;
  e.hp = e.maxHp = 1e9;
  return e;
}

const angered = (w: World) => w.events.filter((e) => e.type === 'angered');

describe('criaturas calmas', () => {
  it('a partida começa com Bulins calmos espalhados em volta do herói', () => {
    const { enemies } = createWorld(3);
    expect(enemies).toHaveLength(CALM.atStart);
    for (const e of enemies) {
      expect(e).toMatchObject({ kind: 'bulim', calm: true });
      const d = Math.hypot(e.pos.x, e.pos.z);
      expect(d).toBeGreaterThanOrEqual(CALM.minDistance);
      expect(d).toBeLessThanOrEqual(CALM.maxDistance);
    }
  });

  it('uma parte dos Bulins novos chega calma', () => {
    const w = createWorld(1);
    w.enemies.length = 0;
    w.time = 40; // still only Bulins, at more than one a second
    for (let i = 0; i < 200 / DT; i++) updateEnemies(w, DT);
    const share = w.enemies.filter((e) => e.calm).length / w.enemies.length;
    expect(share).toBeGreaterThan(CALM.share - 0.12);
    expect(share).toBeLessThan(CALM.share + 0.12);
  });

  it('calma passeia devagar, muda de direção e não persegue', () => {
    const w = world();
    const e = calm(w, 10);
    w.player.attackTimer = Infinity;
    const headings: number[] = [];
    for (let i = 0; i < 20 / DT; i++) {
      const { x, z } = e.pos;
      step(w, still, DT);
      expect(Math.hypot(e.pos.x - x, e.pos.z - z)).toBeCloseTo(CALM.speed * DT, 8);
      headings.push(Math.atan2(e.pos.z - z, e.pos.x - x));
    }
    expect(Math.max(...headings) - Math.min(...headings)).toBeGreaterThan(1);
    expect(Math.abs(headings[1] - headings[0])).toBeLessThan(0.02);
  });

  it('não sai da arena', () => {
    const w = world();
    w.player.attackTimer = Infinity;
    const all = Array.from({ length: 30 }, (_, i) =>
      calm(w, (ARENA_RADIUS - 0.5) * Math.cos(i), (ARENA_RADIUS - 0.5) * Math.sin(i)),
    );
    for (let i = 0; i < 60 / DT; i++) updateEnemies(w, DT);
    for (const e of all) expect(Math.hypot(e.pos.x, e.pos.z)).toBeLessThanOrEqual(ARENA_RADIUS + 1e-9);
  });

  it('calma encostada no herói não machuca', () => {
    const w = world();
    calm(w, 0.6);
    w.player.attackTimer = Infinity;
    for (let i = 0; i < 1 / DT; i++) updateEnemies(w, DT);
    expect(w.player.hp).toBe(w.player.maxHp);
  });

  it('ao apanhar, ela e as calmas da espécie por perto ficam bravas, uma vez por grupo', () => {
    const w = world();
    const hit = calm(w, 10);
    const near = calm(w, 10 + CALM.angerRadius - 0.1);
    const far = calm(w, 10 + CALM.angerRadius + 0.1);
    const other = calm(w, 10, 1, 'novelo');
    hitEnemy(w, hit, 1, 'forca');
    hitEnemy(w, near, 1, 'forca');
    hitEnemy(w, hit, 1, 'forca');
    expect([hit.calm, near.calm, far.calm, other.calm]).toEqual([false, false, true, true]);
    expect(angered(w)).toEqual([{ type: 'angered', pos: hit.pos }]);
  });

  it('brava volta a perseguir', () => {
    const w = world();
    const e = calm(w, 10);
    hitEnemy(w, e, 1, 'forca');
    updateEnemies(w, 1);
    expect(e.pos.x).toBeLessThan(9);
  });

  it('calmas contam para o limite de criaturas', () => {
    const w = createWorld(1);
    w.enemies.length = 0;
    w.time = 300;
    for (let i = 0; i < SPAWN.maxAlive; i++) calm(w, 30);
    updateEnemies(w, 2);
    expect(w.enemies).toHaveLength(SPAWN.maxAlive);
  });

  it('mesma semente, mesmos passeios', () => {
    const run = () => {
      const w = createWorld(5);
      for (let i = 0; i < 600; i++) step(w, still, DT);
      return JSON.stringify(w.enemies);
    };
    expect(run()).toBe(run());
  });
});
