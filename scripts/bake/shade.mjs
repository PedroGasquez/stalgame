// Soft shadows of a model on itself. The lights of the game cast none; without them a hat does
// not sit on the head, nor a cape on the back.
import * as THREE from 'three';

/** Directions from which the sky is asked, and points of the sun, which is wide to be soft. */
const SKY = 72;
const SUN_POINTS = 5;
const SUN_WIDTH = 0.16;
/** Side of each depth picture, in pixels. */
const MAP = 160;
/** Where the shadow is complete, the sun still gives this much. */
const SUN_LEFT = 0.3;

const golden = Math.PI * (3 - Math.sqrt(5));
const sphere = Array.from({ length: SKY }, (_, i) => {
  const y = 1 - (2 * i + 1) / SKY;
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(i * golden) * r, y, Math.sin(i * golden) * r);
});

const depthMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    void main() {
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
    }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }',
});

/** Makes a material obey the shares of sky and sun that each vertex carries. */
export function shaded(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 share;\nvarying vec2 vShare;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShare = share;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vShare;')
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= vShare.x;\nreflectedLight.directDiffuse *= vShare.y;\nreflectedLight.directSpecular *= vShare.y;',
      );
  };
  return material;
}

export class Shade {
  constructor(renderer, scene, meshes, sun) {
    Object.assign(this, { renderer, scene, meshes, sun });
    this.target = new THREE.WebGLRenderTarget(MAP, MAP, { type: THREE.FloatType });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.pixels = new Float32Array(MAP * MAP * 4);
    for (const { geometry } of meshes) {
      const { count } = geometry.getAttribute('position');
      geometry.setAttribute('share', new THREE.BufferAttribute(new Float32Array(count * 2).fill(1), 2));
    }
  }

  /** Looks at the pose of now, with the model facing +z. turns are the yaws that will be drawn. */
  measure(turns) {
    const points = this.meshes.map(worldVertices);
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const { at } of points) for (let i = 0; i < at.length; i += 3) box.expandByPoint(p.fromArray(at, i));
    const ball = box.getBoundingSphere(new THREE.Sphere());

    for (const list of points) list.sky = new Float32Array(list.at.length / 3);
    const total = points.map(({ sky }) => new Float32Array(sky.length));
    for (const towards of sphere) {
      this.look(ball, towards);
      points.forEach(({ at, normal, sky }, m) => {
        for (let i = 0; i < sky.length; i++) {
          const facing = normal[i * 3] * towards.x + normal[i * 3 + 1] * towards.y + normal[i * 3 + 2] * towards.z;
          if (facing <= 0) continue;
          total[m][i] += facing;
          sky[i] += facing * this.lit(at, normal, i);
        }
      });
    }
    points.forEach(({ sky }, m) => sky.forEach((value, i) => (sky[i] = total[m][i] ? value / total[m][i] : 1)));

    const up = new THREE.Vector3(0, 1, 0);
    this.suns = turns.map((yaw) => {
      const shares = points.map(({ sky }) => new Float32Array(sky.length));
      const towards = this.sun.clone().applyAxisAngle(up, -yaw);
      const side = new THREE.Vector3().crossVectors(towards, up).normalize();
      const over = new THREE.Vector3().crossVectors(side, towards);
      for (let k = 0; k < SUN_POINTS; k++) {
        const r = SUN_WIDTH * Math.sqrt(k / (SUN_POINTS - 1));
        this.look(ball, towards.clone().addScaledVector(side, r * Math.cos(k * golden)).addScaledVector(over, r * Math.sin(k * golden)).normalize());
        points.forEach(({ at, normal }, m) => {
          for (let i = 0; i < shares[m].length; i++) shares[m][i] += this.lit(at, normal, i) / SUN_POINTS;
        });
      }
      return shares;
    });
    this.points = points;
  }

  /**
   * Gives the meshes the light they get when the model is turned to the yaw of that index. A mesh
   * may say the least that each vertex gets: faces are never lost under a hat.
   */
  turn(index) {
    this.meshes.forEach(({ geometry }, m) => {
      const share = geometry.getAttribute('share');
      const least = geometry.getAttribute('least');
      const sun = this.suns[index][m];
      const { sky } = this.points[m];
      for (let i = 0; i < sky.length; i++) {
        const floor = least ? least.getX(i) : 0;
        share.setXY(i, Math.max(floor, sky[i]), Math.max(floor, SUN_LEFT + (1 - SUN_LEFT) * sun[i]));
      }
      share.needsUpdate = true;
    });
  }

  /** Takes the depth picture from one direction. */
  look({ center, radius }, towards) {
    const { camera, renderer, scene, target } = this;
    Object.assign(camera, { left: -radius, right: radius, top: radius, bottom: -radius, far: radius * 2 });
    camera.position.copy(center).addScaledVector(towards, radius);
    camera.up.set(0, Math.abs(towards.y) > 0.99 ? 0 : 1, Math.abs(towards.y) > 0.99 ? 1 : 0);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const before = renderer.getRenderTarget();
    scene.overrideMaterial = depthMaterial;
    renderer.setClearColor(0xffffff, 1);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, MAP, MAP, this.pixels);
    renderer.setRenderTarget(before);
    renderer.setClearColor(0x000000, 0);
    scene.overrideMaterial = null;
    this.matrix = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    this.unit = radius;
  }

  /** Share of a vertex that the latest picture sees, from the four pixels around it. */
  lit(at, normal, i) {
    const m = this.matrix;
    const out = 0.014;
    const x = at[i * 3] + normal[i * 3] * out;
    const y = at[i * 3 + 1] + normal[i * 3 + 1] * out;
    const z = at[i * 3 + 2] + normal[i * 3 + 2] * out;
    const u = ((m[0] * x + m[4] * y + m[8] * z + m[12] + 1) / 2) * MAP - 0.5;
    const v = ((m[1] * x + m[5] * y + m[9] * z + m[13] + 1) / 2) * MAP - 0.5;
    const depth = (m[2] * x + m[6] * y + m[10] * z + m[14] + 1) / 2 - 0.006 / this.unit;
    const cu = Math.max(0, Math.min(MAP - 2, Math.floor(u)));
    const cv = Math.max(0, Math.min(MAP - 2, Math.floor(v)));
    const fu = u - cu;
    const fv = v - cv;
    const { pixels } = this;
    const row = (cv * MAP + cu) * 4;
    const low = (pixels[row] >= depth ? 1 - fu : 0) + (pixels[row + 4] >= depth ? fu : 0);
    const high = (pixels[row + MAP * 4] >= depth ? 1 - fu : 0) + (pixels[row + MAP * 4 + 4] >= depth ? fu : 0);
    return low * (1 - fv) + high * fv;
  }
}

/** Places and normals of every vertex as posed now, in world units. */
export function worldVertices(mesh) {
  const position = mesh.geometry.getAttribute('position');
  const own = mesh.geometry.getAttribute('normal');
  const at = new Float32Array(position.count * 3);
  const normal = new Float32Array(position.count * 3);
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const place = (v, i) => {
    if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
    return v.applyMatrix4(mesh.matrixWorld);
  };
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    q.fromBufferAttribute(own, i).multiplyScalar(0.01).add(p);
    place(p, i).toArray(at, i * 3);
    place(q, i).sub(p).normalize().toArray(normal, i * 3);
  }
  return { at, normal };
}
