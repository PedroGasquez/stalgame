// What is photographed for the game. Each recipe makes the sheets of one character.
import * as THREE from 'three';
import { Body } from './body.mjs';
import { bulim } from './bulim.mjs';
import { rehearse } from './cloth.mjs';
import { novelo } from './novelo.mjs';
import * as outfits from './outfits.mjs';
import { attack, run, STRIDE, stand } from './poses.mjs';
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

export const RECIPES = {
  aprendiz: hero('aprendiz'),
  espadachim: hero('espadachim'),
  mago: hero('mago'),
  arqueiro: hero('arqueiro'),
  bulim: creature('bulim', SMALL, () => bulim(`${MODELS}/bulim-pintado.glb`)),
  novelo: creature('novelo', SMALL, novelo),
  relojim: creature('relojim', LARGE, relojim),
};
