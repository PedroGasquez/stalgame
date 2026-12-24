import type { ButtonSkillId } from '../sim/types';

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
/** A patch of cloth with its stitches. */
export const RETALHO_ICON =
  '<path d="M5 7l8 2 8-3 10 3-2 9 2 11-10-2-9 3-8-3 2-10zm5 5v3h3v-3zm13 0v3h3v-3zM10 21v3h3v-3zm13 0v3h3v-3z" fill-rule="evenodd"/>';
