// The Valete Rasgado: the living card of Tripo, taken apart. The card bends like paper, the arms and
// legs of wire are wound again in every pose, and the needle has both hands or one. It marches with
// the weight on the foot that is down; the crown and the card always come a little late.
import * as THREE from 'three';
import { clamp, dye, Figure, grime, joint, lerp, retake, smoothstep, spring, supple, swing, vec } from './figure.mjs';
import { ball, cord, fuse, piece, ring, TAU } from './kit.mjs';
import { shaded } from './shade.mjs';

/** Height in the game, to the tip of the needle. */
const TALL = 1.9;

const PAPER = dye(0xe3d1a6);
const DIRT = dye(0x8d6b42);
const WINE = dye(0x86203c);
const SHADOW = dye(0x3a0d1f);
const IRON = dye(0xb9c0c4);
const BLOT = dye(0x3d2a26);
const BLACK = dye(0x1c1118);
const STEEL = 0xb9c0c4;
const AMBER = 0xffa51f;
const INK = 0x1c1118;
const WIRE = { thick: 0.021, wire: 0.0075, core: 0x1b151d, colour: 0x635a68 };

/** The foot of the card, on which it leans and bends, and how tall it is from there. */
const FOOT = vec(-0.02, 0.24, -0.08);
const HIGH = 0.66;
/** The card stands this much higher than in the file: longer legs of wire say more. */
const LEGS = 0.055;
/** Where the hands hold and where their wrists are, in the file. */
const GRIP = vec(-0.278, 0.697, 0.14);
const GRIP_WRIST = vec(-0.284, 0.665, 0.055);
const PALM = vec(0.317, 0.385, -0.118);
const BOOTS = [vec(0.078, 0, -0.1), vec(-0.19, 0, -0.1)];
const ANKLE = 0.145;
/** Where each arm and each leg comes out of the card. */
const SHOULDERS = [vec(0.205, 0.555, -0.08), vec(-0.236, 0.55, -0.075)];
const HIPS = [vec(0.078, 0.245, -0.08), vec(-0.165, 0.245, -0.08)];

/** The slanted sides of the card. */
const leftSide = (y) => lerp(-0.263, -0.232, (y - 0.25) / 0.63);
const rightSide = (y) => lerp(0.191, 0.222, (y - 0.26) / 0.6);

function partOf(x, y, z) {
  if (y < 0.158) return x > 0 ? 'left' : x > -0.33 ? 'right' : null;
  // The third hand that held the needle low, the thread and the shaft, which is made again.
  if (x < -0.235 && z > 0.06 && y < 0.63) return null;
  if (y > 0.757 && Math.hypot(x + 0.271 - (y - 0.77) * 0.052, z - 0.137) < 0.05) return 'tip';
  if (x < -0.215 && z > 0.035 && y < 0.77) return 'grip';
  if (x > 0.225 && y < 0.395) return 'hand';
  if (x > 0.045 && y > 0.885 - (x - 0.06) * 0.33) return 'crown';
  const flat = z > -0.1085 && y > 0.236;
  return flat && x > leftSide(y) - 0.006 && x < rightSide(y) + 0.006 ? 'card' : null;
}

/** How far a place of the face is from a line through these points. */
function offLine(x, y, points) {
  let least = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
    least = Math.min(least, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
  }
  return least;
}
/** The face of the file is lost from as far as the game looks: its grin, its stitches and the holes of its eyes are inked again. */
const GRIN = [[-0.142, 0.735], [-0.12, 0.71], [-0.075, 0.69], [-0.01, 0.678], [0.05, 0.683], [0.1, 0.703], [0.13, 0.729]];
const STITCHES = [[-0.105, 0.7], [-0.055, 0.684], [0, 0.677], [0.05, 0.682], [0.097, 0.7]].map(([x, y]) => [[x - 0.004, y - 0.026], [x + 0.004, y + 0.026]]);
const HOLES = [[[-0.128, 0.803], [-0.118, 0.752], [-0.072, 0.744], [-0.05, 0.756], [-0.128, 0.803]], [[0.108, 0.805], [0.098, 0.75], [0.05, 0.742], [0.03, 0.753], [0.108, 0.805]]];
const BROWS = [[[-0.142, 0.822], [-0.034, 0.75]], [[0.122, 0.824], [0.014, 0.747]]];
function inked(x, y) {
  const lines = Math.min(offLine(x, y, GRIN) - 0.0085, ...STITCHES.map((points) => offLine(x, y, points) - 0.0055), ...BROWS.map((points) => offLine(x, y, points) - 0.0115), ...HOLES.map((points) => offLine(x, y, points) - 0.013));
  return 1 - smoothstep(lines, -0.002, 0.002);
}

const CLOTH = new Set(['left', 'right', 'grip', 'hand', 'crown']);
/** Old cardboard in the place of the bright yellow, and a wine that has seen many cellars. */
function age({ x, y, z }, colour) {
  const { h, s, l } = colour.getHSL({});
  const dirt = grime({ x, y, z }, 0.05);
  const part = partOf(x, y, z);
  if (part === 'tip') {
    colour.copy(IRON).multiplyScalar(0.75 + 0.6 * l);
    return;
  }
  const wine = s > 0.35 && (h > 0.86 || h < 0.05);
  if (CLOTH.has(part)) {
    // What the file left grey is cloth too; its laces and its shadows stay dark.
    const light = wine ? l * 2.7 : l * 1.75;
    colour.copy(SHADOW).lerp(WINE, clamp(light - 0.12 * dirt, 0, 1.3));
    // Inside of the crown.
    if (part === 'crown' && !wine && Math.hypot(x - 0.135, z + 0.035) < 0.066) colour.copy(SHADOW).multiplyScalar(0.55 + 0.4 * l);
    return;
  }
  if (wine) {
    colour.copy(SHADOW).lerp(WINE, clamp(l * 2.7 - 0.12 * dirt, 0, 1.25));
    return;
  }
  const ink = l < 0.3 && s < 0.6;
  // What is close to an edge has been held by many hands.
  const edge = Math.min(x - leftSide(y), rightSide(y) - x, y - 0.24, 0.905 - y);
  const worn = 1 - smoothstep(edge, -0.005, 0.07);
  const light = s < 0.25 && l > 0.3 ? 0.75 : smoothstep(Math.max(colour.r, colour.g), 0.42, 0.93);
  if (ink) colour.copy(BLOT).multiplyScalar(0.7 + l);
  else colour.copy(DIRT).lerp(PAPER, clamp(light - 0.42 * worn * (0.5 + dirt) - 0.22 * smoothstep(dirt, 0.5, 0.9), 0, 1));
  if (z > -0.075) colour.lerp(BLACK, inked(x, y));
}

/** The back of the card, drawn by us: crossed threads on worn cloth, and a button in the middle. */
function backPicture() {
  const [w, h] = [230, 330];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = canvas.getContext('2d');
  c.fillStyle = '#d6c08f';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#6f1a34';
  c.beginPath();
  c.roundRect(20, 20, w - 40, h - 40, 14);
  c.fill();
  c.save();
  c.clip();
  c.lineWidth = 7;
  c.strokeStyle = '#c9a873';
  c.setLineDash([17, 9]);
  for (let d = -h; d < w + h; d += 46) {
    c.beginPath();
    c.moveTo(d, 0);
    c.lineTo(d + h, h);
    c.moveTo(d, h);
    c.lineTo(d + h, 0);
    c.stroke();
  }
  c.setLineDash([]);
  const disc = (x, y, r, style) => {
    c.fillStyle = style;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  disc(w / 2, h / 2, 56, '#d6c08f');
  disc(w / 2, h / 2, 46, '#2a1420');
  disc(w / 2, h / 2, 38, '#b78a3e');
  for (const [x, y] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) disc(w / 2 + x, h / 2 + y, 7, '#2a1420');
  c.restore();
  // Stains, worn corners and a fold across.
  for (let i = 0; i < 90; i++) {
    const [x, y] = [(Math.sin(i * 12.9898) * 43758.5453) % 1, (Math.sin(i * 78.233) * 12543.123) % 1].map(Math.abs);
    disc(x * w, y * h, 4 + 15 * Math.abs(Math.sin(i * 3.7)), `rgb(70 44 26 / ${i % 3 ? 7 : 13}%)`);
  }
  c.fillStyle = 'rgb(60 36 20 / 45%)';
  c.fillRect(0, h * 0.37, w, 4);
  c.fillStyle = 'rgb(255 240 205 / 35%)';
  c.fillRect(0, h * 0.37 + 4, w, 3);
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
}

/** A plate over the back, with enough points to bend with the card. */
function back() {
  const [low, high, round] = [0.244, 0.9, 0.034];
  const g = new THREE.PlaneGeometry(1, 1, 16, 26);
  const position = g.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [u, v] = [position.getX(i) + 0.5, position.getY(i) + 0.5];
    const y = lerp(low, high, v);
    const near = Math.min(y - low, high - y);
    const inset = near < round ? round - Math.sqrt(round ** 2 - (round - near) ** 2) : 0;
    position.setXYZ(i, lerp(rightSide(y) - inset, leftSide(y) + inset, u), y, -0.113);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, shaded(new THREE.MeshStandardMaterial({ map: backPicture(), roughness: 0.9, side: THREE.DoubleSide })));
  mesh.frustumCulled = false;
  return mesh;
}

/** The needle around the hand that holds it: its shaft, its eye and the thread in it. y goes along it. */
const shaft = () => fuse([
  piece(cord([[0, -0.5, 0], [0, -0.2, 0], [0, 0.12, 0]], 0.0135, { along: 12, across: 10 }), STEEL, { shine: 0.7 }),
  piece(ring(0.024, 0.0095, 26, 8), STEEL, { at: [0, -0.525, 0], scale: [0.85, 1.7, 1], shine: 0.7 }),
]);
const thread = (points) => piece(cord(points, (t) => 0.0085 * (1.1 - 0.6 * t), { along: 40, across: 6 }), 0xb12a49);

/** The amber that burns in the holes of its eyes, narrow under the brows. */
const eyes = () => fuse([[-0.088, 0.762, 0.42], [0.07, 0.761, -0.42]].map(([x, y, turn]) => [
  piece(ball(16), AMBER, { at: [x, y, -0.034], turn: [-0.2, 0, -turn], scale: [0.03, 0.0165, 0.011], glow: 1 }),
  piece(ball(12), 0xfff0b0, { at: [x, y, -0.026], turn: [-0.2, 0, -turn], scale: [0.0135, 0.0105, 0.008], glow: 1 }),
]));

export async function puppet(url) {
  const figure = await Figure.load(url);
  figure.repaint(age);
  const parts = Object.fromEntries(Object.entries(figure.cut(partOf)).map(([name, g]) => [name, figure.mesh(g)]));
  const root = new THREE.Group();
  root.scale.setScalar(TALL);
  const from = (mesh, { x, y, z }) => {
    mesh.geometry.translate(-x, -y, -z);
    return mesh;
  };

  const body = joint(root);
  const sheets = [parts.card, back(), eyes()].map((mesh) => {
    body.add(from(mesh, FOOT));
    return supple(mesh);
  });
  const CROWN = vec(0.125, 0.86, -0.06);
  const crown = joint(body, from(parts.crown, CROWN));
  const needle = joint(root, from(parts.grip, GRIP));
  const pole = joint(needle, from(parts.tip, GRIP), shaft());
  const hand = joint(root, from(parts.hand, PALM));
  const boots = [parts.left, parts.right].map((mesh, i) => joint(root, from(mesh, BOOTS[i])));
  const limbs = Array.from({ length: 4 }, (_, i) => {
    const mesh = fuse(spring([[0, 0, 0], [0, 0.1, 0.01], [0, 0.2, 0]], { ...WIRE, turns: i < 2 ? 11 : 7 }));
    root.add(mesh);
    return mesh;
  });
  const trail = fuse([thread([[0, 0, 0], [0, 0.1, 0.01], [0, 0.2, 0]])]);
  root.add(trail);

  /** Where a point of the card of the file is in a pose, on the root. */
  let sheet = () => {};
  const n = vec();
  const carried = (p) => {
    const q = p.clone().sub(FOOT);
    sheet(q, n.set(0, 0, 1));
    return q.applyMatrix4(body.matrix);
  };
  /** Winds a limb from the card to a joint: aside is where its elbow or its knee goes. */
  const wind = (mesh, start, out, end, into, aside, turns) => {
    const middle = start.clone().lerp(end, 0.5).add(aside);
    retake(mesh, fuse(spring([start, start.clone().addScaledVector(out, 0.03), middle, end.clone().addScaledVector(into, 0.03), end], { ...WIRE, turns })).geometry);
  };

  /**
   * lean, turn, roll: of the card, which bows forward and twists from its foot up; up, side and
   * ahead: where that foot is. feet: { ahead, up, tilt, out, aside } of each boot. hold: where the
   * hand of the needle is and how it is turned; grasp: the same for the other. Both are on the
   * root, or on the card when `worn`. slide: how far the needle went through the hand. hat: how
   * high the crown jumps, how it nods and rolls. tail: the thread, from the eye of the needle.
   */
  function take({ lean = 0, turn = 0, roll = 0, bow = 0, twist = 0, up = 0, side = 0, ahead = 0, feet, hold, slide = 0, grasp, hat = [0, 0, 0], tail, elbows = [0, 0] }) {
    body.position.set(FOOT.x + side, FOOT.y + LEGS + up, FOOT.z + ahead);
    body.rotation.set(lean, turn, roll);
    body.updateMatrix();
    const each = bow / HIGH;
    sheet = (p, normal) => {
      swing(p, normal, 'y', (twist * p.y) / HIGH);
      const angle = each * p.y;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const [along, over] = Math.abs(each) < 1e-4 ? [p.y, 0] : [sin / each, (1 - cos) / each];
      p.set(p.x, along - p.z * sin, over + p.z * cos);
      [normal.y, normal.z] = [normal.y * cos - normal.z * sin, normal.y * sin + normal.z * cos];
    };
    for (const bend of sheets) bend(sheet);
    const top = CROWN.clone().sub(FOOT);
    sheet(top, n.set(0, 0, 1));
    const angle = (bow * (CROWN.y - FOOT.y)) / HIGH;
    crown.position.copy(top).add(vec(0, hat[0], 0));
    crown.rotation.set(angle + hat[1], (twist * (CROWN.y - FOOT.y)) / HIGH, hat[2]);

    const put = (group, { at, turned = [0, 0, 0], worn = false }) => {
      group.position.set(...at);
      group.rotation.set(...turned);
      if (worn) {
        group.position.copy(carried(group.position.clone()));
        group.quaternion.premultiply(body.quaternion);
      }
      group.updateMatrix();
    };
    pole.position.y = slide;
    put(needle, hold);
    put(hand, grasp);
    const wrists = [vec(0, 0, 0).applyMatrix4(hand.matrix), GRIP_WRIST.clone().sub(GRIP).applyMatrix4(needle.matrix)];
    const into = [vec(0, 1, 0).transformDirection(hand.matrix), vec(0, -0.25, -1).transformDirection(needle.matrix)];
    [1, -1].forEach((way, i) => {
      const out = vec(way, -0.1, -0.15).normalize().transformDirection(body.matrix);
      const loose = Math.max(0, 0.34 - wrists[i].distanceTo(carried(SHOULDERS[i])));
      wind(limbs[i], carried(SHOULDERS[i]), out, wrists[i], into[i], vec(way * (0.03 + 0.4 * loose), -0.02 - 0.25 * loose + elbows[i], -0.03), 11);
    });
    boots.forEach((boot, i) => {
      const { ahead: z = 0, up: y = 0, tilt = 0, out = 0, aside = 0 } = feet[i];
      const way = i ? -1 : 1;
      // It turns on its heel or on its toes, and never goes through the ground.
      boot.rotation.set(tilt, way * out, 0);
      boot.position.set(BOOTS[i].x + way * aside, y + Math.max(0, Math.sin(tilt) * 0.115) + Math.max(0, -Math.sin(tilt) * 0.055), BOOTS[i].z + z);
      boot.updateMatrix();
      const ankle = vec(0, ANKLE, -0.006).applyMatrix4(boot.matrix);
      const hip = carried(HIPS[i]);
      const loose = Math.max(0, 0.2 - hip.distanceTo(ankle));
      wind(limbs[2 + i], hip, vec(0, -1, 0).transformDirection(body.matrix), ankle, vec(0, 1, 0).transformDirection(boot.matrix), vec(way * 0.3 * loose, 0, 0.45 * loose), 7);
    });
    const eye = vec(0, slide - 0.55, 0).applyMatrix4(needle.matrix);
    retake(trail, fuse([thread([eye, ...tail.map(([x, y, z]) => eye.clone().add(vec(x, y, z)))])]).geometry);
  }
  return { root, take };
}

/** Heights it covers with two steps, and the share of them each foot is on the ground. */
export const STRIDE = 0.66;
const DOWN = 0.56;

/** A foot of the march at a time of it, 0 when it lands ahead: it is planted, rolls to its toes, kicks and stamps. */
function step(time) {
  const t = ((time % 1) + 1) % 1;
  const reach = (STRIDE * DOWN) / 2;
  if (t < DOWN) {
    const late = smoothstep(t, DOWN - 0.16, DOWN);
    return { ahead: reach - STRIDE * t, up: 0, tilt: -0.34 * (1 - smoothstep(t, 0, 0.07)) + 0.62 * late };
  }
  const s = (t - DOWN) / (1 - DOWN);
  // It goes a little beyond the place where it lands, like the kick of a parade.
  const forward = smoothstep(s, 0, 0.78) + 0.12 * Math.sin(Math.PI * smoothstep(s, 0.5, 1));
  return { ahead: lerp(-reach, reach, forward), up: 0.105 * Math.sin(Math.PI * s ** 0.85) ** 0.9, tilt: lerp(0.62, -0.42, smoothstep(s, 0.05, 0.6)) };
}

export function march(share) {
  const wave = (late, times = 1) => Math.cos(TAU * times * (share - late));
  const feet = [step(share), step(share + 0.5)].map((foot) => ({ ...foot, out: -0.16 }));
  // Low just after each foot lands, high when the legs pass.
  const weight = wave(0.09, 2);
  const swingOf = wave(0.52);
  return {
    up: -0.032 * weight,
    side: 0.022 * wave(0.25 + 0.02),
    lean: -0.13 + 0.035 * wave(0.12, 2),
    turn: -0.17 * wave(0.03),
    roll: -0.075 * wave(0.27),
    bow: 0.02 + 0.19 * wave(0.17, 2),
    twist: 0.16 * wave(0.12),
    feet,
    hold: { at: [-0.292, 0.6 + 0.018 * wave(0.16, 2), 0.09 + 0.035 * wave(0.05)], turned: [0.1 + 0.05 * wave(0.2, 2), 0, 0.03 + 0.05 * wave(0.3)], worn: true },
    grasp: { at: [0.33, 0.4 + 0.075 * Math.max(0, swingOf), -0.07 + 0.17 * swingOf], turned: [-0.75 * swingOf, 0, 0.16], worn: true },
    hat: [0.028 * Math.max(0, wave(0.2, 2)), 0.1 * wave(0.24, 2), 0.09 * wave(0.36)],
    tail: Array.from({ length: 6 }, (_, i) => {
      const t = (i + 1) / 6;
      return [-0.03 * t - 0.035 * t * Math.sin(TAU * (share - t * 0.6)), -0.03 + 0.05 * Math.sin(TAU * (2 * share - t * 0.8)) * t - 0.05 * t, -0.3 * t];
    }),
  };
}

const MARCH = 8;
/** Seen from its side a card is only a line. There it turns its face to who watches the game, and its legs go on where they were going. */
const FACING = [0, -0.12, -0.5, 0, 0, 0, 0.5, 0.12];
/** From above, who leans towards the camera shows only the edge of the card: there he keeps his face up. */
const FOLDS = [0.3, 0.34, 0.5, 1, 1, 1, 0.5, 0.34];

/** The thread behind the needle: how far it goes, how high it swings and at what time of its wave. */
const flying = (far, high, time) => Array.from({ length: 6 }, (_, i) => {
  const t = (i + 1) / 6;
  return [0.05 * t * Math.sin(TAU * (time + t)), high * t * Math.sin(TAU * (time + t * 0.9)) + 0.03 * t, -far * t];
});
const LEVEL = Math.PI / 2;

/** The blow, act by act. The feet of the lunge slide on the ground; in the rest the needle is stuck in it. */
const BLOW = [
  // The needle comes down while the weight goes to the foot behind.
  {
    up: 0.012, lean: -0.1, turn: -0.42, roll: 0.05, bow: -0.12, twist: -0.12, ahead: -0.03,
    feet: [{ ahead: 0.12, up: 0.05, tilt: -0.3 }, { ahead: -0.13, out: 0.35 }],
    hold: { at: [-0.25, 0.53, 0.0], turned: [0.85, 0, 0.05] }, slide: 0.1, grasp: { at: [0.1, 0.56, 0.16], turned: [-1.5, 0.3, -0.6] },
    hat: [0.012, -0.12, 0.05], tail: flying(0.26, 0.03, 0.2),
  },
  // Aimed: drawn back like a bow, low, both hands on it.
  {
    up: -0.055, lean: 0.02, turn: -0.62, roll: 0.03, bow: -0.27, twist: -0.18, ahead: -0.085,
    feet: [{ ahead: 0.17, out: 0.05 }, { ahead: -0.2, out: 0.5, aside: 0.02 }],
    hold: { at: [-0.19, 0.4, -0.12], turned: [LEVEL, 0, 0] }, slide: 0.24, grasp: { at: [-0.13, 0.425, 0.17], turned: [-1.45, 0.2, -1.0] },
    hat: [0, -0.2, 0.08], tail: flying(0.22, 0.05, 0.55), elbows: [-0.06, 0.02],
  },
  // The spring lets go.
  {
    face: 1.8,
    up: -0.02, lean: 0.52, turn: 0.18, roll: -0.05, bow: 0.12, twist: 0.14, ahead: 0.03,
    feet: [{ ahead: 0.3, up: 0.05, tilt: -0.3 }, { ahead: -0.3, tilt: 0.75, out: 0.25 }],
    hold: { at: [-0.17, 0.44, 0.3], turned: [LEVEL + 0.04, 0, 0] }, slide: 0.24, grasp: { at: [0.34, 0.55, -0.24], turned: [1.7, 0, 0.5] },
    hat: [0.02, -0.3, 0], tail: flying(0.42, 0.05, 0),
  },
  ...[0, 1].map((beat) => ({
    face: 1.8,
    up: -0.06 - 0.012 * beat, lean: 0.66 - 0.06 * beat, turn: 0.14, roll: -0.04 + 0.05 * beat, bow: 0.2 - 0.24 * beat, twist: 0.12 - 0.16 * beat, ahead: 0.02,
    feet: [{ ahead: 0.31, tilt: -0.12 * beat }, { ahead: -0.34, up: 0.02 + 0.075 * beat, tilt: 0.95, out: 0.2 }],
    hold: { at: [-0.165, 0.42 + 0.012 * beat, 0.33], turned: [LEVEL + 0.02, 0, 0] }, slide: 0.24,
    grasp: { at: [0.36, 0.5 + 0.09 * beat, -0.3], turned: [1.9, 0, 0.5] },
    hat: [0.035 - 0.02 * beat, -0.42 + 0.12 * beat, 0.06], tail: flying(0.48, 0.06, 0.3 + 0.5 * beat),
  })),
  // It stops, and the card does not: it folds over the needle, whose tip is in the ground.
  {
    face: 1.6,
    up: -0.05, lean: 0.36, turn: 0.05, roll: 0, bow: 0.72, twist: 0.05, ahead: 0.05,
    feet: [{ ahead: 0.22, tilt: -0.1 }, { ahead: -0.2, tilt: 0.55, out: 0.2 }],
    hold: { at: [-0.1, 0.33, 0.27], turned: [2.33, 0, 0] }, slide: 0.17, grasp: { at: [0.05, 0.42, 0.2], turned: [-1.2, 0.2, -0.9] },
    hat: [0.05, 0.3, -0.12], tail: flying(0.16, 0.12, 0.7),
  },
  // Out of breath, hung on the needle.
  ...[0, 1].map((breath) => ({
    face: 1.6,
    up: -0.058 + 0.034 * breath, lean: 0.16 - 0.05 * breath, turn: 0.06, roll: 0.07 - 0.02 * breath, bow: 0.56 - 0.26 * breath, twist: 0.05, ahead: -0.01,
    feet: [{ ahead: 0.1, out: 0.3 }, { ahead: -0.07, out: 0.45 }],
    hold: { at: [-0.1, 0.44 + 0.008 * breath, 0.2], turned: [2.86, 0, 0] }, slide: 0.17, grasp: { at: [0.045, 0.5 + 0.012 * breath, 0.19], turned: [-1.1, 0.2, -0.9] },
    hat: [0, 0.24 - 0.1 * breath, -0.16], tail: Array.from({ length: 6 }, (_, i) => [0.03 * Math.sin(i * 1.1 + breath), 0.012 - 0.05 * (i + 1), -0.05 - 0.012 * (i + 1)]),
  })),
];

const inEveryDirection = ({ root, take }, poses) => ({
  root, frames: poses.length, turns: true,
  pose(frame, direction = 0) {
    const { turn, lean, bow, face = 1 } = poses[frame];
    const fold = (angle) => (angle > 0 ? angle * FOLDS[direction] : angle);
    // Drawn back to the other side when he goes to the left, or the card would hide himself.
    const drawn = turn < -0.3 && direction > 5 ? -0.6 * turn : turn;
    take({ ...poses[frame], turn: drawn + face * FACING[direction], lean: fold(lean), bow: fold(bow) });
  },
});

/** Two pictures of him: the march, and the blow, which takes more room. */
export const valete = async (url) => inEveryDirection(await puppet(url), Array.from({ length: MARCH }, (_, i) => march(i / MARCH)));
export const valeteBlow = async (url) => inEveryDirection(await puppet(url), BLOW);
