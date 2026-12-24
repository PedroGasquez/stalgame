// What the drawings of the cards are made with, as SVG text: lines, lights, and what grows in the fields.

export const INK = '#45220f';
export const LINEN = '#fbf0d6';

/** The ids inside a drawing start with `id`, so that no two drawings of the page share one. */
export type Paint = { id: string; golden: boolean };

export const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${more}/>`;
export const dot = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
/** Everything inside has the outline of the drawing. */
export const inked = (inside: string, width = 3) =>
  `<g stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${inside}</g>`;
export const at = (x: number, y: number, inside: string, size = 1, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inside}</g>`;

export const linear = (id: string, stops: string[], vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0.35}">${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
/** A ball lit from the upper left. */
export const round = (id: string, stops: string[]) =>
  `<radialGradient id="${id}" cx=".36" cy=".26" r=".82">${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</radialGradient>`;
/** Light that ends in nothing. */
export const halo = (id: string, color: string) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}"/><stop offset=".45" stop-color="${color}" stop-opacity=".55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;

/** A thick line with an edge on both sides: handles, legs, threads. */
export const cord = (d: string, color: string, width: number, edge = 3) =>
  `<g stroke-linecap="round" stroke-linejoin="round">${line(d, INK, width + edge * 2)}${line(d, color, width)}</g>`;

/** What is on one side is on the other too. */
export const twice = (inside: string) => `${inside}<g transform="scale(-1 1)">${inside}</g>`;
export const tuft = (x: number, y: number, size: number, color: string) =>
  at(x, y, shape('M-9 0C-9-6-11-10-14-13C-8-12-6-8-4-4C-4-10-3-15 0-20C3-15 4-10 4-4C6-8 8-12 14-13C11-10 9-6 9 0z', color), size);
export const daisy = (x: number, y: number, size: number, petal = '#fffdf2', heart = '#ffc53d') =>
  at(x, y, [0, 60, 120].map((turn) => dot(0, 0, 9, 3.5, petal, `transform="rotate(${turn})"`)).join('') + dot(0, 0, 3.4, 3.2, heart), size);
export const poppy = (x: number, y: number, size: number) =>
  at(x, y, line('M0 0Q2 12-1 22', '#4f8a3a', 2.6) + shape('M0 3C-12 3-13-10-6-12Q0-15 6-12C13-10 12 3 0 3z', '#ee4b3a') +
    shape('M0 3C-6-1-6-9 0-13C6-9 6-1 0 3z', '#ff7a5c') + dot(0, 1, 2.8, 2.2, '#5b1a1a'), size);
export const cloud = (x: number, y: number, size: number, color = '#fff', stitch = '#bfe3ea') =>
  at(x, y, shape('M-34 8C-46 8-44-8-32-8C-30-22-10-24-4-13C4-22 22-18 20-6C34-8 36 8 24 8z', color, 'opacity=".95"') +
    line('M-30 3H20', stitch, 2, 'stroke-dasharray="6 5"'), size);
/** Four points of light. */
export const spark = (x: number, y: number, size: number, color = '#fffbe0') =>
  at(x, y, shape('M0-10C1.4-2.4 2.4-1.4 10 0C2.4 1.4 1.4 2.4 0 10C-1.4 2.4-2.4 1.4-10 0C-2.4-1.4-1.4-2.4 0-10z', color), size);
/** Rays of light that open from a point. */
export const rays = (x: number, y: number, count: number, reach: number, color: string, opacity: number) =>
  `<path d="${Array.from({ length: count }, (_, i) => {
    const [a, b] = [(i / count) * Math.PI * 2, ((i + 0.46) / count) * Math.PI * 2];
    const end = (turn: number) => `${(x + Math.sin(turn) * reach).toFixed(1)} ${(y - Math.cos(turn) * reach).toFixed(1)}`;
    return `M${x} ${y}L${end(a)}L${end(b)}z`;
  }).join('')}" fill="${color}" opacity="${opacity}"/>`;
export const all = (color: string) => `<path d="M0 0H200V280H0z" fill="${color}"/>`;
export const hill = (d: string, fill: string, edge: string) => shape(`${d}V280H0z`, fill) + line(d, edge, 3, 'opacity=".8"');
/** A curl of steam. */
export const steam = (x: number, y: number, size: number, turn = 0) =>
  at(x, y, `<g opacity=".92" stroke-linecap="round">${line('M0 0C-12-8 10-16-1-26C-10-34 2-44 9-38C13-33 7-28 3-31', '#fff', 6)}</g>`, size, turn);

export const shadow = (x: number, y: number, size: number) => dot(x, y, 74 * size, 13 * size, '#0c2b22', 'opacity=".32"');
