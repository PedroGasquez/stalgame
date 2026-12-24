import * as THREE from 'three';
import { WARM } from './villagebuild';
import { TILT } from './sprites';

// The end of an afternoon that never ends: a low golden sun on the left, violet shadows that go far,
// and lamps already lit. The sun is seen from a map of what it reaches, drawn once when the village
// opens, because nothing there changes place.

const glsl = (n: number) => n.toFixed(4);
const vec = (color: THREE.Color | THREE.Vector3) => `vec3(${color.toArray().map((n) => glsl(n as number)).join(', ')})`;

/** Towards the sun: on the same side as in the field, and lower. */
export const LOW_SUN = new THREE.Vector3(-9, 6.5, 5).normalize();
const SUNLIGHT = new THREE.Color(1.5, 0.94, 0.3);
const SKY = new THREE.Color(0.4, 0.375, 0.53);
/** What the ground sends back. */
const BOUNCE = new THREE.Color(0.42, 0.3, 0.27);
const FIRE = new THREE.Color(1.5, 0.72, 0.2);
/** The air far away, and what is behind everything. */
export const EVENING = 0xf0dcae;

/** The hour over the pictures of who walks here, which were made in the light of the field. */
export const HOUR = { sun: new THREE.Color(1.08, 0.97, 0.82), shade: new THREE.Color(0.74, 0.7, 0.86), fire: new THREE.Color(0.5, 0.24, 0.06) };

export type VillageUniforms = {
  time: THREE.IUniform<number>;
  weaves: THREE.IUniform<THREE.Texture | null>;
  /** What the sun reaches, and where each point of the village is on it. */
  sunMap: THREE.IUniform<THREE.Texture | null>;
  sunView: THREE.IUniform<THREE.Matrix4>;
  /** How far the lamps and the fire shine, from 0 to 1. */
  glow: THREE.IUniform<number>;
  /** How much things move by themselves, from 0 to 1. */
  wind: THREE.IUniform<number>;
  /** How hot the forge burns: 1 at rest. */
  forge: THREE.IUniform<number>;
  /** The middle of the hero. */
  hero: THREE.IUniform<THREE.Vector3>;
};

export const createUniforms = (): VillageUniforms => ({
  time: { value: 0 }, weaves: { value: null }, sunMap: { value: null }, sunView: { value: new THREE.Matrix4() },
  glow: { value: 1 }, wind: { value: 1 }, forge: { value: 1 }, hero: { value: new THREE.Vector3(0, 0, 99) },
});

const COMMON = /* glsl */ `
  uniform float time;
  uniform float glow;
  uniform float wind;
  uniform float forge;
  /** From the screen to the numbers of light. */
  vec3 toLight(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;

const SUN_VERTEX = /* glsl */ `
  uniform mat4 sunView;
  varying vec3 vSunAt;
  /** A little out of the surface, or it would shade itself. */
  void findSun(vec3 p, vec3 n) { vSunAt = (sunView * vec4(p + n * 0.05, 1.0)).xyz; }
`;
const SUN_SIZE = 1536;
const SUN_FRAGMENT = /* glsl */ `
  uniform sampler2DShadow sunMap;
  varying vec3 vSunAt;
  /** Four looks around, each of them already soft. */
  float sunHere() {
    const vec2 d = vec2(1.6, 0.6) / ${glsl(SUN_SIZE)};
    return 0.25 * (texture(sunMap, vSunAt + vec3(d, 0.0)) + texture(sunMap, vSunAt - vec3(d, 0.0))
      + texture(sunMap, vSunAt + vec3(-d.y, d.x, 0.0)) + texture(sunMap, vSunAt + vec3(d.y, -d.x, 0.0)));
  }
`;

const FINISH = /* glsl */ `
  #include <colorspace_fragment>
  #include <fog_fragment>
`;

const material = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, settings: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uniforms),
    vertexShader, fragmentShader, fog: true, ...settings,
  });

/** What comes between the eye and the hero opens around him, with a soft edge of points. */
const OPENING = /* glsl */ `
  vec3 eye = normalize(cameraPosition - hero);
  vec3 off = vPlace - hero;
  float ahead = dot(off, eye);
  if (ahead > 0.5) {
    off -= eye * ahead;
    float around = length(vec2(off.x * 1.5, length(off.yz)));
    float point = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (smoothstep(0.85, 1.35, around) <= point) discard;
  }
`;

/** Houses and things (villagebuild.ts). opens is for what stands where the hero can pass behind. */
export const buildMaterial = (shared: VillageUniforms, opens = false) => material(
  shared,
  /* glsl */ `
    attribute vec4 dye;   // colour, and its own light
    attribute vec4 print; // colour of what is printed, and shine
    attribute vec4 kind;  // weave, wind, warm light, and whether it is a cloth seen from both sides
    varying vec2 vUv;
    varying vec3 vDye;
    varying vec3 vPrint;
    varying vec3 vSky;
    varying vec4 vLit; // sun, warm light, shine, how much it faces between the sun and the eye
    varying float vGlow;
    varying vec3 vPlace;
    flat varying float vWeave;
    #include <fog_pars_vertex>
    ${COMMON}
    ${SUN_VERTEX}
    void main() {
      vUv = uv;
      vPlace = position;
      vDye = toLight(dye.rgb);
      vPrint = toLight(print.rgb);
      vGlow = dye.a;
      vWeave = kind.x;
      vec3 p = position;
      float moved = kind.y / 510.0 * wind;
      p.x += moved * (sin(time * 1.9 + p.x * 1.3 + p.y * 2.0) + 0.5 * sin(time * 3.7 + p.z * 2.1 + p.y));
      p.z += moved * 0.8 * cos(time * 1.6 + p.x * 1.7 + p.y * 1.5);
      float sun = dot(normal, ${vec(LOW_SUN)});
      sun = kind.w > 0.0 ? 0.35 + 0.55 * abs(sun) : max(0.0, sun);
      vSky = mix(${vec(BOUNCE)}, ${vec(SKY)}, 0.5 + 0.5 * normal.y);
      // Near the ground less of the sky is seen.
      vSky *= mix(0.72, 1.0, smoothstep(0.0, 0.9, p.y));
      float flicker = 1.0 + 0.10 * sin(time * 7.3 + p.x) + 0.07 * sin(time * 11.9 + p.z * 2.0);
      vLit = vec4(sun, kind.z / ${glsl(WARM)} * flicker, print.a, dot(normal, ${vec(LOW_SUN.clone().add(new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT))).normalize())}));
      findSun(position, normal);
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  /* glsl */ `
    uniform mediump sampler2DArray weaves;
    varying vec2 vUv;
    varying vec3 vDye;
    varying vec3 vPrint;
    varying vec3 vSky;
    varying vec4 vLit;
    varying float vGlow;
    varying vec3 vPlace;
    flat varying float vWeave;
    uniform vec3 hero;
    #include <fog_pars_fragment>
    ${COMMON}
    ${SUN_FRAGMENT}
    void main() {
      ${opens ? OPENING : ''}
      vec2 stuff = texture(weaves, vec3(vUv, vWeave)).rg;
      vec3 own = mix(vDye, vPrint, stuff.r) * (0.5 + stuff.g);
      float reached = sunHere();
      vec3 light = vSky + ${vec(SUNLIGHT)} * vLit.x * reached + ${vec(FIRE)} * vLit.y * mix(0.45, 1.0, glow);
      vec3 color = own * mix(light, vec3(mix(0.8, 1.12, glow)), vGlow);
      if (vLit.z > 0.0) color += ${vec(SUNLIGHT)} * vLit.z * pow(max(0.0, vLit.w), 34.0) * (0.12 + 0.88 * reached);
      gl_FragColor = vec4(color, 1.0);
      ${FINISH}
    }
  `,
  { side: THREE.DoubleSide },
);

/** The ground of cloth (villageground.ts): each piece is puffed between its seams and has a running stitch. */
export const quiltMaterial = (shared: VillageUniforms) => material(
  shared,
  /* glsl */ `
    attribute vec4 dye;   // colour, and how puffed it is
    attribute vec4 print; // colour of the print, and how much of the stitches is seen
    attribute vec4 kind;  // weave, warm light
    attribute vec4 piece; // units from two of its sides, and from one side to the other
    attribute vec2 rise;  // the sun along each of those directions
    varying vec2 vUv;
    varying vec4 vPiece;
    varying vec2 vRise;
    varying float vWarm;
    flat varying vec4 vDye;
    flat varying vec4 vPrint;
    flat varying float vWeave;
    #include <fog_pars_vertex>
    ${COMMON}
    ${SUN_VERTEX}
    void main() {
      vUv = uv;
      vPiece = piece;
      vRise = rise;
      vWarm = kind.y / ${glsl(WARM)};
      vDye = vec4(toLight(dye.rgb), dye.a);
      vPrint = vec4(toLight(print.rgb), print.a);
      vWeave = kind.x;
      findSun(position, vec3(0.0, 1.0, 0.0));
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      // A little farther than it is, as if larger: whoever stands on it never sinks.
      gl_Position = projectionMatrix * vec4(mvPosition.xyz * 1.006, 1.0);
      #include <fog_vertex>
    }
  `,
  /* glsl */ `
    uniform mediump sampler2DArray weaves;
    varying vec2 vUv;
    varying vec4 vPiece;
    varying vec2 vRise;
    varying float vWarm;
    flat varying vec4 vDye;
    flat varying vec4 vPrint;
    flat varying float vWeave;
    #include <fog_pars_fragment>
    ${COMMON}
    ${SUN_FRAGMENT}
    void main() {
      vec2 stuff = texture(weaves, vec3(vUv, vWeave)).rg;
      vec3 own = mix(vDye.rgb, vPrint.rgb, stuff.r) * (0.5 + stuff.g);
      vec2 from = vPiece.xy;
      vec2 to = vPiece.zw - vPiece.xy;
      vec2 near = min(from, to);
      float side = min(near.x, near.y);
      // The running stitch, a little inside of the seam.
      float along = near.x < near.y ? from.y : from.x;
      float px = 0.7 * length(fwidth(vPiece.xy));
      float thread = 1.0 - smoothstep(0.018, 0.018 + px, abs(side - 0.15));
      float dash = abs(fract(along * 2.3) - 0.5);
      thread *= 1.0 - smoothstep(0.30, 0.30 + 2.3 * px, dash);
      own = mix(own, vec3(0.86, 0.74, 0.52), thread * vPrint.a);
      float reached = sunHere();
      vec2 slope = exp(-from * 6.0) - exp(-to * 6.0);
      float lean = dot(slope, vRise) * vDye.a;
      vec3 light = ${vec(SKY)} * (1.0 + 0.10 * lean) + ${vec(SUNLIGHT)} * reached * max(0.0, ${glsl(LOW_SUN.y)} + 0.34 * lean);
      light += ${vec(FIRE)} * vWarm * mix(0.45, 1.0, glow) * (1.0 + 0.06 * sin(time * 7.3) + 0.05 * sin(time * 11.9));
      // Between two pieces the light does not reach.
      light *= 1.0 - 0.42 * vDye.a * exp(-side * 22.0);
      gl_FragColor = vec4(own * light, 1.0);
      ${FINISH}
    }
  `,
  { side: THREE.DoubleSide },
);

/** Everything that is only light: halos, dust in the sun and the embers of the forge. */
export const lightMaterial = (shared: VillageUniforms) => material(
  shared,
  /* glsl */ `
    attribute vec4 spot; // place and size
    attribute vec4 hue;  // colour, and what it is: 0 a halo, 1 a speck of dust, 2 an ember
    attribute float luck;
    varying vec2 vAt;
    varying vec4 vHue;
    ${COMMON}
    void main() {
      vec3 p = spot.xyz;
      float size = spot.w;
      float shown = 1.0;
      if (hue.w > 1.5) {
        float age = fract(time * (0.24 + 0.2 * luck) * wind + luck * 7.0);
        p += vec3(0.7 * age + 0.16 * sin(age * 9.0 + luck * 40.0), 2.9 * age, -0.3 * age);
        size *= 1.0 - 0.6 * age;
        shown = (1.0 - age) * smoothstep(0.0, 0.08, age) * forge;
      } else if (hue.w > 0.5) {
        float t = time * 0.4 * wind + luck * 90.0;
        p += vec3(sin(t * 0.7) * 1.3, sin(t * 1.1 + luck * 9.0) * 0.5, cos(t * 0.6) * 0.9);
        shown = 0.45 + 0.55 * sin(t * 1.7);
      } else {
        shown = 0.9 + 0.1 * sin(time * (2.0 + 5.0 * luck) + luck * 50.0);
        if (luck > 0.95) shown *= forge;
      }
      vAt = position.xy * 2.0 - 1.0;
      vHue = vec4(hue.rgb, max(0.0, shown) * mix(hue.w > 0.5 ? 0.6 : 0.3, 1.0, glow));
      vec4 seen = viewMatrix * vec4(p, 1.0);
      seen.xy += vAt * size;
      gl_Position = projectionMatrix * seen;
      // The halo of a lamp is not cut by the wall behind it.
      vec4 nearer = projectionMatrix * (seen + vec4(0.0, 0.0, hue.w > 0.5 ? 0.0 : 1.1, 0.0));
      gl_Position.z = nearer.z / nearer.w * gl_Position.w;
    }
  `,
  /* glsl */ `
    varying vec2 vAt;
    varying vec4 vHue;
    void main() {
      float away = 1.0 - length(vAt);
      if (away <= 0.0) discard;
      gl_FragColor = vec4(vHue.rgb * vHue.a * away * away * (0.55 + 0.45 * away), 1.0);
    }
  `,
  { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false },
);

/** Smoke and steam: round puffs that grow, lean with the wind and vanish. */
export const smokeMaterial = (shared: VillageUniforms) => material(
  shared,
  /* glsl */ `
    attribute vec4 spot; // where it comes from, and how large it gets
    attribute vec4 hue;  // colour, and how much of it there is
    attribute float luck;
    varying vec2 vAt;
    varying vec4 vHue;
    varying float vLuck;
    ${COMMON}
    void main() {
      float age = fract(time * 0.15 * (0.35 + 0.65 * wind) + luck);
      vec3 p = spot.xyz + vec3(1.5 * age * age + 0.2 * sin(age * 7.0 + luck * 30.0), 3.1 * age, -0.5 * age);
      vAt = position.xy * 2.0 - 1.0;
      vLuck = luck;
      vHue = vec4(toLight(hue.rgb), hue.w * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.35, 1.0, age)));
      vec4 seen = viewMatrix * vec4(p, 1.0);
      seen.xy += vAt * spot.w * mix(0.28, 1.0, sqrt(age));
      gl_Position = projectionMatrix * seen;
    }
  `,
  /* glsl */ `
    varying vec2 vAt;
    varying vec4 vHue;
    varying float vLuck;
    void main() {
      // Three round lumps, lit from the left.
      float turn = vLuck * 40.0;
      float d = 9.0;
      for (int i = 0; i < 3; i++) {
        float a = turn + float(i) * 2.1;
        d = min(d, length(vAt - 0.3 * vec2(cos(a), sin(a))) - 0.5);
      }
      float cover = 1.0 - smoothstep(-0.16, 0.14, d);
      if (cover <= 0.0) discard;
      vec3 color = vHue.rgb * mix(vec3(0.62, 0.58, 0.76), vec3(1.12, 1.0, 0.86), clamp(0.5 - 0.6 * vAt.x + 0.5 * vAt.y, 0.0, 1.0));
      gl_FragColor = vec4(color, cover * vHue.a);
      #include <colorspace_fragment>
    }
  `,
  { transparent: true, depthWrite: false, fog: false },
);

/** Draws what the sun reaches. extent is the ground it has to cover, high is the tallest thing. */
export function mapSun(renderer: THREE.WebGLRenderer, shapes: THREE.BufferGeometry[], extent: { x: number; z: number }, high: number, shared: VillageUniforms): THREE.WebGLRenderTarget {
  const eye = new THREE.OrthographicCamera();
  eye.position.copy(LOW_SUN).multiplyScalar(60);
  eye.lookAt(0, 0, 0);
  eye.updateMatrixWorld();
  const box = new THREE.Box3();
  const view = eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
  for (const x of [-extent.x, extent.x]) for (const z of [-extent.z, extent.z]) for (const y of [0, high]) box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(view));
  // The leaves are higher than anything else, on the side of the sun.
  Object.assign(eye, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 14, far: -box.min.z + 1 });
  eye.updateProjectionMatrix();

  const depth = new THREE.DepthTexture(SUN_SIZE, SUN_SIZE);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const target = new THREE.WebGLRenderTarget(SUN_SIZE, SUN_SIZE, { depthTexture: depth, format: THREE.RedFormat, generateMipmaps: false });
  const dark = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 6 });
  const scene = new THREE.Scene();
  for (const shape of shapes) {
    const mesh = new THREE.Mesh(shape, dark);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, eye);
  renderer.setRenderTarget(before);
  dark.dispose();
  shared.sunMap.value = depth;
  // From -1 to 1, to 0 to 1.
  shared.sunView.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(view);
  return target;
}
