import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ClassId } from '../src/sim/types';
import { CLASS_COLORS } from '../src/view/shapes';
import {
  creatureMaterial, directionIndex, frameIndex, HERO_ORDER, HeroMotion, HeroSprite, LIFT, SpriteBatch, SpriteSource, TILT,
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

describe('frameIndex', () => {
  it('mostra 10 quadros por segundo, em volta', () => {
    expect([0, 0.05, 0.11, 0.59, 0.61, 1.25].map((age) => frameIndex(age, 6))).toEqual([0, 0, 1, 5, 0, 0]);
  });

  it('é sempre um quadro que existe', () => {
    for (const frames of [1, 4, 6]) {
      for (const age of [-0.01, -7.3, 0, 1e-9, 0.6, 1e6, 1e15, NaN, Infinity]) {
        const frame = frameIndex(age, frames);
        expect(Number.isInteger(frame) && frame >= 0 && frame < frames, `${age} em ${frames}`).toBe(true);
      }
    }
  });
});

describe('SpriteSource', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve));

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
  const build = (max = 4) => {
    const scene = new THREE.Scene();
    const batch = new SpriteBatch(scene, sheet, max, creatureMaterial(new THREE.Texture(), true));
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

describe('HeroSprite', () => {
  const sheet = { frame: 128, directions: 8 as const, frames: 6, unitsPerFrame: 2, anchor: { x: 0.5, y: 0.8 } };
  const pos = { x: 10, z: -20 };
  const hero = { pos, yaw: 0, speed: 0, flash: 0, classId: 'aprendiz' as const, fallen: false };
  const build = () => {
    const scene = new THREE.Scene();
    const art = () => ({ sheet, texture: new THREE.Texture() });
    const sprite = new HeroSprite(scene, { parado: art(), correr: art(), atacar: art() }, { clearDepth() {} });
    const pictures = scene.children as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[];
    const drawn = () => {
      const visible = pictures.filter((mesh) => mesh.visible);
      expect(visible).toHaveLength(1); // one picture at a time
      return visible[0];
    };
    return { sprite, pictures, drawn };
  };

  it('diz onde está a mão direita em cada direção', () => {
    const { sprite, drawn } = build();
    const nearer = Array.from({ length: 8 }, (_, direction) => {
      sprite.draw(0, { ...hero, yaw: direction * 45 * DEGREE });
      expect(drawn().renderOrder).toBe(HERO_ORDER);
      expect(sprite.yaw).toBeCloseTo(direction * 45 * DEGREE);
      expect(Math.hypot(sprite.hand.x - pos.x, sprite.hand.z - pos.z)).toBeLessThan(0.6);
      return sprite.hand.z > pos.z;
    });
    expect(nearer).toEqual([true, true, true, true, false, false, false, false]);
    sprite.draw(0, hero); // facing the camera, his right is the left of the screen
    expect(sprite.hand.x).toBeLessThan(pos.x);
    sprite.draw(0, { ...hero, yaw: Math.PI });
    expect(sprite.hand.x).toBeGreaterThan(pos.x);
  });

  it('deixa a sua profundidade na tela, sobre a do mundo já esquecida, para a arma passar em volta', () => {
    let cleared = 0;
    const scene = new THREE.Scene();
    const art = () => ({ sheet, texture: new THREE.Texture() });
    new HeroSprite(scene, { parado: art(), correr: art(), atacar: art() }, { clearDepth: () => cleared++ });
    for (const mesh of scene.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      expect([mesh.material.depthTest, mesh.material.depthWrite]).toEqual([true, true]);
      (mesh.onBeforeRender as () => void)();
    }
    expect(cleared).toBe(3);
  });

  it('caído, deita parado, e levanta na partida seguinte', () => {
    const { sprite, pictures, drawn } = build();
    sprite.attack(0, 'aprendiz');
    sprite.draw(0.1, { ...hero, fallen: true });
    expect(drawn()).toBe(pictures[0]);
    expect(Math.abs(drawn().material.uniforms.roll.value)).toBeGreaterThan(1.2);
    sprite.draw(0.1, hero);
    expect(drawn().material.uniforms.roll.value).toBe(0);
  });

  it('esquece o golpe quando começa outra partida', () => {
    const { sprite, pictures, drawn } = build();
    sprite.attack(0, 'aprendiz');
    sprite.draw(0.01, hero);
    expect(drawn()).toBe(pictures[2]);
    sprite.reset();
    sprite.draw(0.01, hero);
    expect(drawn()).toBe(pictures[0]);
  });

  it('cada classe veste as suas cores, em todas as folhas, e o Aprendiz fica com as da folha', () => {
    const { sprite, pictures } = build();
    const dressed = () => pictures.map(({ material }) => material.uniforms.dressed.value);
    const seen = new Set<string>();
    for (const classId of ['espadachim', 'mago', 'arqueiro'] as const) {
      sprite.draw(0, { ...hero, classId });
      expect(dressed()).toEqual([true, true, true]);
      for (const name of ['cap', 'scarf'] as const) {
        const { r, g, b } = new THREE.Color(CLASS_COLORS[classId][name]);
        for (const { material } of pictures) {
          const shown = material.uniforms[name].value as THREE.Color;
          expect(shown.r / shown.g).toBeCloseTo(r / g);
          expect(shown.b / shown.g).toBeCloseTo(b / g);
        }
        seen.add(`${name} ${CLASS_COLORS[classId][name]}`);
      }
    }
    expect(seen.size).toBe(6); // no two classes share a colour
    sprite.draw(0, hero);
    expect(dressed()).toEqual([false, false, false]);
  });

  it('mistura as bordas sem deixar a tela transparente', () => {
    for (const { material } of build().pictures) {
      expect([material.blending, material.transparent, material.alphaToCoverage]).toEqual([THREE.NormalBlending, true, false]);
    }
  });
});

describe('HeroMotion', () => {
  const frames = { parado: 6, correr: 12, atacar: 6 };
  /** Plays for a while at 60 fps and tells what was shown, without repeats. */
  const watch = (motion: HeroMotion, seconds: number, speed: number) => {
    const shown: string[] = [];
    for (let t = 0; t < seconds; t += 1 / 60) {
      const { sheet, frame } = motion.update(1 / 60, speed);
      if (shown.at(-1) !== `${sheet} ${frame}`) shown.push(`${sheet} ${frame}`);
    }
    return shown;
  };

  it('corre andando, e fica parado respirando devagar sem andar', () => {
    const motion = new HeroMotion(frames);
    expect(watch(motion, 1, 5).every((shown) => shown.startsWith('correr'))).toBe(true);
    const still = watch(motion, 1, 0);
    expect(still.every((shown) => shown.startsWith('parado'))).toBe(true);
    expect(still.length).toBeLessThan(7);
  });

  it('as pernas acompanham a velocidade', () => {
    const strides = (speed: number) => watch(new HeroMotion(frames), 2, speed).length / frames.correr / 2; // per second
    expect(strides(5)).toBeGreaterThan(2);
    expect(strides(5)).toBeLessThan(2.6);
    expect(strides(7.5) / strides(5)).toBeCloseTo(1.5, 1);
  });

  it('parado, o golpe passa uma vez inteiro e rápido', () => {
    const motion = new HeroMotion(frames);
    expect(motion.attack(0, 'aprendiz')).toBe(true);
    expect(motion.attacking).toBe(true);
    const shown = watch(motion, 0.4, 0);
    expect(shown.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5].map((frame) => `atacar ${frame}`));
    expect(shown.slice(6).every((s) => s.startsWith('parado'))).toBe(true);
    expect(motion.attacking).toBe(false);
  });

  it('só quem bate de perto se curva até o chão', () => {
    const lowest = (classId: ClassId) => {
      const motion = new HeroMotion(frames);
      motion.attack(0, classId);
      const shown = watch(motion, 0.6, 0);
      expect(shown.at(-1)).toMatch(/^parado/); // every blow ends
      return shown.includes('atacar 5');
    };
    expect([lowest('aprendiz'), lowest('espadachim'), lowest('mago'), lowest('arqueiro')]).toEqual([true, true, false, false]);
  });

  it('andando, o golpe não aparece, nem depois de parar', () => {
    const motion = new HeroMotion(frames);
    watch(motion, 0.1, 5);
    expect(motion.attack(5, 'aprendiz')).toBe(false);
    expect(watch(motion, 0.1, 5).every((shown) => shown.startsWith('correr'))).toBe(true);
    expect(watch(motion, 0.1, 0).every((shown) => shown.startsWith('parado'))).toBe(true);
  });
});
