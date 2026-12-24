import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ANVIL as MODELLED } from '../scripts/bake/dedal.mjs';
import type { FolkSheet } from '../scripts/bake/layout.mjs';
import type { Vec } from '../src/sim/types';
import { portrait } from '../src/view/portraits';
import { type Act, actOf, type Facing, facingTo, type ResidentId, RESIDENTS } from '../src/view/residentacts';
import { ANVIL, BESIDE, createResidents } from '../src/view/residents';
import type { SheetArt } from '../src/view/sprites';
import { LOW_SUN } from '../src/view/villageshaders';
import { BLOWS, FORGE_TIME, type ForgeAct, type VillageState } from '../src/view/villagestate';
import { OBSTACLES, PLACES } from '../src/village/map';

const { readdirSync, readFileSync, statSync } = await import('node:fs' as string);

const CALM: VillageState = { classId: 'espadachim', talking: null, forge: null };
const FAR: Vec = { x: 0, z: 60 };
const moments = Array.from({ length: 201 }, (_, i) => i / 200);
const at = (act: ForgeAct, progress: number): VillageState => ({ ...CALM, forge: { act, progress } });
const renderer = { initTexture: () => {}, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }) } as unknown as THREE.WebGLRenderer;
const posOf = (id: ResidentId) => PLACES.find((place) => place.id === id)!.pos;

describe('para onde os moradores olham', () => {
  const me = { x: 3, z: -2 };
  const from = (angle: number, away: number) => ({ x: me.x + Math.sin(angle) * away, z: me.z + Math.cos(angle) * away });

  it('para a câmera, e para o herói quando ele chega perto', () => {
    expect(facingTo(me, from(1, 9), 0)).toBe(0);
    expect(facingTo(me, from(0.2, 2), 0)).toBe(0);
    expect(facingTo(me, from(1, 2), 0)).toBe(1);
    expect(facingTo(me, from(-1, 2), 0)).toBe(7);
  });

  it('não ficam virando de um lado para o outro quando ele passa pela borda', () => {
    for (const [near, far] of [[from(0.4, 2), from(0.55, 2)], [from(1, 4.9), from(1, 5.2)]]) {
      let turns = 0;
      let facing: Facing = 0;
      for (let i = 0; i < 40; i++) {
        const next = facingTo(me, i % 2 ? near : far, facing);
        if (next !== facing) turns++;
        facing = next;
      }
      expect(turns).toBeLessThanOrEqual(1);
    }
  });
});

describe('o que os moradores fazem', () => {
  const strips = {
    parado: [0, 2], parado1: [2, 2], parado7: [4, 2], fala: [6, 3], fala1: [9, 3], fala7: [12, 3], gesto: [15, 9],
    martela: [24, 6], espera: [30, 2], sucesso: [32, 5], falha: [37, 5],
  };
  const spoken = (id: ResidentId, seconds: number) => actOf(id, 0, 40 + seconds, seconds, CALM, strips);

  it('todos respiram, e cada um tem o seu gesto de vez em quando', () => {
    for (const id of RESIDENTS) {
      const acts = Array.from({ length: 900 }, (_, i) => actOf(id, 0, i / 30, null, CALM, strips));
      expect(Math.max(...acts.map(({ tall }) => tall)) - Math.min(...acts.map(({ tall }) => tall))).toBeGreaterThan(0.01);
      const share = acts.filter(({ strip }) => strip === 'gesto').length / acts.length;
      expect(share).toBeGreaterThan(0.05);
      expect(share).toBeLessThan(0.4);
      expect(new Set(acts.filter(({ strip }) => strip === 'gesto').map(({ frame }) => frame)).size).toBe(9);
    }
  });

  it('quem conversa mexe a boca no começo e depois só de vez em quando', () => {
    for (const id of RESIDENTS) {
      const share = (from: number, to: number) => {
        const acts = moments.map((t) => spoken(id, from + t * (to - from)));
        return acts.filter(({ strip }) => strip === 'fala').length / acts.length;
      };
      expect(share(0, 2)).toBe(1);
      expect(share(3, 30)).toBeLessThan(0.2);
      expect(share(3, 30)).toBeGreaterThan(0);
    }
  });

  it('quem não tem imagens de lado continua piscando, falando e fazendo o seu gesto', () => {
    const { parado, fala, gesto } = strips;
    const seen = Array.from({ length: 900 }, (_, i) => actOf('bulim', 7, i / 30, null, CALM, { parado, fala, gesto }));
    expect(new Set(seen.map(({ strip }) => strip))).toEqual(new Set(['parado', 'gesto']));
    expect(seen.some(({ strip, frame }) => strip === 'parado' && frame === 1)).toBe(true);
    expect(actOf('bulim', 1, 9, 0.1, CALM, { parado, fala, gesto }).strip).toBe('fala');
  });

  it('nunca pedem um quadro que a folha não tem', () => {
    const states = [CALM, ...(['martela', 'sucesso', 'falha'] as const).flatMap((act) => moments.map((t) => at(act, t)))];
    for (const id of RESIDENTS) {
      for (const facing of [0, 1, 7] as const) {
        for (const [i, state] of states.entries()) {
          for (const spoke of [null, i / 20]) {
            for (const some of [strips, { parado: [0, 1] }]) {
              const { strip, frame } = actOf(id, facing, i / 17, spoke, state, some);
              const [, pictures = 1] = (some as Partial<typeof strips>)[strip as 'parado'] ?? [];
              expect(frame).toBeGreaterThanOrEqual(0);
              expect(frame).toBeLessThan(pictures);
            }
          }
        }
      }
    }
  });

  const dedal = (state: VillageState, time = 5): Act => actOf('dedal', 0, time, null, state, strips);

  it('o martelo do Mestre Dedal chega à bigorna na hora de cada batida, vindo do alto', () => {
    for (const blow of BLOWS) {
      const before = blow - 0.12 / FORGE_TIME.martela;
      expect(dedal(at('martela', before)).frame).toBe(2);
      expect(dedal(at('martela', blow - 0.02 / FORGE_TIME.martela)).frame).toBe(3);
      expect(dedal(at('martela', blow))).toMatchObject({ strip: 'martela', frame: 4 });
    }
    expect(dedal(at('martela', 0.95)).strip).toBe('espera');
  });

  it('ele pula quando dá certo, e quando dá errado termina de cabeça baixa', () => {
    const heights = (act: ForgeAct) => moments.map((t) => dedal(at(act, t)).hop);
    expect(Math.max(...heights('sucesso'))).toBeGreaterThan(0.4);
    expect(Math.max(...heights('falha'))).toBeLessThan(0.2);
    for (const act of ['sucesso', 'falha'] as const) expect(dedal(at(act, 1)).hop).toBe(0);
    expect(dedal(at('falha', 1)).frame).toBe(4);
  });

  it('a praça inteira comemora com ele', () => {
    for (const id of RESIDENTS) {
      expect(Math.max(...moments.map((t) => actOf(id, 0, t, null, at('sucesso', t), strips).hop))).toBeGreaterThan(0.1);
    }
  });
});

describe('as imagens dos moradores', () => {
  const ASSETS = new URL('../src/assets/', import.meta.url);
  const sheetOf = (id: ResidentId) => JSON.parse(readFileSync(new URL(`morador-${id}.json`, ASSETS), 'utf8')) as FolkSheet;

  it('a folha de cada um tem todos os quadros que ele pode pedir', () => {
    /** A minute of peace, half of it talking, and the three acts of the forge. */
    const life: [VillageState, number, number | null][] = [
      ...Array.from({ length: 1800 }, (_, i): [VillageState, number, number | null] => [CALM, i / 30, i < 900 ? null : (i - 900) / 30]),
      ...(['martela', 'sucesso', 'falha'] as const).flatMap((act) => moments.map((t): [VillageState, number, null] => [at(act, t), t * 2, null])),
    ];
    for (const id of RESIDENTS) {
      const { acts, frames, directions, frame: side } = sheetOf(id);
      const last = Math.max(...Object.values(acts).map(([first, many]) => first + many));
      expect(last).toBeLessThanOrEqual(frames * directions);
      expect(Math.max(frames, directions) * side, `${id} cabe em qualquer placa de vídeo`).toBeLessThanOrEqual(2048);
      const asked = new Map<string, number>();
      for (const facing of [0, 1, 7] as const) {
        for (const [state, time, spoke] of life) {
          const { strip, frame } = actOf(id, facing, time, spoke, state, acts);
          asked.set(strip, Math.max(asked.get(strip) ?? 0, frame + 1));
        }
      }
      for (const [strip, many] of asked) expect(acts[strip]?.[1], `${id} ${strip}`).toBeGreaterThanOrEqual(many);
      // And nothing was drawn for nobody to see. The anvil is always there.
      for (const [strip, [, many]] of Object.entries(acts)) expect(asked.get(strip) ?? Number(strip === 'bigorna'), `${id} ${strip}`).toBe(many);
    }
  });

  it('o martelo da imagem bate no mesmo lugar que o do jogo', () => {
    expect([BESIDE.x, BESIDE.y, BESIDE.z]).toEqual(MODELLED);
  });

  it('cada um tem um retrato para cada humor, e o mural e o portão nenhum', () => {
    const src = (html: string) => /src="([^"]+)"/.exec(html)?.[1] ?? '';
    for (const id of RESIDENTS) {
      expect(src(portrait(id))).toContain(`retrato-${id}-fala`);
      expect(src(portrait(id, 'alegre'))).toContain(`retrato-${id}-alegre`);
      expect(src(portrait(id, 'triste'))).toMatch(new RegExp(`retrato-${id}-(triste|fala)`));
    }
    expect(portrait('mural') + portrait('portao', 'alegre')).toBe('');
  });

  it('tudo junto pesa no máximo 550 KB', () => {
    const files = (readdirSync(ASSETS) as string[]).filter((name) => /^(morador|retrato)-.*webp$/.test(name));
    expect(files.length).toBeGreaterThan(RESIDENTS.length * 3);
    const total = files.reduce((sum, name) => sum + statSync(new URL(name, ASSETS)).size, 0);
    expect(total / 1024).toBeLessThan(550);
  });
});

describe('createResidents', () => {
  /** Everything that must be given back, and what was. */
  function watched(scene: THREE.Scene) {
    const [kept, given] = [new Set<object>(), new Set<object>()];
    scene.traverse((it) => {
      const { geometry, material } = it as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      for (const thing of [geometry, material].filter(Boolean)) {
        kept.add(thing);
        thing.addEventListener('dispose', () => given.add(thing));
      }
    });
    return { kept, given };
  }

  it('a bigorna está onde o mapa não deixa andar, e o martelo bate em cima dela', () => {
    const block = OBSTACLES.find(({ id }) => id === 'bigorna')!;
    expect(Math.hypot(block.pos.x - ANVIL.x, block.pos.z - ANVIL.z)).toBeLessThan(0.1);
  });

  it('todos têm uma forma desde o primeiro quadro, em pé no lugar de cada um', () => {
    const scene = new THREE.Scene();
    const residents = createResidents(scene, renderer, () => new Promise(() => {}));
    residents.draw(CALM, 1 / 60, FAR);
    for (const id of RESIDENTS) {
      const pos = posOf(id);
      const body = scene.children.find(({ position, visible }) => visible && Math.hypot(position.x - pos.x, position.z - pos.z) < 0.01);
      const box = new THREE.Box3().setFromObject(body!);
      expect(box.min.y).toBeGreaterThan(-0.05);
      expect(box.max.y).toBeGreaterThan(1.1);
      expect(residents.top[id]).toBeGreaterThan(box.max.y - 0.2);
    }
    expect([residents.top.mural, residents.top.portao]).toEqual([0, 0]);
  });

  it('a sombra de cada um vai dos seus pés para longe do sol, mais comprida para quem é mais alto', () => {
    const scene = new THREE.Scene();
    createResidents(scene, renderer, () => new Promise(() => {}));
    const { geometry } = scene.children.find((it) => (it as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent) as THREE.Mesh;
    const [corners, dark] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
    /** How far from his feet the dark goes away from the sun, or towards it, without counting that of a neighbour. */
    const reach = (id: ResidentId, way: 1 | -1, neighbour: number) => {
      const pos = posOf(id);
      let far = 0;
      for (let i = 0; i < corners.count; i++) {
        const [x, z] = [corners.getX(i) - pos.x, corners.getZ(i) - pos.z];
        const along = (-way * (x * LOW_SUN.x + z * LOW_SUN.z)) / Math.hypot(LOW_SUN.x, LOW_SUN.z);
        const across = Math.sqrt(Math.max(0, x * x + z * z - along * along));
        if (dark.getW(i) > 0.5 && across < 0.7 && along < neighbour) far = Math.max(far, along);
      }
      return far;
    };
    const lengths = (['alfinete', 'retros', 'fita', 'botao', 'bulim'] as const).map((id) => reach(id, 1, 4));
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
    expect(lengths.at(-1)).toBeGreaterThan(1);
    for (const id of RESIDENTS) {
      expect(reach(id, -1, 2)).toBeGreaterThan(0.1);
      expect(reach(id, -1, 2)).toBeLessThan(0.75 * reach(id, 1, 4));
    }
  });

  it('a arma aparece na bigorna só durante a forja, a escolhida ou a que o herói leva', () => {
    const scene = new THREE.Scene();
    const residents = createResidents(scene, renderer, () => new Promise(() => {}));
    const seen = (state: VillageState) => {
      residents.draw(state, 1 / 60, FAR);
      return scene.children.filter(({ visible }) => visible).length;
    };
    const calm = seen(CALM);
    expect(seen(at('martela', 0.3))).toBe(calm + 1);
    expect(seen({ ...at('martela', 0.3), classId: 'aprendiz' })).toBe(calm);
    expect(seen({ ...CALM, classId: 'aprendiz', forge: { act: 'sucesso', progress: 0.5, weapon: 'mago' } })).toBe(calm + 1);
    expect(seen(CALM)).toBe(calm);
  });

  it('a bigorna fica no chão enquanto o Mestre Dedal pula, e a imagem dele é que se mexe', async () => {
    const scene = new THREE.Scene();
    const residents = createResidents(scene, renderer, async ([, sheet]) => ({ sheet, texture: new THREE.Texture() }) as SheetArt);
    await residents.ready;
    /** Where each picture close to him is and how large. */
    const pictures = () => scene.children.flatMap((it) => {
      const place = (it as THREE.Mesh).geometry?.getAttribute('place');
      const { x, z } = posOf('dedal');
      return place && Math.hypot(place.getX(0) - x, place.getY(0) - z) < 1 ? [[...place.array].join(' ')] : [];
    });
    residents.draw(at('sucesso', 0), 1 / 60, FAR);
    const before = pictures();
    residents.draw(at('sucesso', 0.2), 1 / 60, FAR);
    const after = pictures();
    expect(before.length).toBe(2);
    expect(after.filter((place, i) => place !== before[i]).length).toBe(1);
  });

  it('cada um recebe a luz do seu lugar, ou todos a mesma', async () => {
    const scene = new THREE.Scene();
    const residents = createResidents(scene, renderer, async ([, sheet]) => ({ sheet, texture: new THREE.Texture() }) as SheetArt);
    await residents.ready;
    const lit = () => {
      const tints = new Set<string>();
      scene.traverse((it) => {
        const tint = (it as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material?.uniforms?.tint?.value as THREE.Color | undefined;
        if (tint) tints.add(tint.toArray().map((part) => part.toFixed(2)).join());
      });
      return [...tints].sort();
    };
    residents.tint((x, z, out) => out.setRGB(x, 0, z));
    expect(lit()).toEqual(RESIDENTS.map((id) => [posOf(id).x, 0, posOf(id).z].map((part) => part.toFixed(2)).join()).sort());
    residents.tint(new THREE.Color(1, 0.5, 0.25));
    expect(lit()).toEqual(['1.00,0.50,0.25']);
  });

  it('sai da cena e devolve tudo, também o que chegar depois', async () => {
    const scene = new THREE.Scene();
    const texture = new THREE.Texture();
    const gone = vi.fn();
    texture.addEventListener('dispose', gone);
    let arrive = () => {};
    const waiting = new Promise<void>((resolve) => (arrive = resolve));
    const load = async ([, sheet]: [string, unknown]) => {
      await waiting;
      return { sheet, texture } as SheetArt;
    };
    const residents = createResidents(scene, renderer, load);
    residents.draw(at('martela', 0.3), 1 / 60, FAR);
    const { kept, given } = watched(scene);
    residents.dispose();
    expect(scene.children).toEqual([]);
    expect(given.size).toBe(kept.size);
    arrive();
    await residents.ready;
    expect(scene.children).toEqual([]);
  });

  it('sem as imagens, avisa e segue com as formas', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const scene = new THREE.Scene();
    const residents = createResidents(scene, renderer, () => Promise.reject(new Error('sem rede')));
    const before = scene.children.length;
    await residents.ready;
    residents.draw(CALM, 1 / 60, FAR);
    expect(scene.children.length).toBe(before);
    warn.mockRestore();
  });
});
