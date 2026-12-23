import * as THREE from 'three';
import { SUN } from './light';
import { HERO_ORDER, TILT } from './sprites';

// Ribbons of cloth that coil around a point: hemmed with stitches, darker inside, with their ends
// cut in a notch. All of them go in one draw call, over the crowd and around the hero.

/** One ribbon, in units and radians. Heights are above the ground. */
export type Ribbon = {
  x: number; z: number;
  /** Where its path starts and ends. */
  radius: number; endRadius: number;
  low: number; high: number;
  /** Angle where it starts, and how much it goes round. */
  angle: number; turns: number;
  width: number;
  /** How far its upper edge leans outwards. */
  lean: number;
  /** The part of the path that is seen, from 0 to 1. */
  from: number; to: number;
  /** Any number: moves its waves. */
  wave: number;
  color: THREE.Color;
  /** 0 to 1. */
  strength: number;
};

export const newRibbon = (): Ribbon => ({
  x: 0, z: 0, radius: 0.6, endRadius: 0.6, low: 0, high: 1, angle: 0, turns: 0, width: 0.2, lean: 0.3, from: 0, to: 1,
  wave: 0, color: new THREE.Color(), strength: 1,
});

const SEGMENTS = 44;

const vec3 = ({ x, y, z }: THREE.Vector3) => `vec3(${[x, y, z].map((n) => n.toFixed(4)).join(', ')})`;

const VERTEX = /* glsl */ `
  attribute vec4 place;  // x, z, radius at the start and at the end
  attribute vec4 climb;  // height at the start and at the end, width, lean
  attribute vec4 coil;   // angle at the start, how much it goes round, first and last part in sight
  attribute vec4 cloth;  // colour, strength
  attribute float wave;
  varying float vAcross; // -0.5 to 0.5
  varying float vRun;    // units along the ribbon
  flat varying float vLength;
  flat varying float vWidth;
  varying vec3 vShade;
  flat varying vec4 vCloth;
  void main() {
    float s = mix(coil.z, coil.w, position.x);
    float angle = coil.x + coil.y * s;
    float ripple = sin(s * 13.0 + wave);
    vec3 away = vec3(sin(angle), 0.0, cos(angle));
    float radius = mix(place.z, place.w, s) * (1.0 + 0.045 * ripple);
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) + away * (climb.w + 0.25 * sin(s * 9.0 + wave * 1.7)));
    vec3 at = vec3(place.x, mix(climb.x, climb.y, s) + 0.04 * ripple, place.y) + away * radius + up * position.y * climb.z;
    vec3 face = normalize(away - up * dot(away, up));
    bool inside = dot(face, ${vec3(new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)))}) < 0.0;
    float sun = dot(inside ? -face : face, ${vec3(SUN)});
    vShade = (inside ? vec3(0.62, 0.58, 0.68) : vec3(1.0)) * (0.8 + 0.28 * sun + 0.08 * ripple);
    float around = coil.y * (place.z + place.w) * 0.5;
    float path = length(vec2(around, climb.y - climb.x));
    vLength = path * (coil.w - coil.z);
    vRun = vLength * position.x;
    vAcross = position.y;
    vWidth = climb.z;
    vCloth = cloth;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  varying float vAcross;
  varying float vRun;
  flat varying float vLength;
  flat varying float vWidth;
  varying vec3 vShade;
  flat varying vec4 vCloth;
  void main() {
    float side = (0.5 - abs(vAcross)) * vWidth; // units to the nearest edge
    float px = max(fwidth(vAcross * vWidth), 0.0005);
    float end = min(vRun, vLength - vRun) - 0.45 * vWidth * (1.0 - 2.0 * abs(vAcross)); // notched
    float inside = min(side, end * 0.8);
    float alpha = clamp(inside / px, 0.0, 1.0) * vCloth.a;
    if (alpha < 0.01) discard;
    vec3 cloth = linearToOutputTexel(vec4(vCloth.rgb, 1.0)).rgb;
    vec3 color = cloth * vShade;
    // The hem: a darker fold and a line of cream stitches on it.
    float hem = vWidth * 0.2;
    color *= 1.0 - 0.16 * step(side, hem);
    float stitch = 1.0 - smoothstep(0.02, 0.02 + px * 1.5, abs(side - hem * 0.72));
    stitch *= step(0.42, fract(vRun / 0.13));
    color = mix(color, vec3(1.0, 0.96, 0.84) * mix(1.0, vShade.r, 0.6), stitch);
    color = mix(cloth * cloth * 0.3, color, smoothstep(px * 0.8, px * 0.8 + 0.022, inside));
    gl_FragColor = vec4(color, alpha);
  }
`;

/** Emptied and filled again on every frame. */
export class RibbonBatch {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attributes: Record<'place' | 'climb' | 'coil' | 'cloth' | 'wave', THREE.InstancedBufferAttribute>;
  private count = 0;

  constructor(scene: THREE.Scene, private readonly max: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      points.push(i / SEGMENTS, -0.5, 0, i / SEGMENTS, 0.5, 0);
      if (i < SEGMENTS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(index);
    const attribute = (name: string, size: number) => {
      const made = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, made);
      return made;
    };
    this.attributes = {
      place: attribute('place', 4), climb: attribute('climb', 4), coil: attribute('coil', 4), cloth: attribute('cloth', 4),
      wave: attribute('wave', 1),
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = HERO_ORDER + 2; // the hero's depth is the only one left
    scene.add(this.mesh);
  }

  add(r: Ribbon): void {
    if (this.count >= this.max || r.strength <= 0 || r.to <= r.from) return;
    const { place, climb, coil, cloth, wave } = this.attributes;
    const i = this.count++;
    place.setXYZW(i, r.x, r.z, r.radius, r.endRadius);
    climb.setXYZW(i, r.low, r.high, r.width, r.lean);
    coil.setXYZW(i, r.angle, r.turns, r.from, r.to);
    cloth.setXYZW(i, r.color.r, r.color.g, r.color.b, r.strength);
    wave.setX(i, r.wave);
  }

  flush(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const attribute of Object.values(this.attributes)) attribute.needsUpdate = true;
    this.count = 0;
  }
}
