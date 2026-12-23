// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import type { World } from '../src/sim/types';
import { createWorld } from '../src/sim/world';
import { createScene } from '../src/view/scene';
import { HeroMotion } from '../src/view/sprites';

/** Where the camera was in each picture. */
const views = vi.hoisted(() => [] as number[][]);

// Everything but the graphics card and the pictures is the real thing.
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    getContext = () => ({ getContextAttributes: () => ({ antialias: true }) });
    initTexture() {}
    setPixelRatio() {}
    setSize() {}
    clearDepth() {}
    render(_scene: unknown, camera: { position: { toArray(): number[] } }) {
      views.push(camera.position.toArray());
    }
  },
}));
vi.mock('../src/view/sprites', async (original) => {
  const THREE = await import('three');
  const sheet = { frame: 128, directions: 8, frames: 6, unitsPerFrame: 2, anchor: { x: 0.5, y: 0.8 } };
  const art = { sheet, texture: new THREE.Texture() };
  return {
    ...(await original<typeof import('../src/view/sprites')>()),
    loadHero: async () => ({ parado: art, correr: art, atacar: art }),
    loadBulim: async () => art,
  };
});

const update = vi.spyOn(HeroMotion.prototype, 'update');
/** Which sheet the hero was last drawn from. */
const shown = () => update.mock.results.at(-1)!.value.sheet;

let world: World;
let scene: ReturnType<typeof createScene>;

beforeEach(async () => {
  const paper = new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true }); // takes any drawing
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paper as never);
  scene = createScene(document.body.appendChild(document.createElement('canvas')), false);
  world = createWorld(1);
  await vi.waitFor(() => expect(scene.sprites.heroi.current).toBeDefined());
  scene.render(world, []);
});

/** One step in which the hero gives a basic attack, after moving this much. */
function attackStep(moved: number, status: World['status'] = 'playing'): void {
  scene.beforeStep(world);
  const { player } = world;
  player.pos.x += moved;
  player.attackTimer += 0.8;
  world.status = status;
  world.events = [{ type: 'damage', enemyId: 1, pos: { x: 0, z: -3 }, amount: 5, crit: false }];
  scene.afterStep(world);
  world.events = [];
}

it('parado, o herói mostra o golpe', () => {
  attackStep(0);
  scene.render(world, []);
  expect(shown()).toBe('atacar');
});

it('andando, o golpe que abre as cartas não aparece', () => {
  attackStep(0.08, 'choosing');
  scene.render(world, []);
  expect(shown()).toBe('parado');
});

it('uma partida nova não termina o golpe da anterior', () => {
  attackStep(0);
  scene.render(world, []);
  scene.reset();
  scene.render(createWorld(2), []);
  expect(shown()).toBe('parado');
});

it('com o jogo pausado, a câmera não treme depois de um golpe', () => {
  scene.beforeStep(world);
  world.events = [{ type: 'playerHit', amount: 5 }];
  scene.afterStep(world);
  scene.render(world, [], 1, 0);
  scene.render(world, [], 1, 0);
  expect(views.at(-1)).toEqual(views.at(-2));
});
