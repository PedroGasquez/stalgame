import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../src/clock';
import type { GameEvent, World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { newParticle, Pool } from '../src/view/batches';
import { createItemFx } from '../src/view/itemfx';
import { LENS_RIM, LOOK, MarkBatch } from '../src/view/marks';
import { RibbonBatch } from '../src/view/ribbons';

const HERE = { x: 0, z: 0 };
const marked = vi.spyOn(MarkBatch.prototype, 'add');

const shake = vi.fn();
let world: World;
let glow: number;
let fx: ReturnType<typeof createItemFx>;

beforeEach(() => {
  world = createWorld(1);
  glow = 1;
  const elsewhere = new THREE.Scene();
  const [position, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  fx = createItemFx({
    solid: new THREE.MeshBasicMaterial(), marks: new MarkBatch(elsewhere, 200, 3), behind: new MarkBatch(elsewhere, 8, 8),
    over: new MarkBatch(elsewhere, 64, 13), ribbons: new RibbonBatch(elsewhere, 8), particles: new Pool(64, newParticle),
    pose: (x, y, z, sx, sy = sx, sz = sx, pitch = 0, yaw = 0, roll = 0) =>
      new THREE.Matrix4().compose(
        position.set(x, y, z), turn.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), size.set(sx, sy, sz),
      ),
    burst: vi.fn(), ring: vi.fn(), shake, shine: () => glow,
  });
});

/** The marks of the last picture, after this many seconds. */
const after = (seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) {
    marked.mockClear();
    fx.draw(world, HERE, STEP);
  }
  return marked.mock.calls.map(([matrix, look, at, , strength]) => ({ matrix, look, at, strength }));
};
const only = (look: number, seconds: number) => after(seconds).filter((mark) => mark.look === look);
/** Half of the width of a mark, on the ground. */
const wide = ({ matrix }: { matrix: THREE.Matrix4 }) => new THREE.Vector3().setFromMatrixScale(matrix).x;

describe('efeitos dos itens', () => {
  it('a lupa e a agulha mostram até onde ferem e somem logo', () => {
    fx.event({ type: 'lupa', pos: { x: 2, z: 1 }, radius: 2.5 }, HERE);
    const [lens] = only(LOOK.lens, 0.2);
    expect(wide(lens) * LENS_RIM).toBeCloseTo(2.5);
    expect(lens.matrix.elements[12]).toBeCloseTo(2);
    fx.event({ type: 'agulha', pos: { x: -3, z: 0 }, radius: 3.5 }, HERE);
    expect(only(LOOK.needle, 0.05)).toHaveLength(1);
    const [stitches] = only(LOOK.stitches, 0.2);
    expect(wide(stitches)).toBeCloseTo(3.5);
    expect(after(0.7)).toHaveLength(0);
  });

  it('dezenas de golpes ao mesmo tempo não enchem a tela nem a fazem tremer', () => {
    let most = 0;
    for (let t = 0; t < 2; t += STEP) {
      const pos = { x: Math.sin(t * 40) * 4, z: 2 };
      const events: GameEvent[] = [{ type: 'lupa', pos, radius: 2 }, { type: 'agulha', pos, radius: 3 }];
      for (const e of [...events, ...events]) fx.event(e, HERE);
      most = Math.max(most, after(STEP / 2).length);
    }
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(2 + 4 * 2);
    // They never stop, so none of them moves the camera.
    expect(shake).not.toHaveBeenCalled();
  });

  it('o rastro liga cada marca à seguinte, some com o tempo e não liga dois lugares distantes', () => {
    const spot = (id: number, x: number, left: number) => ({ id, pos: { x, z: 0 }, radius: 0.8, left, time: 2 });
    world.trail = [spot(1, -9, 0.2), spot(2, -1.2, 1), spot(3, -0.6, 2)];
    const pieces = only(LOOK.thread, STEP / 2);
    // From -1.2 to -0.6, and from there to his feet.
    expect(pieces.map(({ matrix }) => matrix.elements[12])).toEqual([expect.closeTo(-0.9), expect.closeTo(-0.3)]);
    expect(pieces.map(({ at }) => at)).toEqual([0.5, 1]);
    for (const piece of pieces) expect(wide(piece)).toBeCloseTo(0.8);
  });

  it('os bolsos soltam estrelas em volta do herói, uma vez', () => {
    fx.event({ type: 'bolsos', pos: HERE }, HERE);
    const stars = only(LOOK.star, 0.35);
    expect(stars.length).toBeGreaterThan(4);
    for (const { matrix } of stars) expect(Math.hypot(matrix.elements[12], matrix.elements[14])).toBeLessThan(1.5);
    expect(after(1)).toHaveLength(0);
  });

  it('com "Menos brilho" tudo fica mais fraco', () => {
    world.trail = [{ id: 1, pos: { x: -0.6, z: 0 }, radius: 0.8, left: 2, time: 2 }];
    const strengthOf = (level: number) => {
      glow = level;
      fx.clear();
      const events: GameEvent[] = [{ type: 'lupa', pos: HERE, radius: 2 }, { type: 'agulha', pos: HERE, radius: 3 }, { type: 'bolsos', pos: HERE }];
      for (const e of events) fx.event(e, HERE);
      const marks = after(0.2);
      return [LOOK.lens, LOOK.needle, LOOK.stitches, LOOK.thread, LOOK.star].map((look) => marks.find((mark) => mark.look === look)!.strength);
    };
    const bright = strengthOf(1);
    strengthOf(0.4).forEach((strength, i) => expect(strength).toBeLessThan(bright[i]));
  });
});
