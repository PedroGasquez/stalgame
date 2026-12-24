import type { ClassId } from '../sim/types';

// Drawings of the interface, as SVG text: the hero of each class, dressed as on the field, and what
// the short notices are about. In a head, 0 is the middle of the face, which is about 64 wide.

export const INK = '#45220f';
const HAIR = '#6b3d28';

export const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const dot = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
/** Everything inside has the outline of the drawing. */
export const inked = (inside: string, width = 3) =>
  `<g stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${inside}</g>`;
export const at = (x: number, y: number, inside: string, turn = 0, size = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inside}</g>`;
/** Light above, shadow below. */
export const down = (id: string, stops: string[]) =>
  `<linearGradient id="${id}" x1=".3" y1="0" x2=".6" y2="1">${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;

// ---------------------------------------------------------------- faces

const eye = (x: number) =>
  dot(x, 5, 5.2, 7.4, '#2c1713') + dot(x, 8.5, 3.4, 2.6, '#8a4a28', 'opacity=".8"') + dot(x - 1.7, 1.8, 2, 2.4, '#fff') + dot(x + 1.9, 8, 1, 1.1, '#fff');

/** The face in its three moods; hud.css shows one at a time. */
const FACE = `
  <g class="mood calm"><g class="blink">${eye(-13.5)}${eye(13.5)}</g>${line('M-5 18q5 4.5 10 0', INK, 2.4)}</g>
  <g class="mood glad" display="none">${line('M-20 7q6.5-10 13 0M7 7q6.5-10 13 0', INK, 3.4)}${inked(shape('M-8 15h16q0 11-8 11t-8-11z', '#8c2b2b'), 2.4)}${dot(0, 23, 4, 2.4, '#ff8f86')}</g>
  <g class="mood worried" display="none">${line('M-20 0l10 5.5l-10 5.5M20 0l-10 5.5l10 5.5', INK, 3.4)}${line('M-8 20q2.7-4 5.3 0t5.4 0t5.3 0', INK, 2.6)}
    ${inked(shape('M30-10c6 8 7 10 7 13a6 6 0 0 1-12 0c0-3 1-6 5-13z', '#9fe0f2'), 2)}</g>`;

function head(id: string, hair: boolean): string {
  const locks = hair
    ? inked(shape('M-33-16C-42-2-41 14-34 25C-28 20-26 8-27-6zM33-16C42-2 41 14 34 25C28 20 26 8 27-6z', HAIR), 2.6)
    : inked(dot(-33, 5, 7, 8, '#f0b083') + dot(33, 5, 7, 8, '#f0b083'), 2.6);
  return `<defs>${down(`${id}skin`, ['#ffe0bd', '#f8c597', '#e09a6c'])}</defs>${locks}
    ${inked(shape('M-32-16C-36 8-31 30 0 31C31 30 36 8 32-16C18-28-18-28-32-16z', `url(#${id}skin)`))}
    ${dot(-22, 15, 6, 3.8, '#ff8f7a', 'opacity=".6"')}${dot(22, 15, 6, 3.8, '#ff8f7a', 'opacity=".6"')}${FACE}
    ${hair ? inked(shape('M-31-20C-31-6-27-2-24 1C-23-6-19-9-16-11C-14-5-10-3-8-3C-8-8-5-10-1-12C2-7 6-5 9-5C9-10 12-11 15-12C18-6 22-1 25 1C28-3 31-8 31-20z', HAIR), 2.4) : ''}`;
}

/** A scarf around the neck, with an end that falls. */
const scarf = (light: string, deep: string, falls: number) =>
  inked(shape(`M${falls - 9} 36L${falls - 13} 70H${falls + 7}L${falls + 9} 36z`, deep) + shape('M-33 22C-16 38 16 38 33 22C40 28 39 38 34 42C16 54-16 54-34 42C-39 38-40 28-33 22z', light)) +
  line('M-28 33C-12 43 12 43 28 33', '#fff', 2.4, 'opacity=".35"') + line(`M${falls - 6} 52l-2 14M${falls} 52l0 14`, INK, 1.6, 'opacity=".35"');

// ---------------------------------------------------------------- classes

/** lift is how much higher the hat sits, so that a wide brim does not hide the eyes. */
type Dress = {
  hair: boolean;
  lift?: number;
  scarf: string;
  body: (id: string) => string;
  hat: (id: string) => string;
  carries: (id: string) => string;
};

const stitch = (d: string, color: string) => line(d, color, 2.4, 'stroke-dasharray="5 4.5"');
const shoulders = 'M-62 82C-64 50-40 36 0 34C40 36 64 50 62 82z';

/** Nine balls of wool along the edge of the shade. */
const FRINGE = Array.from({ length: 9 }, (_, i) => {
  const x = (i - 4) * 14.4;
  return dot(x, 4 - (x * x) / 222, 4.6, 4.8, i % 2 ? '#fff3d0' : '#8a56c4');
}).join('');

const lantern = (id: string) => `<defs><radialGradient id="${id}glow"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffd35e" stop-opacity=".55"/><stop offset="1" stop-color="#ffb52e" stop-opacity="0"/></radialGradient></defs>
  <circle cx="0" cy="24" r="36" fill="url(#${id}glow)"/>
  ${inked(shape('M-6 4C-6-6 6-6 6 4', 'none') + shape('M-13 12L-8 3H8L13 12z', '#d98a2c') + shape('M-12 12H12L14 38H-14z', '#ffe68a') + shape('M-16 38H16V45H-16z', '#d98a2c'), 2.8)}
  ${shape('M0 16C8 24 7 34 0 35C-7 34-8 24 0 16z', '#ff8a2b')}${shape('M0 24C4 28 3 34 0 34.5C-3 34-4 28 0 24z', '#fff6cf')}`;

const DRESS: Record<ClassId, Dress> = {
  aprendiz: {
    hair: false,
    scarf: scarf('#cf3d50', '#93233a', 11),
    body: (id) => `<defs>${down(`${id}coat`, ['#f6e3b9', '#dbbb86', '#b98f5a'])}</defs>${inked(shape(shoulders, `url(#${id}coat)`) + shape('M-52 56l17-6 4 15-17 6z', '#e08a2c', 'stroke-width="2.4"') + shape('M36 54l15 3-4 16-15-4z', '#2b8f98', 'stroke-width="2.4"'))}
      ${stitch('M-49 59l14-5M-45 71l14-5', '#fff0cf')}${stitch('M39 58l10 2M35 68l10 2', '#d9f3ee')}`,
    hat: (id) => `<defs>${down(`${id}cap`, ['#4fc3c4', '#23929a', '#125a66'])}${down(`${id}fold`, ['#5bcccb', '#2b9aa2', '#196c78'])}</defs>
      ${inked(shape('M-37-20C-40-58-20-68 0-68C20-68 40-58 37-20z', `url(#${id}cap)`))}
      ${line('M-19-28C-20-46-15-58-9-65M19-28C20-46 15-58 9-65M0-28V-64', '#0f4d59', 2.2, 'opacity=".45"')}
      ${inked(shape('M-9-68C-18-70-19-80-11-82C-12-91 0-94 4-87C13-89 17-79 11-75C12-67 0-64-9-68z', `url(#${id}fold)`))}
      ${line('M-5-83c-3 1-4 3-4 5', '#fff', 2.4, 'opacity=".6"')}
      ${inked(shape('M-40-26C-22-34 22-34 40-26C45-21 44-10 39-7C20-15-20-15-39-7C-44-10-45-21-40-26z', `url(#${id}fold)`))}
      ${line('M-30-26l1 11M-18-28l1 11M-6-29v11M6-29v11M18-28l-1 11M30-26l-1 11', '#0f4d59', 2, 'opacity=".5"')}
      ${line('M-28-46C-26-54-21-59-15-61', '#fff', 4, 'opacity=".4"')}`,
    carries: () => '',
  },
  espadachim: {
    hair: true,
    scarf: scarf('#fdf6df', '#d9c79a', -9),
    body: (id) => `<defs>${down(`${id}coat`, ['#a92f48', '#7d1f38', '#4d0f24'])}</defs>${inked(shape(shoulders, `url(#${id}coat)`))}
      ${[-46, 46].map((x) => at(x, 58, inked('<circle r="17" fill="#eaa93a"/><circle r="9.5" fill="#8fa3b5" stroke-width="2.4"/>') + line('M-4.5-4.5l9 9M4.5-4.5l-9 9', '#a92f48', 3) + line('M-11-7C-9-11-5-13-1-13', '#fff', 2.6, 'opacity=".7"'))).join('')}`,
    hat: (id) => `<defs>${down(`${id}bowl`, ['#f4f9fc', '#c9d6e0', '#8da2b3'])}${down(`${id}plume`, ['#ee6278', '#b92c48', '#7d1a32'])}${down(`${id}gold`, ['#ffe39a', '#e8a432', '#ad6c14'])}</defs>
      ${inked(shape('M0-64C-8-74-26-68-31-80C-34-92-20-97-13-91C-10-101 10-101 13-91C20-97 34-92 31-80C26-68 8-74 0-64z', `url(#${id}plume)`))}
      ${line('M-3-70C-9-78-17-80-22-85M0-70V-92M3-70C9-78 17-80 22-85', '#8c1830', 2.2, 'opacity=".6"')}
      ${inked(shape('M-39-16C-42-54-22-65 0-65C22-65 42-54 39-16z', `url(#${id}bowl)`))}
      ${[[-52, 3, 11], [-42, 4, 12.5], [-32, 5, 13]].map(([y, half, gap]) => Array.from({ length: half * 2 - 1 }, (_, i) => (i - half + 1) * gap)
        .filter((x) => Math.abs(x) < 33).map((x) => dot(x, y + (x * x) / -180, 2.4, 2.8, '#64798b')).join('')).join('')}
      ${line('M-30-34C-30-46-24-54-16-58', '#fff', 4.4, 'opacity=".95"')}
      ${inked(shape('M-7-70h14v7H-7z', `url(#${id}gold)`, 'stroke-width="2.4"') + shape('M-43-22C-22-30 22-30 43-22L41-10C20-19-20-19-41-10z', `url(#${id}gold)`))}
      ${line('M-37-18C-18-25 18-25 37-18', '#fff6cf', 2, 'opacity=".8"')}`,
    carries: () => at(76, 6, inked(shape('M-9-10V-72L0-92L9-72V-10z', '#e9f0f3') + shape('M-23-11H23V-1H-23z', '#eaa93a') + shape('M-5-1H5V22H-5z', '#9c2f45') + '<circle cy="27" r="7" fill="#eaa93a"/>') +
      shape('M0-88V-12H7.5V-71z', '#a9bac4') + line('M0-84V-18', '#7d92a5', 2) + line('M-17-8H-4', '#fff3c4', 2.4), 20),
  },
  mago: {
    hair: true,
    lift: 9,
    scarf: scarf('#ffbe45', '#cf8318', 0),
    body: (id) => `<defs>${down(`${id}coat`, ['#8a56c4', '#5d3297', '#371a66'])}</defs>${inked(shape(shoulders, `url(#${id}coat)`) + shape('M-62 82C-63 66-56 54-44 47L-36 82zM62 82C63 66 56 54 44 47L36 82z', '#6d3fa8', 'stroke-width="2.4"'))}
      ${line('M-59 78L-38 78M59 78L38 78', '#ffc64a', 5)}${stitch('M-24 48L-28 80M24 48L28 80', '#f0dcff')}`,
    hat: (id) => `<defs><clipPath id="${id}cone"><path d="M-63-12C-36-26-17-54-7-84C-4-92 4-92 7-84C17-54 36-26 63-12C44 4-44 4-63-12z"/></clipPath>${down(`${id}shade`, ['#fffbe6', '#ffeebb', '#e6bd74'])}</defs>
      ${inked(shape('M-63-12C-36-26-17-54-7-84C-4-92 4-92 7-84C17-54 36-26 63-12C44 4-44 4-63-12z', `url(#${id}shade)`))}
      <g clip-path="url(#${id}cone)">${[-52, -31, -11, 11, 31, 52].map((x) => shape(`M0-90L${x - 5.5} 6H${x + 5.5}z`, '#f0ae35')).join('')}
        ${shape('M-20-98H20V-73C8-69-8-69-20-73z', '#6a3aa6')}${line('M-52-19C-26-4 26-4 52-19', '#6a3aa6', 7)}${shape('M7-92C22-50 40-24 70-8L40 8C36-30 16-60 0-88z', '#7a3f10', 'opacity=".18"')}</g>
      ${line('M-26-38C-18-48-13-60-9-70', '#fff', 4, 'opacity=".85"')}
      ${line('M-63-12C-36-26-17-54-7-84C-4-92 4-92 7-84C17-54 36-26 63-12C44 4-44 4-63-12z', INK, 3)}${inked(FRINGE, 2.4)}`,
    carries: (id) => `${line('M66 84V-52C66-84 98-84 98-62', INK, 14)}${line('M66 84V-52C66-84 98-84 98-62', '#9a6236', 8)}${line('M64 80V-50', '#d39a63', 2.4, 'opacity=".8"')}
      ${inked(shape('M59-4H73V22H59z', '#e2582f') + shape('M58-10H74V-4H58z', '#eaa93a') + shape('M58 22H74V28H58z', '#eaa93a'), 2.6)}${at(98, -58, lantern(id))}`,
  },
  arqueiro: {
    hair: true,
    lift: 6,
    scarf: scarf('#ee7038', '#b23f1c', 8),
    body: (id) => `<defs>${down(`${id}coat`, ['#ffc64a', '#e29a22', '#a9640f'])}</defs>${inked(shape(shoulders, `url(#${id}coat)`))}
      ${line('M-61 72C-40 60-22 62 0 66C22 62 40 60 61 72', '#fff6e0', 7)}${line('M-61 80C-40 68-22 70 0 74C22 70 40 68 61 80', '#cf4f24', 3)}`,
    hat: (id) => `<defs>${down(`${id}felt`, ['#ee8656', '#c95a30', '#8a3015'])}${down(`${id}brim`, ['#3f9ba6', '#1d6470', '#0f414b'])}</defs>
      ${inked(shape('M-60-28C-56-38-30-40 0-40C30-40 56-38 60-28C58-10 30-3 0-3C-30-3-58-10-60-28z', '#0d3a44'))}
      ${inked(shape('M-37-22C-28-44-14-66 0-80C5-85 10-81 11-75C15-54 28-38 37-22C22-13-22-13-37-22z', `url(#${id}felt)`))}
      ${line('M-20-42C-14-54-7-64 0-71', '#fff', 4, 'opacity=".45"')}
      ${at(41, -20, inked(shape('M-4 4C-12-14-6-40 13-60C21-40 16-12 4 5z', '#fbf1d8', 'stroke-width="2.6"') + shape('M3-46C6-51 9-56 13-60C17-51 18-43 17-35z', '#c8552c', 'stroke-width="2.4"')) + line('M1 2C3-18 7-36 12-52', '#b99a62', 2) + line('M-6-16l8 5M-4-28l8 6M15-24l-8 5', '#b99a62', 1.8), 10)}
      ${inked(shape('M-61-30C-54-20-28-17 0-17C28-17 54-20 61-30C65-8 36 5 0 5C-36 5-65-8-61-30z', `url(#${id}brim)`))}
      ${line('M-58-25C-46-15-24-13 0-13C24-13 46-15 58-25', '#ffeccb', 3.6)}${line('M-50-6C-34 0-16 1.5 0 1.5', '#fff', 2.4, 'opacity=".3"')}
      ${inked('<circle cx="40" cy="-9" r="7.5" fill="#f0b63c"/>', 2.6)}${line('M37.5-11.5l5 5M42.5-11.5l-5 5', INK, 1.8)}`,
    carries: () => `${line('M62-74C104-54 104 26 62 46', INK, 14)}${line('M62-74C104-54 104 26 62 46', '#a2673a', 8)}${line('M68-68C94-50 97-20 93 2', '#e0a870', 2.2, 'opacity=".8"')}
      ${line('M62-74V46', INK, 3.6)}${line('M62-74V46', '#fff1d0', 1.8)}${line('M42-14H118', INK, 9)}${line('M42-14H118', '#f0d9a8', 4)}${inked(shape('M112-24l20 10-20 10z', '#e9f0f3') + shape('M86-26h13V-2H86z', '#6f8f3a'), 2.8)}`,
  },
};

let drawings = 0;

function bust(classId: ClassId, id: string): string {
  const { body, scarf: cloth, hat, hair, lift = 0 } = DRESS[classId];
  return `${body(id)}${head(id, hair)}${cloth}<g transform="translate(0 ${-lift})">${hat(id)}</g>`;
}

/** Only the head of a class, on a square. */
export function classFace(classId: ClassId): string {
  const id = `face${++drawings}`;
  return `<svg class="class-face" viewBox="-61 -78 122 122" aria-hidden="true">${bust(classId, id)}</svg>`;
}

/** The hero of a class with what he carries, for the choice of the path. */
export function classPortrait(classId: ClassId): string {
  const id = `face${++drawings}`;
  return `<svg class="hero-art" viewBox="-72 -100 200 160" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g class="hero"><g class="carried">${DRESS[classId].carries(id)}</g>${bust(classId, id)}</g></svg>`;
}

// ---------------------------------------------------------------- the Rei

const BRASS = '#f0b440';
/** A line of brass with the outline of the drawing. */
const wire = (d: string, width: number, color = BRASS) => line(d, INK, width + 3.6) + line(d, color, width);

/** Clothes hangers around a cushion, on a band of measuring tape. 0 is the middle of its foot; it is 66 wide and 46 tall. */
const CROWN = `${inked(shape('M-27-8C-31-31-14-35 0-35C14-35 31-31 27-8z', '#b8243c'), 3)}${line('M-15-11C-17-22-11-29-3-32M15-11C17-22 11-29 3-32M0-12V-30', '#7d1226', 2.2)}
  ${inked(`<circle cx="0" cy="-35" r="4.4" fill="${BRASS}"/>`, 2.4)}
  ${[-22, 22, 0].map((x) => wire(`M${x} -24v-5q0-6 5.5-5`, 2.6, '#ffe08a') + wire(`M${x - 11} -7L${x}-23L${x + 11}-7`, 4)).join('')}
  ${inked(shape('M-33-9C-13-4 13-4 33-9L31 3C12 8-12 8-31 3z', '#ffd873'), 3)}${line('M-25-5v5M-17-3.5v3M-8.5-2.5v5M0-2.5v3M8.5-2.5v5M17-3.5v3M25-5v5', INK, 1.8)}`;

/** The crown of who defeated the Rei. So small, the one of his head would look like a pie: this one is three tall points. */
export const crownIcon = () => `<svg class="crown-art" viewBox="-31 -33 62 50" aria-hidden="true">
  ${inked(shape('M-18 6C-21-24 21-24 18 6z', '#c4263f'), 3.4)}
  ${[[-24, -12], [24, -12], [0, -19]].map(([x, y]) => wire(`M${x} ${y}v-4q0-7 6-5.5`, 3.4, '#ffe08a')).join('')}
  ${inked(shape('M-20 12L-25-13L-12 1L0-19L12 1L25-13L20 12Q0 17-20 12z', '#ffc93c'), 3.4)}${line('M-17 5Q0 9.5 17 5', '#fff0b8', 3)}
  ${dot(-10, 6, 3, 3.2, '#b8243c')}${dot(0, 7.4, 3, 3.2, '#b8243c')}${dot(10, 6, 3, 3.2, '#b8243c')}</svg>`;

export type KingMood = 'calm' | 'mad' | 'dizzy';

/** The pupil is a keyhole. */
const KEYHOLE = shape('M0-5.6A4.2 4.2 0 0 1 2.4 2L4 8.4H-4L-2.4 2A4.2 4.2 0 0 1 0-5.6z', '#2a1210') + dot(-1.6, -3.2, 1.3, 1.4, '#fff');
const SWIRL = line('M0 .5C2-2.5-3.5-4-4.5 0C-5.5 5 3 7.5 6 3C9-2.5 3-8.5-3-7.5', '#2a1210', 2.8);
const kingEye = (x: number, fill: string, inside: string) => inked(dot(x, -5.5, 11.5, 12, fill), 2.8) + at(x, -5.5, inside);
/** A brow of brass from its outer end to the inner one, and the same on the other side. */
const brows = (outer: number, inner: number) => [-1, 1].map((side) => wire(`M${side * 27} ${outer}L${side * 5} ${inner}`, 4.4)).join('');
/** One half of his moustache, which is the handle of a door. */
const HANDLE = 'M0 18C-6 14-13 22-20 19C-23 17-20 12-23 10C-27 8-31 12-30 18C-29 28-17 31-9 28C-4 26-1 23 0 18z';

/**
 * The face of the Rei, a wardrobe: his eyes are over the doors, the doors are his mouth and their
 * handles his moustache. hud.css changes the mood of the one in the bar.
 */
export function kingFace(shown: KingMood = 'calm'): string {
  const id = `face${++drawings}`;
  const mood = (name: KingMood, inside: string) => `<g class="king-${name}"${name === shown ? '' : ' display="none"'}>${inside}</g>`;
  const eyes = (fill: string, inside: string) => kingEye(-14, fill, inside) + kingEye(14, fill, inside);
  /** What there is between the two doors. */
  const mouth = (open: string, tongue = '') => inked(shape(open, '#3a0f1c') + tongue, 2.6);
  const lid = inked(shape('M-11.5 0C-11.5-16 11.5-16 11.5 0C6-3.5-6-3.5-11.5 0z', '#9c5029'), 2.8);
  return `<svg class="king-art" viewBox="-50 -82 100 122" aria-hidden="true">
    <defs>${down(`${id}wood`, ['#a4552c', '#74311b', '#4b1c12'])}${down(`${id}door`, ['#d98a45', '#c06c30', '#94491f'])}
    <radialGradient id="${id}fire"><stop offset=".2" stop-color="#ffe45c"/><stop offset="1" stop-color="#ff5a1c"/></radialGradient></defs>
    ${inked(shape('M-35-25H35V37H-35z', `url(#${id}wood)`), 3.4)}${shape('M-30-20H30V7H-30z', '#45180f')}
    ${inked(shape('M-31 10H-1V34H-31zM1 10H31V34H1z', `url(#${id}door)`), 2.6)}${line('M-33 9H33', INK, 5.6)}${line('M-33 9H33', BRASS, 2.6)}
    ${inked(shape('M-42-33C-22-38 22-38 42-33C44-29 42-25 39-23H-39C-42-25-44-29-42-33z', '#8a4021'), 3.4)}${line('M-34-31.5C-18-34 18-34 34-31.5', '#d98a45', 2.4, 'opacity=".7"')}
    ${mood('calm', eyes('#fff4dc', KEYHOLE + at(0, -1.5, lid)) + line('M0 21l-3.5 3.5l7 4l-7 4l3.5 3', '#fff4dc', 3) + brows(-18, -17))}
    ${mood('mad', eyes(`url(#${id}fire)`, KEYHOLE) + mouth('M-13 19H13L16 36H-16z') + shape('M-13 21l4.3 7 4.3-7zM-4.4 21l4.4 7 4.4-7zM4.4 21l4.3 7 4.3-7zM-15 35.5l4.5-6 4.5 6zM6 35.5l4.5-6 4.5 6z', '#fff4dc') + brows(-22, -10))}
    ${mood('dizzy', eyes('#fff4dc', SWIRL) + mouth('M-10 19H10L12 34H-12z', shape('M-5 25C-1 21 7 22 9 27C12 34 11 41 6 41C1 41 0 33-5 32z', '#e2564a')) + brows(-14, -21))}
    ${inked(shape(HANDLE, BRASS) + `<g transform="scale(-1 1)">${shape(HANDLE, BRASS)}</g>`, 2.8)}${line('M-26 18C-25 24-17 26-9 24M26 18C25 24 17 26 9 24', '#fff0b8', 2, 'opacity=".8"')}
    ${inked('<circle cx="0" cy="12" r="6" fill="#d8603a"/>', 2.6)}${dot(-1.8, 10.1, 1.7, 1.4, '#fff', 'opacity=".85"')}
    <g transform="translate(0 -35)">${CROWN}</g></svg>`;
}

// ---------------------------------------------------------------- Dona Fiapo

const PORCELAIN = ['#f7f4ee', '#d3dbe0', '#8e9cab'];
const SOOT = '#1d0f1a';

/** Her eye that burns in the hole of her face: the pupil is the eye of a needle. */
const ember = (size: number, glow: string) =>
  `<g transform="translate(15.5 -7) scale(${size})"><circle r="15" fill="url(#${glow})"/>${dot(0, 0, 8, 8, '#ffae22')}${dot(0, 0, 5.4, 5.8, '#ffe98a')}<rect x="-1.5" y="-5" width="3" height="10" rx="1.5" fill="${SOOT}"/></g>`;
/** The one that was painted on the porcelain. fall is how much of it the lid covers. */
const painted = (fall: number, pupil: number) =>
  inked(dot(-13.5, -4, 8.4, 9, '#fffdf6'), 2.4) + dot(-13.5, -2.6, pupil, pupil, SOOT) + dot(-15, -4.6, 1.2, 1.3, '#fff') +
  inked(shape(`M-22.5-5C-22-17-5-17-4.5-5Q-13.5 ${fall}-22.5-5z`, '#a9b6c2'), 2.4) + line('M-24-6l-4-3M-23-9l-3-4', INK, 2.2);

/** The face of Dona Fiapo: cold porcelain with half of it gone, a jaw on hinges and her threads. Like the Rei's, hud.css changes her mood. */
export function puppetFace(shown: KingMood = 'calm'): string {
  const id = `face${++drawings}`;
  const mood = (name: KingMood, inside: string) => `<g class="king-${name}"${name === shown ? '' : ' display="none"'}>${inside}</g>`;
  const skin = `url(#${id}skin)`;
  /** The chin, a piece of its own, let down by this much and turned. */
  const jaw = (by: number, turn = 0) => at(0, by, inked(shape('M-10 12H9L10.5 25C7 32-8 32-11.5 25z', skin), 2.4) + line('M-5 15.5Q-.5 18 4.5 15.5', '#8c1f38', 3.4), turn);
  const throat = (low: number) => inked(shape(`M-10 12H9L11 ${low}H-12z`, SOOT), 2.4) + shape('M-8.5 13l3 5 3-5zM-2 13l2.4 5.6 2.4-5.6zM3.4 13l2.4 5 2.4-5z', '#f7f4ee');
  return `<svg class="king-art" viewBox="-50 -82 100 122" aria-hidden="true">
    <defs>${down(`${id}skin`, PORCELAIN)}${down(`${id}hair`, ['#4a3f4c', '#2a212c', '#150e18'])}
    <radialGradient id="${id}glow"><stop offset=".25" stop-color="#ffb52e" stop-opacity=".95"/><stop offset="1" stop-color="#ff7a12" stop-opacity="0"/></radialGradient></defs>
    ${line('M-31-34V-88M35-28V-88', INK, 5.4)}${line('M-31-34V-88M35-28V-88', '#f3e4bd', 2.6)}
    <g transform="rotate(-7) scale(1.18)">
    ${inked(dot(5, -53, 18, 16, `url(#${id}hair)`) + shape('M-34 8C-43-30-26-47 0-47C26-47 43-30 34 8C35 17 37 24 34 32L27 25L22 31L-20 30L-27 25L-33 31C-36 24-36 17-34 8z', `url(#${id}hair)`), 3)}
    ${line('M-4-52C-4-62 14-64 16-54C17-47 6-45 5-52', '#7b6b7d', 2.6)}
    ${line('M-22-66L30-46', INK, 5.4)}${line('M-22-66L30-46', '#dfe7ea', 2.4)}${inked('<circle cx="-23" cy="-66.5" r="5" fill="#e8a432"/>', 2.4)}
    ${inked(shape('M-28-13C-31 9-22 26-11 30H11C22 26 31 9 28-13C23-31-23-31-28-13z', skin), 3)}
    ${shape('M3-28L11-21L2-15L9-8L0-3L8 4L3 9L13 14L22 14C28 5 30-5 27.5-13C25-22 14-27 3-28z', SOOT, `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`)}
    ${line('M2-15L-4-20L-3-26M0-3L-5 1L-4 6M13 14L12 21L16 25', '#5d5566', 1.8)}
    ${mood('calm', painted(1, 3.6) + ember(0.92, `${id}glow`) + line('M-13.5 7V16', '#7d8a99', 2) + jaw(0))}
    ${mood('mad', painted(-9, 2) + ember(1.3, `${id}glow`) + throat(26) + jaw(11) + line('M-24-19L-8-12', INK, 4))}
    ${mood('dizzy', inked(dot(-13.5, -4, 9.4, 9.8, '#fffdf6'), 2.4) + at(-13.5, -4, SWIRL, 0, 0.92) + ember(0.55, `${id}glow`) + throat(23) + jaw(7, 16))}
    ${inked(shape('M-33-8C-36-32-16-41 2-40C18-39 32-30 33-10C27-20 17-26 5-28C-9-29-25-22-33-8z', `url(#${id}hair)`), 2.6)}${line('M-24-26C-16-33-8-35 2-35', '#7b6b7d', 2.6)}
    </g>${mood('dizzy', line('M-34 2C-10-14 6 22 32-2C40-14 22-22 18-6C12 14-14 12-30 20', INK, 4.4) + line('M-34 2C-10-14 6 22 32-2C40-14 22-22 18-6C12 14-14 12-30 20', '#f3e4bd', 2))}</svg>`;
}

// ---------------------------------------------------------------- notices

type Notice = 'sucata' | 'pocao' | 'ima' | 'carta' | 'embrulho';

/** The same things that lie on the ground. */
const THINGS: Record<Notice, string> = {
  sucata: inked('<path d="M18 4l12.5 7v14L18 32 5.5 25V11zm0 8.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" fill="#f0b63c" fill-rule="evenodd"/>', 2.6) + line('M9 13l8-4.5', '#fff3c4', 2.4),
  pocao: inked(shape('M14 3h8v5h-8z', '#8a5632') + shape('M14.5 8h7v5c6 2 9 6 9 11 0 6-5 10-12.5 10S5.5 30 5.5 24c0-5 3-9 9-11z', '#ea4c6a'), 2.6) + dot(12, 21, 2.4, 3.6, '#fff', 'opacity=".85"') + dot(22, 27, 1.8, 1.8, '#ffc2cc'),
  ima: line('M8 12L5 4M12 12V3M24 12V3M28 12L31 4', INK, 3.6) + inked(shape('M5 11V20C5 38 31 38 31 20V11H22V20C22 26 14 26 14 20V11z', '#ffcb35') + shape('M5 10h9v7H5zM22 10h9v7h-9z', '#f1f5f6'), 2.6)
    + inked(dot(5, 4, 2.6, 2.6, '#e0475a') + dot(12, 3, 2.6, 2.6, '#25b9c4') + dot(24, 3, 2.6, 2.6, '#e0475a') + dot(31, 4, 2.6, 2.6, '#25b9c4'), 2) + line('M9 21c0 4 2 7 5 8', '#fffbe0', 2.2, 'opacity=".85"'),
  carta: inked('<rect x="7" y="3.5" width="22" height="29" rx="4" fill="#fff4da"/><rect x="11" y="8" width="14" height="14" rx="2.5" fill="#2f9aa2" stroke-width="2"/>', 2.6) + line('M11.5 27h13', '#d8432f', 2.6, 'stroke-dasharray="3.5 3.5"') + shape('M18 10l1.5 3.5 3.5 1.5-3.5 1.5L18 20l-1.5-3.5L13 15l3.5-1.5z', '#ffd75e'),
  embrulho: inked(shape('M5.5 14.5C3 21 3.5 28 6 32H30C32.5 28 33 21 30.5 14.5z', '#ff9632') + shape('M15 14.5H21V32H15zM18 13C14 3 4 1.5 4.5 7.5C5 12.5 12 14 18 13C22 3 32 1.5 31.5 7.5C31 12.5 24 14 18 13z', '#25b9c4'), 2.6) + dot(10, 21, 2, 2, '#fff4d6') + dot(26, 26, 2, 2, '#fff4d6'),
};

/** What a short notice is about. */
export const noticeIcon = (kind: Notice) => `<svg viewBox="0 0 36 36" aria-hidden="true">${THINGS[kind]}</svg>`;
