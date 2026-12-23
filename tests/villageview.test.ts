// @vitest-environment jsdom
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLACES, type PlaceId, VILLAGE } from '../src/village/map';
import type { Village } from '../src/village/village';
import { MarkBatch } from '../src/view/marks';
import { createVillageView } from '../src/view/village';
import { createVillageFx } from '../src/view/villagefx';
import { buildPlace } from '../src/view/villageplace';
import { BADGE, CORNER, MARGIN, placeBadges } from '../src/view/villagesigns';
import { BLOWS, type ForgeAct, type VillageState } from '../src/view/villagestate';

const residents = vi.hoisted(() => ({
  ready: Promise.resolve(), top: {} as Record<string, number>, tint() {}, draw() {}, dispose: vi.fn(),
}));
vi.mock('../src/view/residents', async (original) => ({
  ...(await original<typeof import('../src/view/residents')>()),
  createResidents: () => residents,
}));
// The pictures of the hero never come: he is not what is tested here.
vi.mock('../src/view/wardrobe', () => ({ clothesOf: async () => Promise.reject(new Error('sem figuras')) }));

const SCREEN = { width: 1280, height: 720 };
/** What was drawn on the screen: the scene, and where its camera was. */
let drawn: { scene: THREE.Scene; eye: number[] }[];
let renderer: THREE.WebGLRenderer;

beforeEach(() => {
  drawn = [];
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const paper: object = new Proxy({}, { get: () => () => paper, set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(paper as never);
  const canvas = document.createElement('canvas');
  Object.defineProperties(canvas, { clientWidth: { value: SCREEN.width }, clientHeight: { value: SCREEN.height } });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, ...SCREEN }) as DOMRect;
  let target: unknown = null;
  renderer = {
    domElement: canvas,
    extensions: { has: () => false },
    initTexture() {}, clear() {}, compile() {},
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => void (target = next),
    render(scene: THREE.Scene, camera: THREE.Camera) {
      if (!target) drawn.push({ scene, eye: camera.position.toArray() });
    },
  } as never;
});
afterEach(() => vi.restoreAllMocks());

const REST: VillageState = { classId: 'aprendiz', talking: null, forge: null };
const standing = (x = VILLAGE.start.x, z = VILLAGE.start.z, near: PlaceId | null = null): Village => ({ pos: { x, z }, near, path: [] });

async function enter(village = standing()) {
  const view = createVillageView(renderer, false);
  await view.enter(village);
  /** Some pictures in a row, of which the last one is told. */
  const show = (state: Partial<VillageState> = {}, pictures = 1, dt = 1 / 60, at = village) => {
    for (let i = 0; i < pictures; i++) view.render(at, { ...REST, ...state }, dt);
    return drawn.at(-1)!;
  };
  return { view, show };
}

describe('a vista da vila', () => {
  it('só desenha depois que o herói entra', async () => {
    const view = createVillageView(renderer, false);
    view.render(standing(), REST, 1 / 60);
    expect(drawn).toHaveLength(0);
    await view.enter(standing());
    view.render(standing(), REST, 1 / 60);
    expect(drawn).toHaveLength(1);
  });

  it('ao sair devolve tudo o que tinha na placa de vídeo', async () => {
    const { view, show } = await enter();
    const { scene } = show();
    const kept: Record<string, string> = {};
    const watch = (name: string, thing: THREE.EventDispatcher<{ dispose: object }>) => {
      kept[name] = name;
      thing.addEventListener('dispose', () => delete kept[name]);
    };
    scene.traverse((it) => {
      if (!(it instanceof THREE.Mesh)) return;
      watch(`forma ${it.id}`, it.geometry);
      [it.material].flat().forEach((material: THREE.Material, i) => watch(`material ${it.id} ${i}`, material));
    });
    expect(Object.keys(kept).length).toBeGreaterThan(20);
    view.leave();
    expect(Object.values(kept)).toEqual([]);
    expect(residents.dispose).toHaveBeenCalled();
    view.render(standing(), REST, 1 / 60);
    expect(drawn).toHaveLength(1);
  });

  it('sair antes de a vila ficar pronta não deixa nada para trás', async () => {
    const view = createVillageView(renderer, false);
    const coming = view.enter(standing());
    view.leave();
    residents.dispose.mockClear();
    await coming;
    expect(residents.dispose).toHaveBeenCalledTimes(1);
    view.render(standing(), REST, 1 / 60);
    expect(drawn).toHaveLength(0);
  });

  it('chega perto de quem fala, e só olha para ele se for pedido menos movimento', async () => {
    const { view, show } = await enter();
    const { eye: [x, high] } = show({}, 5);
    const close = show({ talking: 'dedal' }, 200).eye;
    expect(close[0]).toBeLessThan(x - 2);
    expect(close[1]).toBeLessThan(high - 3);
    expect(show({}, 200).eye[1]).toBeCloseTo(high, 1);
    view.setOptions({ shake: false, glow: true });
    const calm = show({ talking: 'dedal' }, 200).eye;
    expect(calm[0]).toBeLessThan(x - 2);
    expect(calm[1]).toBeCloseTo(high, 1);
  });

  it('a batida mexe a câmera, menos para quem pediu "Sem tremor"', async () => {
    const { view, show } = await enter();
    const strike = (progress: number) => show({ forge: { act: 'martela', progress } }).eye;
    const jolts = () => {
      show({ forge: { act: 'martela', progress: 0 } }, 300);
      const from = strike(BLOWS[0] - 0.01);
      const after = [0, 1, 2, 3].map((i) => strike(BLOWS[0] + i * 0.008));
      show({}, 60);
      return Math.max(...after.map((eye) => Math.hypot(eye[0] - from[0], eye[1] - from[1])));
    };
    expect(jolts()).toBeGreaterThan(0.02);
    view.setOptions({ shake: false, glow: true });
    expect(jolts()).toBeLessThan(0.001);
  });

  it('um dedo na pessoa, na casa ou na placa dela diz quem é, e no chão vazio não diz ninguém', async () => {
    const { view, show } = await enter();
    show({}, 30);
    const found = new Map<PlaceId, number>();
    let nobody = 0;
    for (let x = 0; x < SCREEN.width; x += 10) {
      for (let y = 0; y < SCREEN.height; y += 10) {
        const who = view.at(x, y);
        if (who) found.set(who, (found.get(who) ?? 0) + 1);
        else nobody++;
      }
    }
    // Todos estão à vista no começo, neste tamanho de tela.
    expect([...found.keys()].sort()).toEqual(PLACES.map(({ id }) => id).sort());
    // Nunca menos do que cabe um dedo: 44 por 44 pontos.
    for (const [who, squares] of found) expect(squares * 100, who).toBeGreaterThanOrEqual(44 * 44);
    // A casa inteira do ferreiro, e não só ele.
    expect(found.get('dedal')! * 100).toBeGreaterThan(20000);
    expect(nobody).toBeGreaterThan(4000);
  });
});

describe('as placas dos serviços', () => {
  it('ficam em cima do lugar que está à vista', () => {
    expect(placeBadges([{ x: 400, y: 300 }], SCREEN)).toEqual([{ x: 400, y: 300, points: null }]);
  });

  it('esperam na beira da tela e apontam para o lugar que não está à vista', () => {
    const [left, below] = placeBadges([{ x: -400, y: 300 }, { x: 600, y: 1500 }], SCREEN);
    expect(left).toMatchObject({ x: MARGIN.side, y: 300 });
    expect(Math.abs(left.points!)).toBeCloseTo(Math.PI);
    expect(below).toMatchObject({ x: 600, y: SCREEN.height - MARGIN.bottom });
    expect(below.points).toBeCloseTo(Math.PI / 2);
  });

  it('na mesma beira, uma dá lugar à outra', () => {
    const phone = { width: 390, height: 844 };
    const placed = placeBadges([{ x: 900, y: 300 }, { x: 950, y: 310 }, { x: 990, y: 330 }, { x: 120, y: 330 }], phone);
    for (const [i, one] of placed.entries()) {
      for (const other of placed.slice(i + 1)) expect(Math.max(Math.abs(one.x - other.x), Math.abs(one.y - other.y))).toBeGreaterThanOrEqual(BADGE - 2);
    }
  });

  it('nenhuma cobre a bolsa nem o botão do menu, nem vai para baixo do entalhe do celular', () => {
    const wanted = [{ x: 1200, y: -300 }, { x: 1000, y: 20 }, { x: 2000, y: 10 }, { x: -50, y: 300 }];
    const safe = { left: 47, right: 47, top: 0, bottom: 21 };
    for (const { x, y } of placeBadges(wanted, { ...SCREEN, safe })) {
      expect(x > SCREEN.width - safe.right - CORNER.width && y < CORNER.height).toBe(false);
      expect(x).toBeGreaterThanOrEqual(safe.left + MARGIN.side);
      expect(x).toBeLessThanOrEqual(SCREEN.width - safe.right - MARGIN.side);
    }
  });
});

describe('a cena da forja', () => {
  const LOUD = { shake: true, glow: true };
  /** How many marks of each look the last picture had. */
  function forge(options = LOUD) {
    const add = vi.spyOn(MarkBatch.prototype, 'add');
    const fx = createVillageFx(new THREE.Scene());
    return (act: ForgeAct, progress: number, dt = 1 / 60) => {
      add.mockClear();
      const { shake } = fx.draw(dt, { x: 0, z: 0 }, 0, null, { act, progress }, options);
      const looks = new Map<number, number>();
      for (const [, look] of add.mock.calls) looks.set(look, (looks.get(look) ?? 0) + 1);
      // The shadow of the hero and the light on the anvil are always there.
      return { shake, marks: add.mock.calls.length - 2, looks };
    };
  }

  it('cada uma das três batidas solta mais faíscas do que a de antes', () => {
    const step = forge();
    const sparks = BLOWS.map((at) => {
      expect(step('martela', at - 0.02).marks).toBe(0);
      const { marks } = step('martela', at);
      step('martela', at + 0.01, 0.8); // everything has gone out
      return marks;
    });
    expect(sparks[0]).toBeGreaterThan(10);
    expect(sparks[1]).toBeGreaterThan(sparks[0]);
    expect(sparks[2]).toBeGreaterThan(sparks[1]);
  });

  it('o resultado estoura uma vez só, e a falha é uma nuvem que passa', () => {
    const step = forge();
    step('martela', 0.1);
    const burst = step('sucesso', 0).marks;
    expect(burst).toBeGreaterThan(30);
    expect(step('sucesso', 0.02).marks).toBeLessThanOrEqual(burst + 1);
    step('sucesso', 0.9, 3);
    step('martela', 0.1);
    const cloud = step('falha', 0).marks;
    expect(cloud).toBeGreaterThan(8);
    expect(cloud).toBeLessThan(burst);
    expect(step('falha', 0.95, 3).marks).toBeLessThanOrEqual(1);
  });

  it('sem tremor, nem a batida nem a falha mexem a câmera', () => {
    const step = forge({ shake: false, glow: true });
    expect(step('martela', BLOWS[2]).shake).toBe(0);
    expect(step('falha', 0).shake).toBe(0);
    expect(forge()('martela', BLOWS[2]).shake).toBeGreaterThan(0.2);
  });
});

it('a luz do herói muda com o lugar: sombra das casas, sol aberto e calor da forja', async () => {
  const place = await buildPlace(new THREE.Scene(), renderer, false, () => {});
  const at = (x: number, z: number) => place.lightAt(x, z, new THREE.Color());
  const open = at(2, 6.5);
  expect(place.darkAt(2, 6.5)).toBe(0);
  // Atrás do poço, onde a sombra dele cai.
  const shade = at(1.6, -2.2);
  expect(place.darkAt(1.6, -2.2)).toBeGreaterThan(0.5);
  expect(shade.r).toBeLessThan(open.r);
  const fire = at(-8.4, -2.6);
  expect(fire.r / fire.b).toBeGreaterThan(open.r / open.b);
  place.dispose();
});
