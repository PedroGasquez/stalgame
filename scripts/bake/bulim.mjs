// The Bulim: the painted teapot of Tripo, with joints, eyes and a face made here. It strolls while
// nobody bothers it and marches, cross, after who did.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel } from './body.mjs';
import { ball, cord, fuse, mouth, piece, place, strip, TAU } from './kit.mjs';
import { shaded } from './shade.mjs';

const { smoothstep } = THREE.MathUtils;
const TALL = 1.3;
const CREAM = 0xfaf0d6;
const INK = 0x24161a;
const PETROL = 0x1f6f7c;
const BARK = 0x4a2c22;

/** Middle of the body, where the lid closes and where each foot is. */
const MIDDLE = 0.025;
const LID = 0.93;
const FEET = [{ x: 0.2, z: 0.05 }, { x: -0.17, z: 0.05 }];

/** Frames of each walk, and those of the stroll that exist again with closed eyes. */
const MARCH = 8;
const STROLL = 8;
const BLINK = [3, 4, 5];

/** The file as one mesh with joints: 0 is the body, 1 the lid, 2 and 3 the feet. */
async function jointed(url) {
  const { scene } = await loadModel(url);
  let source;
  scene.traverse((node) => (source = node.isMesh ? node : source));
  scene.updateMatrixWorld(true);
  const geometry = mergeVertices(source.geometry.clone()).applyMatrix4(source.matrixWorld).rotateY(-Math.PI / 2);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(0, -min.y, 0).scale(TALL / (max.y - min.y), TALL / (max.y - min.y), TALL / (max.y - min.y));

  const position = geometry.getAttribute('position');
  const index = new Uint16Array(position.count * 4);
  const weight = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const foot = smoothstep(0.24 - y, 0, 0.1);
    const lid = Math.hypot(x - MIDDLE, z) < 0.42 ? smoothstep(y, LID, LID + 0.03) : 0;
    index.set([0, 1, x > MIDDLE ? 2 : 3, 0], i * 4);
    weight.set([1 - foot - lid, lid, foot, 0], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const { map } = source.material;
  const mesh = new THREE.SkinnedMesh(geometry, shaded(new THREE.MeshStandardMaterial({ map, roughness: 0.42 })));
  mesh.frustumCulled = false;
  const [body, lid, left, right] = Array.from({ length: 4 }, () => new THREE.Bone());
  lid.position.set(MIDDLE, LID, 0);
  body.add(lid);
  [left, right].forEach((bone, i) => bone.position.set(FEET[i].x, 0, FEET[i].z));
  const root = new THREE.Group();
  root.add(body, left, right, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([body, lid, left, right]), new THREE.Matrix4());
  return { root, body, lid, feet: [left, right] };
}

/** The scarf of the one that lives in the village, wound under the chin, with an end that swings. */
function scarf() {
  const wool = (_, u, v) => (Math.floor(u * 26) % 2 ? 0xa62f49 : 0xf6e6c4);
  const wound = [0, 1].map((n) => piece(cord(Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * TAU;
    return [MIDDLE + Math.sin(angle) * (0.47 - n * 0.015), 0.355 + n * 0.075 - 0.03 * Math.cos(angle), Math.cos(angle) * (0.475 - n * 0.015)];
  }), 0.062, { along: 130, across: 10, closed: true }), (_, u) => (Math.floor(u * 22 + n * 0.5) % 2 ? 0xa62f49 : 0xf6e6c4)));
  const end = (points) => piece(strip(points, 0.17, 0.055, { along: 30 }), (_, u, v) => (u > 0.93 ? 0xf6e6c4 : wool(_, u * 0.32, v)));
  return fuse([
    wound,
    piece(ball(18), 0xb93a54, { at: [0.27, 0.36, 0.45], scale: [0.09, 0.085, 0.075] }),
    end([[0.27, 0.36, 0.46], [0.3, 0.26, 0.55], [0.34, 0.12, 0.56], [0.36, 0.04, 0.6]]),
    end([[0.27, 0.36, 0.46], [0.37, 0.28, 0.49], [0.47, 0.2, 0.46], [0.53, 0.15, 0.47]]),
  ]);
}

/** Frames of the one in the village: still, blinking, talking with the lid, and a little dance. */
const DANCE = 8;
const TAME = { parado: [0, 2], fala: [2, 3], gesto: [5, DANCE] };
/** For the portrait: what is in its middle, how much of it is seen, and from how high. */
const BUST = { view: { at: [-0.02, 0.76, 0], units: 1.45 }, tilt: (18 * Math.PI) / 180 };

/** With tame, the one that lives in Vila Retalho: a scarf, no bad mood, and it stays where it is. */
export async function bulim(url, { tame = false } = {}) {
  const { root, body, lid, feet } = await jointed(url);

  // The eyes cover the painted ones, larger and turned up to who looks from above.
  const EYES = [
    { at: [0.262, 0.72, 0.42], turn: [-0.3, 0.5, 0] },
    { at: [-0.185, 0.73, 0.455], turn: [-0.3, -0.3, 0] },
  ];
  const eyes = fuse(EYES.map((where) => place([
    piece(ball(22), CREAM, { scale: [0.142, 0.158, 0.085] }),
    piece(ball(22), INK, { at: [0, -0.004, 0.036], scale: [0.106, 0.124, 0.068], shine: 1 }),
    piece(ball(12), 0xffffff, { at: [-0.034, 0.046, 0.094], scale: [0.035, 0.04, 0.018], glow: 0.6 }),
    piece(ball(8), 0xffffff, { at: [0.038, -0.046, 0.09], scale: [0.017, 0.019, 0.012], glow: 0.4 }),
  ], where)));
  const lash = [[-0.115, 0.004, 0.05], [-0.06, -0.038, 0.094], [0, -0.05, 0.106], [0.06, -0.038, 0.094], [0.115, 0.004, 0.05]];
  const lids = fuse(EYES.map((where) => place([
    piece(ball(22), PETROL, { scale: [0.15, 0.166, 0.114] }),
    piece(cord(lash, 0.017, { along: 20, across: 6 }), INK),
  ], where)));
  const cheeks = [[0.41, 0.6, 0.325, 0.9], [-0.325, 0.6, 0.4, -0.66]];
  const lips = { at: [0.035, 0.585, 0.515], turn: [0.02, 0.06, 0] };
  const blush = cheeks.map(([x, y, z, turn]) => piece(ball(14), 0xef8f7c, { at: [x, y, z], turn: [0, turn, 0], scale: [0.062, 0.042, 0.022] }));
  const smile = fuse([mouth(0.15, 0.017, INK, lips), blush]);
  const pout = fuse([
    mouth(0.11, 0.018, INK, lips, { arc: -0.6 }),
    blush.map((g) => g.clone()),
    EYES.map((where, i) => place([
      piece(new THREE.CapsuleGeometry(0.028, 0.17, 4, 10), BARK, { at: [0, 0.128, 0.085], turn: [0, 0, Math.PI / 2 + (i ? -0.42 : 0.42)] }),
    ], where)),
  ]);
  body.add(eyes, lids, smile, pout);

  const step = (phase, { stride, lift, roll, bob, clatter, lean }) => {
    const swing = Math.sin(TAU * phase);
    // Up on each foot in turn and heavy between them.
    const down = Math.cos(TAU * 2 * phase) * 0.5 + 0.5;
    const tall = 1 - 0.07 * bob * down + 0.05 * bob * (1 - down);
    body.position.set(0.05 * roll * swing, 0.09 * bob * (1 - down), 0);
    body.rotation.set(lean, -0.07 * roll * Math.cos(TAU * phase), -0.13 * roll * swing);
    body.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
    feet.forEach((foot, i) => {
      const turn = TAU * (phase + (i ? 0.5 : 0));
      // Planted while it goes back, in the air while it comes forward.
      const forward = Math.cos(turn);
      const up = Math.max(0, -Math.sin(turn));
      foot.position.set(FEET[i].x, lift * up, FEET[i].z + stride * forward);
      foot.rotation.x = -0.5 * up * forward + 0.25 * up;
    });
    // The lid jumps a little after the weight falls.
    const jump = Math.max(0, Math.cos(TAU * 2 * (phase - 0.13))) ** 2;
    lid.position.set(MIDDLE, LID + clatter * 0.075 * jump, 0);
    lid.rotation.set(0.06 * clatter * jump, 0, 0.12 * clatter * Math.sin(TAU * (phase - 0.13)));
  };

  if (tame) {
    body.add(scarf());
    const speech = fuse([blush.map((g) => g.clone()), place([
      piece(ball(18), INK, { scale: [0.068, 0.06, 0.03] }), piece(ball(14), 0xdc6470, { at: [0, -0.022, 0.014], scale: [0.042, 0.028, 0.02] }),
    ], lips)]);
    body.add(speech);
    const calm = { stride: 0, lift: 0, roll: 0, bob: 0, clatter: 0, lean: -0.05 };
    const show = (frame) => {
      const [talking, dancing] = [frame >= 2 && frame < 5, frame >= 5];
      eyes.visible = frame !== 1;
      lids.visible = frame === 1;
      pout.visible = false;
      speech.visible = talking && frame !== 3;
      smile.visible = !speech.visible;
      step(dancing ? (frame - 5) / DANCE : 0, dancing ? { stride: 0, lift: 0.13, roll: 1.1, bob: 0.8, clatter: 0.9, lean: -0.06 } : calm);
      // The lid is his jaw: it opens at each word.
      const open = talking ? [0.09, 0.02, 0.05][frame - 2] : 0;
      lid.position.y = Math.max(lid.position.y, LID + open);
      if (talking) lid.rotation.set((-0.16 * open) / 0.09, 0, 0.08 * (frame - 3));
    };
    return { root, frames: 5 + DANCE, acts: TAME, pose: show, show, bust: BUST, moods: { fala: 0, alegre: 6 } };
  }

  return {
    root,
    frames: MARCH + STROLL + BLINK.length,
    pose(frame) {
      const calm = frame >= MARCH;
      const closed = frame >= MARCH + STROLL;
      lids.visible = closed;
      eyes.visible = !closed;
      smile.visible = calm;
      pout.visible = !calm;
      if (!calm) step(frame / MARCH, { stride: 0.17, lift: 0.14, roll: 1, bob: 1, clatter: 1, lean: 0.1 });
      else step((closed ? BLINK[frame - MARCH - STROLL] : frame - MARCH) / STROLL, { stride: 0.11, lift: 0.08, roll: 0.75, bob: 0.45, clatter: 0.25, lean: -0.02 });
    },
  };
}
