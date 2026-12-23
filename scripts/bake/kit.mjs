// Pieces for the models made in code. A piece is a geometry that carries its paint in each vertex:
// color, and finish = [shine, glow]. fuse() makes one mesh of many pieces.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shaded } from './shade.mjs';

export const TAU = Math.PI * 2;

/** colour is a number, or a function that gets a point of the piece, before it is placed, and returns one. */
export function piece(geometry, colour, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, shine = 0, glow = 0 } = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = g.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const paint = new THREE.Color();
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    paint.set(typeof colour === 'function' ? colour(p.fromBufferAttribute(position, i)) : colour).toArray(colours, i * 3);
  }
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const finish = new Float32Array(position.count * 2);
  for (let i = 0; i < finish.length; i += 2) finish.set([shine, glow], i);
  g.setAttribute('finish', new THREE.BufferAttribute(finish, 2));
  return place([g], { at, turn, scale })[0];
}

/** Moves pieces that are ready: scaled, then turned (x, then z, then y), then taken to their place. */
export function place(pieces, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 } = {}) {
  const size = typeof scale === 'number' ? [scale, scale, scale] : scale;
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), new THREE.Vector3(...size),
  );
  return pieces.flat(9).map((g) => g.applyMatrix4(matrix));
}

/** One paint for everything: the colours, the shine and the light come from the pieces. */
export const paint = () => {
  const material = shaded(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  const shade = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    shade(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.22, vFinish.x);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vFinish.y;');
  };
  return material;
};

export function fuse(pieces) {
  const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(pieces.flat(9)), 1e-5), paint());
  mesh.frustumCulled = false;
  return mesh;
}

export const box = () => new THREE.BoxGeometry(1, 1, 1);
export const ball = (detail = 24) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7));
export const ring = (radius, thickness, around = 40, across = 8) => new THREE.TorusGeometry(radius, thickness, across, around);

/**
 * A turned shape: profile is a list of [radius, height], from the bottom, around the outside, to
 * the top. Smoothed unless sharp.
 */
export function turned(profile, { around = 40, steps = 6, sharp = false } = {}) {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const line = sharp ? points : new THREE.SplineCurve(points).getPoints((points.length - 1) * steps);
  for (const p of line) p.x = Math.max(0, p.x);
  return new THREE.LatheGeometry(line, around);
}

/** A cord through some points. thickness is a number or a function of the share of its length. */
export function cord(points, thickness, { along = points.length * 6, across = 8, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
  const g = new THREE.TubeGeometry(curve, along, 1, across, closed);
  const position = g.getAttribute('position');
  const middle = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    curve.getPointAt(Math.min(1, i / along), middle);
    const size = typeof thickness === 'function' ? thickness(i / along) : thickness;
    for (let j = 0; j <= across; j++) {
      const k = i * (across + 1) + j;
      p.fromBufferAttribute(position, k).sub(middle).multiplyScalar(size).add(middle);
      position.setXYZ(k, p.x, p.y, p.z);
    }
  }
  return g;
}

/** A soft flat shape, like felt: an outline of [x, y] points and a rounded edge. It faces +z. */
export function felt(outline, thickness, { smooth = true } = {}) {
  const points = outline.map(([x, y]) => new THREE.Vector3(x, y, 0));
  const line = smooth ? new THREE.CatmullRomCurve3(points, true).getPoints(points.length * 6).slice(0, -1) : points;
  const round = thickness * 0.4;
  return new THREE.ExtrudeGeometry(new THREE.Shape(line.map(({ x, y }) => new THREE.Vector2(x, y))), {
    depth: thickness - 2 * round, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 3,
  }).translate(0, 0, round - thickness / 2);
}

/** Brings a geometry to a surface: move gets each point and changes it. Its normals are made again. */
export function bend(geometry, move) {
  for (const name of Object.keys(geometry.attributes)) if (name !== 'position') geometry.deleteAttribute(name);
  const g = mergeVertices(geometry, 1e-5);
  const position = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    move(p.fromBufferAttribute(position, i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A sewing button that faces +z: rim, four holes and the thread through them. */
export function button(radius, colour, thread, where = {}) {
  const t = radius * 0.3;
  const disc = turned(
    [[0, -t * 0.4], [0.96, -t * 0.4], [1, t * 0.4], [0.92, t], [0.74, t * 0.9], [0.6, t * 0.3], [0, t * 0.3]].map(([r, y]) => [r * radius, y]),
    { around: 28 },
  ).rotateX(Math.PI / 2);
  const holes = [0, 1, 2, 3].map((i) => {
    const angle = ((i + 0.5) * TAU) / 4;
    return piece(ball(8), 0x2a1712, {
      at: [Math.cos(angle) * radius * 0.32, Math.sin(angle) * radius * 0.32, t * 0.36], scale: [radius * 0.14, radius * 0.14, t * 0.1],
    });
  });
  const stitches = [1, -1].map((side) =>
    piece(new THREE.CapsuleGeometry(radius * 0.08, radius * 0.6, 3, 6), thread, { at: [0, 0, t * 0.5], turn: [0, 0, (side * Math.PI) / 4] }),
  );
  return place([piece(disc, colour, { shine: 0.4 }), holes, stitches], where);
}

/** The mouth of every creature: two soft curves, like a cat's, or one arc. It faces +z. */
export function mouth(width, thickness, colour, where, { arc = 0 } = {}) {
  const points = Array.from({ length: 17 }, (_, i) => {
    const x = i / 8 - 1;
    const y = arc ? arc * (x * x - 0.5) : 0.3 - 0.5 * Math.sqrt(Math.abs(Math.sin(Math.PI * x)));
    return [(x * width) / 2, (y * width) / 2, 0.02 * (1 - x * x)];
  });
  const line = cord(points, (t) => thickness * Math.min(1, 0.55 + 6 * Math.min(t, 1 - t)), { along: 40, across: 6 });
  return piece(line, colour, where);
}
