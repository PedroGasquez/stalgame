import { beforeAll, describe, expect, it } from 'vitest';
import { HERO_RADIUS } from '../src/sim/data';
import { OBSTACLES, PLACES, VILLAGE } from '../src/village/map';
import { TILT } from '../src/view/sprites';
import { raise } from '../src/view/villageplace';

const SOLIDS = [...OBSTACLES, ...PLACES.filter(({ radius }) => radius > 0)];
/** Where the middle of the hero can be. room is how much farther than touching. */
const walks = (x: number, z: number, room = 0) =>
  Math.abs(x) <= VILLAGE.half.x - HERO_RADIUS && Math.abs(z) <= VILLAGE.half.z - HERO_RADIUS &&
  SOLIDS.every(({ pos, radius }) => Math.hypot(pos.x - x, pos.z - z) >= radius + HERO_RADIUS + room);

let village: Awaited<ReturnType<typeof raise>>;
beforeAll(async () => void (village = await raise()));

/** Points over the triangles of the village, no farther than step from each other. */
function samples(step: number, visit: (x: number, y: number, z: number) => void, until = Infinity) {
  const { positions, index } = village.site.build;
  for (let i = 0; i < Math.min(until, index.length); i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const long = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(positions[p] - positions[q], positions[p + 1] - positions[q + 1], positions[p + 2] - positions[q + 2])));
    const n = Math.max(1, Math.ceil(long / step));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const [s, t] = [u / n, v / n];
      const on = (k: number) => positions[a + k] + (positions[b + k] - positions[a + k]) * s + (positions[c + k] - positions[a + k]) * t;
      visit(on(0), on(1), on(2));
    }
  }
}

describe('a vila desenhada', () => {
  it('ninguém atravessa o que está desenhado', () => {
    const through = new Set<string>();
    samples(0.12, (x, y, z) => {
      if (y > 0.3 && y < 1.4 && walks(x, z, 0.1)) through.add(`${x.toFixed(1)} ${z.toFixed(1)}`);
    });
    expect([...through]).toEqual([]);
  });

  it('e o que barra o caminho está desenhado', () => {
    // A bigorna vem com o Mestre Dedal, no desenho dele.
    const empty = new Set(OBSTACLES.filter(({ id }) => id !== 'bigorna'));
    samples(0.3, (x, y, z) => {
      if (y > 0.3) for (const it of empty) if (Math.hypot(it.pos.x - x, it.pos.z - z) < it.radius) empty.delete(it);
    });
    expect([...empty]).toEqual([]);
  });

  it('nenhuma casa esconde o herói por onde ele anda', () => {
    // As the camera sees it: how close the houses come, on a sheet in front of it.
    const UNIT = 0.1;
    const wide = 40 / UNIT;
    const front = new Float32Array(wide * wide).fill(-Infinity);
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
    const cell = (x: number, y: number, z: number) => Math.floor((y * cos - z * sin + 20) / UNIT) * wide + Math.floor((x + 20) / UNIT);
    const close = (y: number, z: number) => y * sin + z * cos;
    samples(0.07, (x, y, z) => {
      const at = cell(x, y, z);
      front[at] = Math.max(front[at], close(y, z));
    }, village.houses);
    const hidden: string[] = [];
    for (let x = -13.5; x <= 13.5; x += 0.25) {
      for (let z = -9.5; z <= 9.5; z += 0.25) {
        if (!walks(x, z)) continue;
        let [seen, all] = [0, 0];
        for (let dx = -0.35; dx <= 0.36; dx += 0.1) {
          for (let y = 0.3; y <= 1.7; y += 0.1) {
            all++;
            if (front[cell(x + dx, y, z)] < close(y, z) + 0.15) seen++;
          }
        }
        if (seen < all / 2) hidden.push(`${x} ${z}`);
      }
    }
    expect(hidden).toEqual([]);
  });
});
