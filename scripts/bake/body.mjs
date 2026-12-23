// The Aprendiz of Tripo as a puppet: in game units, facing +z, with his feet on 0. Poses are told
// in the axes of the game, whatever the axes of each bone: x to his left, y up, z ahead.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shaded } from './shade.mjs';

/** Height of the model in the game, with the cap. */
const TALL = 1.9;

export const X = new THREE.Vector3(1, 0, 0);
export const Y = new THREE.Vector3(0, 1, 0);
export const Z = new THREE.Vector3(0, 0, 1);
export const vec = (x, y, z) => new THREE.Vector3(x, y, z);

export const loadModel = (url) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);

const worldTurn = (node) => node.getWorldQuaternion(new THREE.Quaternion());

export class Body {
  static async load(url) {
    const { scene } = await loadModel(url);
    return new Body(scene);
  }

  constructor(model) {
    this.root = new THREE.Group();
    const front = new THREE.Group(); // the file faces +x
    front.rotation.y = -Math.PI / 2;
    front.scale.setScalar(TALL);
    this.root.add(front.add(model));
    this.bones = new Map();
    model.traverse((node) => {
      if (node.isBone) this.bones.set(node.name, node);
      if (node.isSkinnedMesh) this.skin = node;
    });
    this.skin.frustumCulled = false;
    this.skin.material = shaded(this.skin.material.clone());
    this.root.updateMatrixWorld(true);
    this.rest = [...this.bones.values()].map((bone) => ({
      bone, position: bone.position.clone(), quaternion: bone.quaternion.clone(), world: worldTurn(bone),
    }));
    this.restOf = new Map(this.rest.map((rest) => [rest.bone.name, rest]));
    const length = (a, b) => this.at(a).distanceTo(this.at(b));
    this.thigh = length('L_Thigh', 'L_Calf');
    this.calf = length('L_Calf', 'L_Foot');
    const foot = this.at('L_ToeBase').sub(this.at('L_Foot'));
    this.splay = Math.atan2(foot.x, foot.z);
  }

  /** Back to the pose of the file. */
  reset() {
    for (const { bone, position, quaternion } of this.rest) {
      bone.position.copy(position);
      bone.quaternion.copy(quaternion);
    }
    this.root.updateMatrixWorld(true);
  }

  bone(name) {
    const bone = this.bones.get(name);
    if (!bone) throw new Error(`O modelo não tem a articulação "${name}".`);
    return bone;
  }

  at(name) {
    return this.bone(name).getWorldPosition(new THREE.Vector3());
  }

  /** Moves a joint, and everything it carries. */
  move(name, x, y, z) {
    const bone = this.bone(name);
    const goal = this.at(name).add(vec(x, y, z));
    bone.position.copy(bone.parent.worldToLocal(goal));
    bone.updateMatrixWorld(true);
  }

  /** Turns a joint around an axis of the game. */
  turn(name, axis, degrees) {
    this.spin(name, new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(degrees)));
  }

  spin(name, turn) {
    const bone = this.bone(name);
    const above = worldTurn(bone.parent);
    bone.quaternion.premultiply(above).premultiply(turn).premultiply(above.invert());
    bone.updateMatrixWorld(true);
  }

  /** Turns a joint so that the next one is in a direction. */
  aim(name, next, direction) {
    const now = this.at(next).sub(this.at(name)).normalize();
    this.spin(name, new THREE.Quaternion().setFromUnitVectors(now, direction.clone().normalize()));
  }

  /** How much a joint is turned from the pose of the file. */
  turned(name) {
    return worldTurn(this.bone(name)).multiply(this.restOf.get(name).world.clone().invert());
  }

  /**
   * An arm by the directions of its two parts, as [out, up, ahead], which follow the chest.
   * side is 1 for the left arm and -1 for the right one.
   */
  arm(side, upper, fore, hand = fore) {
    const s = side > 0 ? 'L' : 'R';
    const chest = this.turned('Spine02');
    const towards = ([out, up, ahead]) => vec(out * side, up, ahead).applyQuaternion(chest);
    this.aim(`${s}_Upperarm`, `${s}_Forearm`, towards(upper));
    this.aim(`${s}_Forearm`, `${s}_Hand`, towards(fore));
    this.aim(`${s}_Hand`, `${s}_Mid1`, towards(hand));
  }

  /** Closes the fingers of a hand: 0 is open, 1 is a fist. */
  grip(side, amount) {
    const s = side > 0 ? 'L' : 'R';
    const wrist = this.at(`${s}_Hand`);
    const along = this.at(`${s}_Mid1`).sub(wrist).normalize();
    const palm = new THREE.Vector3().crossVectors(along, this.at(`${s}_Index1`).sub(this.at(`${s}_Pinky1`))).normalize();
    if (palm.dot(this.at(`${s}_Thumb3`).sub(wrist)) < 0) palm.negate(); // the thumb is on that side
    const axis = new THREE.Vector3().crossVectors(along, palm).normalize();
    for (const finger of ['Index', 'Mid', 'Ring', 'Pinky']) {
      for (const joint of [1, 2, 3]) this.turn(`${s}_${finger}${joint}`, axis, 62 * amount);
    }
    const across = new THREE.Vector3().crossVectors(palm, along).normalize();
    if (across.dot(this.at(`${s}_Thumb1`).sub(this.at(`${s}_Mid1`))) < 0) across.negate();
    this.turn(`${s}_Thumb1`, new THREE.Vector3().crossVectors(across, along).normalize(), 30 * amount);
  }

  /** The middle of the closed right hand. */
  get hold() {
    return this.at('R_Hand').lerp(this.at('R_Mid1'), 0.75);
  }

  /**
   * A leg by the place of its ankle. pitch raises the heel and yaw points the toes out, in
   * degrees. The knee bends ahead, and a leg too short for the place stretches towards it.
   */
  leg(side, ankle, pitch = 0, yaw = 0) {
    const s = side > 0 ? 'L' : 'R';
    const hip = this.at(`${s}_Thigh`);
    const line = ankle.clone().sub(hip);
    const { thigh, calf } = this;
    const reach = Math.min(line.length(), (thigh + calf) * 0.998);
    line.normalize();
    const ahead = vec(side * 0.25, 0.1, 1);
    ahead.addScaledVector(line, -ahead.dot(line)).normalize();
    const along = (thigh ** 2 - calf ** 2 + reach ** 2) / (2 * reach);
    const out = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
    const knee = hip.clone().addScaledVector(line, along).addScaledVector(ahead, out);
    this.aim(`${s}_Thigh`, `${s}_Calf`, knee.clone().sub(hip));
    this.aim(`${s}_Calf`, `${s}_Foot`, hip.clone().addScaledVector(line, reach).sub(knee));
    const foot = this.bone(`${s}_Foot`);
    const flat = new THREE.Quaternion().setFromAxisAngle(Y, side * (THREE.MathUtils.degToRad(yaw) - this.splay));
    const lift = new THREE.Quaternion().setFromAxisAngle(X, THREE.MathUtils.degToRad(pitch));
    const world = lift.multiply(flat).multiply(this.restOf.get(`${s}_Foot`).world);
    foot.quaternion.copy(worldTurn(foot.parent).invert().multiply(world));
    foot.updateMatrixWorld(true);
  }

  /** Moves pieces made around y, with 0 on a joint, so that they go along a limb to the next one. */
  along(name, next, pieces) {
    this.reset();
    const from = this.at(name);
    const turn = new THREE.Quaternion().setFromUnitVectors(Y, this.at(next).sub(from).normalize());
    const matrix = new THREE.Matrix4().compose(from, turn, vec(1, 1, 1));
    return pieces.flat(9).map((piece) => piece.applyMatrix4(matrix));
  }

  /** Fastens something made in the pose of the file, in game units, to a joint. */
  wear(name, object) {
    this.reset();
    this.root.add(object);
    this.root.updateMatrixWorld(true);
    this.bone(name).attach(object);
    return object;
  }

  /** Where each vertex is in the pose of the file, and the matrix that takes it there. */
  places() {
    this.reset();
    const { geometry, skeleton, matrixWorld } = this.skin;
    const { position, skinIndex, skinWeight } = geometry.attributes;
    skeleton.update();
    const joints = skeleton.bones.map((bone, i) => new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, skeleton.boneInverses[i]).elements);
    return Array.from({ length: position.count }, (_, i) => {
      const sum = new Array(16).fill(0);
      for (let k = 0; k < 4; k++) {
        const share = skinWeight.getComponent(i, k);
        if (share) joints[skinIndex.getComponent(i, k)].forEach((value, e) => (sum[e] += value * share));
      }
      const matrix = new THREE.Matrix4().fromArray(sum).multiply(this.skin.bindMatrix);
      return { matrix, at: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix) };
    });
  }

  /** The picture that the body wears, as pixels that can be read and changed. */
  picture() {
    const { image } = this.skin.material.map;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return { canvas, context, pixels: context.getImageData(0, 0, canvas.width, canvas.height) };
  }

  /** The vertices as places() gives them, with the colour of each one in the picture. */
  points() {
    const { uv } = this.skin.geometry.attributes;
    const { pixels: { data, width, height } } = this.picture();
    const pixel = (share, size) => THREE.MathUtils.clamp(Math.floor(share * size), 0, size - 1);
    return this.places().map((place, i) => ({
      ...place,
      colour: new THREE.Color().fromArray(data, (pixel(uv.getY(i), height) * width + pixel(uv.getX(i), width)) * 4).multiplyScalar(1 / 255),
    }));
  }

  /** The least light that each part of the body gets: least(at, colour) goes from 0 to 1. */
  brighten(least) {
    const values = this.points().map(({ at, colour }) => least(at, colour));
    this.skin.geometry.setAttribute('least', new THREE.BufferAttribute(Float32Array.from(values), 1));
  }

  /** Models the body again: change(at, colour) moves the point, in game units, and may do nothing. */
  reshape(change) {
    const { geometry } = this.skin;
    const { position, normal } = geometry.attributes;
    const welded = new THREE.BufferGeometry();
    const places = this.points();
    const flat = new Float32Array(position.count * 3);
    places.forEach(({ matrix, at, colour }, i) => {
      const before = at.clone();
      change(at, colour);
      if (!at.equals(before)) {
        const p = at.clone().applyMatrix4(matrix.clone().invert());
        position.setXYZ(i, p.x, p.y, p.z);
      }
      at.toArray(flat, i * 3);
    });
    // Smooth normals again, the same on both sides of the seams of the picture.
    welded.setIndex(geometry.index);
    welded.setAttribute('position', new THREE.BufferAttribute(flat, 3));
    const key = (i) => [0, 1, 2].map((c) => Math.round(flat[i * 3 + c] * 1e4)).join();
    const one = mergeVertices(welded, 1e-4);
    one.computeVertexNormals();
    const found = new Map();
    const p = one.getAttribute('position');
    const n = one.getAttribute('normal');
    for (let i = 0; i < p.count; i++) found.set([p.getX(i), p.getY(i), p.getZ(i)].map((c) => Math.round(c * 1e4)).join(), i);
    const out = new THREE.Vector3();
    places.forEach(({ matrix }, i) => {
      const from = found.get(key(i));
      if (from === undefined) return;
      out.fromBufferAttribute(n, from).applyMatrix3(new THREE.Matrix3().setFromMatrix4(matrix).transpose()).normalize();
      normal.setXYZ(i, out.x, out.y, out.z);
    });
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  /** Paints the body again: change(at, colour) gets each point of the picture and changes its colour. */
  repaint(change) {
    const { canvas, context, pixels } = this.picture();
    const { data, width, height } = pixels;
    const { uv } = this.skin.geometry.attributes;
    const index = this.skin.geometry.index.array;
    const places = this.places();
    const known = new Float32Array(width * height * 3).fill(NaN);
    for (let t = 0; t < index.length; t += 3) {
      const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
      const [x0, y0, x1, y1, x2, y2] = [i, j, k].flatMap((n) => [uv.getX(n) * width - 0.5, uv.getY(n) * height - 0.5]);
      const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
      if (!area) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(height - 1, Math.max(y0, y1, y2)); y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(width - 1, Math.max(x0, x1, x2)); x++) {
          const s = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area;
          const r = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area;
          if (s < -0.01 || r < -0.01 || s + r > 1.01) continue;
          for (let c = 0; c < 3; c++) {
            const [p, q, w] = [places[i].at, places[j].at, places[k].at].map((at) => at.getComponent(c));
            known[(y * width + x) * 3 + c] = p + (q - p) * s + (w - p) * r;
          }
        }
      }
    }
    // The picture goes on a little beyond each island: that part belongs to its nearest point.
    let edge = [];
    for (let i = 0; i < width * height; i++) if (!Number.isNaN(known[i * 3])) edge.push(i);
    for (let ring = 0; ring < 12; ring++) {
      const next = [];
      for (const i of edge) {
        for (const o of [i - 1, i + 1, i - width, i + width]) {
          if (o < 0 || o >= width * height || !Number.isNaN(known[o * 3])) continue;
          known.copyWithin(o * 3, i * 3, i * 3 + 3);
          next.push(o);
        }
      }
      edge = next;
    }
    const at = new THREE.Vector3();
    const colour = new THREE.Color();
    for (let i = 0; i < width * height; i++) {
      if (Number.isNaN(known[i * 3])) continue;
      colour.fromArray(data, i * 4).multiplyScalar(1 / 255);
      change(at.fromArray(known, i * 3), colour);
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(255 * [colour.r, colour.g, colour.b][c]);
    }
    this.put({ canvas, context, pixels });
  }

  /** Dresses the body in a picture that was changed. */
  put({ canvas, context, pixels }) {
    context.putImageData(pixels, 0, 0);
    const old = this.skin.material.map;
    const map = new THREE.CanvasTexture(canvas);
    Object.assign(map, { flipY: old.flipY, colorSpace: old.colorSpace, wrapS: old.wrapS, wrapT: old.wrapT, anisotropy: 8 });
    this.skin.material.map = map;
  }
}
