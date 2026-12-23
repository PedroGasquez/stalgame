import * as THREE from 'three';
import { type PlaceId, PLACES } from '../village/map';
import { COLOR_OF } from './villageground';

// Where to find each one: a badge of felt with a drawing floats over who offers something. When the
// place is out of sight its badge waits at the edge of the screen and points to it, and a finger on
// it leads there. Over whoever can be talked to now, the badge jumps on a golden arrow.

type Point = { x: number; y: number };
/** The page, and what a notch or a round corner takes from each side of it. */
export type Size = { width: number; height: number; safe?: { left: number; right: number; top: number; bottom: number } };

/** Drawings, in a square of 36. They are filled in cream over a dark line. */
const DRAWINGS = {
  // A hammer.
  forja: 'M8 10.5L19.5 4l8 4.5-2.4 4-2.6-1.4L21 14l9.5 16-4.2 2.4L16.8 16.4l-4 2.3z',
  // A needle, and the thread that goes through it.
  atelie: 'M29.5 3.5c2.2 1.2 2.4 3.6 1.2 5.6L13 31.5 6.5 33 7.800 26.500 24.500 5c1.300-1.900 3.200-2.500 5-1.500zM27.500 7.200a1.300 1.300 0 0 0-2 1.700 1.300 1.300 0 0 0 2-1.700z',
  // Two cards that change hands.
  banca: 'M5 8.500L16.500 5.500l5.200 19.300-11.500 3.100zM20.300 9.300L31.500 12.300 26.300 31.600 15.400 28.700l8.300-2.200z',
  // The cup of who went farther.
  mural: 'M10 5h16v2.500h5c0 6-2 9.500-6.300 10.300C23.500 20.300 21.800 21.700 20 22.200V27h5v4H11v-4h5v-4.800c-1.800-.5-3.500-1.900-4.700-4.400C7 17 5 13.500 5 7.500h5zM10 10.500H8.200c.3 2 1 3.300 2.100 3.900zM26 10.500l-.3 3.900c1.100-.6 1.800-1.900 2.100-3.900z',
  // An open gate, and the way out through it.
  portao: 'M5 32V16a13 13 0 0 1 26 0v16h-5V16a8 8 0 0 0-16 0v16zM18 14l6 7.500h-3.700V32h-4.600V21.500H12z',
  // Somebody with something to say.
  conversa: 'M6 6h24c1.700 0 3 1.300 3 3v13c0 1.700-1.300 3-3 3H18l-7 7v-7H6c-1.700 0-3-1.300-3-3V9c0-1.700 1.300-3 3-3zM10 13.500a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zm8 0a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zm8 0a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z',
} as const;

/** Height of each badge over the ground: over the head of who lives there, or over the place. */
const OVER: Partial<Record<PlaceId, number>> = { mural: 3.7, portao: 4.4 };
/** Side of a badge on the screen, in CSS pixels, and how close to the edges its middle can be. */
export const BADGE = 50;
export const MARGIN = { side: 34, top: 40, bottom: 96 };
/** The corner of the purse and of the menu, at the top and on the right: no badge covers them. */
export const CORNER = { width: 292, height: 94 };

const INK = '#3a1d12';
const CREAM = '#fff3d6';
const CELL = 128;
/** The badges, one for each place, then the pointer and the golden arrow. */
const COLUMNS = 5;
const [POINTER, ARROW] = [PLACES.length, PLACES.length + 1];

function paintBadges(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * 2;
  const ctx = canvas.getContext('2d')!;
  const at = (cell: number, paint: () => void) => {
    ctx.save();
    ctx.translate((cell % COLUMNS) * CELL + CELL / 2, Math.floor(cell / COLUMNS) * CELL + CELL / 2);
    paint();
    ctx.restore();
  };
  const circle = (r: number, y = 0) => {
    ctx.beginPath();
    ctx.arc(0, y, r, 0, Math.PI * 2);
  };
  PLACES.forEach(({ id, service }, cell) => at(cell, () => {
    const color = `#${COLOR_OF[id].toString(16).padStart(6, '0')}`;
    ctx.fillStyle = 'rgba(40, 15, 25, 0.35)';
    circle(55, 6);
    ctx.fill();
    ctx.fillStyle = INK;
    circle(55);
    ctx.fill();
    ctx.fillStyle = color;
    circle(49);
    ctx.fill();
    // Rounder on the side of the sun.
    const light = ctx.createRadialGradient(-18, -22, 6, 0, 0, 52);
    light.addColorStop(0, 'rgba(255, 240, 200, 0.45)');
    light.addColorStop(0.55, 'rgba(255, 240, 200, 0)');
    light.addColorStop(1, 'rgba(50, 10, 40, 0.3)');
    ctx.fillStyle = light;
    circle(49);
    ctx.fill();
    ctx.setLineDash([8.5, 5.6]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 243, 214, 0.9)';
    circle(42.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.scale(1.85, 1.85);
    ctx.translate(-18, -18);
    const drawing = new Path2D(DRAWINGS[service]);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.stroke(drawing);
    ctx.fillStyle = CREAM;
    ctx.fill(drawing, 'evenodd');
  }));
  const golden = (points: [number, number][]) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 20;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 7;
    ctx.strokeStyle = ctx.fillStyle = '#ffc531';
    ctx.stroke();
    ctx.fill();
  };
  at(POINTER, () => golden([[-14, -26], [22, 0], [-14, 26]]));
  at(ARROW, () => golden([[-16, -40], [16, -40], [16, -8], [38, -8], [0, 38], [-38, -8], [-16, -8]]));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export type Placed = Point & { /** Where the place is from the badge, when it is out of sight. */ points: number | null };

/**
 * Where each badge goes on the screen: over its place, or at the edge that is closest to it. Those
 * at the edge give room to each other.
 */
export function placeBadges(wanted: Point[], { width, height, safe }: Size): Placed[] {
  const [left, right] = [MARGIN.side + (safe?.left ?? 0), width - MARGIN.side - (safe?.right ?? 0)];
  const [top, bottom] = [MARGIN.top + (safe?.top ?? 0), height - MARGIN.bottom - (safe?.bottom ?? 0)];
  const corner = { x: width - CORNER.width - (safe?.right ?? 0), y: CORNER.height + (safe?.top ?? 0) };
  const inside = ({ x, y }: Point): Point => {
    const at = { x: Math.min(right, Math.max(left, x)), y: Math.min(bottom, Math.max(top, y)) };
    // Out of the corner of the purse by the shorter way.
    if (at.x > corner.x && at.y < corner.y) {
      if (corner.x < left || corner.y - at.y <= at.x - corner.x) at.y = corner.y;
      else at.x = corner.x;
    }
    return at;
  };
  const placed = wanted.map((place): Placed => {
    const at = inside(place);
    const away = Math.hypot(place.x - at.x, place.y - at.y);
    // While a part of the place still shows, its badge only leans on the edge.
    return { ...at, points: away > BADGE * 0.6 ? Math.atan2(place.y - at.y, place.x - at.x) : null };
  });
  for (let round = 0; round < 8; round++) {
    placed.forEach((one, i) => {
      for (const other of placed.slice(i + 1)) {
        if (one.points === null && other.points === null) continue;
        const [dx, dy] = [other.x - one.x, other.y - one.y];
        if (Math.abs(dx) >= BADGE || Math.abs(dy) >= BADGE) continue;
        // Along the edge where they are, and never out of the page.
        const axis = one.x <= left || one.x >= right ? 'y' : 'x';
        const gap = axis === 'y' ? dy : dx;
        const push = ((BADGE + 4 - Math.abs(gap)) / 2) * (gap >= 0 ? 1 : -1);
        if (one.points !== null) one[axis] -= push;
        if (other.points !== null) other[axis] += push;
        for (const it of [one, other]) if (it.points !== null) Object.assign(it, inside(it));
      }
    });
  }
  return placed;
}

const MOST = PLACES.length * 2 + 1;

export function createSigns(scene: THREE.Scene) {
  const texture = paintBadges();
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3));
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  const spots = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('spot', spots); // middle and size on the page, and turn
  shape.setAttribute('look', looks); // which drawing, how much it is seen, and how tall it is stretched
  const page = { value: new THREE.Vector2(1, 1) };
  const material = new THREE.ShaderMaterial({
    uniforms: { sheet: { value: texture }, page },
    vertexShader: /* glsl */ `
      attribute vec4 spot;
      attribute vec3 look;
      uniform vec2 page;
      varying vec2 vUv;
      varying float vShown;
      void main() {
        vec2 cell = vec2(mod(look.x, ${COLUMNS.toFixed(1)}), floor(look.x / ${COLUMNS.toFixed(1)}));
        vUv = vec2((cell.x + position.x + 0.5) / ${COLUMNS.toFixed(1)}, 1.0 - (cell.y + 0.5 - position.y) / 2.0);
        vShown = look.y;
        vec2 corner = position.xy * vec2(2.0 - look.z, look.z) * spot.z;
        corner = mat2(cos(spot.w), -sin(spot.w), sin(spot.w), cos(spot.w)) * corner;
        gl_Position = vec4((spot.xy + vec2(corner.x, -corner.y)) / page * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D sheet;
      varying vec2 vUv;
      varying float vShown;
      void main() {
        vec4 texel = texture2D(sheet, vUv, -0.6);
        gl_FragColor = vec4(texel.rgb, texel.a * vShown);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  scene.add(mesh);
  /** How much of each badge is seen, and how close it is to being the one that jumps. */
  const shown = PLACES.map(() => 0);
  const lively = PLACES.map(() => 0);
  let badges: (Placed & { id: PlaceId; size: number })[] = [];
  let clock = 0;

  return {
    /**
     * Once in each picture. toPage says where a point of the village is on the page; near is who can
     * be talked to now, and hidden is while a window is open.
     */
    draw(dt: number, top: Record<PlaceId, number>, toPage: (x: number, y: number, z: number) => Point, size: Size, near: PlaceId | null, hidden: boolean, still: boolean): void {
      clock += dt;
      page.value.set(size.width, size.height);
      const ease = Math.min(1, dt * 9);
      const wanted = PLACES.map(({ id, pos }) => toPage(pos.x, OVER[id] ?? top[id] + 0.75, pos.z));
      const services = PLACES.map(({ service }) => service !== 'conversa');
      // Only those that are always there take room at the edges.
      const always = placeBadges(wanted.filter((_, i) => services[i]), size);
      badges = [];
      let count = 0;
      let turn = 0;
      const put = (x: number, y: number, side: number, angle: number, cell: number, alpha: number, tall = 1) => {
        if (count >= MOST || alpha < 0.01) return;
        spots.setXYZW(count, x, y, side, angle);
        looks.setXYZ(count++, cell, alpha, tall);
      };
      PLACES.forEach(({ id }, i) => {
        const at: Placed = services[i] ? always[turn++] : { ...wanted[i], points: null };
        const here = id === near && !hidden;
        shown[i] += ((hidden || !(services[i] || here) ? 0 : 1) - shown[i]) * ease;
        lively[i] += ((here ? 1 : 0) - lively[i]) * ease;
        if (shown[i] < 0.01) return;
        const jump = still ? 0.5 : Math.abs(Math.sin(clock * 4.2));
        const rest = still ? 0 : Math.sin(clock * 1.6 + i * 1.3) * 1.6;
        const lift = lively[i] * (17 + jump * 7) - rest * (1 - lively[i]);
        const side = BADGE * (at.points === null ? 1 + 0.16 * lively[i] : 0.88) * (0.6 + 0.4 * shown[i]);
        if (at.points !== null) put(at.x + Math.cos(at.points) * 29, at.y + Math.sin(at.points) * 29, 27, at.points, POINTER, shown[i]);
        put(at.x, at.y - lift, side, 0, i, shown[i], still ? 1 : 1 + 0.05 * lively[i] * Math.cos(clock * 8.4));
        if (lively[i] > 0.02) put(at.x, at.y + 20 - jump * 7, 30, 0, ARROW, lively[i] * shown[i]);
        if (services[i]) badges.push({ ...at, id, size: side });
      });
      shape.instanceCount = count;
      mesh.visible = count > 0;
      spots.needsUpdate = looks.needsUpdate = true;
    },
    /** The place whose badge is under a point, if any. */
    at(x: number, y: number): PlaceId | null {
      return badges.find((badge) => Math.hypot(badge.x - x, badge.y - y) <= Math.max(24, badge.size / 2))?.id ?? null;
    },
    dispose(): void {
      mesh.removeFromParent();
      shape.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
