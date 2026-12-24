import * as THREE from 'three';
import type { BossSheet, Sheet } from '../../scripts/bake/layout.mjs';
import openSheet from '../assets/rei-abre.json';
import openPicture from '../assets/rei-abre.webp';
import walkSheet from '../assets/rei-anda.json';
import walkPicture from '../assets/rei-anda.webp';
import sceneSheet from '../assets/rei-cena.json';
import scenePicture from '../assets/rei-cena.webp';
import crownSheet from '../assets/rei-coroa.json';
import crownPicture from '../assets/rei-coroa.webp';
import chargeSheet from '../assets/rei-investe.json';
import chargePicture from '../assets/rei-investe.webp';
import { apply, type Bend, CLOSER, COS, flat, type Load, type Look, once, pictureMesh, Pictures, RADIAN, type Renderer, shadeTexture, SIN, turned, WHOLE } from './bosspicture';
import { type Act, type Face, KING_BEAT, type KingPicture, type KingPose } from './kingacts';
import { TAU } from './shapes';
import { DIRECTIONS, directionIndex, LIFT, loadSheet, type Picture, TILT } from './sprites';

// The Rei made of pictures. There are few of them, because he is large: between one and the next
// the picture itself leans, rolls and squashes as the wardrobe would. His eyes are drawn on it,
// so that they can look, blink and burn, and his crown is loose on his head.

export type KingSheet = 'anda' | 'investe' | 'abre' | 'cena' | 'coroa';
const PICTURES: Record<KingSheet, Picture> = {
  anda: [walkPicture, walkSheet],
  investe: [chargePicture, chargeSheet],
  abre: [openPicture, openSheet],
  cena: [scenePicture, sceneSheet],
  coroa: [crownPicture, crownSheet],
};
const NAMES = Object.keys(PICTURES) as KingSheet[];
export const KING_SHEETS = { anda: walkSheet, investe: chargeSheet, abre: openSheet, cena: sceneSheet } as unknown as Record<Exclude<KingSheet, 'coroa'>, BossSheet>;
const CROWN = crownSheet as Sheet;

/** In which sheet each picture is, and in which column. */
const PLACES = new Map(
  Object.entries(KING_SHEETS).flatMap(([sheet, { names }]) => names.map((name, frame) => [name, { sheet: sheet as keyof typeof KING_SHEETS, frame }] as const)),
);

/**
 * Where a picture is, seen from that direction, and the yaw it was taken at. The one that nobody
 * photographed is the still one.
 */
export function placeOf(picture: KingPicture, direction: number): { sheet: keyof typeof KING_SHEETS; frame: number; row: number; yaw: number } {
  const place = PLACES.get(picture)!;
  const { rows } = KING_SHEETS[place.sheet];
  const away = rows.map((taken) => Math.abs(taken - direction));
  const row = away.indexOf(Math.min(...away));
  return away[row] < 1 ? { ...place, row, yaw: (rows[row] * TAU) / DIRECTIONS } : placeOf('parado', direction);
}

/** How far below the middle of his feet the lowest part of the picture touches the ground, and how high his top is over that. */
const FLOOR = -0.8;
const HEIGHT = 3.4;
/** How far the camera is, more or less (cameraDistance in scene.ts). */
const DISTANCE = 25;
// ---------------------------------------------------------------- his eyes

const glsl = (hex: number) => {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${[r, g, b].map((value) => value.toFixed(4)).join(', ')})`;
};

const FACE = /* glsl */ `
  uniform vec4 lids;  // how open, how angry, how dizzy, how much fire
  uniform vec3 look;  // where the pupils are, and how far the dizzy ones have turned
  varying vec4 vEyes;
  const vec3 INK = ${glsl(0x2a1210)};
  const vec3 ENAMEL = ${glsl(0xfff4dc)};
  const vec3 AGED = ${glsl(0xdcbf8c)};
  const vec3 LID = ${glsl(0x9c5029)};
  const vec3 BRASS = ${glsl(0xf2b83f)};
  const vec3 BRASS_DARK = ${glsl(0x9a5a16)};
  const vec3 EMBER = ${glsl(0xff5a1c)};
  const vec3 SPARK = ${glsl(0xffe45c)};

  /** Size of a pixel of the screen on the plate being drawn. */
  float px;
  float span(vec2 p) { return max(length(dFdx(p)), length(dFdy(p))); }
  float fill(float d) { return clamp(0.5 - d / px, 0.0, 1.0); }
  float capsule(vec2 p, vec2 a, vec2 b) {
    vec2 way = b - a;
    return length(p - a - way * clamp(dot(p - a, way) / dot(way, way), 0.0, 1.0));
  }

  /** p is on the plate: 1 is the edge of the eye. side is 1 for his left eye, and out goes away from his nose. */
  vec3 eye(vec3 under, vec2 p, float side) {
    float r = length(p);
    if (r > 2.2) return under;
    vec2 out_ = vec2(p.x * side, p.y);
    float fire = lids.w;
    under += EMBER * 0.5 * fire * smoothstep(1.7, 0.9, r);
    under = mix(under, INK, fill(r - 1.0));
    vec3 ball = mix(ENAMEL, AGED, smoothstep(0.35, -1.0, p.y) * 0.8 + smoothstep(0.1, 0.95, p.y) * 0.35);
    ball = mix(ball, mix(SPARK, EMBER, smoothstep(0.2, 0.95, r)) * 1.15, fire);
    // The pupil is a keyhole.
    vec2 k = p - look.xy - vec2(-0.08 * side, 0.0);
    float hole = min(length(k - vec2(0.0, 0.14)) - 0.33, max(abs(k.x) - 0.14 - 0.2 * (0.1 - k.y), max(k.y - 0.1, -0.56 - k.y)));
    vec3 seen = mix(ball, INK, fill(hole) * (1.0 - lids.z));
    // Dizzy, a spiral that turns.
    float turn = atan(p.y, p.x * side) / ${TAU.toFixed(5)} + r * 1.7 - look.z;
    float band = abs(fract(turn) - 0.5) * 2.0;
    float edge = px * 3.4;
    seen = mix(seen, INK, smoothstep(0.52 - edge, 0.52 + edge, band) * lids.z * smoothstep(0.02, 0.12, r));
    seen = mix(seen, vec3(1.0), fill(length(k - vec2(-0.15, 0.3)) - 0.13) * (1.0 - lids.z));
    // The lid comes down, straight and tilted by his mood.
    float slope = lids.y * 0.42;
    float shut = smoothstep(0.3, 0.0, lids.x);
    float arc = mix(-0.2, 0.86, lids.x) + (1.0 - shut) * slope * out_.x + shut * 0.5 * (out_.x * out_.x - 0.3);
    vec3 skin = LID * (0.95 + 0.4 * p.y);
    seen = mix(seen, skin * 1.1, shut);
    seen = mix(seen, INK, fill(arc - 0.13 - 0.12 * shut - p.y));
    seen = mix(seen, skin, fill(arc - p.y));
    under = mix(under, seen, fill(r - 0.87));
    // The brow, a brass handle that lost its drawer.
    vec2 b = vec2(out_.x, p.y - 0.98 - 0.16 * max(0.0, lids.x - 0.7) - (side > 0.0 ? 0.0 : 0.07));
    float brow = capsule(b, vec2(-0.86, -0.5 * lids.y), vec2(0.92, 0.42 * lids.y));
    under = mix(under, INK, fill(brow - 0.25));
    return mix(under, mix(BRASS_DARK, BRASS, smoothstep(-0.16, 0.1, b.y - lids.y * 0.45 * b.x)), fill(brow - 0.15));
  }
`;

/** He bends as a wardrobe with a crown on top, and his eyes are painted on him. */
const BODY = {
  floor: FLOOR, height: HEIGHT, weigh: 'high * high', rows: 10,
  uniforms: {
    eyes: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, // from the picture to the plate of each eye
    lids: { value: new THREE.Vector4() },
    look: { value: new THREE.Vector3() },
  },
  vertex: {
    head: 'uniform vec3 eyes[4]; varying vec4 vEyes;',
    main: 'vEyes = vec4(dot(eyes[0], p), dot(eyes[1], p), dot(eyes[2], p), dot(eyes[3], p));',
  },
  fragment: {
    head: FACE,
    first: 'vec2 spans = vec2(span(vEyes.xy), span(vEyes.zw));',
    main: 'px = spans.x; color = eye(color, vEyes.xy, 1.0); px = spans.y; color = eye(color, vEyes.zw, -1.0);',
  },
} satisfies Bend<Record<string, THREE.IUniform>>;
const HEADGEAR: Bend<Record<string, THREE.IUniform>> = { floor: FLOOR, height: HEIGHT, weigh: '0.0' };

// ---------------------------------------------------------------- the picture that bends

/**
 * The map that gives a picture the angles it still lacks: each point of it moves as if it were
 * right above his feet, on something that turns around pivot. Two rows, for right and up.
 */
export function pullOf(act: Act, tilts: number[], yaw: number): [THREE.Vector3Tuple, THREE.Vector3Tuple] {
  const [lean, roll, twist] = [act.lean - tilts[0], act.roll - tilts[1], act.twist - tilts[2]].map((degrees) => degrees * RADIAN);
  const { tall } = act;
  const wide = 1 / Math.sqrt(tall);
  const [px, pz] = turned(...act.pivot, yaw);
  // The axis of the turn, in the world.
  const [leanX, leanZ] = turned(lean, 0, yaw);
  const [rollX, rollZ] = turned(0, roll, yaw);
  const [wx, wy, wz] = [leanX + rollX, twist, leanZ + rollZ];
  // Squashed, a point (x, y) is wide * x to the right of his feet and climb * y + ground over the ground.
  const [climb, ground] = [tall / COS, (-FLOOR * tall) / COS];
  return [
    [wide, -wz * climb, -wz * ground - wy * pz],
    [
      wide * (wz * COS + wy * SIN),
      tall - wx * climb * SIN,
      FLOOR * (wide - tall) + (wx * pz - wz * px) * COS - (wx * ground + wy * px) * SIN,
    ],
  ];
}

/** How far to his left the pupils go, so that he looks to yaw from a picture taken at another one. */
export const glance = (yaw: number, taken: number) => THREE.MathUtils.clamp(Math.sin(yaw - taken) * 0.5, -0.3, 0.3);

/** The rows that take a point of the picture to the plate of an eye, where its edges are 1. Null when it is seen from behind. */
export function eyeOf(plate: number[], yaw: number): [THREE.Vector3Tuple, THREE.Vector3Tuple] | null {
  const [mx, my] = flat(plate[0], plate[1], plate[2], yaw);
  const [ax, ay] = flat(plate[3], plate[4], plate[5], yaw);
  const [bx, by] = flat(plate[6], plate[7], plate[8], yaw);
  const area = ax * by - ay * bx;
  const whole = Math.hypot(plate[3], plate[4], plate[5]) * Math.hypot(plate[6], plate[7], plate[8]);
  if (Math.cos(yaw) < -0.5 || area < 0.14 * whole) return null;
  return [
    [by / area, -bx / area, (bx * my - by * mx) / area],
    [-ay / area, ax / area, (ay * mx - ax * my) / area],
  ];
}

// ---------------------------------------------------------------- the crown

const GRAVITY = 27;
/** The farthest that it gets from his head while he falls from the sky. */
const FARTHEST = 2.6;
const TICK = 1 / 120;
/** Degrees that the crown nods in each group of its pictures, and how many of them there are in half a turn. */
const NOD = 22;
const TURNS = 4;

/** The crown is loose: it jumps when he lands, slides when he leans and rolls away when he falls. */
class LooseCrown {
  /** The middle of its rim, in the world. */
  readonly at = new THREE.Vector3();
  /** Radians it nods towards the camera, and falls to the left of the screen. */
  nod = 0;
  fall = 0;
  /** Its own turn, when it rolls on the ground. */
  turn = 0;
  private speed = 0;
  private readonly swing = { nod: 0, fall: 0 };
  private readonly before = new THREE.Vector3();
  private away: THREE.Vector3 | undefined;
  private worn = false;

  /** Whether it already left his head. */
  get gone(): boolean {
    return this.away !== undefined;
  }

  /** A new head, and it is on it. */
  take(): void {
    this.worn = false;
    this.away = undefined;
    this.turn = this.speed = this.swing.nod = this.swing.fall = 0;
  }

  /** On his head: seat is where it should be, and nod and fall how his head is. */
  follow(seat: THREE.Vector3, nod: number, fall: number, dt: number): void {
    if (!this.worn) {
      this.worn = true;
      this.at.copy(seat);
      this.before.copy(seat);
      [this.nod, this.fall] = [nod, fall];
    }
    const seconds = Math.min(dt, 0.25);
    const ticks = Math.ceil(seconds / TICK);
    const climb = seconds > 0 ? THREE.MathUtils.clamp((seat.y - this.before.y) / seconds, -60, 9) : 0;
    let y = this.at.y;
    for (let i = 1; i <= ticks; i++) {
      const h = seconds / ticks;
      const head = THREE.MathUtils.lerp(this.before.y, seat.y, i / ticks);
      this.speed -= GRAVITY * h;
      y += this.speed * h;
      if (y <= head) {
        const knock = climb - this.speed;
        y = head;
        // It leaves with his head, but he does not throw it into the air.
        this.speed = Math.min(climb, 2) + (knock > 2.5 ? Math.min(3.6, knock * 0.2) : 0);
        if (knock > 2.5) this.swing.fall += (this.fall > fall ? 1 : -1) * Math.min(2.4, knock * 0.2);
      } else if (y > head + FARTHEST) {
        y = head + FARTHEST;
        this.speed = Math.min(this.speed, climb);
      }
      for (const [angle, to] of [['nod', nod], ['fall', fall]] as const) {
        this.swing[angle] += ((to - this[angle]) * 210 - this.swing[angle] * 11) * h;
        this[angle] += this.swing[angle] * h;
      }
    }
    this.at.set(seat.x, seconds > 0 ? y : this.at.y, seat.z);
    this.before.copy(seat);
  }

  /** It flies off his head and rolls on the ground until it stops. */
  fly(dt: number): void {
    this.away ??= new THREE.Vector3(1.9, 12, 1.4);
    const { away, at } = this;
    for (let left = Math.min(dt, 0.25); left > 0; left -= TICK) {
      const h = Math.min(left, TICK);
      away.y -= GRAVITY * h;
      at.addScaledVector(away, h);
      const onGround = at.y <= 0.02;
      if (onGround) {
        at.y = 0.02;
        away.y = away.y < -2 ? -away.y * 0.42 : 0;
        away.x *= 1 - (away.y > 0 ? 0.35 : 4 * h);
        away.z *= 1 - (away.y > 0 ? 0.35 : 4 * h);
      }
      const pace = Math.hypot(away.x, away.z);
      this.turn += pace * h * 1.6;
      const lying = onGround && away.y === 0;
      this.fall += ((lying ? -0.2 : -0.42 * Math.sin(this.turn * 1.4)) - this.fall) * Math.min(1, h * 9);
      this.nod += ((lying ? 0.3 : 0.4 * Math.cos(this.turn * 1.4)) - this.nod) * Math.min(1, h * 9);
    }
  }
}

// ---------------------------------------------------------------- moths

const MOTHS = 3;

/** Two wings that meet on x = 0, with a dark edge. */
function mothGeometry(): THREE.BufferGeometry {
  const wing = [[0, 0.1], [0.3, 0.36], [0.56, 0.3], [0.5, 0], [0.32, -0.34], [0.1, -0.3], [0, -0.16]];
  const [at, colours] = [[] as number[], [] as number[]];
  const fan = (points: number[][], z: number, colour: number) => {
    const { r, g, b } = new THREE.Color(colour);
    for (const side of [-1, 1]) {
      for (let i = 1; i + 1 < points.length; i++) for (const [x, y] of [points[0], points[i], points[i + 1]]) {
        at.push(x * side, y, z);
        colours.push(r, g, b);
      }
    }
  };
  const around = (x: number, y: number, scale: number) => wing.map(([wx, wy]) => [x + (wx - x) * scale, y + (wy - y) * scale]);
  fan(around(0.25, 0, 1.28), 0, 0x3a1f16);
  fan(wing, 0.01, 0xf3e4bd);
  fan(around(0.36, 0.14, 0.34), 0.02, 0xa8683a);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

// ---------------------------------------------------------------- him

const loadPicture = once((name: KingSheet) => loadSheet(PICTURES[name]));

export class KingSprite {
  /** The top of the crown, in the world. */
  readonly top = new THREE.Vector3();
  /** Where he faces in the picture that is there. */
  yaw = 0;
  private readonly pictures: Pictures<KingSheet>;
  private readonly body: ReturnType<typeof pictureMesh<(typeof BODY)['uniforms']>>;
  private readonly crown: ReturnType<typeof pictureMesh>;
  private readonly loose = new LooseCrown();
  private readonly shades: THREE.Mesh[];
  private readonly moths: THREE.InstancedMesh;
  private direction = -1;
  private picture: KingPicture | undefined;
  private clock = 0;
  /** The first drawing prepares the shaders, and that must not happen in the fight. */
  private warm = false;

  constructor(scene: THREE.Scene, renderer: Renderer, load: Load<KingSheet> = loadPicture, private readonly look: Look = WHOLE) {
    this.pictures = new Pictures('Rei', NAMES, renderer, load);
    const antialiased = renderer.getContext?.().getContextAttributes()?.antialias ?? false;
    this.body = pictureMesh(scene, KING_SHEETS.anda, antialiased, BODY);
    this.crown = pictureMesh(scene, CROWN, antialiased, HEADGEAR);
    for (const { uniforms } of [this.body, this.crown]) uniforms.size.value = look.size;
    const shade = new THREE.MeshBasicMaterial({ color: 0x16382c, map: shadeTexture(), transparent: true, opacity: 0.5, depthWrite: false });
    this.shades = [0, 1].map(() => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade);
      mesh.renderOrder = 1;
      scene.add(mesh);
      return mesh;
    });
    this.moths = new THREE.InstancedMesh(mothGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: false }), MOTHS);
    this.moths.frustumCulled = false;
    this.moths.renderOrder = 2;
    scene.add(this.moths);
    this.hide();
  }

  private get ready(): boolean {
    return this.pictures.ready;
  }

  /** Once in each drawing, for as long as he is needed. */
  bring(dt: number): void {
    this.pictures.bring(dt);
  }

  hide(): void {
    for (const mesh of [this.body.mesh, this.crown.mesh, this.moths, ...this.shades]) mesh.visible = false;
    if (!this.ready || this.warm) return;
    this.warm = true;
    for (const { mesh, uniforms } of [this.body, this.crown]) {
      uniforms.map.value = this.pictures.textures.anda!;
      uniforms.pullX.value.set(0, 0, 0);
      uniforms.pullY.value.set(0, 0, 0);
      mesh.visible = true;
    }
    this.moths.visible = true;
    for (let i = 0; i < MOTHS; i++) this.moths.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
    this.moths.instanceMatrix.needsUpdate = true;
  }

  /** Forgets him, and leaves his pictures. */
  release(): void {
    this.pictures.release();
    this.forget();
    this.warm = false;
    this.hide();
  }

  forget(): void {
    this.direction = -1;
    this.picture = undefined;
    this.loose.take();
  }

  /** Returns whether his pictures are there. Without them there is only his shadow. */
  draw(pose: KingPose, act: Act, dt: number): boolean {
    this.clock += dt;
    const { clock, body, loose, pictures: { textures } } = this;
    if (!this.ready) {
      this.drawShades(pose, act, act.front ? 0 : pose.yaw, false);
      return false;
    }
    // He turns when nobody can tell: with a foot in the air, or when the picture changes anyway.
    const wanted = act.front ? 0 : directionIndex(pose.yaw, this.direction);
    if (this.direction < 0 || act.front || act.turns || act.picture !== this.picture) this.direction = wanted;
    this.picture = act.picture;
    const { sheet: name, frame, row, yaw } = placeOf(act.picture, this.direction);
    this.yaw = yaw;
    const sheet = KING_SHEETS[name];
    const [pullX, pullY] = pullOf({ ...act, tall: act.tall * (1 - 0.045 * pose.flash) }, sheet.tilts[frame], yaw);
    const lateX = turned(...act.late, yaw);

    const { uniforms } = body;
    const trembling = act.shake * Math.sin(clock * 83);
    uniforms.ground.value.set(pose.x + trembling, pose.high + act.hop, pose.z);
    uniforms.frame.value.set(sheet.unitsPerFrame, sheet.anchor.x, sheet.anchor.y);
    uniforms.cell.value.set(frame / sheet.frames, row / sheet.directions, 1 / sheet.frames, 1 / sheet.directions);
    uniforms.map.value = textures[name]!;
    uniforms.pullX.value.set(...pullX);
    uniforms.pullY.value.set(...pullY);
    uniforms.late.value.set(lateX[0], -lateX[1] * SIN);
    // Defeated, there are no more marks, and the creatures walk over what is left of him.
    uniforms.closer.value = pose.move === 'fim' ? LIFT : CLOSER;
    this.paint(uniforms, pose, act);
    this.lookAround(act.face, sheet.eyes[frame], yaw, act.front ? 0 : glance(pose.yaw, yaw));
    body.mesh.visible = true;

    // The seat goes where the picture takes it.
    const seat = sheet.seats[frame];
    const [sx, sy] = flat(seat[0], seat[1], seat[2], yaw);
    const high = Math.min(1.1, (sy - FLOOR) / HEIGHT) ** 2;
    const { size } = this.look;
    const [cx, cy] = [(apply(pullX, sx, sy) + lateX[0] * high) * size, (apply(pullY, sx, sy) - lateX[1] * SIN * high) * size];
    const [lean, roll] = [act.lean - sheet.tilts[frame][0] + act.slip[0], act.roll - sheet.tilts[frame][1] + act.slip[1]].map((a) => a * RADIAN);
    const [right, near] = turned(seat[3], seat[5], yaw);
    const [leanX, leanZ] = turned(0, lean, yaw);
    const [rollX, rollZ] = turned(-roll, 0, yaw);
    const where = SEAT.set(pose.x + trembling + cx, pose.high + act.hop + cy / COS, pose.z);
    const thrown = pose.move === 'fim' && pose.progress >= KING_BEAT.fim;
    if (!loose.gone) loose.follow(where, near + leanZ + rollZ, -(right + leanX + rollX), dt);
    if (thrown) loose.fly(dt);
    this.drawCrown(pose, act);
    this.drawShades(pose, act, yaw, thrown);
    return true;
  }

  private paint(uniforms: ReturnType<typeof pictureMesh>['uniforms'], { rage, flash }: KingPose, act: Act): void {
    // Rage goes and comes under the varnish.
    const heat = rage && act.face.fire > 0 ? 0.55 + 0.45 * Math.sin(this.clock * 5) : 0;
    uniforms.tint.value.setRGB(1 + 0.22 * heat, 1 - 0.07 * heat, 1 - 0.12 * heat).multiply(this.look.tint);
    uniforms.flash.value = flash * 0.5;
    uniforms.shown.value = act.shown;
  }

  private lookAround(face: Face, plates: number[], yaw: number, aside: number): void {
    const { eyes, lids, look } = this.body.uniforms;
    [plates.slice(0, 9), plates.slice(9)].forEach((plate, i) => {
      const rows = eyeOf(plate, yaw);
      // Far from the plate there is no eye to draw.
      eyes.value[i * 2].set(...(rows?.[0] ?? [0, 0, 9]));
      eyes.value[i * 2 + 1].set(...(rows?.[1] ?? [0, 0, 9]));
    });
    lids.value.set(face.lids, face.frown, face.dizzy, face.fire);
    look.value.set(face.look[0] + aside, face.look[1], (this.clock * 1.6) % 1);
  }

  private drawCrown(pose: KingPose, act: Act): void {
    const { uniforms, mesh } = this.crown;
    const { at, nod, fall, turn } = this.loose;
    // The closest picture nods almost as much, and what is left is a little squash.
    const group = Math.min(1, Math.max(-1, Math.round(nod / (NOD * RADIAN))));
    const left = Math.min(0.3, Math.max(-0.3, nod - group * NOD * RADIAN));
    const quarter = (((this.direction + Math.round(turn / (TAU / 8))) % TURNS) + TURNS) % TURNS;
    const tall = 1 + left * 0.35;
    const [s, c] = [Math.sin(fall), Math.cos(fall)];
    // On the same plane as the picture of him: any nearer, it would look larger than his head.
    const ground = this.body.uniforms.ground.value;
    const [right, up] = [at.x - ground.x, (at.y - ground.y) * COS - (at.z - ground.z) * SIN];
    uniforms.map.value = this.pictures.textures.coroa!;
    uniforms.frame.value.set(CROWN.unitsPerFrame, CROWN.anchor.x, CROWN.anchor.y);
    uniforms.cell.value.set(((group + 1) * TURNS + quarter) / CROWN.frames, 0, 1 / CROWN.frames, 1);
    // The shader makes all of it smaller, and where it is already counts that.
    const { size } = this.look;
    uniforms.pullX.value.set(c, -s * tall, right / size);
    uniforms.pullY.value.set(s, c * tall, up / size);
    uniforms.ground.value.copy(ground);
    uniforms.closer.value = this.body.uniforms.closer.value + 0.6;
    this.paint(uniforms, pose, act);
    mesh.visible = true;
    // Where the top is seen, as a point that stands over him: things drawn there are nearer the camera.
    const top = up + 1.1 * size;
    this.top.set(at.x, ground.y + (top * DISTANCE) / (DISTANCE * COS + top * SIN), ground.z);
    this.drawMoths(act, right, up);
  }

  private drawShades({ x, z, high }: KingPose, act: Act, yaw: number, thrown: boolean): void {
    const [his, its] = this.shades;
    // The higher he is, the smaller and the farther from him, away from the sun.
    const near = Math.max(0.2, 1 - high / 15) * act.shown;
    his.visible = near > 0.05;
    his.position.set(x + 0.4 + high * 0.04, 0.05, z - 0.3 - high * 0.03);
    his.rotation.y = yaw;
    his.scale.set(5.2 * near * this.look.size, 1, 4.2 * near * this.look.size);
    const { at } = this.loose;
    const low = Math.max(0, 1 - at.y / 6) * act.shown;
    its.visible = thrown && low > 0.05;
    its.position.set(at.x + 0.15 + at.y * 0.2, 0.055, at.z - 0.1 - at.y * 0.15);
    its.scale.set(2.9 * low * this.look.size, 1, 2.2 * low * this.look.size);
  }

  /** They were asleep in the wool, and now they go around the crown, which is at that point of the picture. */
  private drawMoths(act: Act, right: number, up: number): void {
    this.moths.visible = act.face.dizzy > 0;
    if (!this.moths.visible) return;
    const { clock, look: { size } } = this;
    const { x, y, z } = this.body.uniforms.ground.value;
    for (let i = 0; i < MOTHS; i++) {
      const round = clock * 3.1 + (i / MOTHS) * TAU;
      const [aside, above] = [right + Math.cos(round) * 1.8 * size, up + (0.75 + Math.sin(round) * 0.75 + 0.12 * Math.sin(clock * 9 + i * 2)) * size];
      MOTH.position.set(x + aside, y + above * COS, z - above * SIN);
      MOTH.rotation.set(-TILT, 0, -0.5 * Math.cos(round) + 0.25 * Math.sin(clock * 9 + i));
      MOTH.scale.set(0.46 * (0.25 + 0.75 * Math.abs(Math.cos(clock * 17 + i))), 0.46, 0.46);
      MOTH.updateMatrix();
      this.moths.setMatrixAt(i, MOTH.matrix);
    }
    this.moths.instanceMatrix.needsUpdate = true;
  }
}

const SEAT = new THREE.Vector3();
const MOTH = new THREE.Object3D();
