import * as THREE from 'three';
import type { PuppetTold } from '../../scripts/bake/layout.mjs';
import walkSheet from '../assets/fiapo-anda.json';
import walkPicture from '../assets/fiapo-anda.webp';
import sceneSheet from '../assets/fiapo-cena.json';
import scenePicture from '../assets/fiapo-cena.webp';
import limpSheet from '../assets/fiapo-manca.json';
import limpPicture from '../assets/fiapo-manca.webp';
import { apply, type Bend, COS, flat, type Load, type Look, once, pictureMesh, Pictures, type Renderer, shadeTexture, SIN, WHOLE } from './bosspicture';
import { type PuppetAct, type PuppetPicture, type PuppetPose, UNSEEN } from './puppetacts';
import { TAU } from './shapes';
import { DIRECTIONS, directionIndex, loadSheet, type Picture } from './sprites';

// Dona Fiapo made of pictures: her walk, her walk with a thread less, and her blows, which face who
// plays. Between two pictures her feet stay on the ground and the rest of her goes on, and in the air
// she swings as one thing. Each picture tells where her threads are tied, and puppetfx.ts draws them.

export type PuppetSheet = 'anda' | 'manca' | 'cena';
const PICTURES: Record<PuppetSheet, Picture> = {
  anda: [walkPicture, walkSheet],
  manca: [limpPicture, limpSheet],
  cena: [scenePicture, sceneSheet],
};
const NAMES = Object.keys(PICTURES) as PuppetSheet[];
export const PUPPET_SHEETS = { anda: walkSheet, manca: limpSheet, cena: sceneSheet } as unknown as Record<PuppetSheet, PuppetTold>;

/** The lowest point of her pictures, and how high they are over it. */
const FLOOR = -0.78;
const HEIGHT = 5.7;
/** Of the picture, over her ground: around here she swings, as her threads are so long. */
const PIVOT = 10;
/** Her hips and what is above them move as one; from there to the ground, less and less. */
const HIPS = 0.55;
const BODY: Bend<Record<string, THREE.IUniform>> = { floor: FLOOR, height: HEIGHT, weigh: `min(1.0, high / ${HIPS.toFixed(2)})`, rows: 8 };
const weigh = (y: number) => Math.min(1, Math.max(0, (y - FLOOR) / HEIGHT / HIPS));

/** Where a picture is: its sheet, its column and row there, what was told of it and the heading it was taken at. */
export function placeOf(act: PuppetAct, direction: number): { sheet: PuppetSheet; column: number; row: number; told: number[]; yaw: number } {
  if (act.walk) {
    const { sheet, frame } = act.walk;
    const { strings, rows } = PUPPET_SHEETS[sheet];
    return { sheet, column: frame, row: direction, told: strings[frame][direction], yaw: (rows![direction] * TAU) / DIRECTIONS };
  }
  const { names, frames, strings } = PUPPET_SHEETS.cena;
  const n = names!.indexOf(act.picture as PuppetPicture);
  return { sheet: 'cena', column: n % frames, row: Math.floor(n / frames), told: strings[n][0], yaw: 0 };
}

/** The map that squashes her on the ground and swings her around the pivot. Two rows, for right and up. */
export function hangOf({ tall, swing }: Pick<PuppetAct, 'tall' | 'swing'>): [THREE.Vector3Tuple, THREE.Vector3Tuple] {
  const wide = 1 / Math.sqrt(tall);
  const [s, c] = [Math.sin(swing), Math.cos(swing)];
  const low = FLOOR * (1 - tall) - PIVOT;
  return [[c * wide, -s * tall, -s * low], [s * wide, c * tall, PIVOT + c * low]];
}

const loadPicture = once((name: PuppetSheet) => loadSheet(PICTURES[name]));

export class PuppetSprite {
  /** Where each of her threads is tied, to the right and up of her ground on the plane of the picture. */
  readonly ties: [number, number][] = [];
  /** Her ember, on the same plane. */
  readonly ember: [number, number] = [0, 0];
  private readonly pictures: Pictures<PuppetSheet>;
  private readonly body: ReturnType<typeof pictureMesh>;
  private readonly shade: THREE.Mesh;
  private direction = -1;
  private clock = 0;
  /** The first drawing prepares the shaders, and that must not happen in the fight. */
  private warm = false;

  constructor(scene: THREE.Scene, renderer: Renderer, load: Load<PuppetSheet> = loadPicture, private readonly look: Look = WHOLE) {
    this.pictures = new Pictures('Dona Fiapo', NAMES, renderer, load);
    const antialiased = renderer.getContext?.().getContextAttributes()?.antialias ?? false;
    this.body = pictureMesh(scene, PUPPET_SHEETS.anda, antialiased, BODY);
    this.body.uniforms.size.value = look.size;
    const shade = new THREE.MeshBasicMaterial({ color: 0x16382c, map: shadeTexture(), transparent: true, opacity: 0.5, depthWrite: false });
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade);
    this.shade.renderOrder = 1;
    scene.add(this.shade);
    this.hide();
  }

  /** Once in each drawing, for as long as she is needed. */
  bring(dt: number): void {
    this.pictures.bring(dt);
  }

  hide(): void {
    this.body.mesh.visible = this.shade.visible = false;
    if (!this.pictures.ready || this.warm) return;
    this.warm = true;
    const { uniforms, mesh } = this.body;
    uniforms.map.value = this.pictures.textures.anda!;
    uniforms.pullX.value.set(0, 0, 0);
    uniforms.pullY.value.set(0, 0, 0);
    mesh.visible = true;
  }

  /** Forgets her, and leaves her pictures. */
  release(): void {
    this.pictures.release();
    this.direction = -1;
    this.warm = false;
    this.hide();
  }

  /** Returns whether her pictures are there. Without them there is only her shadow. */
  draw(pose: PuppetPose, act: PuppetAct, dt: number): boolean {
    this.clock += dt;
    this.drawShade(pose, act);
    if (!this.pictures.ready) return false;
    this.direction = directionIndex(pose.yaw, this.direction);
    const { sheet: name, column, row, told, yaw } = placeOf(act, this.direction);
    const sheet = PUPPET_SHEETS[name];
    const { uniforms, mesh } = this.body;
    const [pullX, pullY] = hangOf({ ...act, tall: act.tall * (1 - 0.05 * pose.flash) });
    const [goX, goZ] = [Math.sin(pose.yaw) * act.behind, Math.cos(pose.yaw) * act.behind];
    const late: [number, number] = [goX + act.aside, -goZ * SIN];
    const trembling = act.shake * Math.sin(this.clock * 79);
    uniforms.ground.value.set(pose.x - goX + trembling, act.high, pose.z - goZ);
    uniforms.frame.value.set(sheet.unitsPerFrame, sheet.anchor.x, sheet.anchor.y);
    uniforms.cell.value.set(column / sheet.frames, row / sheet.directions, 1 / sheet.frames, 1 / sheet.directions);
    uniforms.map.value = this.pictures.textures[name]!;
    uniforms.pullX.value.set(...pullX);
    uniforms.pullY.value.set(...pullY);
    uniforms.late.value.set(...late);
    // Mad, her cloth and her porcelain catch the light of the ember.
    const heat = pose.rage && pose.move !== 'fim' ? 0.5 + 0.5 * Math.sin(this.clock * 5) : 0;
    uniforms.tint.value.setRGB(1 + 0.2 * heat, 1 - 0.03 * heat, 1 - 0.14 * heat).multiply(this.look.tint);
    uniforms.flash.value = pose.flash * 0.45;
    uniforms.shown.value = act.shown;
    mesh.visible = act.high < UNSEEN;

    const seen = (x: number, y: number, z: number): [number, number] => {
      const [px, py] = flat(x, y, z, yaw);
      const share = weigh(py);
      const { size } = this.look;
      return [(apply(pullX, px, py) + late[0] * share) * size - goX + trembling, (apply(pullY, px, py) + late[1] * share) * size + goZ * SIN];
    };
    for (let i = 0; i * 3 < told.length - 3; i++) this.ties[i] = seen(told[i * 3], told[i * 3 + 1], told[i * 3 + 2]);
    [this.ember[0], this.ember[1]] = seen(told[told.length - 3], told[told.length - 2], told[told.length - 1]);
    return true;
  }

  /** The higher she is, the smaller and the farther from her, away from the sun. */
  private drawShade({ x, z }: PuppetPose, { high, shown }: PuppetAct): void {
    const near = Math.max(0, 1 - high / UNSEEN) * shown;
    this.shade.visible = near > 0.05;
    this.shade.position.set(x + 0.25 + high * 0.04, 0.05, z - 0.2 - high * 0.03);
    this.shade.scale.set(3.4 * near * this.look.size, 1, 2.9 * near * this.look.size);
  }
}

/** A point of the plane of her picture in the world: her ground, and how far to the right and up. */
export const onPicture = ({ x, z }: { x: number; z: number }, high: number, [right, up]: readonly [number, number], out: THREE.Vector3) =>
  out.set(x + right, high + up * COS, z - up * SIN);
