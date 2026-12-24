// Everything that swings on an outfit: capes, robes, hat tips, feathers. Each one is a net of
// points held by threads, which the body carries along while it moves and the wind of the run
// pushes back. It is rehearsed before the photographs, until a loop repeats itself.
import * as THREE from 'three';
import { paint as painted } from './kit.mjs';

/** Steps of the rehearsal between two frames, and how often the threads are tightened in each. */
const STEPS = 10;
const TIGHTEN = 4;
const GRAVITY = 11;
/** A loop is steady when no point is farther than this from where it was one turn before. */
const STEADY = 0.004;
const MOST_TURNS = 12;

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

export class Cloth {
  /**
   * across x down points. place(u, v) gives each one in the pose of the file, v going from what is
   * sewn to the free end, and hold(u, v) says how strongly it keeps to that place on the joint:
   * 1 is sewn, 0 is free. round joins both sides. against lists the capsules of the body it must
   * stay out of, as [joint, joint, radius]. paint(u, v, inside) is its colour, or [colour, shine, glow].
   */
  constructor(body, { across, down, place, hold, joint, round = false, thick = 0.02, paint, against = [], air = 1, fine = 3, weight = 1 }) {
    Object.assign(this, { body, across, down, round, thick, against, air, fine, weight });
    body.reset();
    this.joint = body.bone(joint);
    const back = this.joint.matrixWorld.clone().invert();
    this.at = [];
    this.home = [];
    this.hold = [];
    const spread = round ? across : across - 1;
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const [u, v] = [i / spread, j / (down - 1)];
        const p = place(u, v);
        this.at.push(p.clone());
        this.home.push(p.clone().applyMatrix4(back));
        this.hold.push(hold(u, v));
      }
    }
    this.before = this.at.map((p) => p.clone());
    this.goals = this.at.map((p) => p.clone());
    this.threads = [];
    const tie = (i, j, di, dj, strength) => {
      const other = round ? (i + di + across) % across : i + di;
      if (other < 0 || other >= across || j + dj >= down) return;
      const [from, to] = [j * across + i, (j + dj) * across + other];
      this.threads.push([from, to, this.at[from].distanceTo(this.at[to]), strength]);
    };
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        for (const [di, dj, strength] of [[1, 0, 1], [0, 1, 1], [1, 1, 0.5], [-1, 1, 0.5], [2, 0, 0.12], [0, 2, 0.2]]) tie(i, j, di, dj, strength);
      }
    }
    this.mesh = this.sew(paint);
    this.takes = [];
  }

  /** Follows the body of now for dt seconds. */
  step(dt, wind) {
    const { at, before, home, hold, goals } = this;
    const { matrixWorld } = this.joint;
    for (let k = 0; k < at.length; k++) {
      const p = at[k];
      const goal = goals[k].copy(home[k]).applyMatrix4(matrixWorld);
      if (hold[k] >= 1) {
        p.copy(goal);
        before[k].copy(goal);
        continue;
      }
      // What it had of speed, less what the air takes, plus the weight.
      a.copy(p).sub(before[k]);
      before[k].copy(p);
      const normal = this.normalOf(k, b);
      c.copy(wind).multiplyScalar(dt).sub(a);
      const push = c.dot(normal);
      a.addScaledVector(normal, push * Math.min(0.5, 7 * this.air * dt)).multiplyScalar(1 - 1.6 * dt);
      p.add(a);
      p.y -= GRAVITY * this.weight * dt * dt;
      p.lerp(goal, 1 - (1 - hold[k]) ** (dt * 60));
    }
    for (let n = 0; n < TIGHTEN; n++) {
      for (const [i, j, length, strength] of this.threads) {
        a.copy(at[j]).sub(at[i]);
        const now = a.length() || 1e-6;
        const free = [hold[i] < 1 ? 1 : 0, hold[j] < 1 ? 1 : 0];
        const both = free[0] + free[1];
        if (!both) continue;
        a.multiplyScalar(((now - length) / now) * strength / both);
        if (free[0]) at[i].add(a);
        if (free[1]) at[j].sub(a);
      }
      this.keepOut();
    }
  }

  /** Nothing goes into the body, nor under the ground. */
  keepOut() {
    for (const [from, to, radius, shift = [0, 0, 0], shiftTo = shift] of this.against) {
      const start = this.body.bone(from);
      const end = this.body.bone(to);
      const p0 = b.set(...shift).add(a.setFromMatrixPosition(start.matrixWorld));
      const p1 = c.set(...shiftTo).add(a.setFromMatrixPosition(end.matrixWorld)).sub(p0);
      const long = p1.lengthSq() || 1e-9;
      for (let k = 0; k < this.at.length; k++) {
        if (this.hold[k] >= 1) continue;
        const p = this.at[k];
        const t = Math.max(0, Math.min(1, a.copy(p).sub(p0).dot(p1) / long));
        a.sub(p1.clone().multiplyScalar(t));
        const away = a.length();
        if (away < radius) p.addScaledVector(a, (radius - away) / (away || 1e-6));
      }
    }
    for (const p of this.at) p.y = Math.max(p.y, 0.03);
  }

  normalOf(k, out) {
    const { across, down, round, at } = this;
    const i = k % across;
    const j = (k - i) / across;
    const left = round ? (i - 1 + across) % across : Math.max(0, i - 1);
    const right = round ? (i + 1) % across : Math.min(across - 1, i + 1);
    const u = new THREE.Vector3().subVectors(at[j * across + right], at[j * across + left]);
    const v = new THREE.Vector3().subVectors(at[Math.min(down - 1, j + 1) * across + i], at[Math.max(0, j - 1) * across + i]);
    return out.crossVectors(v, u).normalize();
  }

  /** The mesh: both faces of the cloth and its edges, with more points than the net. */
  sew(paint) {
    const { across, down, round, fine } = this;
    const wide = (round ? across : across - 1) * fine + 1;
    const tall = (down - 1) * fine + 1;
    Object.assign(this, { wide, tall });
    const count = wide * tall;
    const position = new THREE.BufferAttribute(new Float32Array(count * 6), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(count * 6), 3);
    const colour = new Float32Array(count * 6);
    const finish = new Float32Array(count * 4);
    const paintOf = new THREE.Color();
    for (let k = 0; k < count * 2; k++) {
      const inside = k >= count;
      const n = k % count;
      const got = paint((n % wide) / (wide - 1), Math.floor(n / wide) / (tall - 1), inside);
      const [value, shine = 0, glow = 0] = Array.isArray(got) ? got : [got];
      paintOf.set(value).toArray(colour, k * 3);
      finish.set([shine, glow], k * 2);
    }
    const index = [];
    const face = (p, q, r, s) => index.push(p, q, r, r, q, s);
    for (let j = 0; j < tall - 1; j++) {
      for (let i = 0; i < wide - 1; i++) {
        const k = j * wide + i;
        face(k, k + wide, k + 1, k + wide + 1);
        face(count + k, count + k + 1, count + k + wide, count + k + wide + 1);
      }
    }
    for (let i = 0; i < wide - 1; i++) {
      face(i, i + 1, count + i, count + i + 1);
      const k = (tall - 1) * wide + i;
      face(k, count + k, k + 1, count + k + 1);
    }
    if (!round) {
      for (let j = 0; j < tall - 1; j++) {
        const k = j * wide;
        face(k, count + k, k + wide, count + k + wide);
        face(k + wide - 1, k + 2 * wide - 1, count + k + wide - 1, count + k + 2 * wide - 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    geometry.setAttribute('finish', new THREE.BufferAttribute(finish, 2));
    const mesh = new THREE.Mesh(geometry, painted());
    mesh.frustumCulled = false;
    this.body.root.add(mesh);
    this.mesh = mesh;
    this.show(this.at);
    return mesh;
  }

  /** Remembers how it is now as the frame of that number. */
  keep(frame) {
    const take = this.at.map((p) => p.clone());
    const old = this.takes[frame];
    this.takes[frame] = take;
    return old ? Math.max(...take.map((p, i) => p.distanceTo(old[i]))) : Infinity;
  }

  /** Draws the net as a smooth cloth. */
  show(points) {
    const { across, down, round, fine, wide, tall, thick } = this;
    const { position, normal } = this.mesh.geometry.attributes;
    const row = (j) => Math.max(0, Math.min(down - 1, j));
    const column = (i) => (round ? ((i % across) + across) % across : Math.max(0, Math.min(across - 1, i)));
    const smooth = Array.from({ length: wide * tall }, () => new THREE.Vector3());
    for (let j = 0; j < tall; j++) {
      const [j0, tv] = [Math.floor(j / fine), (j % fine) / fine];
      const down4 = weights(tv);
      for (let i = 0; i < wide; i++) {
        const [i0, tu] = [Math.floor(i / fine), (i % fine) / fine];
        const across4 = weights(tu);
        const out = smooth[j * wide + i];
        for (let y = 0; y < 4; y++) {
          for (let x = 0; x < 4; x++) {
            const share = down4[y] * across4[x];
            if (share) out.addScaledVector(points[row(j0 + y - 1) * across + column(i0 + x - 1)], share);
          }
        }
      }
    }
    const count = wide * tall;
    for (let j = 0; j < tall; j++) {
      for (let i = 0; i < wide; i++) {
        const k = j * wide + i;
        const left = i > 0 ? k - 1 : round ? k + wide - 2 : k;
        const right = i < wide - 1 ? k + 1 : round ? k - wide + 2 : k;
        a.subVectors(smooth[right], smooth[left]);
        b.subVectors(smooth[Math.min(tall - 1, j + 1) * wide + i], smooth[Math.max(0, j - 1) * wide + i]);
        c.crossVectors(b, a).normalize();
        position.setXYZ(k, smooth[k].x + (c.x * thick) / 2, smooth[k].y + (c.y * thick) / 2, smooth[k].z + (c.z * thick) / 2);
        position.setXYZ(count + k, smooth[k].x - (c.x * thick) / 2, smooth[k].y - (c.y * thick) / 2, smooth[k].z - (c.z * thick) / 2);
        normal.setXYZ(k, c.x, c.y, c.z);
        normal.setXYZ(count + k, -c.x, -c.y, -c.z);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

/** Shares of four neighbours in a smooth curve through the two in the middle. */
const weights = (t) => [
  (-t + 2 * t * t - t ** 3) / 2, (2 - 5 * t * t + 3 * t ** 3) / 2, (t + 4 * t * t - 3 * t ** 3) / 2, (t ** 3 - t * t) / 2,
];

/**
 * Moves the body and lets every cloth follow. pose(share) puts the body in the movement, share
 * going from 0 to 1 in the given seconds. A movement that does not repeat starts from its first
 * pose, at rest. blow(share) is the speed of the air. Returns how to draw a frame.
 */
export function rehearse(body, cloths, { pose, frames, seconds, repeats = true, blow = () => new THREE.Vector3() }) {
  const dt = seconds / (frames * STEPS);
  const play = (share, wind = share) => {
    pose(share);
    body.root.updateMatrixWorld(true);
    for (const cloth of cloths) cloth.step(dt, blow(wind));
  };
  pose(0);
  body.root.updateMatrixWorld(true);
  for (const cloth of cloths) {
    cloth.takes = [];
    cloth.at.forEach((p, k) => cloth.before[k].copy(p.copy(cloth.home[k]).applyMatrix4(cloth.joint.matrixWorld)));
  }
  if (cloths.length) {
    if (!repeats) for (let n = 0; n < 1.6 / dt; n++) play(0);
    let moved = Infinity;
    for (let turn = 0; turn < (repeats ? MOST_TURNS : 1) && moved > STEADY; turn++) {
      moved = 0;
      for (let frame = 0; frame < frames; frame++) {
        for (const cloth of cloths) moved = Math.max(moved, cloth.keep(frame));
        for (let n = 1; n <= STEPS; n++) play((frame + n / STEPS) / frames);
      }
    }
  }
  return (frame) => {
    pose(frame / frames);
    body.root.updateMatrixWorld(true);
    for (const cloth of cloths) cloth.show(cloth.takes[frame]);
  };
}
