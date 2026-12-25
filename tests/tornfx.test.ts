import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAMPION, LEBRE, PUDDLE, VALETE } from '../src/sim/data';
import type { Enemy, HordeKind, World } from '../src/sim/types';
import { spawnEnemy } from '../src/sim/enemies';
import { createWorld } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { MarkBatch } from '../src/view/marks';
import { FIGHT_PICTURES } from '../src/view/puppetmarks';
import { RibbonBatch } from '../src/view/ribbons';
import type { Kit } from '../src/view/skillfx';
import { liftOf, TILT } from '../src/view/sprites';
import { createTornFx } from '../src/view/tornfx';
import { LANCE_RIM, LEAP_RIM, TORN_LOOK } from '../src/view/tornmarks';

/** Each mark as it was when it was drawn: the matrix is used again for the next one. */
type Mark = { x: number; y: number; z: number; wide: number; ahead: number; long: number; look: number; at: number; extra: number };
let marked: Mark[] = [];
vi.spyOn(MarkBatch.prototype, 'add').mockImplementation((matrix, look, at, _color, _strength, extra = 0) => {
  const [x, y, z] = [0, 4, 8].map((i) => new THREE.Vector3().fromArray(matrix.elements, i).length());
  marked.push({ x: matrix.elements[12], y: matrix.elements[13], z: matrix.elements[14], wide: x, ahead: y, long: z, look, at, extra });
});
const drawn = (look: number) => marked.filter((mark) => mark.look === look);

let fx: ReturnType<typeof createTornFx>;
let w: World;

beforeEach(() => {
  const scene = new THREE.Scene();
  const kit: Kit = {
    solid: new THREE.MeshBasicMaterial(), marks: new MarkBatch(scene, 64, 3), behind: new MarkBatch(scene, 64, 8),
    over: new MarkBatch(scene, 64, 13), ribbons: new RibbonBatch(scene, 24), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx, pitch = 0, yaw = 0, roll = 0) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz),
      ),
    burst: vi.fn(), ring: vi.fn(), shake: vi.fn(), shine: () => 1,
  };
  fx = createTornFx(kit, new MarkBatch(scene, 560, 4, true, FIGHT_PICTURES));
  w = createWorld(1);
  w.enemies = [];
  marked = [];
});

/** Everything that this frame draws. */
function draw(time = 0): void {
  marked = [];
  fx.draw(w, 1, time);
}
const about = (kind: HordeKind, more: Partial<Enemy>) => Object.assign(spawnEnemy(w, kind, { x: 4, z: 2 }), more);

describe('avisos no chão', () => {
  it('a faixa da agulha tem o tamanho da regra, maior no campeão, e está cheia quando ele avança', () => {
    for (const champion of [false, true]) {
      w.enemies = [];
      const size = champion ? CHAMPION.size : 1;
      about('valete', { champion, phase: 'mira', time: 0.8, left: 0.2, from: { x: 4, z: 2 }, aim: { x: 1, z: 0 } });
      draw();
      const [lane] = drawn(TORN_LOOK.lance);
      expect(lane.wide / LANCE_RIM).toBeCloseTo((VALETE.width / 2) * size);
      expect(lane.at).toBeCloseTo(0.75);
      // Its point is beyond where he stops, for who stands there is hit too.
      expect(lane.x + lane.long).toBeGreaterThanOrEqual(4 + VALETE.length);
      expect(lane.x + lane.long).toBeLessThan(4 + VALETE.length + 1.6 * size);
      expect(lane.z).toBeCloseTo(2);
      Object.assign(w.enemies[0], { phase: 'avanca', time: 0.4, left: 0.4 });
      draw();
      expect(drawn(TORN_LOOK.lance)[0].at).toBeCloseTo(1);
    }
  });

  it('o círculo do salto fica onde a lebre vai cair, com o raio da regra, e está cheio na hora', () => {
    about('lebre', { phase: 'salta', time: 0.8, left: 0, from: { x: 4, z: 2 }, aim: { x: -1, z: 3 } });
    draw();
    const [circle] = drawn(TORN_LOOK.leap);
    expect([circle.x, circle.z]).toEqual([-1, 3]);
    expect(circle.wide / LEAP_RIM).toBeCloseTo(LEBRE.radius);
    expect(circle.at).toBeCloseTo(1);
  });

  it('a poça só está aberta quando passa a machucar, com o raio da regra, e seca no fim', () => {
    const puddle = { id: 1, pos: { x: 3, z: -1 }, radius: PUDDLE.radius, time: PUDDLE.time, left: PUDDLE.time };
    w.puddles = [puddle];
    const seen = (age: number) => {
      puddle.left = puddle.time - age;
      draw();
      return drawn(TORN_LOOK.soup)[0];
    };
    expect(seen(PUDDLE.arm / 2).at).toBeCloseTo(0.5);
    const open = seen(PUDDLE.arm);
    expect(open.at).toBeCloseTo(1);
    // The formula draws its edge at 0.9 of the square.
    expect(open.wide * 0.9).toBeCloseTo(PUDDLE.radius);
    expect(seen(PUDDLE.time - 1).at).toBeCloseTo(1);
    expect(seen(PUDDLE.time - 0.1).at).toBeGreaterThan(1.8);
  });

  it('partida terminada não avisa mais nada', () => {
    about('lebre', { phase: 'salta', time: 0.8, left: 0.4 });
    w.status = 'won';
    draw();
    expect(drawn(TORN_LOOK.leap)).toEqual([]);
  });
});

describe('campeão', () => {
  it('a coroa fica no alto da figura dele, e na frente dela', () => {
    for (const kind of ['bulim', 'novelo', 'relojim', 'valete', 'lebre', 'sopeira'] as const) {
      marked = [];
      fx.crown(kind, 1, 5, 2, 0, 1, 0);
      const [crown] = drawn(TORN_LOOK.coronet);
      // The picture of a creature is a flat one, that leans back as the camera looks down.
      const up = crown.y / Math.cos(TILT);
      expect(crown.z).toBeCloseTo(2 - up * Math.sin(TILT));
      expect(up).toBeGreaterThan(1);
      // The scale of its y is how much nearer than its square it is, and has to be more than its picture is.
      const nearer = crown.z + crown.ahead - 1 - 2;
      expect(nearer * Math.cos(TILT)).toBeGreaterThanOrEqual(liftOf(kind) - 1e-6);
    }
  });

  it('caindo, solta a coroa e mais pedaços que os outros', () => {
    const bits = (champion: boolean) => {
      fx.clear();
      w.events = [{ type: 'kill', kind: 'valete', pos: { x: 0, z: 0 } }, ...(champion ? [{ type: 'championDown', kind: 'valete', pos: { x: 0, z: 0 } } as const] : [])];
      fx.afterStep(w);
      draw(1 / 60);
      return { scraps: drawn(TORN_LOOK.scrap).length, crowns: drawn(TORN_LOOK.coronet).length };
    };
    const usual = bits(false);
    const champion = bits(true);
    expect(usual.crowns).toBe(0);
    expect(champion.crowns).toBe(1);
    expect(champion.scraps).toBeGreaterThan(usual.scraps);
  });
});

describe('cada criatura nova se desfaz à sua maneira', () => {
  const kinds = [TORN_LOOK.scrap, TORN_LOOK.tuft, TORN_LOOK.shard, TORN_LOOK.fork];
  /** How many bits of each look fly after these defeats. */
  const left = (kind: HordeKind, defeats: number) => {
    fx.clear();
    w.events = Array.from({ length: defeats }, (_, i) => ({ type: 'kill', kind, pos: { x: i, z: 0 } }) as const);
    fx.afterStep(w);
    w.events = [];
    draw(1 / 60);
    return kinds.map((look) => drawn(look).length);
  };

  it('o Valete em papel, a Lebre em enchimento e a Sopeira em cacos e garfos', () => {
    const [paper, cotton] = left('valete', 1);
    expect(paper).toBeGreaterThan(5);
    expect(cotton).toBe(0);
    expect(left('lebre', 1)[1]).toBeGreaterThan(4);
    const [, , china, forks] = left('sopeira', 1);
    expect(china).toBeGreaterThan(5);
    expect(forks).toBeGreaterThan(2);
    expect(left('bulim', 1)).toEqual([0, 0, 0, 0]);
  });

  it('com muitas caindo juntas, cada uma deixa menos', () => {
    const [one] = left('valete', 1);
    const [many] = left('valete', 12);
    expect(many / 12).toBeLessThan(one * 0.6);
  });

  it('os pedaços caem, ficam um instante no chão e somem', () => {
    left('sopeira', 1);
    // At any single moment all of them may be in the middle of a bounce.
    let lowest = Infinity;
    for (let t = 0; t < 0.8; t += 1 / 60) {
      draw(1 / 60);
      for (const { y } of marked) lowest = Math.min(lowest, y);
    }
    expect(lowest).toBeCloseTo(0.07, 1);
    for (let t = 0; t < 2; t += 1 / 60) draw(1 / 60);
    expect(marked).toEqual([]);
  });
});
