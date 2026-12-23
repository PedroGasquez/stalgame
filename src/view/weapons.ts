import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ClassId, Fighter } from '../sim/types';
import { box, COLORS, hoop, lanternParts, part, TAU, tube } from './shapes';
import { AIMING, HERO_ORDER, STRING_TAKEN, TILT } from './sprites';

// What the hero carries, drawn by code to match his clothes. Every weapon is held by its origin,
// with its length along y. The bow shoots along z, and the crook of the staff opens to z.

type Triple = [number, number, number];

const STEEL = 0xdfe6ea;
const STEEL_DARK = 0x8fa3ad;
const WOOD = 0x6b3d26;
const INK = 0x2a1512;
/** Width of the line around a weapon, about the same as the one of the sprites. */
const LINE = 0.014;

/** Tells the light of the level what a part is: 0 for the weapon, 1 for the line around it, 2 to 3 along the thread. */
function sewn(shape: THREE.BufferGeometry, what: (i: number) => number): THREE.BufferGeometry {
  const values = Float32Array.from({ length: shape.getAttribute('position').count }, (_, i) => what(i));
  return shape.setAttribute('sewn', new THREE.BufferAttribute(values, 1));
}

/** Adds to each part the far side of a larger one, in ink: a line around it, like the sprites have. */
function inked(parts: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  return parts.flatMap((shape) => {
    const line = shape.clone();
    const [at, normal, paint] = (['position', 'normal', 'color'] as const).map((name) => line.getAttribute(name));
    const place = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map((value) => Math.round(value * 1e4)).join();
    const vector = (attribute: typeof at, i: number) => new THREE.Vector3().fromBufferAttribute(attribute, i);
    // Faces that meet in a corner must agree on where it goes, or the line would have gaps.
    const corners = new Map<string, THREE.Vector3>();
    for (let i = 0; i < at.count; i++) {
      const known = corners.get(place(i));
      if (known) known.add(vector(normal, i));
      else corners.set(place(i), vector(normal, i));
    }
    const moved = Array.from({ length: at.count }, (_, i) => {
      const out = corners.get(place(i))!.clone().normalize();
      return vector(at, i).addScaledVector(out, LINE / Math.max(0.5, out.dot(vector(normal, i))));
    });
    const ink = new THREE.Color(INK);
    for (let i = 0; i < at.count; i++) {
      const { x, y, z } = moved[[i, i + 1, i - 1][i % 3]]; // turned inside out
      at.setXYZ(i, x, y, z);
      paint.setXYZ(i, ink.r, ink.g, ink.b);
    }
    return [sewn(shape, () => 0), sewn(line, () => 1)];
  });
}

/** A button with its thread on each side of the guard. */
const buttonParts = (y: number, radius: number) => [
  part(tube(radius, radius, 0.1, 12), COLORS.brass, [0, y, 0], [1, 1, 1], [0, 0, Math.PI / 2]),
  ...[-1, 1].flatMap((side) =>
    [0.25, 0.75].map((turn) =>
      part(box(), COLORS.wine, [side * 0.052, y, 0], [0.012, radius * 1.1, 0.022], [turn * Math.PI, 0, 0]),
    ),
  ),
];

const swordParts = () => [
  part(tube(0.035, 0.035, 0.2, 6), COLORS.wine),
  part(new THREE.SphereGeometry(0.055, 7, 5), COLORS.brass, [0, -0.13, 0]),
  part(box(), COLORS.brass, [0, 0.12, 0], [0.07, 0.07, 0.38]),
  ...buttonParts(0.12, 0.1),
  part(box(), STEEL, [0, 0.52, 0.035], [0.045, 0.76, 0.07]),
  part(box(), STEEL_DARK, [0, 0.52, -0.035], [0.045, 0.76, 0.07]),
  part(tube(0, 0.099, 0.2, 4), STEEL, [0, 1, 0], [0.32, 1, 1], [0, Math.PI / 4, 0]),
];

const curve = (points: Triple[], thickness: number, color: number) =>
  part(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), points.length * 4, thickness, 6,
    ),
    color,
  );

/** Where the lantern hangs from the staff. */
const HOOK: Triple = [0, 0.62, 0.27];

const staffParts = () => [
  curve([[0, -0.72, 0], [0, 0, 0], [0, 0.66, -0.02], [0, 0.88, 0.08], [0, 0.93, 0.22], [0, 0.84, 0.31]], 0.042, WOOD),
  part(tube(0.055, 0.055, 0.2, 7), COLORS.ember),
  part(hoop(0.055, 0.02, 8), COLORS.brass, [0, 0.62, -0.02], [1, 1, 1], [Math.PI / 2, 0, 0]),
  part(tube(0.055, 0.045, 0.08, 7), COLORS.brass, [0, -0.7, 0]),
];

/** Half the height of the bow, and where its string rests. */
const BOW_TIP = 0.64;
const STRING_AT = -0.2;
/** How far back the string goes. */
const DRAW = 0.34;

const bowParts = () => [
  curve([[0, 0, 0.02], [0, 0.22, 0.05], [0, 0.46, -0.08], [0, 0.6, -0.21], [0, 0.68, -0.18]], 0.04, WOOD),
  curve([[0, 0, 0.02], [0, -0.22, 0.05], [0, -0.46, -0.08], [0, -0.6, -0.21], [0, -0.68, -0.18]], 0.04, WOOD),
  part(tube(0.055, 0.055, 0.2, 7), 0x1f7480, [0, 0, 0.03]),
  part(tube(0.05, 0.05, 0.05, 6), COLORS.brass, [0, 0.3, 0.02], [1, 1, 1], [-0.4, 0, 0]),
  part(tube(0.05, 0.05, 0.05, 6), COLORS.brass, [0, -0.3, 0.02], [1, 1, 1], [0.4, 0, 0]),
];
const stringParts = () =>
  [1, -1].map((end) => sewn(part(box(), COLORS.cream, [0, (end * BOW_TIP) / 2, STRING_AT], [0.02, BOW_TIP, 0.02]), () => 0));

/** An arrow of length 1 that flies to +z, with its middle on 0. */
export const arrowParts = () => [
  part(box(), 0xf0d9a8, [0, 0, -0.04], [0.05, 0.05, 0.84]),
  part(tube(0, 0.1, 0.2, 4), STEEL, [0, 0, 0.44], [1, 1, 1], [Math.PI / 2, 0, 0]),
  part(box(), COLORS.brass, [0, 0, -0.38], [0.2, 0.02, 0.2]),
  part(box(), COLORS.cream, [0, 0, -0.38], [0.02, 0.2, 0.2]),
];

/** The bow, with a string that can be pulled and the arrow that sits on it. */
class Bow {
  readonly geometry: THREE.BufferGeometry;
  private readonly rest: Float32Array;
  private readonly from: { string: number; arrow: number };
  private pulled = -1;

  constructor() {
    const arrow = arrowParts().map((g) => g.translate(0, 0, 0.5));
    const parts = [[THREAD.arqueiro(), ...inked(bowParts())], stringParts(), inked(arrow)].map((p) => mergeGeometries(p));
    this.geometry = mergeGeometries(parts);
    const [bow, string] = parts.map((g) => g.getAttribute('position').count);
    this.from = { string: bow, arrow: bow + string };
    this.rest = Float32Array.from(this.geometry.getAttribute('position').array);
    this.pull(0);
  }

  /** amount goes from 0 (loose, no arrow) to 1. */
  pull(amount: number): void {
    if (amount === this.pulled) return;
    this.pulled = amount;
    const at = this.geometry.getAttribute('position');
    const { rest } = this;
    const back = DRAW * amount;
    for (let i = this.from.string; i < this.from.arrow; i++) {
      if (Math.abs(rest[i * 3 + 1]) < 0.01) at.setZ(i, rest[i * 3 + 2] - back);
    }
    const size = amount > 0.05 ? 0.85 : 0;
    for (let i = this.from.arrow; i < at.count; i++) {
      at.setXYZ(i, rest[i * 3] * size, rest[i * 3 + 1] * size, rest[i * 3 + 2] * size + STRING_AT - back);
    }
    at.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the level

/**
 * How a weapon shows what the forge did to it: the line around it lights up, a glint runs along
 * it, light spreads behind it and at the highest level a thread of light winds around it. The
 * shares go from 0 to 1; every is the seconds between two glints.
 */
export type Shine = { line: number; glint: number; every: number; halo: number; thread: number };

const SHINES: [level: number, shine: Shine][] = [
  [10, { line: 1, glint: 1, every: 1.5, halo: 0.62, thread: 1 }],
  [8, { line: 0.8, glint: 0.8, every: 2.2, halo: 0.36, thread: 0 }],
  [5, { line: 0.5, glint: 0.6, every: 3.4, halo: 0, thread: 0 }],
];
const DULL: Shine = { line: 0, glint: 0, every: 1, halo: 0, thread: 0 };

/** calm is for who asked for less light: nothing moves in it, and it is fainter. */
export function shineOf(level: number, calm = false): Shine {
  const shine = SHINES.find(([from]) => level >= from)?.[1] ?? DULL;
  return calm ? { ...shine, line: shine.line * 0.7, glint: 0, halo: shine.halo * 0.35 } : shine;
}

/** The colour of the lantern, and what its hottest part becomes. */
const GLOW = new THREE.Color(0xffb02e);
const GLOW_CORE = new THREE.Color(0xfff6d2);
/** Seconds that a glint takes, sparks that run along the thread and how many go by in a second. */
const GLINT = 0.4;
const SPARKS = 2;
const RUNS = 0.9;

/** The thread of light, wound around the line that goes through some points. */
function threadAround(points: Triple[], radius: number, turns: number): THREE.BufferGeometry {
  const middle = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const side = new THREE.Vector3(1, 0, 0);
  const steps = turns * 10;
  const wound = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * turns * TAU;
    const out = middle.getTangentAt(i / steps).cross(side);
    return middle.getPointAt(i / steps).addScaledVector(side, Math.cos(angle) * radius).addScaledVector(out, Math.sin(angle) * radius);
  });
  const shape = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wound), steps * 2, 0.022, 4).toNonIndexed();
  const along = shape.getAttribute('uv');
  return sewn(part(shape, 0xffffff), (i) => 2 + along.getX(i));
}

const THREAD: Record<Fighter, () => THREE.BufferGeometry> = {
  espadachim: () => threadAround([[0, 0.22, 0], [0, 0.7, 0], [0, 1.12, 0]], 0.15, 2.5),
  mago: () => threadAround([[0, -0.6, 0], [0, 0, 0], [0, 0.66, -0.02], [0, 0.88, 0.08]], 0.13, 4),
  arqueiro: () => threadAround([[0, -0.62, -0.2], [0, -0.22, 0.05], [0, 0.22, 0.05], [0, 0.62, -0.2]], 0.12, 4),
};

/** x: line, y: glint, z: where it is along the weapon, w: the thread; and how far its stitches ran. */
type ShineLook = { shine: { value: THREE.Vector4 }; ran: { value: number } };

/** The cloth, the wood and the steel of what is carried, under the light of the world and of its level. */
function weaponMaterial(look: ShineLook): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look, { glow: { value: GLOW }, core: { value: GLOW_CORE } });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float sewn;\nuniform vec4 shine;\nvarying float vSewn;\nvarying float vAlong;\nvoid main() {')
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vSewn = sewn;
        vAlong = position.y + position.z * 0.7; // glints cross it askew
        if (sewn > 1.5) transformed *= step(0.01, shine.w); // no thread, nothing to draw
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec4 shine;\nuniform float ran;\nuniform vec3 glow;\nuniform vec3 core;\nvarying float vSewn;\nvarying float vAlong;\nvoid main() {')
      .replace('#include <opaque_fragment>', /* glsl */ `
        float glint = shine.y * exp(-pow((vAlong - shine.z) / 0.07, 2.0));
        if (vSewn > 1.5) {
          // Each spark has a tail, and both ends of the thread fade.
          float along = vSewn - 2.0;
          float spark = fract(along * ${SPARKS.toFixed(1)} - ran);
          float ends = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.88, along);
          diffuseColor.a = shine.w * ends * mix(0.16, 1.0, spark * spark);
          outgoingLight = mix(glow, core, smoothstep(0.55, 0.95, spark));
        } else if (vSewn > 0.5) {
          outgoingLight = mix(outgoingLight, mix(glow, core, glint), shine.x);
        } else {
          outgoingLight += core * glint * 0.9;
        }
        #include <opaque_fragment>
      `);
  };
  return material;
}

/** Light behind the weapon, on a card that faces the camera. */
class Halo {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly basis = new THREE.Matrix4();
  private readonly across = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: {
        glow: { value: GLOW }, core: { value: GLOW_CORE }, power: { value: 0 }, clock: { value: 0 }, reach: { value: 1 }, bend: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      // It adds light and hides a little: only adding, it would be lost over the bright grass.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.mesh.renderOrder = HERO_ORDER - 0.5; // after the depth was cleared for the weapon, before the body
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** at, length and front are those of the weapon. */
  draw(classId: Fighter, at: THREE.Vector3, length: THREE.Vector3, front: THREE.Vector3, power: number, clock: number): void {
    this.mesh.visible = power > 0;
    if (!power) return;
    const { middle, half, bend } = LIGHT[classId];
    const { uniforms } = this.mesh.material;
    this.across.crossVectors(length, TO_CAMERA).normalize();
    this.toCamera.crossVectors(this.across, length);
    this.mesh.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.across, length, this.toCamera));
    // A little behind the weapon, which stays clean.
    this.mesh.position.copy(at).addScaledVector(length, middle).addScaledVector(this.toCamera, -0.12);
    this.mesh.scale.set(HALO_WIDE, half + HALO_WIDE, 1);
    uniforms.power.value = power;
    uniforms.clock.value = clock;
    uniforms.reach.value = half;
    uniforms.bend.value = bend * front.dot(this.across);
  }
}

/** How far the light goes from the weapon. */
const HALO_WIDE = 0.38;
/** The middle and half of the length of what shines, along the weapon, and how much the bow curves to the front. */
const LIGHT: Record<Fighter, { middle: number; half: number; bend: number }> = {
  espadachim: { middle: 0.62, half: 0.46, bend: 0 },
  mago: { middle: 0.25, half: 0.6, bend: 0 },
  arqueiro: { middle: 0, half: 0.6, bend: -0.6 },
};

const HALO_VERTEX = /* glsl */ `
  varying vec2 at; // across and along, in units from the middle
  uniform float reach;
  void main() {
    at = position.xy * vec2(${HALO_WIDE.toFixed(2)}, reach + ${HALO_WIDE.toFixed(2)});
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT = /* glsl */ `
  uniform vec3 glow;
  uniform vec3 core;
  uniform float power;
  uniform float clock;
  uniform float reach;
  uniform float bend;
  varying vec2 at;
  void main() {
    float across = at.x - bend * at.y * at.y;
    float away = length(vec2(across, max(abs(at.y) - reach, 0.0))) / ${HALO_WIDE.toFixed(2)};
    float breath = 0.86 + 0.14 * sin(clock * 3.1 + at.y * 4.0);
    float light = max(0.0, 1.0 - away);
    light *= light * power * breath;
    gl_FragColor = vec4(mix(glow, core, light), 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * light, light * 0.8);
  }
`;

// ---------------------------------------------------------------- in the hand

/** The weapon of a class as one shape, for whoever shows it out of the hand. */
export function weaponShape(classId: Fighter): THREE.BufferGeometry {
  if (classId === 'espadachim') return mergeGeometries(inked(swordParts()));
  if (classId === 'arqueiro') return mergeGeometries([...inked(bowParts()), ...stringParts()]);
  return mergeGeometries([...inked(staffParts()), ...inked(lanternParts()).map((shape) => shape.translate(...HOOK))]);
}

/** From the world to the camera. */
const TO_CAMERA = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));
const UP = new THREE.Vector3(0, 1, 0);

/** Middle of the lantern from the hand that holds it, for a hero that faces +z. */
const LANTERN_HANGS: Triple = [-0.06, -0.28, 0.06];

/** Direction of the length of each weapon while it is only carried, for a hero that faces +z. */
const CARRY: Record<Exclude<ClassId, 'aprendiz'>, { still: Triple; running: Triple }> = {
  espadachim: { still: [-0.2, 1, 0.1], running: [-0.25, 1, -0.25] },
  mago: { still: [-0.2, 1, 0.05], running: [-0.3, 1, 0.12] },
  arqueiro: { still: [-0.35, 0.9, 0.3], running: [-0.3, 0.45, 0.85] },
};
/** Side to which the crook opens. */
const CROOK: Triple = [-0.6, 0, 0.8];

/** Seconds each movement takes. */
const SWING = 0.17;
const SWING_HOLD = 0.07;
const NOD = 0.3;
const AIM = 0.28;
/** The string starts back this long before the next arrow, while there is a fight. */
const PULL = 0.26;
const FIGHT = 1.3;
/** How far ahead of the hand the bow is held to shoot on the run: standing, the sheet stretches the arm. */
const REACH = 0.25;
/** Half of the turn of the sword, a little more than the arc it cuts. */
const SWING_HALF = 1.45;

/** A shape drawn twice, before the body and, where it is nearer than the body, again after it. */
class TwoSided {
  readonly pose = new THREE.Object3D();
  readonly meshes: THREE.Mesh[];

  constructor(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, clear: () => void) {
    this.meshes = [-1, 1].map((side) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = HERO_ORDER + side;
      mesh.frustumCulled = false; // the bow changes shape
      this.pose.add(mesh);
      return mesh;
    });
    this.meshes[0].onBeforeRender = clear;
    scene.add(this.pose);
  }
}

export type Hold = {
  classId: ClassId;
  /** Heading of the body, atan2(x, z). */
  yaw: number;
  moving: boolean;
  /** Seconds until the next basic attack, 0 when there is nobody to attack. */
  nextAttack: number;
  /** What the forge did to the weapon, from 0 to 10. */
  level?: number;
  /** For who asked for less light: the level shows, but nothing moves in it. */
  dim?: boolean;
};

/** The weapon of each class, in the hand of the hero, sprite or shape. */
export class HeldWeapon {
  /** The hand, in the world. Whoever draws the hero moves it. */
  readonly hand = new THREE.Vector3();
  /** Where the light and what is thrown come from, in the world. */
  readonly source = new THREE.Vector3();
  private readonly lantern: TwoSided;
  private readonly weapons: Record<Exclude<ClassId, 'aprendiz'>, TwoSided>;
  private readonly bow = new Bow();
  private readonly halo: Halo;
  private readonly look: ShineLook = { shine: { value: new THREE.Vector4() }, ran: { value: 0 } };
  private clock = 0;
  private shown: ClassId | undefined;
  private since = Infinity;
  private aim = 0;
  /** 1 or -1: a blow goes to one side and the next one comes back. */
  private side = -1;
  private pulled = 0;

  private readonly length = new THREE.Vector3();
  private readonly front = new THREE.Vector3();
  private readonly third = new THREE.Vector3();
  private readonly frontBefore = new THREE.Vector3(0, 0, 1);
  private readonly basis = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly lit = new THREE.Vector3();
  private readonly litFront = new THREE.Vector3();

  /** clear forgets the depth of the world, so that no creature hides the weapon. */
  constructor(scene: THREE.Scene, clear: () => void) {
    const lit = weaponMaterial(this.look);
    const glowing = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
    this.lantern = new TwoSided(scene, mergeGeometries(inked(lanternParts())), glowing, clear);
    this.weapons = {
      espadachim: new TwoSided(scene, mergeGeometries([THREAD.espadachim(), ...inked(swordParts())]), lit, clear),
      mago: new TwoSided(scene, mergeGeometries([THREAD.mago(), ...inked(staffParts())]), lit, clear),
      arqueiro: new TwoSided(scene, this.bow.geometry, lit, clear),
    };
    this.halo = new Halo(scene);
    this.hide();
  }

  hide(): void {
    this.lantern.pose.visible = false;
    this.halo.mesh.visible = false;
    for (const weapon of Object.values(this.weapons)) weapon.pose.visible = false;
  }

  /** Forgets the previous match. */
  reset(): void {
    this.shown = undefined;
    this.since = Infinity;
    this.side = -1;
    this.pulled = 0;
  }

  /** A basic attack went out to a heading of atan2(x, z). Returns the side to which the blow goes. */
  attack(aim: number): number {
    this.since = 0;
    this.aim = aim;
    this.side = -this.side;
    return this.side;
  }

  draw(dt: number, { classId, yaw, moving, nextAttack, level = 0, dim = false }: Hold): void {
    this.hide();
    const { hand, source } = this;
    this.clock += dt;
    if (classId === 'aprendiz') {
      source.set(...LANTERN_HANGS).applyAxisAngle(UP, yaw).add(hand);
    } else {
      const { pose } = this.weapons[classId];
      const place = moving ? CARRY[classId].running : CARRY[classId].still;
      this.length.set(...place).normalize().applyAxisAngle(UP, yaw);
      pose.position.copy(hand);
      const now = this[classId](yaw, nextAttack, dt, moving);
      this.third.crossVectors(this.length, this.front).normalize();
      this.front.crossVectors(this.third, this.length);
      this.frontBefore.copy(this.front);
      this.turn.setFromRotationMatrix(this.basis.makeBasis(this.third, this.length, this.front));
      // Between one gesture and the next the weapon turns quickly, instead of jumping.
      if (now || this.shown !== classId) pose.quaternion.copy(this.turn);
      else pose.quaternion.slerp(this.turn, 1 - Math.exp(-22 * dt));
      pose.visible = true;
      this.light(classId, pose, shineOf(level, dim), dim);
      if (classId === 'mago') source.set(...HOOK).applyQuaternion(pose.quaternion).add(pose.position);
      else source.copy(pose.position);
    }
    if (classId === 'aprendiz' || classId === 'mago') {
      this.lantern.pose.position.copy(source);
      this.lantern.pose.visible = true;
    }
    this.shown = classId;
    this.since += dt;
  }

  /** The level of the weapon, over it and behind it. */
  private light(classId: Fighter, { position, quaternion }: THREE.Object3D, shine: Shine, calm: boolean): void {
    const { middle, half } = LIGHT[classId];
    const run = (this.clock % shine.every) / GLINT;
    this.look.shine.value.set(shine.line, run < 1 ? shine.glint : 0, middle + (run * 2.6 - 1.3) * half, shine.thread);
    this.look.ran.value = calm ? 0 : (this.clock * RUNS) % 1;
    this.halo.draw(
      classId, position, this.lit.set(0, 1, 0).applyQuaternion(quaternion), this.litFront.set(0, 0, 1).applyQuaternion(quaternion),
      shine.halo, calm ? 0 : this.clock,
    );
  }

  /** Leaves the scene and gives back what it has in the graphics card. */
  dispose(): void {
    for (const { pose, meshes } of [this.lantern, ...Object.values(this.weapons)]) {
      pose.removeFromParent();
      meshes[0].geometry.dispose();
      (meshes[0].material as THREE.Material).dispose();
    }
    this.halo.mesh.removeFromParent();
    this.halo.mesh.geometry.dispose();
    this.halo.mesh.material.dispose();
  }

  /** Each of these sets length and front, and returns whether the weapon must be there at once. */
  private espadachim(): boolean {
    const swinging = this.since < SWING + SWING_HOLD;
    if (swinging) {
      const t = Math.min(1, this.since / SWING);
      const turned = this.aim + this.side * SWING_HALF * (1 - 2 * (1 - t) ** 2);
      this.length.set(Math.sin(turned), 0.32 - 0.25 * t, Math.cos(turned)).normalize();
    }
    // The flat of the blade always faces the camera: from the side it would be a line.
    this.front.crossVectors(this.length, TO_CAMERA);
    if (this.front.dot(this.frontBefore) < 0) this.front.negate();
    return swinging;
  }

  private mago(yaw: number): boolean {
    this.front.set(...CROOK).applyAxisAngle(UP, yaw);
    if (this.since >= NOD) return false;
    // The staff leans over whoever the ember goes to, and comes back.
    const lean = 0.65 * Math.sin(Math.PI * Math.min(1, 0.25 + this.since / NOD));
    this.length.x += Math.sin(this.aim) * lean;
    this.length.z += Math.cos(this.aim) * lean;
    this.length.normalize();
    this.front.set(Math.sin(this.aim), 0, Math.cos(this.aim));
    return true;
  }

  private arqueiro(yaw: number, nextAttack: number, dt: number, moving: boolean): boolean {
    // Standing, the string goes with the hand that is seen pulling it.
    const pulling = moving ? this.since < FIGHT && nextAttack > 0 && nextAttack < PULL : this.since < AIMING;
    const pull = moving ? 1 - nextAttack / PULL : THREE.MathUtils.smoothstep(this.since, STRING_TAKEN[0], STRING_TAKEN[1]);
    this.pulled = pulling ? pull : this.since === 0 ? 0 : Math.max(0, this.pulled - dt * 6);
    this.bow.pull(this.pulled);
    if (pulling || this.since < AIM) {
      this.front.set(Math.sin(this.aim), 0, Math.cos(this.aim));
      if (moving) this.weapons.arqueiro.pose.position.addScaledVector(this.front, REACH);
      // Leaning, as archers do, so that the whole curve is seen from the camera.
      this.length.crossVectors(this.front, TO_CAMERA).normalize();
      if (this.length.y < 0) this.length.negate();
      return this.since === 0;
    }
    this.front.crossVectors(this.length, TO_CAMERA);
    if (this.front.x * Math.sin(yaw) + this.front.z * Math.cos(yaw) < 0) this.front.negate();
    return false;
  }
}
