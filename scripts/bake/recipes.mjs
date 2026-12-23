// What is photographed for the game. Each recipe makes the sheets of one character.
import * as THREE from 'three';
import { Body } from './body.mjs';
import { bulim } from './bulim.mjs';
import { rehearse } from './cloth.mjs';
import { novelo } from './novelo.mjs';
import * as outfits from './outfits.mjs';
import { attack, run, STRIDE, stand } from './poses.mjs';
import { rei, reiCrown, TIMES } from './rei.mjs';
import { relojim } from './relojim.mjs';

/** Where the models that are not made in code are served. */
const MODELS = '/models';
/** Side of the frames of a hero and of the small creatures, in pixels. */
const HERO = 144;
const SMALL = 112;
const LARGE = 128;

/** Speed the hero starts with (HERO.speed in src/sim/data.ts), which is how the wind blows on cloth. */
const SPEED = 5.1;
/** Frames of each movement of the hero. Two of the idle ones exist again with closed eyes. */
const BREATHS = 6;
const BLINK = [2, 5];
const STEPS = 12;
const BLOW = 6;

function hero(who) {
  return async () => {
    const body = await Body.load(`${MODELS}/aprendiz-animado.glb`);
    const { cloths, blink } = outfits[who](body);
    const breeze = (share) => new THREE.Vector3(0.5 * Math.sin(share * 2 * Math.PI), 0, -0.5 + 0.4 * Math.cos(share * 2 * Math.PI));
    const movements = {
      parado: { pose: (share) => stand(body, share % 1), frames: BREATHS, seconds: 1.5, blow: breeze },
      correr: {
        pose: (share) => run(body, share % 1, { armed: who !== 'aprendiz' }),
        frames: STEPS, seconds: STRIDE / SPEED, blow: () => new THREE.Vector3(0, 0, -SPEED),
      },
      atacar: { pose: (share) => attack(body, share, { who }), frames: BLOW, seconds: BLOW / 22, repeats: false },
    };
    return Object.entries(movements).map(([name, movement]) => ({
      name: `${who}-${name}`,
      size: HERO,
      subject() {
        const show = rehearse(body, cloths, movement);
        const again = name === 'parado' ? BLINK : [];
        return {
          root: body.root,
          frames: movement.frames + again.length,
          pose(frame) {
            blink(frame >= movement.frames);
            show(frame < movement.frames ? frame : again[frame - movement.frames]);
          },
          /** The hand that holds the weapon, which is drawn apart. */
          hand: () => body.hold.toArray(),
        };
      },
    }));
  };
}

const creature = (name, size, make) => async () => [{ name, size, subject: make }];

/**
 * The directions of the boss. From above, a flat face seen from the side is only a line, so he
 * turns to the camera like an actor on a stage: 1.4 is 63 degrees, in the place of 90.
 */
const STAGE = [0, 0.85, 1.4, 3, 4, 5, 6.6, 7.15];

/**
 * The boss is large and moves mostly as one piece, so the game bends and rolls a few pictures of
 * him. What he only does facing the camera has one direction, and nobody sees his doors from behind.
 */
const boss = async () => [
  { name: 'rei-anda', size: 352, directions: STAGE, subject: () => rei(['parado', 'esquerda', 'direita']) },
  { name: 'rei-investe', size: 336, directions: STAGE, subject: () => rei(['mira', 'corre']) },
  { name: 'rei-abre', size: 336, directions: STAGE.filter((direction) => direction < 2 || direction > 6), subject: () => rei(['cabides', 'abre']) },
  { name: 'rei-cena', size: 336, directions: [0], subject: () => rei(['tonto', 'tontinho', 'furia', 'cai', 'cede', 'monte', 'acena']) },
  { name: 'rei-coroa', size: 144, directions: [0], subject: reiCrown },
].map((sheet) => ({ ...sheet, times: TIMES, quality: 0.56 }));

export const RECIPES = {
  aprendiz: hero('aprendiz'),
  espadachim: hero('espadachim'),
  mago: hero('mago'),
  arqueiro: hero('arqueiro'),
  bulim: creature('bulim', SMALL, () => bulim(`${MODELS}/bulim-pintado.glb`)),
  novelo: creature('novelo', SMALL, novelo),
  relojim: creature('relojim', LARGE, relojim),
  rei: boss,
};
