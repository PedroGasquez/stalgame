import { layOut, strokesOf, THICK } from './lettering';

// The name of the game: felt letters pegged on a clothesline, and a lantern at its end. It is one
// line on a wide screen and two on a phone held upright; hud.css shows the right one.

const INK = '#45220f';
const LINEN = '#fff4da';
const CLOTHS = ['#e4513c', '#f4a21f', '#2496a0', '#6f9f35', '#e2617c', '#5d64c0', '#f4a21f', '#e4513c'];
/** Where the pegs hold each letter. */
const PEGS: Record<string, number[]> = { S: [38], T: [15, 61], A: [40], L: [13], G: [46], M: [20, 74], E: [18, 54] };
/** From the end of the rope to the first letter, and from its ends to its lowest point. */
const SIDE = 34;
const SAG = 26;
/** From the rope to the top of a letter. */
const DROP = 13;

const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;

/** Hangs what is inside from a point of the rope; hud.css swings it. */
const hang = (x: number, y: number, turn: number, i: number, inside: string) =>
  `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})"><g class="hung" style="--i:${i}">${inside}</g></g>`;

const peg = (x: number) =>
  `<g transform="translate(${x} 1)"><rect x="-5.5" y="-12" width="11" height="30" rx="3" fill="#e8b878" stroke="${INK}" stroke-width="3"/><path d="M0 4V17M-5 0H5" stroke="${INK}" stroke-width="2.5"/></g>`;

function letter(char: string, cloth: string): string {
  const d = strokesOf(char);
  return `<g transform="translate(0 ${DROP})">${line(d, INK, THICK + 17, 'transform="translate(0 6)"')}${line(d, INK, THICK + 17)}${line(d, LINEN, THICK + 8)}${line(d, cloth, THICK)}${line(d, '#fff', THICK * 0.4, 'opacity=".35" transform="translate(-1.5 -4)"')}${line(d, LINEN, 3.4, 'stroke-dasharray="9 9"')}</g>`;
}

const LANTERN = `<g class="lit"><circle cx="0" cy="54" r="45" fill="#ffe48a" opacity=".5"/><circle cx="0" cy="54" r="33" fill="#fff0b0" opacity=".6"/></g>
  <g stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"><path d="M-9 22C-9 4 9 4 9 22" fill="none"/><path d="M-17 34L-10 21H10L17 34z" fill="#c9782a"/>
  <path d="M-16 34H16L19 74H-19z" fill="#ffd95e"/><path d="M-22 74H22V84H-22z" fill="#c9782a"/></g>
  <path d="M0 41C10 52 9 66 0 68C-9 66-10 52 0 41z" fill="#ff8a2b"/><path d="M0 53C5 58 4 65 0 66C-4 65-5 58 0 53z" fill="#fff6cf"/>`;

/** One rope with its letters, aside from its middle. first is the number of the first letter in the name. */
function rope(text: string, first: number, top: number, wide: number, aside = 0): string {
  const { glyphs, width } = layOut(text);
  const start = (wide - width) / 2 + aside;
  const height = (x: number) => top + SAG * 4 * (x / wide) * (1 - x / wide);
  const slope = (x: number) => (Math.atan((SAG * 4 * (1 - (2 * x) / wide)) / wide) * 180) / Math.PI;
  const letters = glyphs.map(({ char, x }, i) => {
    const pegs = PEGS[char];
    // It turns around the middle of its pegs; one held by a corner hangs a little crooked.
    const middle = pegs.reduce((sum, at) => sum + at, 0) / pegs.length;
    const at = start + x + middle;
    const inside = `<g transform="translate(${-middle} 0)">${letter(char, CLOTHS[first + i])}${pegs.map(peg).join('')}</g>`;
    return hang(at, height(at), slope(at) + (char === 'L' ? 4 : 0), first + i, inside);
  });
  // It goes on beyond the picture, to the sides of the screen.
  const far = 900;
  const up = (top - (far * SAG * 4) / wide).toFixed(1);
  const d = `M${-far} ${up}L0 ${top}Q${wide / 2} ${top + SAG * 2} ${wide} ${top}L${wide + far} ${up}`;
  return line(d, INK, 8) + line(d, '#f2dcae', 3.4) + letters.join('');
}

const picture = (name: string, width: number, height: number, inside: string) =>
  `<svg class="${name}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${inside}</svg>`;

export function titleArt(): string {
  const all = layOut('STALGAME').width + SIDE * 2 + 96;
  const half = layOut('GAME').width + SIDE * 2;
  return (
    picture('title-wide', all, 196, `${rope('STALGAME', 0, 16, all, -34)}${hang(all - 50, 20, 0, 9, LANTERN)}`) +
    picture('title-tall', half, 344, `${rope('STAL', 0, 16, half, -8)}${hang(half - 46, 20, 0, 9, LANTERN)}${rope('GAME', 4, 172, half)}`)
  );
}
