import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STEP } from '../clock';
import { CLASSES, SKILLS } from '../sim/data';
import { vagalumePositions } from '../sim/skills';
import type { GameEvent, Projectile, SkillId, Vec, World, Zone } from '../sim/types';
import { Batch, type newParticle, Pool } from './batches';
import { LOOK, MarkBatch } from './marks';
import { box, COLORS, CREAM, EMBER, FLAME, part, TAU, tube, WHITE } from './shapes';
import { HERO_ORDER } from './sprites';
import { arrowParts } from './weapons';

// What attacks and skills look like. The automatic skills go off all the time, so they are light
// and never shake the camera; the ones cast by button are heavy.

/** What the scene lends to the effects. */
export type Kit = {
  solid: THREE.Material;
  glows: Batch;
  rings: Batch;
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

const BLADE = new THREE.Color(0xd23c58);
const STEEL = new THREE.Color(0xa9c3cf);
const BREEZE = new THREE.Color(0x7fe8c0);
const DUST = new THREE.Color(0xcf9a63);
const HEAT = new THREE.Color(0xff7a2a);
const MOSS = new THREE.Color(0xa4c25a);
const AMBER = new THREE.Color(0xffb52e);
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
const newRain = () => ({ age: 0, life: 0, x: 0, z: 0, tilt: 0, yaw: 0 });
const newGust = () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, yaw: 0, length: 0 });

/** Units per second of what the basic attack throws: its damage has already been done. */
const FLIGHT_SPEED = 48;
/** Height at which arrows fly, and at which blades cut, over the heads of most of the crowd. */
const WAIST = 0.85;
const OVER = 1.15;
/** Seconds an arrow of the storm falls, and stays in the ground. */
const RAIN_FALL = 0.32;
const RAIN_STAY = 0.45;
const RAIN_HEIGHT = 9;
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
  const { pose, glows, rings, burst, ring, shine } = kit;
  const marks = new MarkBatch(scene, 160, 3);
  const arrows = new Batch(scene, mergeGeometries(arrowParts()), new THREE.MeshBasicMaterial({ vertexColors: true }), 160);
  const sparks = new Batch(scene, new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), 48);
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
  let emberDebt = 0;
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
      mark(LOOK.flash, pos, OVER, radius * 1.1, 0.42, FLAME).extra = Math.random() * TAU;
      burst(pos, 0.9, 6, [FLAME, CREAM], 5, 0.1);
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
      ring(pos, 0.3, 3, 0.4, BREEZE);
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
    ring(pos, reach * 0.3, reach * 1.5, 0.45, FLAME);
    ring(pos, 0.1, reach, 0.3, CREAM);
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
        ring(f.to, 0.2, 0.9, 0.16, f.arrow ? CREAM : EMBER);
        burst(f.to, 0.7, f.arrow ? 3 : 5, f.arrow ? SPLINTERS : [EMBER, FLAME], 4, 0.09);
      }
      if (f.arrow) {
        arrow(1.1, trail, AMBER, 1);
        return;
      }
      at.y += Math.sin(t * Math.PI) * 0.35;
      sparks.add(pose(at.x, at.y, at.z, 0.17, 0.17, 0.17, 0, f.age * 30), FLAME, 1.5);
      glows.add(pose(at.x, at.y, at.z, 0.7), EMBER, 1.1 * shine());
      streak(0.5, trail, EMBER, 1);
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
      marks.add(pose(x, OVER, z, size, 1, size, 0, yaw), LOOK.moon, 0, BREEZE, there * lerp(0.6, 1, shine()));
      return;
    }
    way.set(p.dir.x, 0, p.dir.z);
    at.set(x, WAIST, z);
    if (p.skill === 'flechaPerfurante') {
      const long = Math.min(flown, 4.5);
      arrow(1.6, long, AMBER, there);
      glows.add(pose(x, WAIST, z, 0.8), AMBER, 0.7 * there * shine());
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
      const beat = 1 + Math.sin(clock * 14 + ox) * 0.15;
      sparks.add(pose(x, 0.85, z, 0.2 * beat, 0.26 * beat, 0.2 * beat, 0, clock * 5), FLAME, 1.6);
      glows.add(pose(x, 0.09, z, SKILLS.vagalumes.contactRadius * beat), FLAME, 0.5 * shine());
    }
  }

  function drawEmbers({ pos, radius }: Zone, dt: number): void {
    emberDebt += dt * 110;
    for (; emberDebt >= 1; emberDebt--) {
      const p = kit.particles.take();
      const angle = Math.random() * TAU;
      const out = radius * Math.sqrt(Math.random());
      p.life = randomBetween(0.34, 0.42);
      p.x = pos.x + Math.cos(angle) * out + 1.2;
      p.y = 8;
      p.z = pos.z + Math.sin(angle) * out;
      p.vx = -3;
      p.vy = -20;
      p.vz = 0;
      p.size = randomBetween(0.06, 0.11);
      p.stretch = 9;
      p.gravity = 0;
      p.color = Math.random() < 0.5 ? EMBER : FLAME;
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
      sparks.add(pose(x, (0.6 * tall + 0.2) * there, z, 0.11 * there, 0.24 * flicker * there, 0.11 * there), FLAME, 1.5);
    }
  }

  /** Arrows fall leaning to the same side, and stay in the ground for a moment. */
  function drawStorm(zone: Zone, dt: number, there: number, pulse: number): void {
    const { x, z } = zone.pos;
    const strength = there * (0.75 + 0.35 * pulse) * lerp(0.7, 1, shine());
    marks.add(pose(x, 0.1, z, zone.radius), LOOK.seam, 0.48, MOSS, strength, clock * 0.05);
    if (zone.left < RAIN_FALL) return;
    rainDebt += dt * 85;
    for (; rainDebt >= 1; rainDebt--) {
      const angle = Math.random() * TAU;
      const out = zone.radius * 0.96 * Math.sqrt(Math.random());
      Object.assign(rainPool.take(), {
        life: RAIN_FALL + RAIN_STAY, x: x + Math.cos(angle) * out, z: z + Math.sin(angle) * out,
        tilt: randomBetween(1.18, 1.32), yaw: 0.9 + randomBetween(-0.12, 0.12),
      });
    }
  }

  function drawRain(dt: number): void {
    rainPool.each(dt, (r) => {
      const t = Math.min(1, r.age / RAIN_FALL);
      const gone = clamp01((r.life - r.age) / 0.15);
      const level = Math.cos(r.tilt);
      way.set(Math.sin(r.yaw) * level, -Math.sin(r.tilt), Math.cos(r.yaw) * level);
      // Its tip is what reaches the ground, and goes in.
      at.set(r.x, t < 1 ? 0.05 : -0.22, r.z).addScaledVector(way, -0.5 - ((1 - t) * RAIN_HEIGHT) / Math.sin(r.tilt));
      arrow(1.15 * gone, t < 1 ? 2.8 : 0, AMBER, 1.3);
    });
  }

  function drawZones(w: World, dt: number): void {
    for (const zone of w.zones) {
      const { duration, interval } = SKILLS[zone.skill];
      const there = presence(duration - zone.left, zone.left, 0.15, 0.3);
      const pulse = Math.max(0, zone.tick / interval); // 1 right after it hurts
      if (zone.skill === 'tempestadeDeFlechas') {
        drawStorm(zone, dt, there, pulse);
        continue;
      }
      const { x, z } = zone.pos;
      glows.add(pose(x, 0.1, z, zone.radius * 1.5), EMBER, there * (0.8 + 0.6 * pulse) * shine());
      rings.add(pose(x, 0.12, z, zone.radius), FLAME, there * (0.35 + 0.5 * pulse) * shine());
      if (zone.skill === 'chuvaDeBrasas') drawEmbers(zone, dt);
      else drawCandles(zone, there, pulse);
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
    marks.add(pose(hero.x, 0.55, hero.z, 1.9), LOOK.wind, 0, BREEZE, 1.1 * there * lerp(0.6, 1, shine()), clock * 7);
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
      streak(0.26, g.length * Math.min(1, t * 3), BREEZE, 1.3 * (1 - t));
    });
    markPool.each(dt, (m) => {
      const { x, z } = m.follows ? hero : m;
      const strength = m.strength * lerp(0.55, 1, shine());
      marks.add(pose(x, m.y, z, m.size * m.side, 1, m.size, 0, m.yaw), m.look, m.age / m.life, m.color, strength, m.extra + m.turn * m.age);
    });
    for (const batch of [marks, arrows, sparks, candles, panels, seams]) batch.flush();
  }

  return {
    attack,
    /** A skill went off, automatic or by button. */
    cast: (e: Extract<GameEvent, { type: 'cast' }>) => CAST[e.skill]?.(e.pos, e.dir),
    draw,
    /** Forgets the previous match. */
    clear(): void {
      for (const pool of [markPool, flightPool, rainPool, gustPool]) pool.clear();
      emberDebt = rainDebt = gustDebt = 0;
    },
  };
}
