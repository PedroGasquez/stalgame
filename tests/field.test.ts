import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARENA_RADIUS } from '../src/sim/data';
import { CARDS } from '../src/view/fieldcards';
import { drawWay, FORD, heightAt, inside, insidePaths, LAND_SIZE, LAND_TEXELS, ledgeAt, PATHS, STREAM } from '../src/view/fieldmap';
import { growPlants, hidesArena } from '../src/view/fieldplants';
import { buildProps } from '../src/view/fieldprops';
import { createField } from '../src/view/ground';

const START = { x: 0, z: 0 };
const around = (r: number) => Array.from({ length: 90 }, (_, i) => ({ x: Math.cos((i / 45) * Math.PI) * r, z: Math.sin((i / 45) * Math.PI) * r }));
const away = ({ x, z }: { x: number; z: number }) => Math.hypot(x, z);

describe('o terreno', () => {
  it('é plano em toda a arena e sobe fora dela', () => {
    for (const r of [0, 20, 40, ARENA_RADIUS]) for (const { x, z } of around(r)) expect(heightAt(x, z)).toBe(0);
    expect(Math.max(...around(80).map(({ x, z }) => heightAt(x, z)))).toBeGreaterThan(3);
  });

  it('só tem degraus fora da arena, e nunca do lado da câmera, onde esconderiam a partida', () => {
    const steps = Array.from({ length: 360 }, (_, i) => ({ a: (i / 180) * Math.PI, ...ledgeAt((i / 180) * Math.PI) })).filter(({ high }) => high > 0);
    expect(steps.length).toBeGreaterThan(30);
    for (const { a, away: r } of steps) {
      expect(r).toBeGreaterThan(ARENA_RADIUS + 2);
      expect(Math.sin(a)).toBeLessThan(0);
    }
  });

  it('tem um riacho que atravessa a arena de lado a lado, longe de onde o herói começa', () => {
    const edges = STREAM.filter((point, i) => i > 0 && away(point) < ARENA_RADIUS !== away(STREAM[i - 1]) < ARENA_RADIUS);
    expect(edges.map(({ x }) => Math.sign(x))).toEqual([-1, 1]);
    expect(inside(STREAM, START.x, START.z)).toBeLessThan(-8);
  });

  it('tem um caminho ao lado do começo que cruza o riacho no vau', () => {
    expect(insidePaths(START.x, START.z)).toBeGreaterThan(-1);
    expect(inside(PATHS[0], FORD.x, FORD.z)).toBeGreaterThan(0.5);
    expect(inside(STREAM, FORD.x, FORD.z)).toBeGreaterThan(0.5);
  });

  it('mede a distância até a margem igual a quem olha ponto por ponto', () => {
    for (const { x, z } of [START, FORD, { x: -40, z: 33 }, { x: 58, z: 3 }, { x: -70, z: -60 }]) {
      for (const way of [STREAM, ...PATHS]) expect(inside(way, x, z)).toBeCloseTo(Math.max(...way.map((p) => p.half - Math.hypot(x - p.x, z - p.z))), 5);
    }
  });

  it('desenha no mapa a margem exatamente onde ela está', () => {
    const texels = new Uint8Array(LAND_TEXELS * LAND_TEXELS * 4);
    drawWay(texels, 1, STREAM);
    const unit = LAND_SIZE / LAND_TEXELS;
    for (const [col, row] of [[256, 220], [280, 230], [300, 240], [350, 280], [200, 200]]) {
      const [x, z] = [(col + 0.5) * unit - LAND_SIZE / 2, (row + 0.5) * unit - LAND_SIZE / 2];
      const drawn = ((texels[(row * LAND_TEXELS + col) * 4 + 1] - 128) / 127) * 3;
      if (drawn > -3) expect(drawn).toBeCloseTo(Math.min(3, inside(STREAM, x, z)), 1);
      else expect(inside(STREAM, x, z)).toBeLessThan(-2.9);
    }
  });
});

describe('o que fica no campo', () => {
  const plants = growPlants();
  const tall = [CARDS.roundTree, CARDS.tallTree, CARDS.blossomTree, ...CARDS.bushes, ...CARDS.boulders];

  it('dentro da arena é baixo, porque nada ali é obstáculo', () => {
    const inArena = plants.filter((plant) => away(plant) < ARENA_RADIUS);
    expect(inArena.length).toBeGreaterThan(50);
    for (const { card, size } of inArena) {
      expect(tall).not.toContain(card);
      expect(((card.height - card.foot) / card.scale) * size).toBeLessThan(1.3);
    }
  });

  it('nenhuma árvore ou arbusto tampa a arena para quem joga', () => {
    const outside = plants.filter(({ card }) => tall.includes(card));
    expect(outside.length).toBeGreaterThan(100);
    for (const { card, size, x, z } of outside) expect(hidesArena(card, size, x, z)).toBe(false);
  });

  it('nada nasce no meio do caminho nem impede a passagem pelas porteiras', () => {
    for (const { card, x, z } of plants) if (tall.includes(card)) expect(insidePaths(x, z)).toBeLessThan(-0.9);
  });

  it('a cerca e as coisas gigantes ficam fora da arena, e o que ela tem de perdido é raso', () => {
    const { flat, sides } = buildProps();
    for (const side of sides) {
      const at = side.getAttribute('position');
      expect(at.count).toBeGreaterThan(100);
      for (let i = 0; i < at.count; i++) expect(Math.hypot(at.getX(i), at.getZ(i))).toBeGreaterThan(ARENA_RADIUS);
    }
    const at = flat.getAttribute('position');
    for (let i = 0; i < at.count; i++) if (Math.hypot(at.getX(i), at.getZ(i)) < ARENA_RADIUS) expect(at.getY(i)).toBeLessThan(0.5);
  });
});

describe('o desenho do campo', () => {
  /** What is drawn from a camera like the one of the game. */
  const draw = (isPhone: boolean) => {
    const scene = new THREE.Scene();
    createField(scene, isPhone).update(0.016, START);
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 200);
    camera.position.set(0, 17, 14.5);
    const meshes = scene.children as THREE.Mesh[];
    for (const mesh of meshes) mesh.onBeforeRender(null!, scene, camera, mesh.geometry, mesh.material as THREE.Material, null!);
    const triangles = meshes.reduce((sum, { geometry }) => sum + ((geometry.index?.count ?? 0) / 3) * ((geometry as THREE.InstancedBufferGeometry).instanceCount ?? 1), 0);
    return { meshes, triangles: Math.round(triangles) };
  };

  it('cabe em poucas chamadas e poucos triângulos, e no celular tem menos mato', () => {
    const [pc, phone] = [draw(false), draw(true)];
    expect(pc.meshes.length).toBeLessThanOrEqual(14);
    expect(pc.triangles).toBeLessThan(60000);
    expect(phone.triangles).toBeLessThan(pc.triangles);
  });

  it('é pintado uma vez só, mesmo que a cena seja feita de novo', () => {
    const [one, other] = [draw(false), draw(false)];
    const land = ({ meshes }: typeof one) => (meshes[0].material as THREE.ShaderMaterial).uniforms.land.value;
    expect(land(one)).toBe(land(other));
  });
});
