import * as THREE from 'three';
import type { Sheet } from '../../scripts/bake/layout.mjs';
import { INSET, LIFT, type SheetArt, TILT, unpack } from './sprites';

// What a boss made of pictures needs, whoever it is: its sheets on the graphics card only while it is
// needed, and a square with one of them that leans, squashes and bends between one picture and the next.

export const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];
export const RADIAN = Math.PI / 180;
/** Units nearer than it is: the marks on the ground are pulled too, to reach the knees of the creatures (WADE in marks.ts), but not its own. */
export const CLOSER = LIFT + 0.75;
/** Seconds without asking again for pictures that did not arrive. */
const PATIENCE = 3;

export type Renderer = { initTexture(texture: THREE.Texture): void; getContext?(): { getContextAttributes(): WebGLContextAttributes | null } };
export type Load<Name extends string> = (name: Name) => Promise<SheetArt>;

/** How a boss that came back is told from the one it was: its size next to it, and the light on it. */
export type Look = { size: number; tint: THREE.Color };
export const WHOLE: Look = { size: 1, tint: new THREE.Color(1, 1, 1) };

/** The pictures of a boss are read once, for it and for what it comes back as. One that failed is asked for again. */
export function once<Name extends string>(load: Load<Name>): Load<Name> {
  const read = new Map<Name, Promise<SheetArt>>();
  return (name) => {
    let art = read.get(name);
    if (!art) {
      art = load(name);
      read.set(name, art);
      art.catch(() => read.delete(name));
    }
    return art;
  };
}

/** The pictures of a boss take some 30 MB of the graphics card, so they are there only while it is needed. */
export class Pictures<Name extends string> {
  readonly textures: Partial<Record<Name, THREE.Texture>> = {};
  private readonly here = new Set<Name>();
  /** Unpacked, on their way to the graphics card, one in each drawing. */
  private queue: Name[] = [];
  private wanted = false;
  private patience = 0;

  constructor(
    private readonly who: string,
    private readonly names: readonly Name[],
    private readonly renderer: Renderer,
    private readonly load: Load<Name>,
  ) {}

  get ready(): boolean {
    return this.here.size === this.names.length;
  }

  /** Once in each drawing, for as long as it is needed. */
  bring(dt: number): void {
    this.patience -= dt;
    if (!this.wanted && this.patience <= 0) {
      this.wanted = true;
      void this.fetch();
    }
    const next = this.queue.shift();
    if (!next) return;
    this.renderer.initTexture(this.textures[next]!);
    this.here.add(next);
  }

  /** Gives the memory back. */
  release(): void {
    for (const name of this.here) this.textures[name]!.dispose();
    this.here.clear();
    this.queue = [];
    this.wanted = false;
  }

  private async fetch(): Promise<void> {
    try {
      for (const name of this.names) {
        const texture = (this.textures[name] ??= (await this.load(name)).texture);
        // Never seen much smaller than they are, and mipmaps would be a third more to send.
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        await unpack(texture)?.catch(() => {}); // the graphics card will unpack it
        if (!this.wanted) return;
        if (!this.queue.includes(name) && !this.here.has(name)) this.queue.push(name);
      }
    } catch (error) {
      this.wanted = false;
      this.patience = PATIENCE;
      console.warn(`${this.who} fora do ar, segue a forma:`, error);
    }
  }
}

/** How a picture bends, and what else is painted on it. */
export type Bend<Uniforms extends Record<string, THREE.IUniform>> = {
  /** How far below the middle of its feet the lowest part of the picture touches the ground, and how high its top is over that. */
  floor: number;
  height: number;
  /** GLSL: how much of the lag of its top a point has. high goes from 0, on the ground, to 1.1. */
  weigh: string;
  /** Rows of points: one is enough for a picture that does not bend. */
  rows?: number;
  uniforms?: Uniforms;
  /** GLSL of each shader: what it declares, and what it does. */
  vertex?: { head: string; main: string };
  fragment?: { head: string; first: string; main: string };
};

const vertexOf = ({ floor, height, weigh, vertex }: Bend<Record<string, THREE.IUniform>>) => /* glsl */ `
  uniform vec3 ground;       // the point under it, in the world
  uniform vec3 frame;        // units across a picture, and where that point is in it
  uniform vec4 cell;         // corner of the picture in the sheet, and its size there
  uniform vec3 pullX, pullY; // where each point of the picture goes
  uniform vec2 late;         // how far the top still has to go
  uniform float closer;
  uniform float size;        // how big it is, next to the boss itself
  varying vec2 vUv;
  ${vertex?.head ?? ''}
  #include <fog_pars_vertex>
  void main() {
    vUv = cell.xy + uv * cell.zw;
    vec3 p = vec3((uv.x - frame.y) * frame.x, (frame.z - uv.y) * frame.x, 1.0);
    ${vertex?.main ?? ''}
    vec2 at = vec2(dot(pullX, p), dot(pullY, p));
    float high = clamp((p.y - ${floor.toFixed(2)}) / ${height.toFixed(2)}, 0.0, 1.1);
    at += late * ${weigh};
    at *= size;
    vec4 mvPosition = viewMatrix * vec4(ground, 1.0);
    mvPosition.xy += at;
    gl_Position = projectionMatrix * mvPosition;
    // Flat to the camera, with the depth of something that stands on the ground, like the creatures.
    float nearer = at.y > 0.0 ? at.y * ${(SIN / COS).toFixed(4)} : -at.y * ${(COS / SIN).toFixed(4)};
    vec4 standing = projectionMatrix * (mvPosition + vec4(0.0, 0.0, nearer + closer, 0.0));
    gl_Position.z = standing.z / standing.w * gl_Position.w;
    #include <fog_vertex>
  }
`;

const fragmentOf = ({ fragment }: Bend<Record<string, THREE.IUniform>>) => /* glsl */ `
  uniform sampler2D map;
  uniform vec3 tint;
  uniform float flash;
  uniform float shown;
  varying vec2 vUv;
  #include <common>
  #include <fog_pars_fragment>
  ${fragment?.head ?? ''}
  void main() {
    ${fragment?.first ?? ''}
    vec4 texel = texture2D(map, vUv);
    // It leaves as dust, one grain after the other.
    float grain = shown < 1.0 ? fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) : 0.0;
    #ifdef ALPHA_TO_COVERAGE
      texel.a = (texel.a - 0.5) / max(fwidth(texel.a), 0.0001) + 0.5;
      texel.a = min(texel.a, 1.0) * clamp(shown * 1.6 - grain * 0.6, 0.0, 1.0);
      if (texel.a <= 0.0) discard;
    #else
      if (texel.a < 0.5 || grain > shown) discard;
    #endif
    vec3 color = texel.rgb * tint;
    ${fragment?.main ?? ''}
    // A hit lights it up, and its dark lines stay dark.
    gl_FragColor = vec4(color + flash * (0.16 + 1.5 * color), min(texel.a, 1.0));
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** A square with enough points in it to bend. Its uv goes from 0 to 1 over a picture, from the top. */
function pictureGeometry(frame: number, rows: number): THREE.BufferGeometry {
  const inset = INSET / frame;
  const geometry = new THREE.PlaneGeometry(1, 1, 1, rows);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, inset + uv.getX(i) * (1 - 2 * inset), inset + (1 - uv.getY(i)) * (1 - 2 * inset));
  return geometry;
}

export function pictureMesh<Uniforms extends Record<string, THREE.IUniform>>(scene: THREE.Scene, sheet: Sheet, antialiased: boolean, bend: Bend<Uniforms>) {
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    map: { value: null as THREE.Texture | null },
    tint: { value: new THREE.Color(1, 1, 1) },
    flash: { value: 0 },
    shown: { value: 1 },
    ground: { value: new THREE.Vector3() },
    frame: { value: new THREE.Vector3() },
    cell: { value: new THREE.Vector4() },
    pullX: { value: new THREE.Vector3() },
    pullY: { value: new THREE.Vector3() },
    late: { value: new THREE.Vector2() },
    closer: { value: CLOSER },
    size: { value: 1 },
    ...bend.uniforms!,
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: vertexOf(bend),
    fragmentShader: fragmentOf(bend),
    uniforms,
    fog: true,
    // As the creatures: cut out by alpha, with depth and without sorting.
    alphaToCoverage: antialiased,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(pictureGeometry(sheet.frame, bend.rows ?? 1), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, uniforms };
}

/** A direction of the model, x to its left and z ahead, in the world. */
export const turned = (x: number, z: number, yaw: number) => [x * Math.cos(yaw) + z * Math.sin(yaw), z * Math.cos(yaw) - x * Math.sin(yaw)];

/** Where a point around it is on the picture: to the right and up. y is how high it is. */
export const flat = (x: number, y: number, z: number, yaw: number): [number, number] => {
  const [right, near] = turned(x, z, yaw);
  return [right, y * COS - near * SIN];
};

/** Where a point of the picture goes, by one of the two rows of a map. */
export const apply = (row: THREE.Vector3Tuple, x: number, y: number) => row[0] * x + row[1] * y + row[2];

/** A soft square with round corners, dark in the middle: the shadow of something large. */
export function shadeTexture(): THREE.DataTexture {
  const SIDE = 32;
  const data = new Uint8Array(SIDE * SIDE * 4).fill(255);
  for (let i = 0; i < SIDE * SIDE; i++) {
    const [x, y] = [(i % SIDE) + 0.5, Math.floor(i / SIDE) + 0.5].map((v) => Math.abs((v / SIDE) * 2 - 1));
    const out = Math.hypot(Math.max(0, x - 0.4), Math.max(0, y - 0.4)) / 0.6;
    data[i * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(out, 0.1, 1));
  }
  const texture = new THREE.DataTexture(data, SIDE, SIDE);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
