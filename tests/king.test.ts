import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createKing, KING_BEAT, KING_LANDS, KING_STEP, type KingPose } from '../src/view/king';
import { actOf, KING_HEAP } from '../src/view/kingacts';
import { eyeOf, glance, KING_SHEETS, type KingSheet, placeOf, pullOf } from '../src/view/kingsprite';
import type { SheetArt } from '../src/view/sprites';

const POSE: KingPose = { x: 0, z: 0, high: 0, yaw: 0, move: 'anda', progress: 0, walk: 0, rage: false, flash: 0 };
const MOVES: KingPose['move'][] = ['anda', 'mira', 'investe', 'tonto', 'cabides', 'invoca', 'furia', 'cai', 'fim'];
const act = (pose: Partial<KingPose>, time = 1) => actOf({ ...POSE, ...pose }, time);
/** The pictures with the doors open. */
const OPEN = ['cabides', 'abre', 'tonto', 'tontinho', 'furia', 'cede', 'monte', 'acena'];
const moments = Array.from({ length: 101 }, (_, i) => i / 100);

describe('os gestos do Rei', () => {
  it('anda de um pé para o outro, e cada passo termina com os dois no chão', () => {
    for (let step = 0; step < 6; step++) {
      expect(act({ walk: (step + 0.0001) * KING_STEP }).roll).toBeCloseTo(0, 1);
      const { picture, roll } = act({ walk: (step + 0.6) * KING_STEP });
      expect(picture).toBe(step % 2 ? 'esquerda' : 'direita');
      expect(Math.sign(roll)).toBe(step % 2 ? 1 : -1);
    }
  });

  it('desce o pé bem mais depressa do que levanta', () => {
    const steps = moments.map((t) => Math.abs(act({ walk: t * KING_STEP * 0.999 }).roll));
    const highest = steps.indexOf(Math.max(...steps));
    expect(highest).toBeGreaterThan(55);
  });

  it('avisa a investida: recua com as portas fechadas e só depois vai para a frente', () => {
    for (const t of moments) expect(OPEN).not.toContain(act({ move: 'mira', progress: t }).picture);
    expect(act({ move: 'mira', progress: 0.5 }).lean).toBeLessThan(-15);
    expect(act({ move: 'mira', progress: 1 }).lean).toBeLessThan(act({ move: 'mira', progress: 0.5 }).lean);
    expect(act({ move: 'investe', progress: 0.5 }).lean).toBeGreaterThan(15);
  });

  it('tonto, mostra à câmera as portas escancaradas e os olhos girando', () => {
    for (const t of moments.filter((t) => t > 0.03 && t < 0.85)) {
      const { front, picture, face } = act({ move: 'tonto', progress: t, yaw: 2 });
      expect(front).toBe(true);
      expect(['tonto', 'tontinho']).toContain(picture);
      expect(face.dizzy).toBe(1);
    }
    expect(act({ move: 'tonto', progress: 1 }).face.dizzy).toBe(0);
  });

  it.each(Object.entries(KING_BEAT) as [keyof typeof KING_BEAT, number][])('%s: as portas se abrem na hora do que sai delas', (move, beat) => {
    expect(act({ move, progress: beat - 0.01 }).picture).toBe('parado');
    expect(OPEN).toContain(act({ move, progress: beat + 0.01 }).picture);
  });

  it('achata quando chega ao chão, com os olhos fechados', () => {
    expect(act({ move: 'cai', progress: KING_LANDS - 0.01 }).tall).toBeGreaterThan(1);
    const landed = act({ move: 'cai', progress: KING_LANDS + 0.02 });
    expect(landed.tall).toBeLessThan(0.8);
    expect(landed.face.lids).toBe(0);
    expect(act({ move: 'cai', progress: 1 }, 1).tall).toBeCloseTo(1, 1);
  });

  it('depois da raiva a cara não volta a ser a mesma', () => {
    const [calm, mad] = [act({}), act({ rage: true })];
    expect(mad.face.frown).toBeGreaterThan(calm.face.frown + 0.5);
    expect([calm.face.fire, mad.face.fire]).toEqual([0, 1]);
  });

  it('no fim vira um monte de roupa, acena e some', () => {
    const pictures = moments.filter((t) => t > KING_HEAP).map((t) => act({ move: 'fim', progress: t }, t * 2.8).picture);
    expect(new Set(pictures)).toEqual(new Set(['monte', 'acena']));
    expect(act({ move: 'fim', progress: 0.8 }).shown).toBe(1);
    expect(act({ move: 'fim', progress: 1 }).shown).toBe(0);
  });
});

describe('as folhas do Rei', () => {
  it('têm o quadro de todos os gestos, em qualquer direção', () => {
    for (const move of MOVES) {
      for (const t of moments) {
        const { picture, front } = act({ move, progress: t, walk: t * 3 }, t * 3);
        for (let direction = 0; direction < (front ? 1 : 8); direction++) {
          const { sheet, frame, row } = placeOf(picture, direction);
          const { frames, directions } = KING_SHEETS[sheet];
          expect(frame).toBeGreaterThanOrEqual(0);
          expect(frame).toBeLessThan(frames);
          expect(row).toBeGreaterThanOrEqual(0);
          expect(row).toBeLessThan(directions);
        }
      }
    }
  });

  it('dizem de cada quadro o que o jogo precisa saber', () => {
    for (const { frames, names, tilts, eyes, seats, rows, directions } of Object.values(KING_SHEETS)) {
      expect([names, tilts, eyes, seats].map((list) => list.length)).toEqual([frames, frames, frames, frames]);
      expect(rows).toHaveLength(directions);
    }
  });

  it('de lado ele se vira para a câmera, para a cara não virar uma linha', () => {
    for (const picture of ['parado', 'mira', 'corre', 'cabides'] as const) {
      const [right, left] = [placeOf(picture, 2).yaw, placeOf(picture, 6).yaw];
      expect(Math.cos(right)).toBeGreaterThan(0.35);
      expect(Math.sin(right)).toBeGreaterThan(0.8);
      expect(left).toBeCloseTo(Math.PI * 2 - right);
    }
    expect(placeOf('parado', 4).yaw).toBeCloseTo(Math.PI);
  });

  it('de costas, com as portas abertas, é o quadro parado', () => {
    expect(placeOf('abre', 0).sheet).toBe('abre');
    expect(placeOf('abre', 4)).toEqual(placeOf('parado', 4));
  });
});

it('entre uma foto e outra, os olhos dizem para onde ele olha de verdade', () => {
  expect(glance(1, 1)).toBe(0);
  // Yaw grows towards his left.
  expect(glance(0.4, 0)).toBeGreaterThan(0.1);
  expect(glance(-0.1, Math.PI * 2 + 0.3)).toBeLessThan(-0.1);
  // The pupils stay inside the eyes.
  for (let yaw = 0; yaw < 7; yaw += 0.2) expect(Math.abs(glance(yaw, 0))).toBeLessThanOrEqual(0.3);
});

describe('a foto que se inclina', () => {
  const [tilts] = KING_SHEETS.investe.tilts;

  it('fica como está quando já tem a inclinação pedida', () => {
    const aim = { ...act({}), lean: tilts[0], roll: tilts[1], twist: tilts[2], tall: 1 };
    for (const yaw of [0, 1, 2, 3]) {
      const [x, y] = pullOf(aim, tilts, yaw);
      x.forEach((value, i) => expect(value).toBeCloseTo([1, 0, 0][i]));
      y.forEach((value, i) => expect(value).toBeCloseTo([0, 1, 0][i]));
    }
  });

  it('de frente, rolar para a direita dele leva o topo para a esquerda da tela', () => {
    const [x] = pullOf({ ...act({}), roll: 5, tall: 1 }, [0, 0, 0, 0, 0], 0);
    expect(x[0] * 0 + x[1] * 3 + x[2]).toBeLessThan(-0.2);
    // Seen from behind, it is the other way.
    const [back] = pullOf({ ...act({}), roll: 5, tall: 1 }, [0, 0, 0, 0, 0], Math.PI);
    expect(back[1] * 3 + back[2]).toBeGreaterThan(0.2);
  });

  it('achatada, fica mais larga e com os pés no mesmo lugar', () => {
    const [x, y] = pullOf({ ...act({}), roll: 0, lean: 0, twist: 0, tall: 0.7 }, [0, 0, 0, 0, 0], 0);
    expect(x[0]).toBeGreaterThan(1.1);
    expect(y[1] * 3 + y[2]).toBeLessThan(2.4);
    expect(y[1] * -0.8 + y[2]).toBeCloseTo(-0.8 * x[0]);
  });

  it('acha os olhos na foto, e de costas não há olhos', () => {
    const plate = KING_SHEETS.anda.eyes[0].slice(0, 9);
    const [x, y] = eyeOf(plate, 0)!;
    const at = (px: number, py: number, pz: number) => {
      const [right, up] = [px, py * Math.cos((50 * Math.PI) / 180) - pz * Math.sin((50 * Math.PI) / 180)];
      return [x[0] * right + x[1] * up + x[2], y[0] * right + y[1] * up + y[2]];
    };
    const [px, py, pz, ax, ay, az, bx, by, bz] = plate;
    [at(px, py, pz), at(px + ax, py + ay, pz + az), at(px + bx, py + by, pz + bz)].forEach((point, i) =>
      point.forEach((value, axis) => expect(value).toBeCloseTo([[0, 0], [1, 0], [0, 1]][i][axis])));
    expect(eyeOf(plate, Math.PI)).toBeNull();
  });
});

describe('o Rei em cena', () => {
  const settle = () => new Promise((done) => setTimeout(done));
  function stage() {
    const scene = new THREE.Scene();
    const uploads: THREE.Texture[] = [];
    const load = vi.fn(async (_: KingSheet): Promise<SheetArt> => ({ sheet: KING_SHEETS.anda, texture: new THREE.Texture() }));
    const king = createKing(scene, { initTexture: (texture) => uploads.push(texture) }, load);
    const shape = scene.children.find((child) => child instanceof THREE.Group)!;
    const bring = async () => {
      king.prepare();
      for (let i = 0; i < 12; i++) {
        king.draw(null, 1 / 60);
        await settle();
      }
    };
    return { king, scene, load, uploads, shape, bring };
  }

  it('não custa nada antes da hora', async () => {
    const { king, load } = stage();
    for (let i = 0; i < 5; i++) king.draw(null, 1 / 60);
    await settle();
    expect(load).not.toHaveBeenCalled();
  });

  it('manda uma foto por vez para a placa de vídeo, e até lá é a forma que aparece', async () => {
    const { king, load, uploads, shape } = stage();
    king.draw(POSE, 1 / 60);
    expect(shape.visible).toBe(true);
    let most = 0;
    for (let i = 0; i < 12; i++) {
      const before = uploads.length;
      king.draw(POSE, 1 / 60);
      most = Math.max(most, uploads.length - before);
      await settle();
    }
    expect(load).toHaveBeenCalledTimes(5);
    expect([uploads.length, most]).toEqual([5, 1]);
    expect(shape.visible).toBe(false);
  });

  it('devolve a memória quando a partida acaba, e volta na seguinte sem baixar de novo', async () => {
    const { king, load, uploads, shape, bring } = stage();
    await bring();
    const gone = vi.fn();
    for (const texture of uploads) texture.addEventListener('dispose', gone);
    king.reset();
    expect(gone).toHaveBeenCalledTimes(5);
    await bring();
    king.draw(POSE, 1 / 60);
    expect(shape.visible).toBe(false);
    expect([load.mock.calls.length, uploads.length]).toEqual([5, 10]);
  });

  it('sem as fotos segue a forma, e tenta de novo', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { king, load, shape } = stage();
    load.mockRejectedValueOnce(new Error('sem rede'));
    king.draw(POSE, 1 / 60);
    await settle();
    king.draw(POSE, 1 / 60);
    expect(shape.visible).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    king.draw(POSE, 4);
    for (let i = 0; i < 12; i++) {
      await settle();
      king.draw(POSE, 1 / 60);
    }
    expect(shape.visible).toBe(false);
    warn.mockRestore();
  });

  it('fica por cima das marcas do chão, e derrotado volta para o meio das criaturas', async () => {
    const { king, scene, bring } = stage();
    await bring();
    const pulls = () => scene.children.flatMap((child) => (child as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material?.uniforms?.closer?.value ?? []);
    king.draw(POSE, 1 / 60);
    expect(pulls()).toHaveLength(2);
    // The marks are pulled 0.75, and are a little over the ground.
    for (const pull of pulls()) expect(pull).toBeGreaterThan(0.85);
    king.draw({ ...POSE, move: 'fim', progress: 0.6 }, 1 / 60);
    expect(Math.min(...pulls())).toBeLessThan(0.5);
  });

  it('diz onde estão a coroa e as portas', async () => {
    const { king, bring } = stage();
    const check = () => {
      expect(king.crown.x).toBeCloseTo(5, 0);
      expect(king.crown.y).toBeGreaterThan(3.8);
      expect(king.crown.y).toBeLessThan(6);
      expect(king.mouth.z).toBeGreaterThan(-3);
      expect(king.mouth.y).toBeGreaterThan(1.2);
    };
    king.draw({ ...POSE, x: 5, z: -4 }, 0);
    check();
    await bring();
    king.draw({ ...POSE, x: 5, z: -4 }, 1 / 60);
    check();
  });
});
