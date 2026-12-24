import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STEP } from '../clock';
import { CLASSES, SKILLS } from '../sim/data';
import { vagalumePositions } from '../sim/skills';
import type { GameEvent, Projectile, SkillId, Vec, World, Zone } from '../sim/types';
import { Batch, type newParticle, Pool } from './batches';
import { LOOK, type MarkBatch } from './marks';
import type { RibbonBatch } from './ribbons';
import { box, COLORS, CREAM, EMBER, FLAME, part, TAU, tube, WHITE } from './shapes';
import { HERO_ORDER, TILT } from './sprites';
import { arrowParts } from './weapons';

// What attacks and skills look like. The automatic skills go off all the time, so they are light
// and never shake the camera; the ones cast by button are heavy.

/** What the scene lends to the effects. */
export type Kit = {
  solid: THREE.Material;
  /** Pictures on the ground and among the crowd. */
  marks: MarkBatch;
  /** Pictures over the crowd and behind the hero. */
  behind: MarkBatch;
  /** Pictures over the crowd that go around the hero: he hides the ones behind him. */
  over: MarkBatch;
  ribbons: RibbonBatch;
  particles: Pool<ReturnType<typeof newParticle>>;
  pose(
    x: number, y: number, z: number, sx: number, sy?: number, sz?: number, pitch?: number, yaw?: number, roll?: number,
  ): THREE.Matrix4;
  burst(at: Vec, y: number, count: number, colors: THREE.Color[], speed: number, size: number): void;
  ring(at: Vec, from: number, to: number, life: number, color: THREE.Color): void;
  shake(amount: number): void;
  /** How strong light may be: 1, or less with "Menos brilho". */
  shine(): number;
};

/** Turns a square of marks.ts to stand up, or to face the camera. Its +z goes up. */
export const UPRIGHT = -Math.PI / 2;
export const FACING = -Math.PI / 2 - TILT;

// On a bright field the pale core and the dark edge are what is seen, and the colour is between them.
const BLADE = new THREE.Color(0xd23c58);
const STEEL = new THREE.Color(0x7fb4d8);
const SKY = new THREE.Color(0x5fa8dc);
const DUST = new THREE.Color(0xcf9a63);
const HEAT = new THREE.Color(0xff7a2a);
const MOSS = new THREE.Color(0x8db13c);
const AMBER = new THREE.Color(0xffb52e);
const LINEN = new THREE.Color(0xf7c98a);
const RUBBLE = [new THREE.Color(COLORS.bark), new THREE.Color(0x9a6b41), DUST];
const SPLINTERS = [CREAM, new THREE.Color(0xb98a52)];
const CLOTH = [0x9c2f45, 0x2b7f8c, 0xd9a441, 0x6d8444].map((color) => new THREE.Color(color));

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const randomBetween = (a: number, b: number) => a + (b - a) * Math.random();
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** Rises from 0 when something starts and goes back to 0 when it ends. */
const presence = (age: number, left: number, rise: number, fall: number) => clamp01(Math.min(age / rise, left / fall));

const newMark = () => ({
  age: 0, life: 0, look: 0, x: 0, y: 0, z: 0, size: 1, yaw: 0, side: 1, color: WHITE, strength: 1,
  extra: 0, turn: 0, follows: false,
});
const newFlight = () => ({ age: 0, life: 0, arrow: false, from: new THREE.Vector3(), to: new THREE.Vector3() });
const newRain = () => ({ age: 0, life: 0, x: 0, z: 0, tilt: 0, yaw: 0, ember: false });
const newGust = () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, yaw: 0, length: 0 });

/** Units per second of what the basic attack throws: its damage has already been done. */
const FLIGHT_SPEED = 48;
/** Height at which arrows fly, and at which blades cut, over the heads of most of the crowd. */
const WAIST = 0.85;
const OVER = 1.15;
/** Seconds what falls from the sky takes, and stays in the ground. */
const RAIN_FALL = 0.32;
const RAIN_STAY = 0.45;
const RAIN_HEIGHT = 9;
/** Things that fall per second. */
const ARROWS = 85;
const EMBERS = 70;
const PANELS = 6;
const BACK = new THREE.Matrix4().makeTranslation(0, 0, -1);

/** A patch of cloth 1 wide and 1 tall, standing on 0, bent around -z and loose at the bottom. */
function drape(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const loose = 1 - at.getY(i);
    at.setZ(i, at.getZ(i) - 0.34 * x * x + 0.07 * loose * Math.sin(x * 11));
  }
  g.computeVertexNormals();
  return g;
}
const clothShape = () => drape([part(new THREE.BoxGeometry(1, 1, 0.04, 10, 4, 1), 0xffffff, [0, 0.5, 0])]);
/** Its seam, all around, seen from both sides. */
const seamShape = () => drape([
  ...[-0.36, -0.12, 0.12, 0.36].flatMap((x) => [0.09, 0.91].map((y) => part(box(), 0xffffff, [x, y, 0], [0.14, 0.05, 0.08]))),
  ...[0.27, 0.5, 0.73].flatMap((y) => [-0.44, 0.44].map((x) => part(box(), 0xffffff, [x, y, 0], [0.04, 0.13, 0.08]))),
]);

export function createSkillFx(scene: THREE.Scene, kit: Kit) {
  const { pose, marks, over, burst, ring, shine } = kit;
  const arrows = new Batch(scene, mergeGeometries(arrowParts()), new THREE.MeshBasicMaterial({ vertexColors: true }), 160);
  const candles = new Batch(scene, mergeGeometries([part(tube(0.13, 0.17, 0.6, 8), COLORS.cream, [0, 0.3, 0])]), kit.solid, 24);
  // Drawn after the hero, whose depth is the only one left: the crowd never hides the panels, and
  // the ones behind him stay behind.
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true });
  const panels = new Batch(scene, clothShape(), cloth, PANELS, HERO_ORDER + 2);
  const seams = new Batch(scene, seamShape(), cloth, PANELS, HERO_ORDER + 2);

  const markPool = new Pool(32, newMark);
  const flightPool = new Pool(16, newFlight);
  const rainPool = new Pool(96, newRain);
  const gustPool = new Pool(32, newGust);
  let clock = 0;
  let rainDebt = 0;
  let gustDebt = 0;

  const matrix = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const way = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1);
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  function mark(
    look: number, pos: Vec, y: number, size: number, life: number, color: THREE.Color, strength = 1,
  ): ReturnType<typeof newMark> {
    return Object.assign(markPool.take(), {
      look, x: pos.x, y, z: pos.z, size, life, color, strength, yaw: 0, side: 1, extra: 0, turn: 0, follows: false,
    });
  }

  // -------------------------------------------------------------- events

  /** source is where the weapon throws from, and side where the sword goes, from weapons.ts. */
  function attack(e: Extract<GameEvent, { type: 'attack' }>, source: THREE.Vector3, side: number): void {
    const [target] = e.targets;
    if (!target) return;
    if (e.classId === 'espadachim') {
      const { range, arc } = CLASSES.espadachim.attack;
      const slash = mark(LOOK.slash, e.pos, OVER, range + 0.45, 0.26, BLADE);
      slash.yaw = Math.atan2(target.x - e.pos.x, target.z - e.pos.z);
      slash.side = side;
      slash.extra = arc / 2;
      slash.follows = true;
      return;
    }
    const flight = flightPool.take();
    flight.arrow = e.classId === 'arqueiro';
    flight.from.copy(source);
    flight.to.set(target.x, 0.6, target.z);
    flight.life = Math.max(0.05, flight.from.distanceTo(flight.to) / FLIGHT_SPEED);
  }

  const CAST: Partial<Record<SkillId, (pos: Vec, dir: Vec | undefined) => void>> = {
    lampejo(pos) {
      const { radius } = SKILLS.lampejo;
      mark(LOOK.flash, pos, OVER, radius * 1.1, 0.42, AMBER).extra = Math.random() * TAU;
      burst(pos, 0.9, 6, [EMBER, CREAM], 5, 0.1);
    },
    redemoinho(pos) {
      const blades = mark(LOOK.blades, pos, OVER, SKILLS.redemoinho.radius * 1.05, 0.42, STEEL);
      blades.extra = Math.random() * TAU;
      blades.turn = 15;
      blades.follows = true;
    },
    pancada(pos) {
      const { radius } = SKILLS.pancada;
      const seed = Math.floor(Math.random() * 50);
      mark(LOOK.cracks, pos, 0.07, radius * 1.05, 1.5, HEAT).extra = seed;
      mark(LOOK.wave, pos, 0.5, radius * 1.15, 0.5, DUST).extra = seed;
      burst(pos, 0.2, 30, RUBBLE, 9, 0.24);
      kit.shake(0.7);
    },
    muralha(pos) {
      ring(pos, 0.4, SKILLS.muralha.radius * 1.3, 0.35, CREAM);
      burst(pos, 0.5, 14, CLOTH, 5, 0.16);
      kit.shake(0.2);
    },
    ventoAFavor(pos) {
      ring(pos, 0.3, 3, 0.4, SKY);
      ring(pos, 0.2, 1.8, 0.3, CREAM);
    },
    tempestadeDeFlechas(pos) {
      ring(pos, SKILLS.tempestadeDeFlechas.radius * 1.25, SKILLS.tempestadeDeFlechas.radius, 0.3, AMBER);
      kit.shake(0.25);
    },
    chuvaDeBrasas: (pos) => ignite(pos, SKILLS.chuvaDeBrasas.radius),
    circuloDeVelas: (pos) => ignite(pos, SKILLS.circuloDeVelas.radius),
  };

  function ignite(pos: Vec, reach: number): void {
    mark(LOOK.flash, pos, 0.4, reach * 1.25, 0.45, EMBER).extra = Math.random() * TAU;
    ring(pos, reach * 0.3, reach * 1.5, 0.45, EMBER);
    burst(pos, 0.3, 26, [EMBER, FLAME, CREAM], 9, 0.18);
    kit.shake(0.55);
  }

  // -------------------------------------------------------------- what lasts

  /** A streak behind at, for something that goes along way. */
  function streak(width: number, length: number, color: THREE.Color, strength: number): void {
    quaternion.setFromUnitVectors(forward, way);
    matrix.compose(at, quaternion, scale.set(width / 2, 1, length / 2));
    matrix.multiply(BACK); // its head on at
    marks.add(matrix, LOOK.streak, 0, color, strength * lerp(0.55, 1, shine()));
  }

  /** An arrow with its middle at at, pointing along way, with a trail behind it. */
  function arrow(size: number, trail: number, color: THREE.Color, strength: number): void {
    quaternion.setFromUnitVectors(forward, way);
    arrows.add(matrix.compose(at, quaternion, scale.setScalar(size)), WHITE);
    if (trail <= 0) return;
    streak(0.42 * size, trail, color, strength);
  }

  function drawFlights(dt: number): void {
    flightPool.each(dt, (f) => {
      const t = f.age / f.life;
      way.subVectors(f.to, f.from);
      const distance = way.length() || 1;
      way.divideScalar(distance);
      at.lerpVectors(f.from, f.to, t);
      const trail = Math.min(distance * t, 3);
      if (f.age + dt >= f.life) {
        ring(f.to, 0.2, 0.9, 0.2, f.arrow ? CREAM : EMBER);
        burst(f.to, 0.7, f.arrow ? 3 : 5, f.arrow ? SPLINTERS : [EMBER, FLAME], 4, 0.09);
      }
      if (f.arrow) {
        arrow(1.1, trail, AMBER, 1);
        return;
      }
      at.y += Math.sin(t * Math.PI) * 0.35;
      streak(0.6, trail, EMBER, 1);
      over.add(pose(at.x, at.y, at.z, 0.62, 1, 0.62, FACING, 0, f.age * 20), LOOK.star, 0, EMBER, 1);
      const p = kit.particles.take(); // it leaves sparks on the way
      Object.assign(p, {
        life: randomBetween(0.18, 0.34), x: at.x, y: at.y, z: at.z, vx: randomBetween(-1, 1), vy: randomBetween(0, 2),
        vz: randomBetween(-1, 1), size: 0.09, stretch: 1, gravity: 7, color: EMBER,
      });
    });
  }

  /** Between two steps, like the creatures: the simulation only moves it once per step. */
  function drawProjectile(p: Projectile, alpha: number): void {
    const { speed, range, radius } = SKILLS[p.skill];
    const flown = range - p.left;
    const late = Math.min((1 - alpha) * speed * STEP, flown);
    const x = p.pos.x - p.dir.x * late;
    const z = p.pos.z - p.dir.z * late;
    const yaw = Math.atan2(p.dir.x, p.dir.z);
    const there = presence(flown, p.left, 0.8, 1.2);
    if (p.skill === 'corteDeVento') {
      const size = radius * 1.3 * lerp(0.6, 1, there);
      marks.add(pose(x, OVER, z, size, 1, size, 0, yaw), LOOK.moon, 0, SKY, there * lerp(0.6, 1, shine()));
      return;
    }
    way.set(p.dir.x, 0, p.dir.z);
    at.set(x, WAIST, z);
    if (p.skill === 'flechaPerfurante') {
      const long = Math.min(flown, 4.5);
      arrow(1.6, long, AMBER, there);
    } else {
      arrow(1, Math.min(flown, 1.8), MOSS, there);
    }
  }

  function drawFireflies(w: World, hero: Vec, alpha: number): void {
    const late = -(1 - alpha) * SKILLS.vagalumes.turnSpeed * STEP;
    const cos = Math.cos(late);
    const sin = Math.sin(late);
    for (const light of vagalumePositions(w)) {
      const ox = light.x - w.player.pos.x;
      const oz = light.z - w.player.pos.z;
      const x = hero.x + ox * cos - oz * sin;
      const z = hero.z + ox * sin + oz * cos;
      const beat = 1 + Math.sin(clock * 14 + ox) * 0.08;
      const y = 0.95 + Math.sin(clock * 5 + ox) * 0.1;
      way.set(hero.z - z, 0, x - hero.x).normalize(); // they fly in a circle around him
      at.set(x, y, z);
      streak(0.5, 1.5, AMBER, 0.85);
      over.add(pose(x, y, z, 0.95 * beat, 1, 0.95 * beat, FACING), LOOK.firefly, 0, AMBER, lerp(0.75, 1, shine()), clock * 60);
    }
  }

  /** Drops from the sky into a zone, leaning to the same side. */
  function rain({ pos, radius }: Zone, count: number, ember: boolean): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const out = radius * 0.96 * Math.sqrt(Math.random());
      Object.assign(rainPool.take(), {
        life: ember ? RAIN_FALL : RAIN_FALL + RAIN_STAY, x: pos.x + Math.cos(angle) * out, z: pos.z + Math.sin(angle) * out,
        tilt: randomBetween(1.18, 1.32), yaw: (ember ? -0.9 : 0.9) + randomBetween(-0.12, 0.12), ember,
      });
    }
  }

  function drawCandles({ pos, radius }: Zone, there: number, pulse: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * TAU;
      const x = pos.x + Math.cos(angle) * radius;
      const z = pos.z + Math.sin(angle) * radius;
      const flicker = 1 + Math.sin(clock * 16 + i * 2.1) * 0.2 + pulse * 0.6;
      const tall = 1 + (i % 3) * 0.25;
      candles.add(pose(x, 0, z, 1.2 * there, there * tall, 1.2 * there), WHITE);
      const high = 0.34 * flicker * there;
      marks.add(
        pose(x, 0.6 * tall * there + high * 0.8, z, 0.24 * there, 1, high, FACING), LOOK.fire, 0, EMBER, 1, clock + i * 1.7,
      );
    }
  }

  function drawRain(dt: number): void {
    rainPool.each(dt, (r) => {
      const t = Math.min(1, r.age / RAIN_FALL);
      const level = Math.cos(r.tilt);
      way.set(Math.sin(r.yaw) * level, -Math.sin(r.tilt), Math.cos(r.yaw) * level);
      if (r.ember) {
        at.set(r.x, 0.1, r.z).addScaledVector(way, -((1 - t) * RAIN_HEIGHT) / Math.sin(r.tilt));
        streak(0.42, 2.2, EMBER, 1);
        if (r.age + dt >= r.life) burst(r, 0.1, 2, [EMBER, FLAME], 3.5, 0.1);
        return;
      }
      const gone = clamp01((r.life - r.age) / 0.15);
      // Its tip is what reaches the ground, and goes in.
      at.set(r.x, t < 1 ? 0.05 : -0.22, r.z).addScaledVector(way, -0.5 - ((1 - t) * RAIN_HEIGHT) / Math.sin(r.tilt));
      arrow(1.15 * gone, t < 1 ? 2.8 : 0, AMBER, 1);
    });
  }

  /** How many of a kind of rain fall now, from what is owed since the last frame. */
  function falling(rate: number, dt: number): number {
    rainDebt += dt * rate;
    const count = Math.floor(rainDebt);
    rainDebt -= count;
    return count;
  }

  function drawZones(w: World, dt: number): void {
    for (const zone of w.zones) {
      const { duration, interval } = SKILLS[zone.skill];
      const there = presence(duration - zone.left, zone.left, 0.15, 0.3);
      const pulse = Math.max(0, zone.tick / interval); // 1 right after it hurts
      const { x, z } = zone.pos;
      const bright = lerp(0.65, 1, shine());
      const more = zone.left > RAIN_FALL;
      if (zone.skill === 'tempestadeDeFlechas') {
        marks.add(pose(x, 0.1, z, zone.radius), LOOK.seam, 0.48, MOSS, there * (0.8 + 0.2 * pulse) * bright, clock * 0.05);
        if (more) rain(zone, falling(ARROWS, dt), false);
      } else if (zone.skill === 'chuvaDeBrasas') {
        marks.add(pose(x, 0.09, z, zone.radius * 1.08), LOOK.scorch, pulse, EMBER, there * bright, clock * 2);
        if (more) rain(zone, falling(EMBERS, dt), true);
      } else {
        // The candles stand on a crochet doily, which the light goes through.
        marks.add(pose(x, 0.09, z, zone.radius * 1.12), LOOK.lace, there, LINEN, (0.8 + 0.2 * pulse) * there * bright, clock * 0.06);
        drawCandles(zone, there, pulse);
      }
    }
  }

  /** Patches of cloth turning around the hero, as far as whoever touches them is hurt. */
  function drawWall(hero: Vec, left: number): void {
    const { duration, radius } = SKILLS.muralha;
    const there = presence(duration - left, left, 0.25, 0.4);
    marks.add(
      pose(hero.x, 0.08, hero.z, radius), LOOK.seam, 0.2, CREAM, there * 0.6 * lerp(0.7, 1, shine()), -clock * 0.35,
    );
    const away = radius * 0.86 * there;
    for (let i = 0; i < PANELS; i++) {
      const angle = clock * 2.1 + (i / PANELS) * TAU;
      const wave = Math.sin(clock * 5 + i * 2.4);
      const patch = pose(
        hero.x + Math.sin(angle) * away, 0.22 + wave * 0.07, hero.z + Math.cos(angle) * away,
        1.36 * there, 0.95 * there, 1.36 * there, 0.12 + wave * 0.12, angle, wave * 0.07,
      );
      panels.add(patch, CLOTH[i % CLOTH.length], 1.25);
      seams.add(patch, CREAM);
    }
  }

  function drawWind(hero: Vec, moved: Vec, left: number, dt: number): void {
    const there = presence(SKILLS.ventoAFavor.duration - left, left, 0.2, 0.5);
    marks.add(pose(hero.x, OVER, hero.z, 2), LOOK.wind, 0, SKY, there * lerp(0.65, 1, shine()), clock * 7);
    const speed = Math.hypot(moved.x, moved.z);
    if (speed < 0.5) return;
    gustDebt += dt * 34;
    for (; gustDebt >= 1; gustDebt--) {
      const across = randomBetween(-0.75, 0.75);
      Object.assign(gustPool.take(), {
        life: randomBetween(0.25, 0.42), yaw: Math.atan2(moved.x, moved.z), length: randomBetween(1.2, 2.4),
        x: hero.x + (moved.z / speed) * across, y: randomBetween(0.15, 1.3), z: hero.z - (moved.x / speed) * across,
      });
    }
  }

  /**
   * hero is where he is in this frame and moved his speed, in units per second. dt runs the
   * effects and simDt, 0 when the match is stopped, what the skills in progress leave behind.
   */
  function draw(w: World, hero: Vec, moved: Vec, alpha: number, dt: number, simDt: number): void {
    clock += dt;
    drawFireflies(w, hero, alpha);
    drawZones(w, simDt);
    for (const p of w.projectiles) drawProjectile(p, alpha);
    if (w.status !== 'lost') {
      if (w.buffs.muralha) drawWall(hero, w.buffs.muralha);
      if (w.buffs.ventoAFavor) drawWind(hero, moved, w.buffs.ventoAFavor, simDt);
    }
    drawFlights(dt);
    drawRain(dt);
    gustPool.each(dt, (g) => {
      const t = g.age / g.life;
      at.set(g.x, g.y, g.z);
      way.set(Math.sin(g.yaw), 0, Math.cos(g.yaw));
      streak(0.3, g.length * Math.min(1, t * 3), SKY, 1 - t * t);
    });
    markPool.each(dt, (m) => {
      const { x, z } = m.follows ? hero : m;
      const strength = m.strength * lerp(0.55, 1, shine());
      marks.add(pose(x, m.y, z, m.size * m.side, 1, m.size, 0, m.yaw), m.look, m.age / m.life, m.color, strength, m.extra + m.turn * m.age);
    });
    for (const batch of [arrows, candles, panels, seams]) batch.flush();
  }

  return {
    attack,
    /** A skill went off, automatic or by button. */
    cast: (e: Extract<GameEvent, { type: 'cast' }>) => CAST[e.skill]?.(e.pos, e.dir),
    draw,
    /** Forgets the previous match. */
    clear(): void {
      for (const pool of [markPool, flightPool, rainPool, gustPool]) pool.clear();
      rainDebt = gustDebt = 0;
    },
  };
}
