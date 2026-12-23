import * as THREE from 'three';
import type { Vec } from '../sim/types';
import { newParticle, Pool } from './batches';
import { MarkBatch, type Pictures } from './marks';
import { ANVIL } from './residents';
import { TILT } from './sprites';
import { LOW_SUN } from './villageshaders';
import { BLOWS, type ForgeScene } from './villagestate';

// What comes and goes over the square: the shadow of the hero, the ring at the feet of whoever can
// be talked to, and the scene of the forge. Three blows with sparks, everybody holds their breath,
// and then a burst of light and cloth, or a sad little cloud.

const LOOKS = { shadow: 0, stitches: 1, spark: 2, flash: 3, rays: 4, star: 5, puff: 6, scrap: 7, glow: 8, dust: 9 };

const PICTURES: Pictures = {
  looks: LOOKS,
  // What flies here has the depth of something upright, like the people: a flat square would cut them in half.
  standing: [LOOKS.spark, LOOKS.flash, LOOKS.rays, LOOKS.star, LOOKS.puff, LOOKS.scrap, LOOKS.glow],
  painters: /* glsl */ `
    void shadow() {
      // Dark at the feet, and going away from the sun.
      float d = length(vec2(vAt.x, vAt.y * (1.0 + 0.15 * vAt.y)));
      cover = (1.0 - smoothstep(0.25, 1.0, d)) * mix(0.62, 0.34, smoothstep(-0.6, 0.8, -vAt.y));
    }
    void stitches() {
      float turned = a + extra;
      float dash = 1.0 - smoothstep(0.30, 0.34, abs(fract(turned / TURN * 14.0) - 0.5));
      lay(ink, 0.55 * line(r - 0.86, 0.075) * (1.0 - smoothstep(0.36, 0.42, abs(fract(turned / TURN * 14.0) - 0.5))));
      lay(tone, line(r - 0.86, 0.05) * dash);
      lay(tone, 0.22 * smoothstep(0.35, 0.86, r) * fill(r - 0.86));
    }
    void spark() {
      // Its head is up. A red edge keeps it in sight over the pale cloth.
      float along = 0.5 + 0.5 * vAt.y;
      float wide = along * sqrt(max(0.0, 1.0 - pow(max(0.0, along - 0.72) / 0.28, 2.0)));
      float across = abs(vAt.x) / (wide + 0.001);
      lay(vec3(0.86, 0.2, 0.02), (1.0 - smoothstep(0.75, 1.0, across)) * smoothstep(0.0, 0.3, along));
      lay(tone, 1.0 - smoothstep(0.55, 0.75, across));
      lay(PALE, (1.0 - smoothstep(0.2, 0.5, across)) * smoothstep(0.4, 0.8, along));
    }
    void flash() {
      float open = easeOut(min(1.0, t * 1.8));
      float s = (a + extra) / TURN * 8.0;
      float tip = 1.0 - abs(fract(s) - 0.5) * 2.0;
      float reach = open * (0.34 + 0.6 * tip * tip);
      float gone = 1.0 - smoothstep(0.55, 1.0, t);
      float halo = max(0.0, 1.0 - r);
      light += tone * halo * halo * 0.9 * gone;
      lay(tone, gone * fill((r - reach) * 0.6));
      lay(PALE, gone * fill((r - reach * 0.62) * 0.6));
    }
    void rays() {
      float wide = 0.5 + 0.5 * cos(a * 8.0 + extra);
      float thin = 0.5 + 0.5 * cos(a * 6.0 - extra * 0.7 + 1.0);
      float ray = max(smoothstep(0.5, 0.62, wide), 0.55 * smoothstep(0.68, 0.8, thin));
      float reach = 1.0 - smoothstep(0.2, 1.0, r / max(t, 0.001));
      lay(tone, 0.72 * ray * reach);
      lay(PALE, 0.9 * (1.0 - smoothstep(0.0, 0.5, r / max(t, 0.001))));
    }
    void star() {
      float d = pow(abs(vAt.x), 0.5) + pow(abs(vAt.y), 0.5);
      float halo = max(0.0, 1.0 - r * 1.2);
      lay(tone, 0.6 * halo * halo + 0.9 * (1.0 - smoothstep(0.9, 1.0, d)));
      lay(PALE, 1.0 - smoothstep(0.62, 0.84, d));
    }
    void puff() {
      // Four round lumps that melt in each other, lit from the left.
      float near = 0.0;
      for (int i = 0; i < 4; i++) {
        float turn = extra + float(i) * 1.7;
        float here = length(vAt - (i == 0 ? vec2(0.0) : 0.4 * vec2(cos(turn), sin(turn)))) - (i == 0 ? 0.5 : 0.36);
        near += exp(-9.0 * here);
      }
      float d = -log(near) / 9.0;
      float lit = clamp(0.5 - 0.5 * vAt.x + 0.6 * vAt.y, 0.0, 1.0);
      lay(mix(tone * vec3(0.52, 0.5, 0.6), tone * 1.2, lit), (1.0 - smoothstep(-0.16, 0.1, d)) * (1.0 - smoothstep(0.4, 1.0, t)));
    }
    void scrap() {
      // A square of cloth that turns in the air: seen from its side it is a line.
      vec2 q = vec2(vAt.x / max(0.12, abs(cos(extra))), vAt.y);
      float d = max(abs(q.x), abs(q.y)) - 0.72;
      lay(ink, 0.85 * fill(d - 0.12));
      lay(mix(tone, tone * 0.7, step(cos(extra), 0.0)), fill(d));
      float edge = abs(max(abs(q.x), abs(q.y)) - 0.52);
      float dash = step(0.4, fract((q.x + q.y) * 2.6));
      lay(PALE, 0.8 * fill(edge - 0.05) * dash);
      cover *= 1.0 - smoothstep(0.8, 1.0, t);
      light *= 1.0 - smoothstep(0.8, 1.0, t);
    }
    void glow() {
      float fall = max(0.0, 1.0 - r);
      light = mix(tone, PALE, fall * 0.6) * fall * fall;
    }
    void dust() {
      float d = abs(r - easeOut(t) * 0.88 - 0.03 * sin(a * 11.0 + extra));
      lay(tone, 0.75 * (1.0 - smoothstep(0.02, 0.13 * (1.0 - t) + 0.02, d)) * (1.0 - t));
    }
  `,
};

/** Turns a flat square to the camera, with its far side up. */
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2 - TILT);
const FLAT = new THREE.Quaternion();
const colors = (list: number[]) => list.map((hex) => new THREE.Color(hex));
const HOT = colors([0xffd23c, 0xffa02a, 0xff7420, 0xfff0a8]);
const CLOTHS = colors([0xe05a4a, 0xf0b93a, 0x3f9a96, 0xf6ecd6, 0x7a68b4, 0xe07a9a, 0x5f9f5a]);
const [GOLD, EMBER, GREY, DUSTY, DARK, HONEY] = colors([0xffc531, 0xff8a2a, 0x9a93a6, 0xe9d3a6, 0x2a1838, 0xffdf8a]);

const between = (a: number, b: number) => a + (b - a) * Math.random();
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

type Options = { shake: boolean; glow: boolean };

export function createVillageFx(scene: THREE.Scene) {
  const marks = new MarkBatch(scene, 150, 13, true, PICTURES);
  /** The shadow is under him, so it is drawn before. */
  const under = new MarkBatch(scene, 2, 2, true, PICTURES);
  const bits = new Pool(110, () => ({ ...newParticle(), look: 0, seed: 0, spin: 0, drag: 0 }));
  const place = new THREE.Matrix4();
  const [at, size, turn, roll] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  const UP = new THREE.Vector3(0, 1, 0);
  const pose = (x: number, y: number, z: number, wide: number, long = wide, facing = FACING, angle = 0) =>
    place.compose(at.set(x, y, z), angle ? turn.copy(facing).multiply(roll.setFromAxisAngle(UP, angle)) : facing, size.set(wide, 1, long));
  let clock = 0;
  let act: ForgeScene['act'] | null = null;
  let blows = 0;
  let sinceBlow = 9;
  let drawnIn = 0;
  let trauma = 0;

  const bit = (look: number, life: number, side: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, gravity: number, color: THREE.Color, drag = 0) =>
    Object.assign(bits.take(), { look, life, size: side, x, y, z, vx, vy, vz, gravity, color, drag, seed: Math.random() * 20, spin: between(4, 11) });
  const burst = (count: number, make: (angle: number) => void) => {
    for (let i = 0; i < count; i++) make(((i + Math.random()) / count) * Math.PI * 2);
  };

  function blow(n: number, { shake }: Options): void {
    sinceBlow = 0;
    if (shake) trauma = 0.62 + n * 0.12;
    bit(LOOKS.flash, 0.2, 0.62 + n * 0.16, ANVIL.x, ANVIL.y + 0.12, ANVIL.z + 0.2, 0, 0, 0, 0, HONEY);
    bit(LOOKS.dust, 0.42, 1.1 + n * 0.15, ANVIL.x, 0.09, ANVIL.z, 0, 0, 0, 0, DUSTY);
    burst(15 + n * 6, (a) => {
      const speed = between(1.6, 4.4);
      bit(LOOKS.spark, between(0.36, 0.74), between(0.075, 0.125), ANVIL.x, ANVIL.y + 0.1, ANVIL.z + 0.1, Math.cos(a) * speed, between(1.8, 5.2), Math.sin(a) * speed * 0.8, -13, pick(HOT));
    });
  }

  function succeed({ shake }: Options): void {
    const y = ANVIL.y + 0.7;
    bit(LOOKS.flash, 0.4, 2.1, ANVIL.x, y, ANVIL.z, 0, 0, 0, 0, HONEY);
    burst(16, (a) => bit(LOOKS.star, between(0.6, 1.25), between(0.13, 0.27), ANVIL.x + Math.cos(a) * 0.3, y, ANVIL.z + 0.2, Math.cos(a) * between(1.6, 3.6), between(0.6, 3.6), Math.sin(a) * 1.4, -1.6, pick(HOT), 1.8));
    burst(shake ? 30 : 14, (a) => bit(LOOKS.scrap, between(1.1, 1.75), between(0.11, 0.18), ANVIL.x, y, ANVIL.z + 0.1, Math.cos(a) * between(0.7, 2.7), between(3.4, 6.2), Math.sin(a) * between(0.5, 1.7), -6.6, pick(CLOTHS), 0.8));
  }

  function fail({ shake }: Options): void {
    if (shake) trauma = 0.4;
    burst(9, (a) => bit(LOOKS.puff, between(1, 1.6), between(0.34, 0.58), ANVIL.x + Math.cos(a) * 0.2, ANVIL.y + 0.2 + Math.random() * 0.2, ANVIL.z + 0.15, Math.cos(a) * between(0.4, 1.3), between(0.5, 1.5), Math.sin(a) * 0.5, 0.2, GREY, 1.6));
    burst(6, (a) => bit(LOOKS.spark, between(0.4, 0.7), 0.08, ANVIL.x, ANVIL.y + 0.2, ANVIL.z + 0.1, Math.cos(a) * 1.4, between(1, 2.4), Math.sin(a), -9, EMBER));
  }

  return {
    /** Once in each picture. Returns how much the camera shakes, from 0 to 1, and how high the fire of the forge goes. */
    draw(dt: number, hero: Vec, dark: number, near: Vec | null, forge: ForgeScene | null, options: Options): { shake: number; fire: number } {
      clock += dt;
      sinceBlow += dt;
      const light = options.glow ? 1 : 0.4;
      // The long side of the shadow goes away from the sun.
      const away = Math.atan2(LOW_SUN.x, LOW_SUN.z);
      under.add(pose(hero.x - LOW_SUN.x * 0.42, 0.055, hero.z - LOW_SUN.z * 0.42, 0.42, 0.86, FLAT, away), LOOKS.shadow, 0, DARK, 1 - 0.55 * dark);
      if (near) {
        const breath = options.shake ? 1 + 0.045 * Math.sin(clock * 4.2) : 1;
        under.add(pose(near.x, 0.06, near.z, 1.12 * breath, 1.12 * breath, FLAT), LOOKS.stitches, 0, GOLD, 1, options.shake ? clock * 0.5 : 0);
      }

      if (forge?.act === 'martela') {
        if (act !== 'martela') blows = 0;
        while (blows < BLOWS.length && forge.progress >= BLOWS[blows]) blow(blows++, options);
        // After the last blow the light gathers on the weapon, and nobody breathes.
        drawnIn += dt;
        if (forge.progress > BLOWS[2] + 0.07 && drawnIn > 0.045) {
          drawnIn = 0;
          const [a, far, life] = [Math.random() * Math.PI * 2, between(0.9, 1.5), 0.5];
          const [dx, dy] = [Math.cos(a) * far, Math.abs(Math.sin(a)) * far + 0.1];
          bit(LOOKS.star, life, 0.09, ANVIL.x + dx, ANVIL.y + dy, ANVIL.z + 0.2, -dx / life, -dy / life, 0, 0, HONEY);
        }
      } else if (forge && forge.act !== act) (forge.act === 'sucesso' ? succeed : fail)(options);
      act = forge?.act ?? null;

      if (forge?.act === 'sucesso') {
        const open = Math.min(1, forge.progress * 5) * (1 - Math.max(0, forge.progress - 0.75) * 4);
        marks.add(pose(ANVIL.x, ANVIL.y + 0.75, ANVIL.z - 0.5, 2.5), LOOKS.rays, open, GOLD, 0.8 * light, options.shake ? clock * 0.7 : 0);
      }
      if (forge && forge.act !== 'falha') marks.add(pose(ANVIL.x, ANVIL.y + 0.15, ANVIL.z + 0.3, 1.5), LOOKS.glow, 0, EMBER, light * (0.25 * blows + 0.6 * Math.exp(-sinceBlow * 5)));

      bits.each(dt, (p) => {
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vz *= slow;
        p.vy = p.vy * slow + p.gravity * dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.y = Math.max(0.06, p.y + p.vy * dt);
        const age = p.age / p.life;
        if (p.look === LOOKS.spark) {
          // Its head goes ahead, as it is seen from the camera.
          const [sx, sy] = [p.vx, p.vy * Math.cos(TILT) - p.vz * Math.sin(TILT)];
          marks.add(pose(p.x, p.y, p.z, p.size * (1 - 0.5 * age), p.size * (1.2 + Math.hypot(sx, sy) * 0.3), FACING, Math.atan2(sx, sy)), p.look, age, p.color, light < 1 ? 0.6 : 1);
        } else if (p.look === LOOKS.dust) marks.add(pose(p.x, p.y, p.z, p.size, p.size, FLAT), p.look, age, p.color, 0.9, p.seed);
        else if (p.look === LOOKS.scrap) marks.add(pose(p.x, p.y, p.z, p.size, p.size, FACING, p.seed), p.look, age, p.color, 1, p.seed + clock * p.spin);
        else if (p.look === LOOKS.star) marks.add(pose(p.x, p.y, p.z, p.size * Math.min(1, 3 * (1 - age))), p.look, age, p.color, light < 1 ? 0.6 : 1);
        else marks.add(pose(p.x, p.y, p.z, p.size * (p.look === LOOKS.puff ? 0.7 + 0.6 * age : 1)), p.look, age, p.color, p.look === LOOKS.flash ? light : 1, p.seed);
      });
      marks.flush();
      under.flush();
      trauma = Math.max(0, trauma - dt * 2.4);
      return { shake: options.shake ? trauma * trauma : 0, fire: 1 + 1.3 * Math.exp(-sinceBlow * 4) + (act === 'sucesso' ? 0.8 : 0) - (act === 'falha' ? 0.45 : 0) };
    },
    dispose(): void {
      marks.dispose();
      under.dispose();
    },
  };
}
