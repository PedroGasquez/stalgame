// Pieces for the models made in code. A piece is a geometry that carries its paint in each vertex:
// color, and finish = [shine, glow]. fuse() makes one mesh of many pieces.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shaded } from './shade.mjs';

export const TAU = Math.PI * 2;

/**
 * colour is a number, or a function that returns one from a point of the piece, before it is placed,
 * and from its place in the geometry when it has one: u along, v around.
 */
export function piece(geometry, colour, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, shine = 0, glow = 0 } = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const colours = new Float32Array(position.count * 3);
  const paint = new THREE.Color();
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    paint.set(typeof colour === 'function' ? colour(p.fromBufferAttribute(position, i), uv?.getX(i), uv?.getY(i)) : colour).toArray(colours, i * 3);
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

/** The same for pieces that are laid again in every pose: nothing is joined, so they keep how many points they have. */
export function tack(pieces) {
  const mesh = new THREE.Mesh(mergeGeometries(pieces.flat(9)), paint());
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

/** Bends pieces that are ready, with their normals: move changes each point. */
export function warp(pieces, move) {
  const [p, n, a, b] = Array.from({ length: 4 }, () => new THREE.Vector3());
  return [pieces].flat(9).map((g) => {
    const [position, normal] = [g.getAttribute('position'), g.getAttribute('normal')];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      // Two short steps on the surface say how it turns.
      a.set(n.y, n.z, n.x).cross(n).setLength(1e-3);
      b.crossVectors(n, a).setLength(1e-3).add(p);
      a.add(p);
      for (const point of [p, a, b]) move(point);
      n.crossVectors(a.sub(p), b.sub(p)).normalize();
      position.setXYZ(i, p.x, p.y, p.z);
      normal.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  });
}

/**
 * A board of old wood, in points no farther apart than fine: rounded edges that years of hands
 * wore pale, and veins along its longest side. stain(p, colour) may change the colour of each
 * point, and carve then moves it.
 */
export function board(size, colour, where = {}, { round = 0.05, fine = 0.11, veins = 0.13, worn = 0.6, pale = 0xe6ae6e, seed = size[0] * 7 + size[1] * 3, carve, stain } = {}) {
  const half = size.map((side) => side / 2);
  const r = Math.min(round, ...half);
  const cells = size.map((side) => Math.max(1, Math.round((side - 2 * r) / fine)));
  const g = bend(new THREE.BoxGeometry(...size, ...cells.map((n) => n + 2)), (p) => {
    const inner = p.toArray().map((value, axis) => {
      // The first and the last row of points are the rounded edge.
      const [h, n] = [half[axis], cells[axis]];
      const row = Math.round(((value + h) / (2 * h)) * (n + 2));
      return [row === 0 ? -h : row === n + 2 ? h : r - h + ((row - 1) * 2 * (h - r)) / n, h - r];
    });
    p.fromArray(inner.map(([value]) => value));
    const core = new THREE.Vector3(...inner.map(([value, most]) => Math.max(-most, Math.min(most, value))));
    p.sub(core);
    if (p.lengthSq() > 0) p.setLength(r);
    p.add(core);
  });
  const along = size.indexOf(Math.max(...size));
  const [one, two] = [0, 1, 2].filter((axis) => axis !== along);
  const [base, edge, out] = [new THREE.Color(colour), new THREE.Color(pale), new THREE.Color()];
  const paint = (p) => {
    const q = p.toArray();
    const across = (q[one] + q[two] * 0.7) * 8 + seed + 0.7 * Math.sin(q[along] * 1.3 + seed);
    out.copy(base).multiplyScalar(1 + veins * (0.65 * Math.sin(across) + 0.35 * Math.sin(across * 2.7 + q[along])));
    // On a face one of these is 0; the next one is how far the closest edge is.
    const near = q.map((value, axis) => half[axis] - Math.abs(value)).sort((a, b) => a - b)[1];
    out.lerp(edge, worn * Math.max(0, 1 - near / (r * 1.7)) * (0.7 + 0.3 * Math.sin(q[along] * 6 + seed * 5)));
    return stain?.(p, out) ?? out;
  };
  const painted = piece(g, paint);
  return place(carve ? warp(painted, carve) : [painted], where)[0];
}

/** A flat band along some points, width by thick, that lies on the direction flat. u goes along it. */
export function strip(points, width, thick, { flat = [1, 0, 0], along = points.length * 7, across = 12 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const [middle, tangent, side, up] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const [at, uv, index] = [[], [], []];
  const value = (amount, t) => (typeof amount === 'function' ? amount(t) : amount);
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    curve.getPointAt(t, middle);
    curve.getTangentAt(t, tangent);
    side.set(...flat).addScaledVector(tangent, -side.set(...flat).dot(tangent)).normalize();
    up.crossVectors(tangent, side);
    for (let j = 0; j <= across; j++) {
      const angle = (j / across) * TAU;
      const [w, h] = [(Math.cos(angle) * value(width, t)) / 2, (Math.sin(angle) * value(thick, t)) / 2];
      at.push(middle.x + side.x * w + up.x * h, middle.y + side.y * w + up.y * h, middle.z + side.z * w + up.z * h);
      uv.push(t, j / across);
      if (i < along && j < across) {
        const k = i * (across + 1) + j;
        index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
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
