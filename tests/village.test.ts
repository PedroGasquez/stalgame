import { describe, expect, it } from 'vitest';
import { STEP } from '../src/clock';
import { HERO, HERO_RADIUS } from '../src/sim/data';
import { OBSTACLES, PLACES, VILLAGE, type PlaceId } from '../src/village/map';
import { createVillage, stepVillage, walkTo, type Village } from '../src/village/village';

const SPEED = HERO.speed * (1 + HERO.speedPerAgilidade * HERO.startingStat);
const solids = [...OBSTACLES, ...PLACES.filter((p) => p.radius > 0)];
const distance = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** The hero is in the square and in nothing. */
function free({ pos }: Village): boolean {
  if (Math.abs(pos.x) > VILLAGE.half.x - HERO_RADIUS + 1e-9) return false;
  if (Math.abs(pos.z) > VILLAGE.half.z - HERO_RADIUS + 1e-9) return false;
  return solids.every((o) => distance(o.pos, pos) >= o.radius + HERO_RADIUS - 1e-6);
}

function walk(village: Village, x: number, z: number, seconds: number): void {
  for (let i = 0; i < seconds / STEP; i++) stepVillage(village, { x, z }, STEP);
}

/** Lets walkTo take the hero there, and says how long it took. */
function follow(village: Village, to: PlaceId): number {
  walkTo(village, PLACES.find((p) => p.id === to)!.pos);
  let steps = 0;
  while (village.path.length && steps < 3000) {
    const before = { ...village.pos };
    stepVillage(village, { x: 0, z: 0 }, STEP);
    expect(distance(before, village.pos)).toBeLessThanOrEqual(SPEED * STEP + 1e-6);
    expect(free(village)).toBe(true);
    steps++;
  }
  return steps * STEP;
}

describe('andar na vila', () => {
  it('anda na velocidade do herói da partida, e a diagonal não é mais rápida', () => {
    for (const [x, z] of [[1, 0], [1, 1]]) {
      const village = createVillage({ x: -8, z: 7 });
      walk(village, x, z, 0.3);
      expect(distance({ x: -8, z: 7 }, village.pos)).toBeCloseTo(SPEED * 0.3, 1);
    }
  });

  it('o direcional analógico anda devagar quando pouco inclinado', () => {
    const village = createVillage({ x: -4, z: 7 });
    walk(village, 0.5, 0, 1);
    expect(village.pos.x).toBeCloseTo(-4 + SPEED / 2, 1);
  });

  it('nunca sai da praça', () => {
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
      const village = createVillage({ x: -8, z: 7 });
      walk(village, x, z, 12);
      expect(free(village)).toBe(true);
    }
  });

  it('desliza em volta de um obstáculo sem grudar', () => {
    // Just off the middle of the well, from below.
    const well = OBSTACLES.find((o) => o.id === 'poco')!.pos;
    const village = createVillage({ x: well.x + 0.3, z: well.z + 4 });
    for (let i = 0; i < 180; i++) {
      stepVillage(village, { x: 0, z: -1 }, STEP);
      expect(free(village)).toBe(true);
    }
    expect(village.pos.z).toBeLessThan(well.z - 2.5);
  });

  it('empurrado contra qualquer canto, para sem tremer', () => {
    for (let x = -13; x <= 13; x += 2.6) {
      for (let z = -9; z <= 9; z += 3) {
        for (let turn = 0; turn < 16; turn++) {
          const way = { x: Math.cos((turn * Math.PI) / 8), z: Math.sin((turn * Math.PI) / 8) };
          const village = createVillage({ x, z });
          walk(village, way.x, way.z, 6);
          let back = 0;
          let inside = 0;
          for (let i = 0; i < 30; i++) {
            const before = { ...village.pos };
            stepVillage(village, way, STEP);
            if (!free(village)) inside++;
            back = Math.min(back, (village.pos.x - before.x) * way.x + (village.pos.z - before.z) * way.z);
          }
          // Once per walk: an expect in each of the 37 thousand steps took longer than the steps.
          expect(inside).toBe(0);
          expect(back).toBeGreaterThan(-1e-6);
        }
      }
    }
  });

  it('quem começa dentro de um obstáculo é posto para fora', () => {
    for (const solid of solids) expect(free(createVillage(solid.pos))).toBe(true);
    expect(free(createVillage({ x: 500, z: -500 }))).toBe(true);
  });
});

describe('perto de quem', () => {
  it('é o mais próximo ao alcance, ou ninguém', () => {
    expect(createVillage().near).toBeNull();
    const mural = PLACES.find((p) => p.id === 'mural')!;
    const village = createVillage({ x: mural.pos.x, z: mural.pos.z + mural.reach + 0.5 });
    expect(village.near).toBeNull();
    walk(village, 0, -1, 0.2);
    expect(village.near).toBe('mural');
    for (const place of PLACES) {
      const beside = createVillage({ x: place.pos.x, z: place.pos.z + 1.2 });
      expect(beside.near).toBe(place.id);
    }
  });
});

describe('andar até quem se tocou', () => {
  it.each(PLACES.map((p) => p.id))('do começo até %s', (id) => {
    const village = createVillage();
    expect(follow(village, id)).toBeLessThan(9);
    expect(village.near).toBe(id);
  });

  it('entre todos os pares de lugares', () => {
    for (const from of PLACES) {
      for (const to of PLACES) {
        const village = createVillage();
        follow(village, from.id);
        expect(follow(village, to.id)).toBeLessThan(9);
        expect(village.near).toBe(to.id);
      }
    }
  });

  it('não há canto fechado: de qualquer ponto livre se chega a qualquer lugar', () => {
    const lost: string[] = [];
    for (let x = -13.5; x <= 13.5; x += 1.5) {
      for (let z = -9.5; z <= 9.5; z += 1.5) {
        for (const place of PLACES) {
          const village = createVillage({ x, z });
          walkTo(village, place.pos);
          for (let i = 0; i < 900 && village.path.length; i++) stepVillage(village, { x: 0, z: 0 }, STEP);
          if (village.near !== place.id) lost.push(`${x},${z} -> ${place.id}`);
        }
      }
    }
    expect(lost).toEqual([]);
  }, 30_000);

  it('mexer no direcional desiste do caminho', () => {
    const village = createVillage();
    walkTo(village, PLACES[0].pos);
    stepVillage(village, { x: 1, z: 0 }, STEP);
    expect(village.path).toEqual([]);
  });

  it('o toque dentro de uma casa leva até a beira dela', () => {
    const village = createVillage();
    const house = OBSTACLES.find((o) => o.id === 'banca')!;
    walkTo(village, house.pos);
    for (let i = 0; i < 600; i++) stepVillage(village, { x: 0, z: 0 }, STEP);
    expect(free(village)).toBe(true);
    expect(distance(village.pos, house.pos)).toBeLessThan(house.radius + 1);
  });
});
