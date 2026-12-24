// The still models of Tripo as puppets: one mesh, cut in pieces by where each part of it is, painted
// again, and put together on joints made here. Everything is told in heights of the model, which
// stands on 0, is 1 tall and faces +z; the group that holds it all gives it its size.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel } from './body.mjs';
import { cord, piece, place, TAU } from './kit.mjs';
import { paintByPlace } from './picture.mjs';
import { shaded } from './shade.mjs';

export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
export const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** A colour as the picture of a model has it, in the bytes of the screen. */
export const dye = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** Between 0 and 1, the same for the same place: dirt and wear that no brush repeats. grain is the size of its spots. */
export function grime({ x, y, z }, grain) {
  const [a, b, c] = [x, y, z].map((value) => value / grain);
  const wave = Math.sin(a * 1.7 + 1.3 * Math.sin(b * 1.1 + c)) + Math.sin(b * 2.1 + 1.7 * Math.sin(c * 1.3 - a)) + Math.sin(c * 1.9 + 1.1 * Math.sin(a * 1.6 + b * 0.7));
  return clamp(wave / 5 + 0.5, 0, 1);
}

/**
 * Space broken in pieces of about this size, without order: how far a place is from the edge of its piece, and a
 * number between 0 and 1 that all of the piece has.
 */
export function cellAt({ x, y, z }, size) {
  const [a, b, c] = [x, y, z].map((value) => value / size);
  let [first, second, which] = [Infinity, Infinity, 0];
  for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
    for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++) {
      for (let k = Math.floor(c) - 1; k <= Math.floor(c) + 1; k++) {
        const chance = (n) => Math.abs(Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + n * 53.3) * 43758.5453) % 1;
        const away = Math.hypot(i + chance(1) - a, j + chance(2) - b, k + chance(3) - c);
        if (away < first) [first, second, which] = [away, first, chance(4)];
        else if (away < second) second = away;
      }
    }
  }
  return { edge: (second - first) * size, which };
}

/** Fewer triangles than this are a crumb. */
const CRUMB = 60;

export class Figure {
  /** The files face +x. */
  static async load(url) {
    const { scene } = await loadModel(url);
    let source;
    scene.traverse((node) => (source = node.isMesh ? node : source));
    scene.updateMatrixWorld(true);
    const geometry = mergeVertices(source.geometry.clone());
    // The files keep whole numbers, too coarse to be moved.
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const values = Float32Array.from({ length: attribute.count * attribute.itemSize }, (_, i) => attribute.getComponent(Math.floor(i / attribute.itemSize), i % attribute.itemSize));
      geometry.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
    }
    geometry.applyMatrix4(source.matrixWorld).rotateY(-Math.PI / 2);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    geometry.translate(0, -min.y, 0).scale(1 / (max.y - min.y), 1 / (max.y - min.y), 1 / (max.y - min.y));
    return new Figure(geometry, source.material.map);
  }

  constructor(geometry, map) {
    this.geometry = geometry;
    this.material = shaded(new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide }));
  }

  /** Paints it again: change(at, colour) gets each point of its picture. */
  repaint(change) {
    const position = this.geometry.getAttribute('position');
    const places = Array.from({ length: position.count }, (_, i) => vec().fromBufferAttribute(position, i));
    this.material.map = paintByPlace(this.material.map, this.geometry, places, change);
  }

  /**
   * The pieces by their names: nameOf(x, y, z) gives the one of each triangle, by its middle. What has
   * none is thrown away, and so are the crumbs that a cut leaves floating around a piece.
   */
  cut(nameOf) {
    const { attributes, index } = this.geometry;
    const triangles = {};
    const [a, b, c] = [vec(), vec(), vec()];
    for (let t = 0; t < index.count; t += 3) {
      const corners = [0, 1, 2].map((i) => index.getX(t + i));
      [a, b, c].forEach((p, i) => p.fromBufferAttribute(attributes.position, corners[i]));
      a.add(b).add(c).divideScalar(3);
      const name = nameOf(a.x, a.y, a.z);
      if (name) (triangles[name] ??= []).push(...corners);
    }
    return Object.fromEntries(Object.entries(triangles).map(([name, all]) => {
      const corners = this.whole(all);
      const used = [...new Set(corners)];
      const now = new Map(used.map((old, i) => [old, i]));
      const g = new THREE.BufferGeometry();
      for (const [key, { array, itemSize }] of Object.entries(attributes)) {
        g.setAttribute(key, new THREE.BufferAttribute(Float32Array.from(used.flatMap((i) => [...array.subarray(i * itemSize, (i + 1) * itemSize)])), itemSize));
      }
      g.setIndex(corners.map((i) => now.get(i)));
      return [name, g];
    }));
  }

  /** The corners of the triangles without those that hang together with only a few others. */
  whole(corners) {
    const { position } = this.geometry.attributes;
    // The seams of the picture have two vertices in one place.
    const first = new Map();
    const up = new Map();
    const find = (i) => {
      while (up.get(i) !== i) i = up.get(i);
      return i;
    };
    const place = corners.map((i) => {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => Math.round(value * 5000)).join();
      if (!first.has(key)) {
        first.set(key, i);
        up.set(i, i);
      }
      return first.get(key);
    });
    for (let t = 0; t < place.length; t += 3) for (const other of [place[t + 1], place[t + 2]]) up.set(find(other), find(place[t]));
    const size = new Map();
    for (const i of place) size.set(find(i), (size.get(find(i)) ?? 0) + 1);
    return corners.filter((_, k) => size.get(find(place[k])) >= CRUMB * 3);
  }

  mesh(geometry) {
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** Something that is bent again in every pose, always from how it was made: move(p, n) changes a point and its normal. */
export function supple(mesh) {
  const { position, normal } = mesh.geometry.attributes;
  const [places, normals] = [position.array.slice(), normal.array.slice()];
  const [p, n] = [vec(), vec()];
  return (move) => {
    for (let i = 0; i < places.length; i += 3) {
      move(p.fromArray(places, i), n.fromArray(normals, i));
      p.toArray(position.array, i);
      n.toArray(normal.array, i);
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}

/** Takes the shape of a geometry of the same make: how what is laid anew in every pose keeps its mesh. */
export function retake(mesh, geometry) {
  for (const name of ['position', 'normal']) mesh.geometry.getAttribute(name).copy(geometry.getAttribute(name)).needsUpdate = true;
}

/** A limb of wire wound around a dark core, from the body to a hand or a boot. Its pieces for kit.fuse, laid along these points. */
export function spring(points, { thick, wire, turns, core, colour }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : vec(...p))));
  const steps = turns * 9;
  const { normals, binormals } = curve.computeFrenetFrames(steps);
  const winding = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * turns * TAU;
    return curve.getPointAt(i / steps).addScaledVector(normals[i], Math.cos(angle) * thick).addScaledVector(binormals[i], Math.sin(angle) * thick);
  });
  return [
    piece(cord(points, thick * 0.8, { along: 20, across: 8 }), core),
    piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(winding), steps * 2, wire, 5), colour, { shine: 0.5 }),
  ];
}

/** Turns a point and its normal around the axis x, y or z. */
export function swing(p, n, axis, angle) {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const [a, b] = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] }[axis];
  for (const v of [p, n]) [v[a], v[b]] = [v[a] * cos - v[b] * sin, v[a] * sin + v[b] * cos];
}

/** A joint: a group that a pose puts somewhere, turned in the order y, x, z. */
export function joint(parent, ...inside) {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  parent.add(group);
  if (inside.length) group.add(...inside);
  return group;
}

/** Lays a limb from a place along a direction, with its front to another. */
export function lay(group, at, way, front = vec(0, 0, 1)) {
  const up = way.clone().normalize().negate();
  const ahead = front.clone().addScaledVector(up, -up.dot(front));
  if (ahead.lengthSq() < 1e-6) ahead.set(0, 1, 0).addScaledVector(up, -up.y);
  ahead.normalize();
  group.position.copy(at);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec().crossVectors(up, ahead), up, ahead));
  group.updateMatrix();
  group.updateWorldMatrix(false, false);
}

/** Where the joint between two limbs is, when they go from one place to another: on the side of hint. */
export function between(from, to, first, second, hint) {
  const way = to.clone().sub(from);
  const far = Math.min(way.length(), (first + second) * 0.999);
  way.normalize();
  const t = (first ** 2 - second ** 2 + far ** 2) / (2 * far);
  const out = hint.clone().addScaledVector(way, -hint.dot(way)).normalize();
  return from.clone().addScaledVector(way, t).addScaledVector(out, Math.sqrt(Math.max(0, first ** 2 - t ** 2)));
}

/** The same share of a cycle, between 0 and 1. */
export const cycle = (share) => ((share % 1) + 1) % 1;

/**
 * What hangs from something that moves as told: it starts late, goes too far and swings back. beat is
 * how many times it swings by itself in a cycle, and damp how soon it stops.
 */
export function late(told, beat, damp = 0.3) {
  const steps = 240;
  const w = TAU * beat;
  let [x, v] = [told(0), 0];
  const kept = [];
  for (let i = 0; i < steps * 9; i++) {
    v += (w * w * (told(cycle(i / steps)) - x) - 2 * damp * w * v) / steps;
    x += v / steps;
    if (i >= steps * 8) kept.push(x);
  }
  return (share) => kept[Math.floor(cycle(share) * steps)];
}

export { place };
