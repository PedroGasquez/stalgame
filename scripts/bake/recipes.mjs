// What is photographed for the game. Each recipe makes the sheets of one character.
import * as THREE from 'three';
import { alfinete } from './alfinete.mjs';
import { Body } from './body.mjs';
import { botao } from './botao.mjs';
import { bulim } from './bulim.mjs';
import { rehearse } from './cloth.mjs';
import { dedal } from './dedal.mjs';
import { fita } from './fita.mjs';
import { lebre, lebreSalto } from './lebre.mjs';
import { fiapoAnda, fiapoCena, fiapoManca } from './marionete.mjs';
import { novelo } from './novelo.mjs';
import * as outfits from './outfits.mjs';
import { attack, run, STRIDE, stand } from './poses.mjs';
import { rei, reiCrown, TIMES } from './rei.mjs';
import { relojim } from './relojim.mjs';
import { retros } from './retros.mjs';
import { sopeira } from './sopeira.mjs';
import { valete, valeteBlow } from './valete.mjs';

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

/** The torn deck, from the models of Tripo. There are many pictures, so each one is lighter than those of the first creatures. */
const TORN = 0.5;
const hare = async () => [
  { name: 'lebre', size: 144, quality: TORN, subject: () => lebre(`${MODELS}/lebre.glb`) },
  { name: 'lebre-salto', size: 160, quality: TORN, subject: () => lebreSalto(`${MODELS}/lebre.glb`) },
];
/** Its two sides are the same, but for a spoon: the game shows the other three directions in a mirror. */
const tureen = async () => [{ name: 'sopeira', size: 184, directions: [0, 1, 2, 3, 4], quality: TORN, subject: () => sopeira(`${MODELS}/sopeira.glb`) }];
const card = async () => [
  { name: 'valete', size: LARGE, quality: TORN, subject: () => valete(`${MODELS}/valete.glb`) },
  { name: 'valete-golpe', size: 160, quality: TORN, subject: () => valeteBlow(`${MODELS}/valete.glb`) },
];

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

/**
 * Dona Fiapo. Her walk has all its steps in every direction, before and after one of her strings snaps.
 * Her blows are given to who watches the game.
 */
const puppet = async () => [
  { name: 'fiapo-anda', size: 272, directions: STAGE, subject: () => fiapoAnda(`${MODELS}/marionete.glb`, STAGE) },
  { name: 'fiapo-manca', size: 288, directions: STAGE, subject: () => fiapoManca(`${MODELS}/marionete.glb`, STAGE) },
  { name: 'fiapo-cena', size: 304, directions: [0], columns: 6, subject: () => fiapoCena(`${MODELS}/marionete.glb`) },
].map((sheet) => ({ ...sheet, quality: TORN }));

/** Who lives in Vila Retalho. They stay where they are, so their sheets have acts and not directions. */
const TAME = () => bulim(`${MODELS}/bulim-pintado.glb`, { tame: true });
const FOLK = { dedal, alfinete, retros, botao, fita, bulim: TAME };
const FOLK_SIZE = { dedal: 192, alfinete: 176, retros: 160, botao: 128, fita: 160, bulim: 128 };
/** The trodden earth of the square. */
const EARTH = 0xc9a27c;
const folk = async () => Object.entries(FOLK).map(([who, subject]) => ({
  name: `morador-${who}`, size: FOLK_SIZE[who], directions: [0], columns: Math.floor(2048 / FOLK_SIZE[who]), quality: 0.6, soil: EARTH, subject,
}));

/** Side of their portraits, for the window of the conversation. */
const PORTRAIT = 200;
const portraits = async () => {
  const sheets = [];
  for (const [who, make] of Object.entries(FOLK)) {
    const { root, show, bust, moods } = await make();
    for (const [mood, pose] of Object.entries(moods)) {
      sheets.push({
        name: `retrato-${who}-${mood}`, size: PORTRAIT, directions: [0], quality: 0.7, soil: EARTH, alone: true, ...bust,
        subject: () => ({ root, frames: 1, pose: () => show(pose) }),
      });
    }
  }
  return sheets;
};

export const RECIPES = {
  aprendiz: hero('aprendiz'),
  espadachim: hero('espadachim'),
  mago: hero('mago'),
  arqueiro: hero('arqueiro'),
  bulim: creature('bulim', SMALL, () => bulim(`${MODELS}/bulim-pintado.glb`)),
  novelo: creature('novelo', SMALL, novelo),
  relojim: creature('relojim', LARGE, relojim),
  valete: card,
  lebre: hare,
  sopeira: tureen,
  rei: boss,
  fiapo: puppet,
  moradores: folk,
  retratos: portraits,
};
