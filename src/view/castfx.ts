import * as THREE from 'three';
import { STEP } from '../clock';
import { CASTING, SKILLS } from '../sim/data';
import type { ButtonSkillId, ClassId, GameEvent, Vec, World } from '../sim/types';
import { LOOK } from './marks';
import { CREAM, TAU } from './shapes';
import { FACING, type Kit, UPRIGHT } from './skillfx';

// The preparation of a button skill: an embroidery hoop under the hero, whose stitches close
// while he prepares, and a chalk mark where the skill will land. Each class sews its own motif.

type Caster = Exclude<ClassId, 'aprendiz'>;

const HOOP: Record<Caster, number> = {
  espadachim: LOOK.hoopSwords, mago: LOOK.hoopFlames, arqueiro: LOOK.hoopFeathers,
};
/** The thread of each class. The bar over the head has the same colour. */
export const THREAD: Record<Caster, string> = { espadachim: '#d23c58', mago: '#ff8a2b', arqueiro: '#7fae3a' };
const TONE = Object.fromEntries(Object.entries(THREAD).map(([id, color]) => [id, new THREE.Color(color)])) as Record<
  Caster, THREE.Color
>;

const HOOP_RADIUS = 1.7;
/** Seconds the hoop takes to appear, and to open when the skill goes off. */
const APPEAR = 0.13;
const RELEASE = 0.28;
/** Stars that rise from the hoop. */
const RISING = 7;

/** Skills that land around wherever the hero is. The others say where. */
const AROUND = new Set<ButtonSkillId>(['pancada', 'circuloDeVelas', 'muralha', 'ventoAFavor']);

/** From 0 to 1, how much of the preparation is over in this frame. */
export function castProgress(w: World, alpha: number): number {
  const { casting } = w.player;
  if (!casting) return 0;
  return Math.min(1, Math.max(0, 1 - (casting.left + (1 - alpha) * STEP) / casting.total));
}

const isCaster = (classId: ClassId): classId is Caster => classId !== 'aprendiz';

export function createCastFx({ pose, marks, over, ring, burst, shine }: Kit) {
  let clock = 0;
  /** Seconds since the preparation in sight started. */
  let since = 0;
  const release = { age: RELEASE, classId: 'mago' as Caster, turn: 0 };

  const strength = () => 0.7 + 0.3 * shine();

  /** A skill went off. Automatic ones have no hoop. */
  function cast({ skill, pos }: Extract<GameEvent, { type: 'cast' }>, { player }: World): void {
    if (!(skill in CASTING.time) || !isCaster(player.classId)) return;
    release.age = 0;
    release.classId = player.classId;
    release.turn = clock;
    ring(player.pos, 1, HOOP_RADIUS * 2, 0.3, TONE[player.classId]);
    burst(player.pos, 0.5, 8, [TONE[player.classId], CREAM], 5, 0.11);
    if (!AROUND.has(skill as ButtonSkillId)) ring(pos, 0.6, 2.4, 0.3, TONE[player.classId]);
  }

  /** hero is where he is in this frame. */
  function draw(w: World, hero: Vec, alpha: number, dt: number): void {
    clock += dt;
    const { casting, classId } = w.player;
    if (casting && isCaster(classId) && w.status !== 'lost') {
      since += dt;
      const progress = castProgress(w, alpha);
      const color = TONE[classId];
      const t = Math.min(1, since / APPEAR);
      const grown = 1 - (1 - t) ** 3;
      const at = AROUND.has(casting.skill) ? hero : casting.pos;
      const { radius } = SKILLS[casting.skill] as { radius: number };
      const reach = radius * (1.3 - 0.3 * grown);
      marks.add(pose(at.x, 0.07, at.z, reach), LOOK.target, progress, color, strength() * grown, clock * 0.12);
      // Its edge is also seen through a crowd.
      over.add(pose(at.x, 0.07, at.z, reach), LOOK.ring, 0, color, 0.3 * strength() * grown);

      const size = HOOP_RADIUS * (0.4 + 0.6 * grown) * (1 + 0.05 * progress * progress);
      marks.add(pose(hero.x, 0.09, hero.z, size), HOOP[classId], progress, color, strength() * grown, clock * 1.5);

      for (let i = 0; i < RISING; i++) {
        const up = (clock * 1.7 + i * 0.618) % 1;
        const angle = (i / RISING) * TAU + clock * 1.5;
        const shown = 0.26 * Math.sin(Math.PI * up) * grown;
        over.add(
          pose(hero.x + Math.sin(angle) * HOOP_RADIUS * 0.92, 0.1 + up * 1.7, hero.z + Math.cos(angle) * HOOP_RADIUS * 0.92, shown, 1, shown, FACING),
          LOOK.star, 0, color, strength(),
        );
      }
    } else {
      since = 0;
    }
    if (release.age >= RELEASE) return;
    release.age += dt;
    const t = Math.min(1, release.age / RELEASE);
    const color = TONE[release.classId];
    const open = HOOP_RADIUS * (1 + 0.65 * (1 - (1 - t) ** 2));
    marks.add(pose(hero.x, 0.09, hero.z, open), HOOP[release.classId], 1, color, (1 - t * t) * strength(), release.turn * 1.5 + t * 1.2);
    // A short column of light, so that the moment is seen even among creatures.
    over.add(pose(hero.x, 2.1, hero.z - 0.5, 1.3 * (1 - 0.5 * t), 1, 2.6, UPRIGHT), LOOK.beam, 1, color, 0.85 * (1 - t) * strength(), t);
  }

  return {
    cast,
    draw,
    clear(): void {
      since = 0;
      release.age = RELEASE;
    },
  };
}
