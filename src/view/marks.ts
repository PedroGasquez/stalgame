import * as THREE from 'three';

// Flat pictures of light, cloth and dust, painted by a formula on squares that lie parallel to
// the ground. All of them go in one draw call.

/** What a mark shows. at is 0 to 1 along its life; extra changes with the look. */
export const LOOK = {
  /** A blow that sweeps an arc. extra: half of the arc, in radians. */
  slash: 0,
  /** Three blades running in a circle. extra: how far they have turned. */
  blades: 1,
  /** A heavy wave of dust. extra: any number, to vary. */
  wave: 2,
  /** Cracks in the ground. extra: any number, to vary. */
  cracks: 3,
  /** Light that opens in rays. extra: how far the rays are turned. */
  flash: 4,
  /** A flying half moon. */
  moon: 5,
  /** Ground closed by a line of stitches. at: how many stitches, divided by 100. extra: turn. */
  seam: 6,
  /** Threads of wind running in circles. extra: how far they have turned. */
  wind: 7,
  /** What something fast leaves behind it: its head is ahead. */
  streak: 8,
} as const;

const VERTEX = /* glsl */ `
  attribute vec3 tone;
  attribute vec4 mark; // look, at, strength, extra
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec4 vMark;
  void main() {
    vAt = position.xz;
    vTone = tone;
    vMark = mark;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  flat varying vec3 vTone;
  flat varying vec4 vMark;
  const float TURN = 6.2831853;
  const vec3 PALE = vec3(1.0, 0.95, 0.84);
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float easeOut(float t) { return 1.0 - (1.0 - t) * (1.0 - t); }
  float near(float x, float middle, float width) { return 1.0 - smoothstep(0.0, width, abs(x - middle)); }

  void main() {
    // Mixed as the screen shows them, so that a half faded mark is half as strong.
    vec3 tone = linearToOutputTexel(vec4(vTone, 1.0)).rgb;
    float r = length(vAt);
    float a = atan(vAt.x, vAt.y); // 0 is ahead
    float t = vMark.y;
    float extra = vMark.w;
    int look = int(vMark.x + 0.5);
    vec3 light = vec3(0.0); // added to what is behind
    float cover = 0.0;      // how much of what is behind is hidden
    if (look == ${LOOK.slash}) {
      float q = (a / extra + 1.0) * 0.5;
      float head = easeOut(min(1.0, t / 0.5 + 0.25)) * 1.02;
      float tail = smoothstep(0.35, 1.0, t);
      float along = clamp((q - tail) / max(head - tail, 0.001), 0.0, 1.0);
      float inside = step(tail, q) * smoothstep(head, head - 0.03, q);
      float thick = 0.46 * pow(max(sin(3.1416 * clamp(q, 0.0, 1.0)), 0.0), 0.65) * mix(0.35, 1.0, along) + 0.001;
      float d = (r - 0.97 + thick) / thick;
      inside *= smoothstep(0.0, 0.08, d) * (1.0 - smoothstep(0.965, 0.985, r));
      float edge = smoothstep(0.55, 0.75, d);
      float body = inside * mix(0.35, 1.0, along) * mix(0.3 + 0.8 * d, 1.0, edge);
      body *= 1.0 - 0.25 * (1.0 - edge) * step(0.55, fract(r * 17.0));
      light = mix(tone, PALE, edge) * body;
      cover = body * 0.9;
    } else if (look == ${LOOK.blades}) {
      float u = fract((extra - a) / TURN * 3.0);
      float thick = 0.42 * pow(1.0 - u, 0.8) * smoothstep(0.0, 0.05, u) + 0.001;
      float d = (r - 0.98 + thick) / thick;
      float inside = smoothstep(0.0, 0.1, d) * (1.0 - smoothstep(0.97, 0.99, r));
      float edge = smoothstep(0.6, 0.9, d);
      float body = inside * (1.0 - u * u) * mix(0.6, 1.0, edge);
      body *= smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.6, 1.0, t));
      light = mix(tone, PALE, edge * (1.0 - u)) * body;
      cover = body * 0.8;
    } else if (look == ${LOOK.wave}) {
      float reach = easeOut(t) * 0.94;
      float ragged = 0.02 * sin(a * 13.0 + extra) + 0.012 * sin(a * 31.0 - extra * 2.0);
      float width = 0.3 * (1.0 - t) + 0.08;
      float d = (r + ragged - reach + width) / width;
      float inside = smoothstep(0.0, 0.5, d) * (1.0 - smoothstep(0.94, 1.0, d));
      float edge = smoothstep(0.7, 0.9, d);
      float body = inside * (1.0 - t * t * t);
      light = mix(tone, PALE, edge) * body;
      cover = body * 0.9;
    } else if (look == ${LOOK.cracks}) {
      const float SPOKES = 11.0;
      float s = a / TURN * SPOKES;
      float id = floor(s) + extra;
      float size = (0.5 + 0.42 * hash(id)) * smoothstep(0.0, 0.1, t);
      float corner = abs(fract(r * 4.5 + hash(id + 3.0)) - 0.5) * 2.0 - 0.5;
      float away = abs((fract(s) - 0.5 - (hash(id + 7.0) - 0.5) * 0.5) * TURN / SPOKES * r - corner * 0.05);
      float width = 0.035 * max(0.0, 1.0 - r / max(size, 0.001)) + 0.0001;
      float line = (1.0 - smoothstep(width * 0.75, width + 0.008, away)) * step(r, size);
      float centre = 1.0 - smoothstep(0.05, 0.11, r * (0.8 + 0.4 * hash(floor(s * 2.0))));
      line = max(line, centre);
      float fade = 1.0 - smoothstep(0.55, 1.0, t);
      float heat = (1.0 - smoothstep(0.0, 0.45, t)) * (1.0 - smoothstep(0.0, width * 0.6, away));
      light = (vec3(0.02, 0.008, 0.006) + tone * heat) * line * fade;
      cover = line * fade * 0.92;
    } else if (look == ${LOOK.flash}) {
      float reach = easeOut(min(1.0, t * 1.6));
      float inside = 1.0 - smoothstep(reach - 0.04, reach, r);
      float ray = pow(abs(cos(a * 6.0 + extra)), 5.0) * smoothstep(0.1, 0.35, r);
      ray += 0.6 * pow(abs(cos(a * 5.0 - extra * 1.7)), 9.0) * smoothstep(0.1, 0.35, r);
      float fade = (1.0 - t) * (1.0 - t);
      float body = inside * (0.18 + 0.75 * ray * (1.0 - r) + 0.8 * pow(max(0.0, 1.0 - r * 1.5), 2.0)) * fade;
      float rim = near(r, reach - 0.03, 0.035) * fade;
      light = tone * body + PALE * rim * 0.8;
      cover = 0.35 * body + 0.6 * rim;
    } else if (look == ${LOOK.moon}) {
      float outer = length(vAt - vec2(0.0, -0.3));
      float inner = length(vAt - vec2(0.0, -0.78));
      float inside = (1.0 - smoothstep(0.96, 0.99, outer)) * smoothstep(1.02, 1.08, inner);
      float edge = smoothstep(0.84, 0.95, outer);
      float body = inside * mix(0.6, 1.0, edge);
      float side = 1.0 - smoothstep(0.35, 0.8, abs(vAt.x));
      float behind = near(length(vAt - vec2(0.0, -1.02)), 1.04, 0.03) * 0.55 + near(length(vAt - vec2(0.0, -1.3)), 1.04, 0.025) * 0.35;
      behind *= side * step(vAt.y, 0.2);
      body = max(body, behind);
      light = mix(tone, PALE, edge * inside) * body;
      cover = body * 0.85;
    } else if (look == ${LOOK.seam}) {
      float stitch = abs(fract(a / TURN * t * 100.0 + extra) - 0.5);
      float line = near(r, 0.965, 0.03) * (1.0 - smoothstep(0.29, 0.33, stitch));
      float inside = 1.0 - smoothstep(0.985, 1.0, r);
      float rim = smoothstep(0.55, 1.0, r) * inside;
      light = PALE * line + tone * (0.1 + 0.22 * rim) * inside;
      cover = max(line, (0.12 + 0.25 * rim) * inside);
    } else if (look == ${LOOK.wind}) {
      for (int i = 0; i < 4; i++) {
        float n = float(i);
        float turned = extra * (1.0 + 0.05 * n) + n * 2.2;
        float u = fract((turned - a) / TURN);
        float size = 0.42 - 0.05 * n;
        float middle = 0.42 + 0.17 * n + 0.05 * sin(u * 7.0 + n);
        float thread = near(r, middle, 0.085 * (1.0 - u / size) + 0.004) * step(u, size) * smoothstep(0.0, 0.04, u);
        light += mix(tone, PALE, 0.15) * thread * (1.0 - u / size);
        cover += 0.95 * thread * (1.0 - u / size);
      }
    } else {
      float along = 0.5 + 0.5 * vAt.y;
      float wide = along * (1.0 - smoothstep(0.93, 1.0, along)) + 0.001;
      float across = abs(vAt.x) / wide;
      float body = (1.0 - smoothstep(0.3, 1.0, across)) * along;
      light = mix(tone, PALE, 1.0 - smoothstep(0.0, 0.45, across)) * body;
      cover = body * 0.9;
    }
    if (max(cover, light.r + light.g + light.b) < 0.004) discard;
    gl_FragColor = vec4(light * vMark.z, min(1.0, cover * min(1.0, vMark.z)));
  }
`;

/** Emptied and filled again on every frame, like the other batches. */
export class MarkBatch {
  private readonly mesh: THREE.InstancedMesh;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly mark: THREE.InstancedBufferAttribute;
  private count = 0;

  constructor(scene: THREE.Scene, private readonly max: number, order: number) {
    const square = new THREE.BufferGeometry();
    square.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0, 1], 3));
    square.setIndex([0, 1, 2, 2, 1, 3]);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mark = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    square.setAttribute('tone', this.tone);
    square.setAttribute('mark', this.mark);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide, // some are mirrored
      // Light is added and cover hides, each in its own amount. The screen itself stays opaque.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.InstancedMesh(square, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  /** The matrix puts a square of side 2 that faces +z. */
  add(matrix: THREE.Matrix4, look: number, at: number, color: THREE.Color, strength: number, extra = 0): void {
    if (this.count >= this.max) return;
    matrix.toArray(this.mesh.instanceMatrix.array, this.count * 16);
    this.tone.setXYZ(this.count, color.r, color.g, color.b);
    this.mark.setXYZW(this.count, look, at, strength, extra);
    this.count++;
  }

  flush(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tone.needsUpdate = true;
    this.mark.needsUpdate = true;
    this.count = 0;
  }
}
