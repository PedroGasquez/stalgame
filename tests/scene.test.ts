// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAMPION, LEVELING } from '../src/sim/data';
import type { CardId, SkillId, World } from '../src/sim/types';
import { spawnEnemy } from '../src/sim/enemies';
import { createWorld } from '../src/sim/world';
import { hopping, rocking } from '../src/view/carddrops';
import { LOOK, MarkBatch } from '../src/view/marks';
import { createScene } from '../src/view/scene';
import { directionIndex, HeroMotion, HeroSprite, RIM, SpriteBatch } from '../src/view/sprites';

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
  const hands = Array.from({ length: 24 }, () => [0, 1, 0]);
  const sheet = { frame: 128, directions: 8, frames: 24, unitsPerFrame: 2, anchor: { x: 0.5, y: 0.8 }, hands, top: 2 };
  const art = { sheet, texture: new THREE.Texture() };
  return {
    ...(await original<typeof import('../src/view/sprites')>()),
    loadHero: async () => ({ parado: art, correr: art, atacar: art }),
    loadCreature: async () => [art, art],
  };
});

const update = vi.spyOn(HeroMotion.prototype, 'update');
/** Which sheet the hero was last drawn from. */
const shown = () => update.mock.results.at(-1)!.value.sheet;

let world: World;
let scene: ReturnType<typeof createScene>;

beforeEach(async () => {
  vi.stubGlobal('Path2D', class {});
  // Takes any drawing.
  const paper: object = new Proxy({}, { get: (_, key) => (key === 'width' ? 1 : () => paper), set: () => true });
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
  world.status = status;
  world.events = [{ type: 'attack', classId: player.classId, pos: { ...player.pos }, targets: [{ x: 0, z: -3 }] }];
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

it('muitas criaturas atingidas de uma vez clareiam menos que uma só', async () => {
  await vi.waitFor(() => expect(scene.sprites.bulim.current).toBeDefined());
  const whitest = (creatures: number) => {
    world = createWorld(1);
    world.enemies = []; // without the calm ones of the start
    for (let i = 0; i < creatures; i++) spawnEnemy(world, 'bulim', { x: 3 + i * 0.1, z: 0 });
    scene.beforeStep(world);
    for (const e of world.enemies) e.hp -= 1;
    scene.afterStep(world);
    const add = vi.spyOn(SpriteBatch.prototype, 'add');
    scene.render(world, []);
    const flashes = add.mock.calls.map(([, , , flash]) => flash);
    add.mockRestore();
    return Math.max(...flashes);
  };
  expect(whitest(1)).toBeGreaterThan(0.8);
  expect(whitest(60)).toBeLessThan(0.45);
});

it('muitas criaturas derrotadas de uma vez não viram uma mancha branca', async () => {
  await vi.waitFor(() => expect(scene.sprites.bulim.current).toBeDefined());
  const whitest = (creatures: number) => {
    scene.reset();
    world.enemies = [];
    const events = Array.from({ length: creatures }, (_, i) => ({ type: 'kill', kind: 'bulim', pos: { x: 3 + i * 0.1, z: 0 } }) as const);
    scene.afterStep({ ...world, events });
    const add = vi.spyOn(SpriteBatch.prototype, 'add');
    scene.render(world, []);
    const flashes = add.mock.calls.map(([, , , flash]) => flash);
    add.mockRestore();
    expect(flashes.filter(Boolean)).toHaveLength(creatures); // the hero is a sprite too, never white here
    return Math.max(...flashes);
  };
  expect(whitest(1)).toBe(1);
  expect(whitest(20)).toBeLessThan(0.45);
});

it('criatura calma olha para onde passeia, e brava olha para o herói', async () => {
  await vi.waitFor(() => expect(scene.sprites.bulim.current).toBeDefined());
  const add = vi.spyOn(SpriteBatch.prototype, 'add');
  world.enemies = [];
  const e = spawnEnemy(world, 'bulim', { x: 5, z: 0 });
  /** Row of its sprite after a step to the south, with the hero to the west. */
  const row = (calm: boolean) => {
    e.calm = calm;
    scene.beforeStep(world);
    e.pos.z += 0.02;
    scene.afterStep(world);
    scene.render(world, []);
    return add.mock.calls.at(-1)![1];
  };
  expect(row(true)).toBe(directionIndex(0, -1));
  expect(row(false)).toBe(directionIndex(-Math.PI / 2, -1));
  add.mockRestore();
});

describe('baralho rasgado', () => {
  /** What was drawn of a creature after one step, as SpriteBatch.add got it, and from which sheet. */
  const drawn = async (kind: 'valete' | 'bulim', change: (e: ReturnType<typeof spawnEnemy>) => void) => {
    await vi.waitFor(() => expect(scene.sprites[kind].current).toBeDefined());
    const add = vi.spyOn(SpriteBatch.prototype, 'add');
    world.enemies = [];
    const e = spawnEnemy(world, kind, { x: 5, z: 0 });
    e.calm = false;
    change(e);
    // It has finished growing out of the floor.
    for (let i = 0; i < 60; i++) scene.render(world, []);
    scene.beforeStep(world);
    scene.afterStep(world);
    scene.render(world, []);
    const [, row, frame, , wide, , , rim] = add.mock.calls.at(-1)!;
    const sheet = scene.sprites[kind].current!.indexOf(add.mock.contexts.at(-1) as SpriteBatch);
    add.mockRestore();
    return { sheet, row, frame, wide, rim };
  };

  it('o valete avança com a folha do golpe, virado para onde mirou', async () => {
    const aim = { x: 0, z: 1 };
    expect(await drawn('valete', (e) => Object.assign(e, { phase: 'avanca', time: 0.6, left: 0.3, aim, from: { ...e.pos } })))
      .toMatchObject({ sheet: 1, row: directionIndex(0, -1) });
    expect(await drawn('valete', () => {})).toMatchObject({ sheet: 0 });
  });

  it('o campeão é maior e tem contorno de ouro, e quem Dona Fiapo amarra tem o contorno do fio', async () => {
    const plain = await drawn('bulim', () => {});
    const champion = await drawn('bulim', (e) => { e.champion = true; });
    expect(plain).toMatchObject({ rim: RIM.none, wide: 1 });
    expect(champion).toMatchObject({ rim: RIM.gold, wide: CHAMPION.size });
    expect(await drawn('bulim', (e) => { e.bound = 3; })).toMatchObject({ rim: RIM.thread });
  });
});

describe('carta no chão', () => {
  const marked = vi.spyOn(MarkBatch.prototype, 'add');
  /** Looks drawn, and the height of the column of light, this long after the card fell. */
  const lights = (card: CardId, seconds: number) => {
    scene.reset();
    world.enemies = [];
    world.drops = [{ id: 1, kind: 'carta', card, value: 0, pos: { x: 3, z: 1 }, pulled: false }];
    scene.afterStep({ ...world, events: [{ type: 'cardDrop', card, pos: { x: 3, z: 1 } }] });
    for (let t = 0; t < seconds; t += 1 / 60) {
      marked.mockClear();
      scene.render(world, []);
    }
    const column = marked.mock.calls.find(([, look]) => look === LOOK.beam)!;
    return { looks: marked.mock.calls.map(([, look]) => look), strength: column[4], x: column[0].elements[12] };
  };

  it('cai com um clarão e fica com uma coluna de luz mais calma', () => {
    const first = lights('bulim', 0.1);
    const later = lights('bulim', 4);
    expect(first.looks).toContain(LOOK.flash);
    expect(later.looks).not.toContain(LOOK.flash);
    expect(later.x).toBeCloseTo(3);
    expect(later.strength).toBeLessThan(first.strength);
    expect(later.strength).toBeGreaterThan(0.4);
  });

  it('a do Rei cai com um anel a mais e tem uma segunda roda de luz, da cor dele', () => {
    const wheels = (card: CardId) => lights(card, 4).looks.filter((look) => look === LOOK.rays).length;
    expect([wheels('rei'), wheels('bulimDourado')]).toEqual([2, 1]);
    const rings = (card: CardId) => lights(card, 0.1).looks.filter((look) => look === LOOK.ring).length;
    expect(rings('rei')).toBe(rings('bulimDourado') + 1);
  });

  it('a dourada continua chamando mais do que a comum', () => {
    expect(lights('bulimDourado', 4).strength).toBeGreaterThan(lights('bulim', 4).strength);
    expect(lights('bulimDourado', 4).looks).toContain(LOOK.rays);
    expect(lights('bulim', 4).looks).not.toContain(LOOK.rays);
  });
});

describe('mudança de classe', () => {
  const drawn = vi.spyOn(HeroSprite.prototype, 'draw');
  /** What the hero wore in the last picture. */
  const worn = () => drawn.mock.calls.at(-1)![1].classId;
  const change = () => {
    world.player.classId = 'mago';
    world.events = [{ type: 'classChange', classId: 'mago', pos: { x: 0, z: 0 } }];
    scene.afterStep(world);
    world.events = [];
  };
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) scene.render(world, []);
  };

  it('dura cerca de 2 segundos, e a roupa só troca no auge', () => {
    expect(scene.celebrating()).toBe(false);
    change();
    run(0.8);
    expect(scene.celebrating()).toBe(true);
    expect(worn()).toBe('aprendiz');
    run(0.3);
    expect(worn()).toBe('mago');
    run(0.7);
    expect(scene.celebrating()).toBe(true);
    run(0.4);
    expect(scene.celebrating()).toBe(false);
  });

  it('as roupas são buscadas antes de chegar a hora', () => {
    const prepare = vi.spyOn(HeroSprite.prototype, 'prepare');
    const level = (classLevel: number) => {
      world.player.classLevel = classLevel;
      scene.afterStep({ ...world, events: [{ type: 'levelUp', track: 'class' }] });
    };
    level(LEVELING.changeAtClassLevel - 3);
    expect(prepare).not.toHaveBeenCalled();
    level(LEVELING.changeAtClassLevel - 2);
    expect(prepare).toHaveBeenLastCalledWith();
    change();
    expect(prepare).toHaveBeenLastCalledWith('mago');
    prepare.mockRestore();
  });

  it('pular termina na hora, já com a roupa nova', () => {
    change();
    run(0.2);
    scene.skipCelebration();
    expect(scene.celebrating()).toBe(false);
    run(0.02);
    expect(worn()).toBe('mago');
  });

  it('com o jogo pausado a cena espera', () => {
    change();
    for (let i = 0; i < 300; i++) scene.render(world, [], 1, 0);
    expect(scene.celebrating()).toBe(true);
    expect(worn()).toBe('aprendiz');
  });

  it('uma partida nova não herda a cena', () => {
    change();
    scene.reset();
    expect(scene.celebrating()).toBe(false);
  });

  it('com "Sem tremor" a câmera não se aproxima', () => {
    const height = () => views.at(-1)![1];
    const still = height();
    change();
    run(0.7);
    expect(height()).toBeLessThan(still * 0.95);
    scene.reset();
    scene.setOptions({ shake: false, glow: true });
    scene.render(world, []);
    change();
    run(0.7);
    expect(height()).toBeCloseTo(still);
  });
});

describe('tremor da tela', () => {
  /** How far the camera moved, after a skill, from where it stood. */
  const shakeOf = (skill: SkillId) => {
    const still = views.at(-1)!;
    scene.beforeStep(world);
    world.events = [{ type: 'cast', skill, pos: { x: 0, z: 0 } }];
    scene.afterStep(world);
    world.events = [];
    scene.render(world, []);
    return Math.hypot(...views.at(-1)!.map((value, i) => value - still[i]));
  };

  it.each(['lampejo', 'redemoinho', 'corteDeVento', 'fagulhas', 'flechaPerfurante', 'lequeDeFlechas'] as const)(
    'a automática %s não treme', (skill) => expect(shakeOf(skill)).toBe(0),
  );

  it('a Pancada treme, e com "Sem tremor" não', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    expect(shakeOf('pancada')).toBeGreaterThan(0.05);
    scene.reset();
    scene.setOptions({ shake: false, glow: true });
    scene.render(world, []);
    expect(shakeOf('pancada')).toBe(0);
    vi.mocked(Math.random).mockRestore();
  });
});

describe('embrulho no chão', () => {
  const marked = vi.spyOn(MarkBatch.prototype, 'add');
  const HERE = { x: 3, z: 1 };
  /** Looks drawn this long after a parcel fell. value: 1 is the one of the Rei. takes: how many items it gives. */
  const looks = (seconds: number, value = 0, takes = 1) => {
    scene.reset();
    world.enemies = [];
    world.drops = [{ id: -1, kind: 'embrulho', value, takes, pos: { ...HERE }, pulled: false }];
    scene.afterStep({ ...world, events: [{ type: 'parcelDrop', pos: { ...HERE } }] });
    for (let t = 0; t < seconds; t += 1 / 60) {
      marked.mockClear();
      scene.render(world, []);
    }
    return marked.mock.calls.map(([, look]) => look);
  };

  it('cai com um clarão e fica com uma luz de duas cores, que nenhuma carta tem', () => {
    const first = looks(0.1);
    expect(first).toContain(LOOK.flash);
    const later = looks(4);
    expect(later).not.toContain(LOOK.flash);
    expect(later).not.toContain(LOOK.beam);
    const fans = marked.mock.calls.filter(([, look]) => look === LOOK.fan);
    expect(fans).toHaveLength(2);
    expect(fans[0][3]).not.toEqual(fans[1][3]);
    for (const [matrix] of fans) expect(matrix.elements[12]).toBeCloseTo(HERE.x);
  });

  it('o de sorte tem uma roda de luz dourada, e mais uma com 3 itens', () => {
    const wheels = (takes: number) => looks(4, 0, takes).filter((look) => look === LOOK.rays).length;
    expect([1, 2, 3].map(wheels)).toEqual([0, 1, 2]);
  });

  it('pula de vez em quando, e com "Sem tremor" fica parado depois de cair', () => {
    const highest = (still: boolean, from: number) => {
      let most = 0;
      for (let age = from; age < 8; age += 1 / 60) most = Math.max(most, hopping(age, 2, still).y);
      return most;
    };
    expect(highest(false, 2)).toBeGreaterThan(0.5);
    expect(highest(true, 0)).toBeGreaterThan(1);
    expect(highest(true, 0.6)).toBe(0);
  });

  it('aberto, estoura uma vez e some', () => {
    looks(3);
    world.drops = [];
    scene.afterStep({ ...world, events: [{ type: 'parcelOpened', pos: { ...HERE } }] });
    const seen = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        marked.mockClear();
        scene.render(world, []);
      }
      return marked.mock.calls.map(([, look]) => look);
    };
    expect(seen(0.1)).toContain(LOOK.flash);
    const after = seen(1);
    expect(after).not.toContain(LOOK.flash);
    expect(after).not.toContain(LOOK.fan);
  });
});

describe('ímã dourado', () => {
  const marked = vi.spyOn(MarkBatch.prototype, 'add');

  it('cai do alto, balança e sossega, e com "Sem tremor" já está lá, parado', () => {
    expect(rocking(0, false).y).toBeGreaterThan(5);
    const later = Array.from({ length: 200 }, (_, i) => rocking(1 + i / 60, false));
    for (const { y } of later) expect(y).toBe(0);
    expect(Math.max(...later.map(({ lean }) => Math.abs(lean)))).toBeGreaterThan(0.1);
    expect([0, 0.2, 3].map((age) => rocking(age, true))).toEqual(Array(3).fill({ y: 0, lean: 0 }));
  });

  it('puxa todos os cristais, que dão a volta no herói, e com "Sem tremor" vêm retos', () => {
    // The matrix is used again for the next mark, so it is read at once.
    let thread = 0;
    marked.mockImplementation((matrix, look) => {
      if (look === LOOK.streak) thread = matrix.elements[14];
    });
    const strayed = (shake: boolean) => {
      scene.reset();
      scene.setOptions({ shake, glow: true });
      world.enemies = [];
      const { x, z } = world.player.pos;
      world.drops = [{ id: 5, kind: 'xp', value: 1, pos: { x: x + 10, z }, pulled: true, rushed: true }];
      scene.render(world, []);
      world.drops[0].pos.x = x + 5;
      scene.render(world, []);
      return Math.abs(thread - z);
    };
    expect(strayed(true)).toBeGreaterThan(2);
    expect(strayed(false)).toBeLessThan(0.1);
    marked.mockReset();
  });
});

describe('avisos do embrulho', () => {
  /** What the canvas over the world was asked to do in the last picture of these. */
  const written = (draw: () => void) => {
    let calls: string[] = [];
    const paper: object = new Proxy({}, {
      get: (_, key) => (key === 'width' ? 1 : () => {
        if (key === 'clearRect') calls = [];
        calls.push(String(key));
        return paper;
      }),
      set: () => true,
    });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(paper as never);
    scene = createScene(document.body.appendChild(document.createElement('canvas')), false);
    world.enemies = [];
    world.drops = [];
    draw();
    return calls;
  };

  it('a etiqueta aponta só para o embrulho que está fora da tela', () => {
    const parcelAt = (x: number) => () => {
      world.drops = [{ id: -1, kind: 'embrulho', value: 0, pos: { x, z: 0 }, pulled: false }];
      scene.render(world, []);
    };
    expect(written(parcelAt(1.5))).not.toContain('setLineDash');
    expect(written(parcelAt(60))).toContain('setLineDash');
  });

  it('ela aponta também para o ímã dourado', () => {
    const magnetAt = (x: number) => () => {
      world.drops = [{ id: 9, kind: 'imaDourado', value: 0, pos: { x, z: 0 }, pulled: false }];
      scene.render(world, []);
    };
    expect(written(magnetAt(1.5))).not.toContain('setLineDash');
    expect(written(magnetAt(60))).toContain('setLineDash');
  });

  it('o item vestido aparece sobre o herói só por um instante', () => {
    const equipFor = (seconds: number) => () => {
      scene.afterStep({ ...world, events: [{ type: 'itemEquipped', id: 'botaoDaSorte', level: 1 }] });
      for (let t = 0; t < seconds; t += 1 / 60) scene.render(world, []);
    };
    expect(written(equipFor(0.2))).toContain('roundRect');
    expect(written(equipFor(1))).not.toContain('roundRect');
  });
});
