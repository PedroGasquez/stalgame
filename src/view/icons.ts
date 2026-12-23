import type { ButtonSkillId, ClassId } from '../sim/types';

// Drawings of the interface, as SVG text.

export const svg = (paths: string, name = '') =>
  `<svg class="${name}" viewBox="0 0 36 36" aria-hidden="true">${paths}</svg>`;

const path = (d: string) => `<path d="${d}"/>`;
/** An arrow that falls with its point at (x, y). */
const falling = (x: number, y: number) =>
  path(
    `M${x} ${y}l-4.5-7h3.2V${y - 15}l-3.2-3v-5l4.5 4 4.5-4v5l-3.2 3V${y - 7}h3.2z`,
  );

export const NUT_ICON =
  '<path d="M18 3l13 7.5v15L18 33 5 25.5v-15zm0 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" fill-rule="evenodd"/>';
export const PAUSE_ICON = path('M9 6h7v24H9zM20 6h7v24h-7z');
export const LOCK_ICON =
  '<path d="M10 16v-4a8 8 0 0 1 16 0v4h2v16H8V16zm4 0h8v-4a4 4 0 0 0-8 0z" fill-rule="evenodd"/>';

export const SKILL_ICONS: Record<ButtonSkillId, string> = {
  // A sword driven into the ground, with the wave running to both sides.
  pancada:
    path('M16 1h4v5h6v4h-5v11l-3 5-3-5V10h-5V6h6z') +
    '<path d="M12.5 25.5C7 26 3 28 3 30.5S10 34.5 18 34.5s15-1.5 15-4-4-4.5-9.5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
    path('M4 14l6 5-2 3-6-4zM32 14l-6 5 2 3 6-4z'),
  // A shield of cloth, with its stitches.
  muralha:
    '<path d="M18 2l14 4v11c0 8-5 14-14 17C9 31 4 25 4 17V6zM16.5 8v5h3V8zm0 8v5h3v-5zm0 8v5h3v-5zM8 15.5v3h5v-3zm15 0v3h5v-3z" fill-rule="evenodd"/>',
  chuvaDeBrasas: path(
    'M10 4c4 6 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11zM27 2c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-5 4-9zM24 19c4 6 6 9 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z',
  ),
  circuloDeVelas: path(
    'M18 2c3 3 3 6 0 8-3-2-3-5 0-8zM16 12h4v9h-4zM6 11c3 3 3 6 0 8-3-2-3-5 0-8zM4 21h4v9H4zM30 11c3 3 3 6 0 8-3-2-3-5 0-8zM28 21h4v9h-4zM18 22c3 3 3 5 0 7-3-2-3-4 0-7zM16 30h4v5h-4z',
  ),
  tempestadeDeFlechas: falling(7, 27) + falling(18, 35) + falling(29, 27),
  // Two gusts that curl, and the feather they carry.
  ventoAFavor:
    '<path d="M3 13h18a5 5 0 1 0-5-5M3 20h25a5 5 0 1 1-5 5M3 27h11a3.5 3.5 0 1 1-3.5 3.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
};

const OUTLINE = 'stroke="#2a1420" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

/** Behind the hero, on the right of the drawing. */
const WEAPONS: Record<Exclude<ClassId, 'aprendiz'>, string> = {
  espadachim: `<g transform="rotate(24 92 60)" ${OUTLINE}>
    <path d="M86 62V16l7-12 7 12v46z" fill="#e8eef0"/><path d="M93 14v46" stroke="#9fb4bb" fill="none"/>
    <path d="M77 61h32v8H77z" fill="#e6b04e"/><path d="M89 69h8v18h-8z" fill="#7a4a2c"/></g>`,
  mago: `<g ${OUTLINE}>
    <path d="M91 96V24c0-17 19-17 19-3" fill="none" stroke-width="10"/>
    <path d="M91 96V24c0-17 19-17 19-3" fill="none" stroke="#8a5632" stroke-width="5"/>
    <circle cx="110" cy="38" r="19" fill="#ffe08a" stroke="none" opacity=".55"/>
    <path d="M102 28h16l3 20H99z" fill="#ffe9a8"/><path d="M99 27h22M97 49h26" stroke-width="5"/>
    <path d="M110 31c5 6 4 13 0 14-4-1-5-8 0-14z" fill="#e0592a" stroke="none"/></g>`,
  arqueiro: `<g ${OUTLINE}>
    <path d="M82 6c30 14 30 70 0 84" fill="none" stroke-width="11"/>
    <path d="M82 6c30 14 30 70 0 84" fill="none" stroke="#a8692f" stroke-width="5.5"/>
    <path d="M82 6v84" stroke="#f7e8c8" stroke-width="2.5"/>
    <path d="M60 48h50" stroke-width="8"/><path d="M60 48h50" stroke="#e0c08a" stroke-width="3"/>
    <path d="M106 39l14 9-14 9z" fill="#e8eef0"/></g>`,
};

const COLOURS: Record<Exclude<ClassId, 'aprendiz'>, { hat: string; fold: string; scarf: string }> = {
  espadachim: { hat: '#6b1f33', fold: '#8a3047', scarf: '#f7e8c8' },
  mago: { hat: '#a83a50', fold: '#c4576a', scarf: '#f0762f' },
  arqueiro: { hat: '#5d7434', fold: '#7c9447', scarf: '#f0a13c' },
};

/** The hero with the hat, the scarf and the weapon of a class. */
export function classPortrait(classId: Exclude<ClassId, 'aprendiz'>): string {
  const { hat, fold, scarf } = COLOURS[classId];
  return `<svg class="portrait" viewBox="0 0 128 96" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${WEAPONS[classId]}<g ${OUTLINE}>
    <path d="M12 100c0-15 9-22 38-22s38 7 38 22z" fill="#e9c48e"/>
    <path d="M25 48h50v14c0 14-10 22-25 22S25 76 25 62z" fill="#f4c393"/>
    <path d="M20 47C20 24 33 15 50 15s30 9 30 32z" fill="${hat}"/>
    <path d="M38 38c0-9 2-15 5-19M62 38c0-9-2-15-5-19" fill="none" stroke="${fold}"/>
    <circle cx="50" cy="12" r="8.5" fill="${fold}"/>
    <rect x="15" y="38" width="70" height="14" rx="7" fill="${fold}"/>
    <path d="M22 74c14 10 42 10 56 0l4 11c-18 12-46 12-64 0z" fill="${scarf}"/>
    <path d="M27 86l-3 16h15l2-13z" fill="${scarf}"/></g>
    <ellipse cx="40" cy="62" rx="3.5" ry="5" fill="#2a1420"/><ellipse cx="60" cy="62" rx="3.5" ry="5" fill="#2a1420"/>
  </svg>`;
}
