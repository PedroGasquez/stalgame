import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STRIDE } from '../scripts/bake/poses.mjs';
import { ENEMIES, HERO_RADIUS } from '../src/sim/data';
import type { ClassId } from '../src/sim/types';
import { WADE } from '../src/view/marks';
import { CLASS_COLORS } from '../src/view/shapes';
import {
  creatureFrame, creatureMaterial, directionIndex, HERO_ORDER, HeroMotion, type HeroArt, HeroSprite, LIFT, liftOf, SpriteBatch,
  SpriteSource, TILT,
} from '../src/view/sprites';

const DEGREE = Math.PI / 180;

describe('directionIndex', () => {
  it('acha as 8 direções, com a linha 0 de frente para a câmera', () => {
    // atan2(x, z): down the screen, down right, right, up right, up...
    const steps = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
    expect(steps.map(([x, z]) => directionIndex(Math.atan2(x, z), -1))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('dá a volta completa e aceita ângulos fora de uma volta', () => {
    expect(directionIndex(359 * DEGREE, -1)).toBe(0);
    expect(directionIndex(-45 * DEGREE, -1)).toBe(7);
    expect(directionIndex((720 + 90) * DEGREE, -1)).toBe(2);
    expect(directionIndex((-720 - 90) * DEGREE, 0)).toBe(6);
  });

  it('não pisca quando o rumo balança 5 graus na divisa', () => {
    for (let border = 0; border < 8; border++) {
      const middle = (border + 0.5) * 45;
      for (const first of [border, (border + 1) % 8]) {
        let direction = first;
        for (const swing of [5, -5, 5, -5]) {
          direction = directionIndex((middle + swing) * DEGREE, direction);
          expect(direction).toBe(first);
        }
      }
    }
  });

  it('troca quando o rumo passa 6 graus da divisa', () => {
    expect(directionIndex((22.5 + 5.9) * DEGREE, 0)).toBe(0);
    expect(directionIndex((22.5 + 6.1) * DEGREE, 0)).toBe(1);
    expect(directionIndex(-(22.5 + 6.1) * DEGREE, 0)).toBe(7);
    expect(directionIndex(180 * DEGREE, 0)).toBe(4);
  });
});

describe('creatureFrame', () => {
  const BULIM = { kind: 'bulim', id: 3, calm: false } as const;
  const NOVELO = { kind: 'novelo', id: 3, calm: false } as const;
  const RELOJIM = { kind: 'relojim', id: 3, calm: false } as const;
  /** Everything a creature shows during its first seconds. */
  const life = (creature: Parameters<typeof creatureFrame>[0], seconds = 20) =>
    Array.from({ length: seconds * 60 }, (_, i) => creatureFrame(creature, i / 60));

  it('o Bulim calmo passeia com outros quadros, e pisca de vez em quando', () => {
    const angry = life(BULIM);
    const calm = life({ ...BULIM, calm: true });
    expect([Math.min(...angry), Math.max(...angry)]).toEqual([0, 7]);
    expect([Math.min(...calm), Math.max(...calm)]).toEqual([8, 18]);
    const closed = calm.filter((frame) => frame >= 16).length / calm.length;
    expect(closed).toBeGreaterThan(0.01);
    expect(closed).toBeLessThan(0.2);
  });

  it('o Relojim dá corda enquanto descansa e corre quando arranca', () => {
    const { rest, dash } = ENEMIES.relojim;
    for (let turn = 0; turn < 3; turn++) {
      const start = turn * (rest + dash);
      const at = (t: number) => creatureFrame(RELOJIM, start + t);
      expect(at(0.01)).toBe(0);
      expect(at(rest * 0.6)).toBeGreaterThan(at(rest * 0.2)); // the key turns to the end, once
      expect(at(rest - 0.01)).toBeLessThan(8);
      expect(at(rest + 0.01)).toBeGreaterThanOrEqual(8);
      expect(at(rest + dash - 0.01)).toBeGreaterThanOrEqual(8);
    }
  });

  it('criaturas iguais não andam no mesmo passo', () => {
    for (const creature of [BULIM, NOVELO]) {
      expect(new Set([1, 2, 3, 4].map((id) => creatureFrame({ ...creature, id }, 5))).size).toBeGreaterThan(2);
    }
  });

  it('é sempre um quadro que existe', () => {
    const columns = { bulim: 19, novelo: 11, relojim: 14 };
    for (const creature of [BULIM, { ...BULIM, calm: true }, NOVELO, RELOJIM]) {
      for (const age of [-0.01, -7.3, 0, 1e-9, 0.6, 1e6, 1e15, NaN, Infinity]) {
        const frame = creatureFrame(creature, age);
        expect(Number.isInteger(frame) && frame >= 0 && frame < columns[creature.kind], `${creature.kind} com ${age}`).toBe(true);
      }
    }
  });
});

describe('SpriteSource', () => {
  it('vale a forma até a folha chegar, e a sprite depois', async () => {
    let arrive = (_: string) => {};
    const source = new SpriteSource(() => new Promise<string>((resolve) => (arrive = resolve)));
    source.enabled = true;
    expect(source.current).toBeUndefined();
    arrive('folha');
    await settle();
    expect(source.current).toBe('folha');
  });

  it('mantém a forma se a folha falhar, sem erro no console', async () => {
    const error = vi.spyOn(console, 'error');
    const source = new SpriteSource(() => Promise.reject(new Error('sem rede')));
    source.enabled = true;
    await settle();
    expect(source.current).toBeUndefined();
    expect(source.enabled).toBe(true);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('só baixa quando é ligada, uma vez, e tenta de novo depois de falhar', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue('folha');
    const source = new SpriteSource(load);
    expect(load).not.toHaveBeenCalled();
    source.enabled = true;
    await settle();
    source.enabled = false;
    source.enabled = true;
    await settle();
    expect(source.current).toBe('folha');
    source.enabled = false;
    expect(source.current).toBeUndefined();
    source.enabled = true;
    expect(source.current).toBe('folha');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('diz o que está sendo desenhado', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('sem rede')).mockResolvedValue('folha');
    const source = new SpriteSource(load);
    expect(source.state).toBe('shape');
    source.enabled = true;
    expect(source.state).toBe('loading');
    await settle();
    expect(source.state).toBe('failed');
    source.enabled = true; // pressed again
    expect(source.state).toBe('loading');
    await settle();
    expect(source.state).toBe('sprite');
    source.enabled = false;
    expect(source.state).toBe('shape');
  });
});

describe('SpriteBatch', () => {
  const sheet = { frame: 128, directions: 8 as const, frames: 6, unitsPerFrame: 2, anchor: { x: 0.5, y: 0.8 } };
  const build = (max = 4, directions = 8) => {
    const scene = new THREE.Scene();
    const batch = new SpriteBatch(scene, { ...sheet, directions }, max, creatureMaterial(new THREE.Texture(), true));
    const mesh = scene.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>;
    return { batch, mesh, geometry: mesh.geometry };
  };

  it('fica em pé no chão: nenhum canto afunda e o topo fica sobre o ponto do chão', () => {
    const at = build().geometry.getAttribute('position');
    const nearer = build().geometry.getAttribute('nearer');
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
    const closer = (i: number) => nearer.getX(i) + LIFT; // as the shader does
    const points = Array.from({ length: at.count }, (_, i) => ({
      up: at.getY(i),
      height: at.getY(i) * cos + closer(i) * sin,
      forward: -at.getY(i) * sin + closer(i) * cos,
    }));
    for (const { height } of points) expect(height).toBeGreaterThan(0.15); // above every shadow and glow
    const upright = points.filter(({ up }) => up >= 0).map(({ forward }) => forward);
    expect(Math.max(...upright) - Math.min(...upright)).toBeCloseTo(0); // one depth from feet to head
    expect(Math.max(...upright)).toBeLessThan(0.3);
  });

  it('usa a escala e o ponto do chão da folha, e nunca encosta no quadro vizinho', () => {
    const { geometry } = build();
    const at = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < at.count; i++) {
      const [u, v] = [uv.getX(i) * sheet.frames, uv.getY(i) * 8];
      expect(at.getX(i)).toBeCloseTo((u - 0.5) * 2);
      expect(at.getY(i)).toBeCloseTo((0.8 - v) * 2);
      for (const side of [u, v]) expect(side >= 1 / 128 && side <= 127 / 128).toBe(true);
    }
  });

  it('uma criatura achatada, vista de cima, ainda mostra a largura', () => {
    const { batch, geometry } = build();
    batch.begin();
    batch.add({ x: 0, z: 0 }, 0, 0, 0, 1.6, 0.1);
    batch.end();
    const place = geometry.getAttribute('place');
    expect(place.getZ(0)).toBeCloseTo(1.6);
    expect(place.getW(0)).toBeCloseTo(1.23, 2); // 1.6 * sin 50 degrees, plus very little
  });

  it('desenha só o que foi pedido no quadro, sem passar do limite', () => {
    const { batch, mesh, geometry } = build(2);
    batch.begin();
    batch.add({ x: 3, z: -4 }, 2, 5, 0.5, 1.5);
    batch.end();
    expect(geometry.instanceCount).toBe(1);
    expect([...geometry.getAttribute('place').array.slice(0, 4)]).toEqual([3, -4, 1.5, 1.5]);
    const look = geometry.getAttribute('look');
    expect([look.getX(0), look.getY(0), look.getZ(0)]).toEqual([Math.fround(5 / 6), 2 / 8, 0.5]);
    batch.begin();
    for (let i = 0; i < 5; i++) batch.add({ x: i, z: 0 }, 0, 0, 0, 1);
    batch.end();
    expect(geometry.instanceCount).toBe(2);
    batch.begin();
    batch.end();
    expect(mesh.visible).toBe(false);
  });

  it('quem tem os dois lados iguais só traz 5 direções na folha, e o espelho faz as outras', () => {
    const { batch, geometry } = build(8, 5);
    batch.begin();
    for (let direction = 0; direction < 8; direction++) batch.add({ x: 0, z: 0 }, direction, 0, 0, 1.5);
    batch.end();
    const seen = Array.from({ length: 8 }, (_, i) => [
      Math.round(geometry.getAttribute('look').getY(i) * 5), Math.sign(geometry.getAttribute('place').getZ(i)),
    ]);
    expect(seen).toEqual([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [3, -1], [2, -1], [1, -1]]);
    expect(creatureMaterial(new THREE.Texture(), true).side).toBe(THREE.DoubleSide);
  });
});

it('as marcas do chão passam por baixo das pernas abertas da Sopeira, e ela não tapa o herói que encosta nela', () => {
  expect(liftOf('sopeira')).toBeGreaterThan(WADE + 0.06 * Math.sin(TILT));
  expect(liftOf('sopeira') / Math.cos(TILT)).toBeLessThan(ENEMIES.sopeira.radius + HERO_RADIUS);
  expect(liftOf('bulim')).toBeLessThan(WADE); // these wade in the soup up to their knees
  expect(creatureMaterial(new THREE.Texture(), true, liftOf('sopeira')).uniforms.lift.value).toBe(liftOf('sopeira'));
});

describe('creatureMaterial', () => {
  it('nunca deixa a tela transparente, com ou sem antialiasing', () => {
    for (const antialiased of [true, false]) {
      const material = creatureMaterial(new THREE.Texture(), antialiased);
      expect(material.alphaToCoverage).toBe(antialiased);
      expect(material.blending).toBe(THREE.CustomBlending);
      expect([material.blendSrc, material.blendDst]).toEqual([THREE.OneFactor, THREE.ZeroFactor]);
      expect([material.blendSrcAlpha, material.blendDstAlpha]).toEqual([THREE.ZeroFactor, THREE.OneFactor]);
    }
  });
});

/** Lets promises that are ready be answered. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

/** Sheets of a hero whose hand is a little further up in each column. */
function heroArt(columns = { parado: 8, correr: 12, atacar: 6 }): HeroArt {
  const page = (frames: number) => ({
    sheet: {
      frame: 128, directions: 8 as const, frames, unitsPerFrame: 2, anchor: { x: 0.5, y: 0.8 }, top: 2,
      hands: Array.from({ length: frames }, (_, i): [number, number, number] => [-0.3, 0.7 + i / 100, 0.4]),
    },
    texture: new THREE.Texture(),
  });
  return { parado: page(columns.parado), correr: page(columns.correr), atacar: page(columns.atacar) };
}

describe('HeroSprite', () => {
  const pos = { x: 10, z: -20 };
  const hero = { pos, yaw: 0, speed: 0, flash: 0, classId: 'aprendiz' as ClassId, fallen: false };
  type Picture = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  const build = () => {
    const scene = new THREE.Scene();
    const uploaded: THREE.Texture[] = [];
    let cleared = 0;
    const renderer = { clearDepth: () => cleared++, initTexture: (texture: THREE.Texture) => uploaded.push(texture) };
    const arts: Partial<Record<ClassId, HeroArt>> = { aprendiz: heroArt() };
    const load = vi.fn(async (classId: ClassId) => (arts[classId] = heroArt()));
    const sprite = new HeroSprite(scene, arts.aprendiz!, renderer, load);
    /** The only picture in sight: whose it is, which one and its column. */
    const drawn = () => {
      const visible = (scene.children as Picture[]).filter((mesh) => mesh.visible);
      expect(visible).toHaveLength(1);
      const [{ material, geometry }] = visible;
      for (const [classId, art] of Object.entries(arts)) {
        for (const [sheet, { sheet: { frames }, texture }] of Object.entries(art)) {
          if (texture !== material.uniforms.map.value) continue;
          return { classId, sheet, frame: Math.round(geometry.getAttribute('look').getX(0) * frames), look: material.uniforms };
        }
      }
      throw new Error('Desenhou uma folha desconhecida.');
    };
    return { scene, sprite, drawn, load, arts, uploaded, cleared: () => cleared };
  };

  it('diz onde está a mão em cada direção, e ela acompanha o movimento', () => {
    const { sprite } = build();
    for (let direction = 0; direction < 8; direction++) {
      const yaw = direction * 45 * DEGREE;
      sprite.draw(0, { ...hero, yaw });
      expect(sprite.yaw).toBeCloseTo(yaw);
      // His right side, a little ahead.
      const [right, ahead] = [-0.3, 0.4];
      expect(sprite.hand.x).toBeCloseTo(pos.x + right * Math.cos(yaw) + ahead * Math.sin(yaw));
      expect(sprite.hand.z).toBeCloseTo(pos.z - right * Math.sin(yaw) + ahead * Math.cos(yaw));
    }
    const still = sprite.hand.y;
    sprite.draw(0.1, { ...hero, speed: 5 });
    sprite.draw(0.1, { ...hero, speed: 5 });
    expect(sprite.hand.y).not.toBeCloseTo(still);
  });

  it('deixa a sua profundidade na tela, sobre a do mundo já esquecida, para a arma passar em volta', () => {
    const { scene, cleared } = build();
    for (const mesh of scene.children as Picture[]) {
      expect(mesh.renderOrder).toBe(HERO_ORDER);
      expect([mesh.material.depthTest, mesh.material.depthWrite]).toEqual([true, true]);
      (mesh.onBeforeRender as () => void)();
    }
    expect(cleared()).toBe(3);
  });

  it('toma a luz da hora, também quando pisca de dor', () => {
    const { sprite, drawn } = build();
    sprite.light.setRGB(1.1, 0.9, 0.8);
    const shown = (flash: number) => {
      sprite.draw(0, { ...hero, flash });
      return (drawn().look.tint.value as THREE.Color).toArray();
    };
    expect(shown(0)).toEqual([1.1, 0.9, 0.8]);
    expect(shown(1)[0]).toBeCloseTo(4.4);
    expect(shown(0)).toEqual([1.1, 0.9, 0.8]);
  });

  it('sai da cena com o que é seu, e deixa as imagens para quem as trouxe', () => {
    const { scene, sprite, arts } = build();
    const [given, pictures] = [vi.fn(), vi.fn()];
    for (const { geometry, material } of scene.children as Picture[]) {
      geometry.addEventListener('dispose', given);
      material.addEventListener('dispose', given);
    }
    for (const { texture } of Object.values(arts.aprendiz!)) texture.addEventListener('dispose', pictures);
    sprite.dispose();
    expect(scene.children).toEqual([]);
    expect(given).toHaveBeenCalledTimes(6);
    expect(pictures).not.toHaveBeenCalled();
  });

  it('caído, deita de olhos fechados, e levanta na partida seguinte', () => {
    const { sprite, drawn } = build();
    sprite.attack(0, 'aprendiz');
    sprite.draw(0.1, { ...hero, fallen: true });
    expect(drawn()).toMatchObject({ sheet: 'parado', frame: 6 });
    expect(Math.abs(drawn().look.roll.value)).toBeGreaterThan(1.2);
    sprite.draw(0.1, hero);
    expect(drawn().look.roll.value).toBe(0);
  });

  it('esquece o golpe quando começa outra partida', () => {
    const { sprite, drawn } = build();
    sprite.attack(0, 'aprendiz');
    sprite.draw(0.01, hero);
    expect(drawn().sheet).toBe('atacar');
    sprite.reset();
    sprite.draw(0.01, hero);
    expect(drawn().sheet).toBe('parado');
  });

  it('cada classe tem as suas roupas; enquanto não chegam, usa as do Aprendiz tingidas', async () => {
    const { sprite, drawn } = build();
    for (const classId of ['espadachim', 'mago', 'arqueiro'] as const) {
      sprite.draw(0, { ...hero, classId });
      expect(drawn().classId).toBe('aprendiz');
      expect(drawn().look.dressed.value).toBe(true);
      const { r, g } = new THREE.Color(CLASS_COLORS[classId].cap);
      expect(drawn().look.cap.value.r / drawn().look.cap.value.g).toBeCloseTo(r / g);
      await settle();
      sprite.draw(0, { ...hero, classId });
      expect(drawn().classId).toBe(classId);
      expect(drawn().look.dressed.value).toBe(false);
    }
    sprite.draw(0, hero);
    expect(drawn()).toMatchObject({ classId: 'aprendiz' });
    expect(drawn().look.dressed.value).toBe(false);
  });

  it('prepara as roupas antes da troca, e manda uma folha por quadro para a placa de vídeo', async () => {
    const { sprite, load, arts, uploaded, drawn } = build();
    sprite.prepare();
    sprite.prepare();
    expect(load.mock.calls.flat().sort()).toEqual(['arqueiro', 'espadachim', 'mago']); // each one once
    await settle();
    sprite.draw(0, hero);
    expect(uploaded).toEqual([]); // nobody was chosen yet
    sprite.prepare('mago');
    await settle();
    for (let sent = 1; sent <= 4; sent++) {
      sprite.draw(0, hero);
      expect(uploaded).toHaveLength(Math.min(sent, 3));
    }
    expect(new Set(uploaded)).toEqual(new Set(Object.values(arts.mago!).map(({ texture }) => texture)));
    sprite.draw(0, { ...hero, classId: 'mago' });
    expect(drawn().classId).toBe('mago');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('escolher uma classe cujas roupas ainda estão vindo também as manda para a placa de vídeo', async () => {
    const { sprite, uploaded } = build();
    sprite.prepare();
    sprite.prepare('mago');
    await settle();
    for (let i = 0; i < 4; i++) sprite.draw(0, hero);
    expect(uploaded).toHaveLength(3);
  });

  it('devolve a memória das roupas que ninguém está usando', async () => {
    const { sprite, arts } = build();
    const freed: THREE.Texture[] = [];
    for (const { texture } of Object.values(arts.aprendiz!)) texture.addEventListener('dispose', () => freed.push(texture));
    sprite.prepare('arqueiro');
    await settle();
    sprite.draw(0, hero);
    expect(freed).toHaveLength(0);
    sprite.draw(0, { ...hero, classId: 'arqueiro' });
    expect(freed).toHaveLength(3);
  });

  it('sem rede, a classe nova segue com as roupas tingidas e tenta de novo', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { sprite, load, drawn } = build();
    load.mockRejectedValueOnce(new Error('sem rede'));
    sprite.draw(0, { ...hero, classId: 'mago' });
    await settle();
    sprite.draw(1, { ...hero, classId: 'mago' });
    expect(drawn().classId).toBe('aprendiz');
    expect(load).toHaveBeenCalledTimes(1); // not in every frame
    sprite.draw(3, { ...hero, classId: 'mago' });
    await settle();
    sprite.draw(0, { ...hero, classId: 'mago' });
    expect(drawn().classId).toBe('mago');
    warn.mockRestore();
  });

  it('mistura as bordas sem deixar a tela transparente', () => {
    for (const { material } of build().scene.children as Picture[]) {
      expect([material.blending, material.transparent, material.alphaToCoverage]).toEqual([THREE.NormalBlending, true, false]);
    }
  });
});

describe('HeroMotion', () => {
  const RUN = 12;
  /** Plays for a while at 60 fps and tells what was shown, without repeats. */
  const watch = (motion: HeroMotion, seconds: number, speed: number) => {
    const shown: string[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      const { sheet, frame } = motion.update(1 / 60, speed, RUN);
      if (shown.at(-1) !== `${sheet} ${frame}`) shown.push(`${sheet} ${frame}`);
    }
    return shown;
  };

  it('corre andando, e fica parado respirando devagar sem andar', () => {
    const motion = new HeroMotion();
    expect(watch(motion, 1, 5).every((shown) => shown.startsWith('correr'))).toBe(true);
    const still = watch(motion, 1, 0);
    expect(still.every((shown) => shown.startsWith('parado'))).toBe(true);
    expect(still.length).toBeLessThan(7);
  });

  it('parado, pisca de vez em quando, e nunca enquanto corre', () => {
    const closed = (speed: number) =>
      watch(new HeroMotion(), 30, speed).filter((shown) => /^parado [67]$/.test(shown)).length;
    expect(closed(0)).toBeGreaterThan(6);
    expect(closed(0)).toBeLessThan(20);
    expect(closed(5)).toBe(0);
  });

  it('os pés não escorregam: uma volta da corrida anda o que o chão andou', () => {
    for (const speed of [3, 5.1, 7.5]) {
      const turns = (watch(new HeroMotion(), 20, speed).length - 1) / RUN;
      expect((turns * STRIDE) / (20 * speed)).toBeCloseTo(1, 2);
    }
  });

  it('parado, o golpe passa uma vez inteiro e rápido', () => {
    const motion = new HeroMotion();
    expect(motion.attack(0, 'aprendiz', 1)).toBe(true);
    expect(motion.attacking).toBe(true);
    const shown = watch(motion, 0.4, 0);
    expect(shown.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5].map((frame) => `atacar ${frame}`));
    expect(shown.slice(6).every((s) => s.startsWith('parado'))).toBe(true);
    expect(motion.attacking).toBe(false);
  });

  it('a volta da espada é o mesmo golpe ao contrário', () => {
    const blow = (classId: ClassId, side: number) => {
      const motion = new HeroMotion();
      motion.attack(0, classId, side);
      return watch(motion, 0.26, 0).map((shown) => shown.at(-1)).join('');
    };
    expect([blow('espadachim', 1), blow('espadachim', -1)]).toEqual(['012345', '543210']);
    expect(blow('mago', -1)).toBe('012345'); // only a sword comes back
  });

  it('o Arqueiro fica com a corda puxada à espera da próxima flecha, mas não para sempre', () => {
    const motion = new HeroMotion();
    motion.attack(0, 'arqueiro', 1);
    expect(watch(motion, 0.9, 0).at(-1)).toBe('atacar 5');
    expect(watch(motion, 0.5, 0).at(-1)).toMatch(/^parado/);
  });

  it('andando, o golpe não aparece, nem depois de parar', () => {
    const motion = new HeroMotion();
    watch(motion, 0.1, 5);
    expect(motion.attack(5, 'aprendiz', 1)).toBe(false);
    expect(watch(motion, 0.1, 5).every((shown) => shown.startsWith('correr'))).toBe(true);
    expect(watch(motion, 0.1, 0).every((shown) => shown.startsWith('parado'))).toBe(true);
  });
});
