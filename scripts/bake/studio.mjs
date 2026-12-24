// Where a model is photographed: the light and the camera of the game, soft shadows on itself and
// a thin outline. A subject is { root, frames, pose(frame), hand?(), eyes?(), seat?(), strings?(), about? }
// and faces +z. With turns, its pose changes with the direction too, as pose(frame, direction): an actor
// who walks across the stage still shows his face to the public.
import * as THREE from 'three';
import { addLight, SUN } from '/src/view/light.ts';
import { cell, directionYaw, DIRECTIONS, fit, outline, shrink } from './layout.mjs';
import { Shade, worldVertices } from './shade.mjs';

/** Tilt of the game's camera (TILT in src/view/sprites.ts). */
const TILT = (50 * Math.PI) / 180;
/** The render is this many times larger than the frame. */
const DETAIL = 4;

const ALL = Array.from({ length: DIRECTIONS }, (_, direction) => direction);
/** What a subject may tell about each frame, and its name in the sheet. */
const TOLD = { hand: 'hands', eyes: 'eyes', seat: 'seats', strings: 'strings' };

const round = (value) => Math.round(value * 1000) / 1000;

/** Whether it and everything it is in are switched on. */
const shown = (node) => node.visible && (!node.parent || shown(node.parent));

/** Where the ground point is, in a frame of so many units with that point of the subject in its middle. */
const look = ({ at: [x, y, z], units }, tilt) => ({
  unitsPerFrame: units, anchor: { x: 0.5 - x / units, y: 0.5 + (y * Math.cos(tilt) - z * Math.sin(tilt)) / units },
});

export class Studio {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ alpha: true });
    this.renderer.setClearColor(0x000000, 0);
  }

  meshesOf(root) {
    const meshes = [];
    root.traverse((node) => node.isMesh && meshes.push(node));
    return meshes;
  }

  /** What the whole sheet covers on the plane of the camera, around the ground point. */
  measure({ root, frames, pose, turns }, tilt = TILT, directions = ALL) {
    const bounds = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    const meshes = this.meshesOf(root);
    const looks = Array.from({ length: frames }, (_, frame) => (turns ? directions.map((direction) => [frame, [direction]]) : [[frame, directions]])).flat();
    for (const [frame, seen] of looks) {
      pose(frame, seen[0]);
      root.updateMatrixWorld(true);
      for (const { at } of meshes.filter(shown).map(worldVertices)) {
        for (const direction of seen) {
          const [s, c] = [Math.sin(directionYaw(direction)), Math.cos(directionYaw(direction))];
          for (let i = 0; i < at.length; i += 3) {
            const x = at[i] * c + at[i + 2] * s;
            const up = at[i + 1] * cos - (at[i + 2] * c - at[i] * s) * sin;
            bounds.left = Math.min(bounds.left, x);
            bounds.right = Math.max(bounds.right, x);
            bounds.bottom = Math.min(bounds.bottom, up);
            bounds.top = Math.max(bounds.top, up);
          }
        }
      }
    }
    return bounds;
  }

  /**
   * Every frame in every direction. Returns the sheet and its pixels, sRGB with straight alpha.
   * With hand, the sheet says where the hand is in each frame; top is how high a label must be
   * to stay over the head of the first one. The same for eyes, seat and strings, which are lists of
   * vectors, and one for each direction when the pose changes with it. about is written as it is; so is acts, which says where each act begins. times is how many
   * times larger than its model the character is in the game. The frame holds the whole subject,
   * unless view gives the point in its middle and how many units it covers. soil is the colour of
   * the ground that gives light back, when it is not the grass of the field.
   */
  photograph(subject, { size, directions = ALL, times = 1, line = 1, tilt = TILT, detail = DETAIL, soft = true, view = null, soil = null } = {}) {
    const { root, frames, pose, turns } = subject;
    const placement = view ? look(view, tilt) : fit(this.measure(subject, tilt, directions), size);
    const { unitsPerFrame: units, anchor } = placement;
    const top = round(this.measure({ ...subject, frames: 1 }, tilt).top / Math.cos(tilt));
    const told = Object.entries(TOLD).filter(([what]) => subject[what]).map(([what, name]) => ({ what, name, frames: [] }));
    const scene = new THREE.Scene();
    addLight(scene);
    if (soil) scene.children.find((light) => light.isHemisphereLight).groundColor.set(soil);
    const turn = new THREE.Group();
    scene.add(turn.add(root));

    const far = units * 4;
    const camera = new THREE.OrthographicCamera(
      -anchor.x * units, (1 - anchor.x) * units, anchor.y * units, (anchor.y - 1) * units, 0, far * 2,
    );
    camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far);
    camera.rotation.x = -tilt;

    // Half floats keep linear light without bands. Over a clear background, what comes out is
    // already multiplied by alpha.
    const side = size * detail;
    const target = new THREE.WebGLRenderTarget(side, side, { type: THREE.HalfFloatType, samples: 4 });
    const halves = new Uint16Array(side * side * 4);
    const render = new Float32Array(halves.length);
    const width = frames * size;
    const sheet = new Uint8ClampedArray(width * directions.length * size * 4);
    const shade = soft ? new Shade(this.renderer, scene, this.meshesOf(root), SUN) : undefined;

    const strike = (frame, seen) => {
      turn.rotation.y = 0;
      turn.updateMatrixWorld(true);
      pose(frame, seen[0]);
      root.updateMatrixWorld(true);
      shade?.measure(seen.map(directionYaw));
    };
    for (let frame = 0; frame < frames; frame++) {
      strike(frame, turns ? directions.slice(0, 1) : directions);
      const tell = (what) => subject[what]().map((value) => round(value * times));
      for (const { what, frames: list } of told) list.push(turns ? [] : tell(what));
      directions.forEach((direction, row) => {
        if (turns && row) strike(frame, [direction]);
        if (turns) for (const { what, frames: list } of told) list[frame].push(tell(what));
        turn.rotation.y = directionYaw(direction);
        shade?.turn(turns ? 0 : row);
        this.renderer.setRenderTarget(target);
        this.renderer.render(scene, camera);
        this.renderer.readRenderTargetPixels(target, 0, 0, side, side, halves);
        // WebGL gives the bottom row first.
        for (let y = 0; y < side; y++) {
          const from = (side - 1 - y) * side * 4;
          for (let i = 0; i < side * 4; i++) render[y * side * 4 + i] = THREE.DataUtils.fromHalfFloat(halves[from + i]);
        }
        if (line) outline(render, side, line * detail);
        const picture = shrink(render, detail, size);
        const { x } = cell(0, frame, frames, size);
        for (let y = 0; y < size; y++) {
          sheet.set(picture.subarray(y * size * 4, (y + 1) * size * 4), ((row * size + y) * width + x) * 4);
        }
      });
    }
    turn.rotation.y = 0;
    this.renderer.setRenderTarget(null);
    target.dispose();
    scene.remove(turn);
    const about = {
      frame: size, directions: directions.length, frames, ...placement, unitsPerFrame: round(units * times),
      ...(directions !== ALL && !subject.acts && { rows: directions }), ...((subject.hand || subject.acts) && { top }),
      ...(subject.acts && { acts: subject.acts }), ...subject.about,
      ...Object.fromEntries(told.map(({ name, frames: list }) => [name, list])),
    };
    return { sheet: about, pixels: sheet, width, height: directions.length * size };
  }
}
