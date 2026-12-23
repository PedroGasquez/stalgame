import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import { KING } from '../src/sim/data';
import { startMove } from '../src/sim/king';
import type { Enemy, KingMove, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { KING_BEAT, KING_END, KING_LANDS, type KingPose } from '../src/view/king';
import { createKingFx, DANGER, FALL_MARK } from '../src/view/kingfx';
import { KING_LOOK, KING_PICTURES, RIM } from '../src/view/kingmarks';
import { KING_BURST, knocks } from '../src/view/knocks';
import { LOOK, MarkBatch } from '../src/view/marks';
import { RibbonBatch } from '../src/view/ribbons';
import type { Kit } from '../src/view/skillfx';

const { charge, fall, hangers } = KING;
const WAIT = KING.arriveAt - KING.warnAt;
const marked = vi.spyOn(MarkBatch.prototype, 'add');
const king = { crown: new THREE.Vector3(0, 5, 0), mouth: new THREE.Vector3(0, 2, 1), prepare: vi.fn(), reset: vi.fn(), draw: vi.fn() };

let kit: Kit;
let glow: number;
let danger: MarkBatch;
let fx: ReturnType<typeof createKingFx>;
let w: World;
let rei: Enemy;

beforeEach(() => {
  const scene = new THREE.Scene();
  glow = 1;
  kit = {
    solid: new THREE.MeshBasicMaterial(), marks: new MarkBatch(scene, 64, 3), behind: new MarkBatch(scene, 64, 8),
    over: new MarkBatch(scene, 64, 13), ribbons: new RibbonBatch(scene, 24), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx, pitch = 0, yaw = 0, roll = 0) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz),
      ),
    burst: vi.fn(), ring: vi.fn(), shake: vi.fn(), shine: () => glow,
  };
  danger = new MarkBatch(scene, 260, 4, true, KING_PICTURES);
  fx = createKingFx(kit, danger, king as never);
  king.draw.mockClear();
  w = createWorld(1);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.player.attackTimer = 1e9;
  w.player.hp = w.player.maxHp = 1e9;
});

/** Steps for some seconds, with the picture of the last step only. */
function run(seconds: number): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    marked.mockClear();
    fx.beforeStep(w);
    step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, STEP);
    fx.afterStep(w);
    fx.draw(w, 1, STEP);
  }
}
/** The warning has just been given. */
function warn(): void {
  w.time = KING.warnAt;
  run(STEP);
}
/** The Rei is on the ground, and starts this move if there is one. */
function fight(move?: KingMove): void {
  warn();
  w.time = KING.arriveAt;
  run(1);
  rei = w.enemies.find((e) => e.kind === 'rei')!;
  if (!move) return;
  if (move === 'mira') w.king!.charges = 0;
  startMove(w, rei, move);
  const started = w.events.splice(0);
  fx.beforeStep(w);
  step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, STEP);
  w.events.unshift(...started);
  fx.afterStep(w);
}
/** The last blow. */
function beat(): void {
  rei.hp = 0.1;
  fx.beforeStep(w);
  w.events = [];
  hitEnemy(w, rei, 1, 'forca');
  fx.afterStep(w);
}
/** What the latest picture has of a look: the middle and the two ends of the square, and how full it is. */
const drawn = (look: number) =>
  marked.mock.calls.filter(([, one], i) => one === look && marked.mock.contexts[i] === danger).map(([matrix, , at, color, strength, extra = 0]) => {
    const point = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(matrix);
    const middle = point(0, 0);
    return { x: middle.x, z: middle.z, wide: point(1, 0).distanceTo(middle), long: point(0, 1).distanceTo(middle), end: point(0, 1), at, color, strength, extra };
  });
const posed = () => king.draw.mock.lastCall![0] as KingPose | null;

describe('marcas de perigo do Rei', () => {
  it('a da queda aparece nos últimos segundos, no lugar e com o raio da regra, e está cheia na hora', () => {
    warn();
    expect(fx.dangers()).toBe(0);
    run(WAIT - FALL_MARK - 0.2);
    expect(drawn(KING_LOOK.fall)).toEqual([]);
    run(0.3);
    const [early] = drawn(KING_LOOK.fall);
    const { x, z } = w.kingFall!.pos;
    expect([early.x, early.z, early.wide / RIM, early.extra]).toEqual([x, z, fall.radius, fall.radius].map((n) => expect.closeTo(n, 5)));
    expect(early.at).toBeLessThan(0.1);
    run(FALL_MARK - 0.1 - 2 * STEP);
    expect(w.kingFall).not.toBeNull();
    expect(drawn(KING_LOOK.fall)[0].at).toBeGreaterThan(0.98);
    run(3 * STEP);
    expect(drawn(KING_LOOK.fall)).toEqual([]);
  });

  it('a faixa da investida vai de onde ele está até o fim da corrida, com a largura da regra', () => {
    fight('mira');
    run(0.5);
    const { from, dir, length } = w.king!;
    const [lane] = drawn(KING_LOOK.lane);
    const reach = charge.width / 2;
    expect(lane.wide / RIM).toBeCloseTo(reach, 5);
    expect(lane.long).toBeCloseTo(length / 2 + reach * RIM, 5);
    expect([lane.x, lane.z]).toEqual([from.x + (dir.x * length) / 2, from.z + (dir.z * length) / 2].map((n) => expect.closeTo(n, 5)));
    const past = length + reach * RIM;
    expect([lane.end.x, lane.end.z]).toEqual([from.x + dir.x * past, from.z + dir.z * past].map((n) => expect.closeTo(n, 5)));
    expect(lane.at).toBeCloseTo(0.5, 1);
    run(charge.aim - 0.5 - 3 * STEP);
    expect(drawn(KING_LOOK.lane)[0].at).toBeGreaterThan(0.95);
    // While he runs, it goes away behind him.
    run(5 * STEP);
    expect(w.king!.move).toBe('investe');
    expect(drawn(KING_LOOK.lane)[0].at).toBeGreaterThan(1);
  });

  it('cada cabide tem um círculo com o raio da regra, cheio quando ele cai', () => {
    fight('cabides');
    run(hangers.fall - 3 * STEP);
    const circles = drawn(KING_LOOK.drop);
    expect(circles.length).toBe(w.hangers.length);
    expect(fx.dangers()).toBe(circles.length);
    w.hangers.forEach(({ pos, radius }, i) => {
      expect([circles[i].x, circles[i].z, circles[i].wide / RIM]).toEqual([pos.x, pos.z, radius].map((n) => expect.closeTo(n, 5)));
    });
    expect(circles[0].at).toBeGreaterThan(0.95);
    expect(circles.at(-1)!.at).toBeLessThan(0.6);
  });

  it('têm uma cor só delas, com a mesma força em "Menos brilho"', () => {
    fight('mira');
    glow = 0.4;
    run(0.4);
    const [lane] = drawn(KING_LOOK.lane);
    expect([lane.color, lane.strength]).toEqual([DANGER, 1]);
    fight('furia');
    run(KING.rage.time * 0.6);
    const others = marked.mock.calls.filter(([, look], i) => marked.mock.contexts[i] === danger && look > KING_LOOK.lane);
    expect(others.some(([, look]) => look === KING_LOOK.roar)).toBe(true);
    expect(others.filter(([, , , color]) => color === DANGER)).toEqual([]);
  });

  it('somem quando a partida acaba', () => {
    fight('cabides');
    run(0.5);
    expect(fx.dangers()).toBeGreaterThan(0);
    w.status = 'lost';
    marked.mockClear();
    fx.draw(w, 1, STEP);
    expect([fx.dangers(), drawn(KING_LOOK.drop)]).toEqual([0, []]);
  });
});

describe('o Rei na tela', () => {
  it('cai do céu e toca o chão na hora em que a regra o põe lá', () => {
    warn();
    run(WAIT - 1.5);
    expect(posed()).toBeNull();
    run(1.5 - 6 * STEP);
    expect(posed()).toMatchObject({ move: 'cai', ...w.kingFall!.pos });
    const { high } = posed()!;
    expect(high).toBeGreaterThan(0);
    run(3 * STEP);
    expect(posed()!.high).toBeLessThan(high);
    run(4 * STEP);
    expect(w.kingStage).toBe('luta');
    expect(posed()).toMatchObject({ move: 'cai', high: 0 });
    expect(posed()!.progress).toBeGreaterThanOrEqual(KING_LANDS);
  });

  it('a queda e os passos pesam: poeira e tremor', () => {
    const luck = vi.spyOn(Math, 'random').mockReturnValue(0.9); // dust that lasts from one step to the next
    fight();
    expect(vi.mocked(kit.shake).mock.calls).toContainEqual([1]);
    vi.mocked(kit.shake).mockClear();
    run(1);
    expect(posed()!.move).toBe('anda');
    expect(posed()!.walk).toBeGreaterThan(0.8);
    expect(kit.shake).toHaveBeenCalledTimes(2); // two steps each second
    expect(drawn(KING_LOOK.puff).length).toBeGreaterThan(0);
    luck.mockRestore();
  });

  it('espera parado enquanto se escolhe o que ganhar com um nível', () => {
    fight();
    run(0.5);
    const { walk } = posed()!;
    w.status = 'choosing';
    fx.draw(w, 1, 1);
    expect(posed()!.walk).toBe(walk);
  });

  it('fica branco quando apanha, menos com "Menos brilho", e não sai do lugar', () => {
    fight();
    const { pos } = rei;
    hitEnemy(w, rei, 1, 'forca');
    fx.afterStep({ ...w, events: [] });
    fx.draw(w, 1, STEP, 0.4);
    expect(posed()!.flash).toBeGreaterThan(0.2);
    expect(posed()!.flash).toBeLessThanOrEqual(0.4);
    expect(posed()).toMatchObject(pos);
  });

  it('cospe os Novelos: eles voam da boca antes de aparecer no chão', () => {
    fight('invoca');
    run(KING.summon.time * KING_BEAT.invoca + STEP);
    const born = w.enemies.filter((e) => e.kind === KING.summon.kind);
    expect(born.length).toBe(KING.summon.count);
    expect(born.every(fx.isFlying)).toBe(true);
    run(0.2);
    expect(drawn(KING_LOOK.yarn).length).toBe(born.length);
    run(0.5);
    expect([born.some(fx.isFlying), drawn(KING_LOOK.yarn)]).toEqual([false, []]);
  });

  it('cada batida na madeira treme a tela uma vez, e a pausa segura as que faltam', () => {
    warn();
    expect(kit.shake).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 100; i++) fx.draw(w, 1, 0);
    expect(kit.shake).toHaveBeenCalledTimes(1);
    run(WAIT - 0.2);
    expect(kit.shake).toHaveBeenCalledTimes(knocks(WAIT).length);
  });

  it('o campo escurece no aviso e volta quando ele chega', () => {
    expect(fx.dusk()).toBe(0);
    warn();
    run(4);
    expect(fx.dusk()).toBeGreaterThan(0.9);
    w.time = KING.arriveAt;
    run(3);
    expect(fx.dusk()).toBeLessThan(0.01);
  });
});

describe('o que se diz do Rei', () => {
  it('avisa que ele está chegando, e onde vai cair só no fim', () => {
    warn();
    run(1);
    const { news, mood } = fx.signs(w, 1);
    expect([news?.of, mood]).toEqual(['chegada', null]);
    run(WAIT - 2);
    expect(fx.signs(w, 1)).toMatchObject({ news: null, mood: 'calm', place: w.kingFall!.pos });
  });

  it('grita só enquanto ele está tonto, e o anel no chão conta o tempo que falta', () => {
    fight();
    expect(fx.signs(w, 1)).toMatchObject({ chance: null, mood: 'calm', place: rei.pos });
    fight('tonto');
    run(KING.dizzy.time / 2);
    expect(fx.signs(w, 1).chance!.left).toBeCloseTo(KING.dizzy.time / 2, 1);
    expect(fx.signs(w, 1).mood).toBe('dizzy');
    expect(drawn(KING_LOOK.dizzy)[0].at).toBeCloseTo(0.5, 1);
    run(KING.dizzy.time / 2 + 0.1);
    expect([fx.signs(w, 1).chance, drawn(KING_LOOK.dizzy)]).toEqual([null, []]);
  });

  it('a derrota tem a sua festa, que não para a partida e acaba', () => {
    fight();
    const fell = { ...rei.pos };
    beat();
    expect(w.kingStage).toBe('derrotado');
    run(1);
    expect(posed()).toMatchObject({ move: 'fim', ...fell });
    expect(drawn(KING_LOOK.shirt).length + drawn(KING_LOOK.sock).length + drawn(KING_LOOK.trousers).length).toBeGreaterThan(8);
    expect(drawn(KING_LOOK.button).length).toBeGreaterThan(4);
    expect(fx.signs(w, 1).news).toMatchObject({ of: 'derrota' });
    run(KING_END + 1.5);
    expect(posed()).toBeNull();
    expect(fx.signs(w, 1)).toMatchObject({ news: null, chance: null, mood: null });
  });

  it('a recompensa cai quando o clarão já passou, com o sol ainda atrás do que sobrou dele', () => {
    fight();
    const { x, z } = rei.pos;
    beat();
    const flash = () => marked.mock.calls.filter(([, look], i) => look === LOOK.flash && marked.mock.contexts[i] === kit.behind);
    run(KING_BURST + 0.1);
    expect([flash().length, w.drops]).toEqual([1, []]);
    const [[{ elements }, , , , strength]] = flash();
    glow = 0.4;
    marked.mockClear();
    fx.draw(w, 1, 0);
    const [[calm, , , , weak]] = flash(); // "Menos brilho"
    expect(calm.elements[0]).toBeLessThan(elements[0] * 0.8);
    expect(weak).toBeLessThan(strength * 0.8);
    glow = 1;
    while (!w.drops.length) run(STEP);
    expect(flash()).toEqual([]);
    const [sun] = drawn(KING_LOOK.glory);
    expect([sun.x, sun.strength > 0.5, sun.color === DANGER]).toEqual([expect.closeTo(x, 5), true, false]);
    expect(sun.z).toBeLessThan(z - 1);
  });

  it('as roupas que ele cospe vão mais para os lados do que para a frente, onde tapariam os olhos dele', () => {
    const { mouth } = king;
    for (const luck of [0, 0.5, 0.999]) {
      for (const move of ['furia', 'invoca'] as const) {
        fight(move);
        fx.clear(); // what jumped out of him when he fell
        mouth.set(rei.pos.x, 2, rei.pos.z + 1);
        const random = vi.spyOn(Math, 'random').mockReturnValue(luck);
        run((move === 'furia' ? KING.rage : KING.summon).time * KING_BEAT[move] + 0.3);
        random.mockRestore();
        const clothes = [KING_LOOK.shirt, KING_LOOK.sock, KING_LOOK.trousers, KING_LOOK.button].flatMap(drawn);
        expect(clothes.length).toBeGreaterThan(3);
        for (const { x, z } of clothes) expect(Math.abs(x - mouth.x), `${move} ${luck}`).toBeGreaterThan(Math.abs(z - mouth.z));
        fx.clear();
      }
    }
    mouth.set(0, 2, 1);
  });

  it('uma partida nova começa sem nada dele', () => {
    fight('cabides');
    run(1);
    fx.clear();
    w = createWorld(2);
    marked.mockClear();
    fx.draw(w, 1, STEP);
    expect(marked.mock.calls).toEqual([]);
    expect([posed(), fx.dusk(), fx.signs(w, 1).news]).toEqual([null, 0, null]);
  });
});
