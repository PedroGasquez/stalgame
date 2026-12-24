import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import { hitEnemy } from '../src/sim/combat';
import { PUPPET } from '../src/sim/data';
import { releaseThreads } from '../src/sim/puppet';
import type { Enemy, World } from '../src/sim/types';
import { createWorld, step } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { DANGER, FALL_MARK } from '../src/view/kingfx';
import { MarkBatch } from '../src/view/marks';
import { PUPPET_HEAP, puppetAct, type PuppetPose, THREADS } from '../src/view/puppetacts';
import { createPuppetFx, isTied } from '../src/view/puppetfx';
import { DOLL_RIM, FIGHT_PICTURES, PUPPET_LOOK, SNARE_RIM } from '../src/view/puppetmarks';
import { RibbonBatch } from '../src/view/ribbons';
import type { Kit } from '../src/view/skillfx';

const WAIT = PUPPET.arriveAt - PUPPET.warnAt;
/** Each mark that was drawn, as it was at that moment: the matrix is used again for the next one. */
type Mark = { batch: MarkBatch; matrix: THREE.Matrix4; look: number; at: number; color: THREE.Color; strength?: number; extra: number };
let marked: Mark[] = [];
vi.spyOn(MarkBatch.prototype, 'add').mockImplementation(function (this: MarkBatch, matrix, look, at, color, strength, extra = 0) {
  marked.push({ batch: this, matrix: matrix.clone(), look, at, color, strength, extra });
});
/** Her hands and her ember, on a flat doll. */
const HANDS: [number, number][] = [[-1, 3], [1, 3], [-0.3, 1], [0.3, 1], [0, 5], [-0.4, 4], [0.4, 4]];
const doll = {
  act: null, ember: [0.2, 4] as [number, number], tie: (i: number) => HANDS[i],
  place: ({ x, z }: { x: number; z: number }, [right, up]: readonly [number, number], out: THREE.Vector3) => out.set(x + right, up, z),
  prepare: vi.fn(), reset: vi.fn(), draw: vi.fn((pose: PuppetPose | null) => (pose ? puppetAct(pose) : null)),
};

let kit: Kit;
let glow: number;
let danger: MarkBatch;
let scatter: ReturnType<typeof vi.fn>;
let fx: ReturnType<typeof createPuppetFx>;
let w: World;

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
  danger = new MarkBatch(scene, 560, 4, true, FIGHT_PICTURES);
  scatter = vi.fn();
  fx = createPuppetFx(kit, danger, doll as never, scatter as never);
  doll.draw.mockClear();
  w = createWorld(1);
  w.enemies = [];
  w.spawnBudget = -1e9;
  w.player.attackTimer = 1e9;
  w.player.hp = w.player.maxHp = 1e9;
  Object.assign(w.next, { valete: 1e9, lebre: 1e9, sopeira: 1e9, champion: 1e9 });
});

/** Steps for some seconds, with the picture of the last step only. */
function run(seconds: number): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    marked = [];
    fx.beforeStep(w);
    step(w, { move: { x: 0, z: 0 }, cast: [false, false] }, STEP);
    fx.afterStep(w);
    fx.draw(w, 1, STEP);
  }
}
function warn(): void {
  w.time = PUPPET.warnAt;
  run(STEP);
}
/** She is on the ground and about to choose this blow. */
function fight(blow?: 'fios' | 'sobe' | 'prende', rage = false): Enemy {
  warn();
  run(4);
  w.time = PUPPET.arriveAt;
  run(0.5);
  const e = w.enemies.find(({ kind }) => kind === 'marionete')!;
  if (rage) {
    e.hp = e.maxHp * PUPPET.rage.at;
    w.puppet!.move = 'anda';
    run(PUPPET.rage.time);
  }
  if (!blow) return e;
  // The rules never repeat a blow, and draw among the others.
  const others = { fios: 0, sobe: 1, prende: 2 }[blow];
  const rng = w.rng;
  releaseThreads(w);
  Object.assign(w.puppet!, { move: 'anda', last: null, again: 0, threads: [], left: STEP / 2 });
  let first = true;
  w.rng = () => (first ? ((first = false), (others + 0.5) / 3) : rng());
  run(STEP);
  w.rng = rng;
  expect(w.puppet!.move).toBe(blow);
  return e;
}
/** What the latest picture has of a look: the middle and the end of its square, and how full it is. */
const drawn = (look: number) =>
  marked.filter((mark) => mark.look === look && mark.batch === danger).map(({ matrix, at, color, strength, extra }) => {
    const point = (x: number, z: number) => new THREE.Vector3(x, 0, z).applyMatrix4(matrix);
    const middle = point(0, 0);
    return { x: middle.x, z: middle.z, wide: point(1, 0).distanceTo(middle), long: point(0, 1).distanceTo(middle), start: point(0, -1), end: point(0, 1), at, color, strength, extra };
  });
const posed = () => doll.draw.mock.lastCall![0] as PuppetPose | null;
const close = (n: number) => expect.closeTo(n, 5);

describe('marcas de perigo de Dona Fiapo', () => {
  it('a sombra da queda aparece nos últimos segundos, no lugar e com o raio da regra, e está cheia na hora', () => {
    warn();
    expect(fx.dangers()).toBe(0);
    run(WAIT - FALL_MARK - 0.2);
    expect(drawn(PUPPET_LOOK.doll)).toEqual([]);
    run(0.3);
    const [early] = drawn(PUPPET_LOOK.doll);
    const { x, z } = w.puppetFall!.pos;
    expect([early.x, early.z, early.wide / DOLL_RIM, early.extra]).toEqual([x, z, PUPPET.fall.radius, PUPPET.fall.radius].map(close));
    expect(early.at).toBeGreaterThanOrEqual(0);
    expect(early.at).toBeLessThan(0.1);
    run(FALL_MARK - 0.1 - 2 * STEP);
    expect(drawn(PUPPET_LOOK.doll)[0].at).toBeGreaterThan(0.98);
    run(3 * STEP);
    expect(drawn(PUPPET_LOOK.doll)).toEqual([]);
  });

  it.each([[false, PUPPET.threads.pairs], [true, PUPPET.threads.pairsRage]])('fúria %s: há uma faixa em cada linha da regra, com a largura dela, e ela se abre no corte', (rage, pairs) => {
    fight('fios', rage);
    run(0.5);
    const lanes = drawn(PUPPET_LOOK.snare);
    expect(lanes).toHaveLength(pairs * 2);
    expect(fx.dangers()).toBe(pairs * 2);
    w.puppet!.threads.forEach(({ from, to, width }, i) => {
      const { x, z, wide, long, at } = lanes[i];
      expect(wide / SNARE_RIM).toBeCloseTo(width / 2, 5);
      expect([x, z]).toEqual([(from.x + to.x) / 2, (from.z + to.z) / 2].map(close));
      // As far beyond its ends as beyond its sides.
      expect(long - Math.hypot(to.x - from.x, to.z - from.z) / 2).toBeCloseTo(wide - width / 2, 5);
      expect(at).toBeCloseTo(0.5, 1);
    });
    run(PUPPET.threads.aim - 0.5 - 2 * STEP);
    expect(drawn(PUPPET_LOOK.snare)[0].at).toBeGreaterThan(0.95);
    run(4 * STEP);
    expect(w.puppet!.move).toBe('corta');
    expect(drawn(PUPPET_LOOK.snare)[0].at).toBeGreaterThan(1);
  });

  it('a sombra de quem foi puxada fica onde ela vai cair, com o raio da regra', () => {
    fight('sobe');
    run(0.3);
    const { target } = w.puppet!;
    const [mark] = drawn(PUPPET_LOOK.doll);
    expect([mark.x, mark.z, mark.extra]).toEqual([target.x, target.z, PUPPET.yank.radius].map(close));
    w.player.pos.x += 4;
    run(PUPPET.yank.time - 0.3 - 3 * STEP);
    expect(drawn(PUPPET_LOOK.doll)[0]).toMatchObject({ x: close(target.x), at: expect.closeTo(1, 0) });
  });

  it('na fúria, a segunda sombra persegue o herói, e a partir da trava fica parada e enche', () => {
    fight('sobe', true);
    run(PUPPET.yank.time + 0.2);
    const { chase } = PUPPET.yank;
    expect(w.puppet!.lock).toBe(chase.lock);
    const seen: { x: number; at: number; extra: number; chases: boolean }[] = [];
    while (w.puppet!.move === 'sobe') {
      w.player.pos.x += 0.05;
      run(STEP);
      const [mark] = drawn(PUPPET_LOOK.doll);
      if (!mark) break;
      expect(mark.x).toBeCloseTo(w.puppet!.target.x, 5);
      seen.push({ x: mark.x, at: mark.at, extra: mark.extra, chases: w.puppet!.left > chase.lock });
    }
    const [chasing, locked] = [true, false].map((so) => seen.filter(({ chases }) => chases === so));
    expect(chasing.every(({ at, extra }) => at < 0 && extra === chase.radius)).toBe(true);
    expect(chasing.at(-1)!.x).toBeGreaterThan(chasing[0].x);
    expect(new Set(locked.map(({ x }) => x)).size).toBe(1);
    expect(locked[0].at).toBeLessThan(0.1);
    expect(locked.at(-1)!.at).toBeGreaterThan(0.95);
  });
});

describe('os fios de Dona Fiapo', () => {
  it('seguram as mãos, os joelhos, os ombros e a cabeça, e somem para o alto', () => {
    fight();
    const strings = drawn(PUPPET_LOOK.string);
    expect(strings).toHaveLength(HANDS.length);
    const { x } = posed()!;
    strings.forEach(({ start, end }, i) => {
      expect(start.x).toBeCloseTo(x + HANDS[i][0], 5);
      expect(end.y).toBeGreaterThan(start.y + 2);
    });
  });

  it('cada criatura que ela rege tem um fio que vem da mão, e só brilha depois que ele chega', () => {
    const e = fight('prende');
    expect(w.puppet!.bound).toHaveLength(PUPPET.bind.count);
    const bound = w.enemies.filter(({ bound }) => bound > 0);
    expect(bound.some(isTied)).toBe(false);
    run(0.3);
    expect(bound.every(isTied)).toBe(true);
    const ties = drawn(PUPPET_LOOK.tie);
    expect(ties).toHaveLength(PUPPET.bind.count);
    // From one of her two hands to over a creature.
    for (const { start, end } of ties) {
      expect(Math.min(Math.abs(start.x - e.pos.x - 1), Math.abs(start.x - e.pos.x + 1))).toBeLessThan(0.01);
      expect(Math.min(...bound.map(({ pos }) => Math.abs(pos.x - end.x)))).toBeLessThan(0.01);
    }
    // One is beaten, and its thread is gone a moment later.
    w.enemies = w.enemies.filter((one) => one !== bound[0]);
    run(0.6);
    expect(drawn(PUPPET_LOOK.tie)).toHaveLength(PUPPET.bind.count - 1);
    // A strong blow on her lets go of all the others.
    releaseThreads(w);
    run(0.6);
    expect(drawn(PUPPET_LOOK.tie)).toEqual([]);
    expect(bound.slice(1).some(isTied)).toBe(false);
  });

  it('na fúria um arrebenta, e só a outra mão ainda rege', () => {
    const e = fight('prende', true);
    run(0.3);
    expect(drawn(PUPPET_LOOK.string)).toHaveLength(HANDS.length - 1);
    for (const { start } of drawn(PUPPET_LOOK.tie)) expect(start.x).toBeCloseTo(e.pos.x + HANDS[THREADS.leftWrist][0], 1);
  });
});

describe('o fim de Dona Fiapo', () => {
  const beat = (e: Enemy) => {
    fx.beforeStep(w);
    w.events = [];
    hitEnemy(w, e, 1, 'forca');
    fx.afterStep(w);
    fx.draw(w, 1, STEP);
  };

  it('desaba um tempo depois do último golpe, espalha os pedaços uma vez só e é anunciado', () => {
    const e = fight();
    scatter.mockClear();
    e.hp = 0.1;
    beat(e);
    expect(posed()).toMatchObject({ move: 'fim' });
    expect(fx.signs(w, 1)?.news ?? null).toBeNull();
    run(PUPPET_HEAP - 0.1);
    expect(scatter).not.toHaveBeenCalled();
    run(0.2);
    const pieces = scatter.mock.calls.length;
    expect(pieces).toBeGreaterThan(2);
    expect(fx.signs(w, 1)).toMatchObject({ boss: 'marionete', news: { of: 'derrota' }, chance: null, mood: null });
    run(0.5);
    expect(scatter).toHaveBeenCalledTimes(pieces);
    run(4);
    expect(posed()).toBeNull();
    expect(fx.signs(w, 1)).toBeNull();
  });

  it('o golpe que passa da metade da vida e a derrota no mesmo instante não para o jogo', () => {
    const e = fight();
    fx.beforeStep(w);
    e.hp = 0.1;
    w.events = [{ type: 'puppetRage', pos: { ...e.pos }, time: 1 }];
    hitEnemy(w, e, 1, 'forca');
    expect(() => {
      fx.afterStep(w);
      fx.draw(w, 1, STEP);
    }).not.toThrow();
    expect(posed()).toMatchObject({ move: 'fim', rage: true });
  });

  it('sem ser vencida, os fios a levam, e o aviso só vem depois que ela some', () => {
    fight();
    w.time = PUPPET.leaveAt - STEP / 2;
    run(0.2);
    expect(posed()).toMatchObject({ move: 'leva' });
    expect(fx.signs(w, 1)?.news ?? null).toBeNull();
    run(1.4);
    expect(posed()).toBeNull();
    expect(fx.signs(w, 1)).toMatchObject({ news: { of: 'partida' } });
  });
});

describe('Dona Fiapo e as opções', () => {
  it('com menos brilho, a brasa do rosto fica mais fraca, e as marcas de perigo não mudam', () => {
    fight('fios');
    run(0.5);
    const [ember, lane] = [PUPPET_LOOK.ember, PUPPET_LOOK.snare].map((look) => drawn(look)[0].strength!);
    glow = 0.4;
    run(STEP);
    expect(drawn(PUPPET_LOOK.ember)[0].strength).toBeLessThan(ember * 0.6);
    expect(drawn(PUPPET_LOOK.snare)[0].strength).toBe(lane);
    expect(drawn(PUPPET_LOOK.snare)[0].color).toBe(DANGER);
  });

  it('esquece tudo quando a partida recomeça', () => {
    fight('fios');
    run(0.5);
    fx.clear();
    w = createWorld(2);
    w.spawnBudget = -1e9;
    run(STEP);
    expect(fx.signs(w, 1)).toBeNull();
    expect(fx.dangers()).toBe(0);
    expect(posed()).toBeNull();
    expect(fx.dusk()).toBeLessThan(0.01);
  });
});
