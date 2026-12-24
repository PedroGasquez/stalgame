import { isBoss, CARDS } from '../sim/data';
import type { CardId, EnemyKind, HordeKind } from '../sim/types';

// The seven cards, drawn as SVG text. A common card is a window of cloth over a day of its creature;
// a golden one has no window: the picture takes the whole card. The one of the Rei has velvet, ermine
// and gold around it, and he does not fit inside. A card not found yet is a sewing pattern: the
// outline of the creature on brown paper, waiting to be made.

const INK = '#45220f';
const LINEN = '#fbf0d6';

/** The ids inside a drawing start with `id`, so that no two drawings of the page share one. */
type Paint = { id: string; golden: boolean };

const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, color: string, width: number, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" ${more}/>`;
const dot = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
/** Everything inside has the outline of the drawing. */
const inked = (inside: string, width = 3) =>
  `<g stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">${inside}</g>`;
const at = (x: number, y: number, inside: string, size = 1, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inside}</g>`;

const linear = (id: string, stops: string[], vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0.35}">${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
/** A ball lit from the upper left. */
const round = (id: string, stops: string[]) =>
  `<radialGradient id="${id}" cx=".36" cy=".26" r=".82">${stops
    .map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</radialGradient>`;
/** Light that ends in nothing. */
const halo = (id: string, color: string) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}"/><stop offset=".45" stop-color="${color}" stop-opacity=".55"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;

// ---------------------------------------------------------------- creatures

/** Two big wet eyes, the cheeks and a cat's mouth. */
function face(x: number, y: number, apart: number, size: number, mouth = 'M-6 0q3 6 6 0q3 6 6 0'): string {
  const eye = (side: number) => {
    const ex = x + side * apart;
    return inked(dot(ex, y, 14 * size, 16.5 * size, '#fffaf0'), 2.6) +
      dot(ex + 1.5 * size, y + 1.5 * size, 9.4 * size, 12 * size, '#2c1713') +
      dot(ex + 1.5 * size, y + 7 * size, 6 * size, 5 * size, '#7a4326', 'opacity=".75"') +
      dot(ex - 2.4 * size, y - 4.6 * size, 3.9 * size, 4.6 * size, '#fff') + dot(ex + 5.4 * size, y + 5 * size, 1.9 * size, 2.1 * size, '#fff');
  };
  return eye(-1) + eye(1) +
    dot(x - apart * 1.62, y + 17 * size, 7.5 * size, 4.6 * size, '#ff8f86', 'opacity=".8"') +
    dot(x + apart * 1.62, y + 17 * size, 7.5 * size, 4.6 * size, '#ff8f86', 'opacity=".8"') +
    `<g transform="translate(${x} ${y + 17 * size}) scale(${size})">${line(mouth, INK, 3, 'stroke-linecap="round" stroke-linejoin="round"')}</g>`;
}

/** A thick line with an edge on both sides: handles, legs, threads. */
const cord = (d: string, color: string, width: number, edge = 3) =>
  `<g stroke-linecap="round" stroke-linejoin="round">${line(d, INK, width + edge * 2)}${line(d, color, width)}</g>`;

/** A teapot that walks. Its middle is on 0 and it is about 180 wide. */
function bulim({ id, golden }: Paint): string {
  const enamel = `url(#${id}enamel)`;
  const cream = `url(#${id}cream)`;
  const [band, thread] = golden ? ['#a52a48', '#ffe9b8'] : ['#fff3d8', '#a52a48'];
  const boot = (x: number) => shape(`M${x - 9} 40q-1 14-8 18q-11 3-10 12q1 7 14 7h15q9 0 9-11l1-26z`, golden ? '#7b2340' : '#6b3d28') + line(`M${x - 23} 65q1-8 9-9`, '#fff', 3, 'opacity=".35"');
  return `<defs>${round(`${id}enamel`, golden ? ['#fff7c2', '#ffd047', '#ef9f1f', '#a85a10'] : ['#7fd6d0', '#2f9aa2', '#1c7580', '#0f4c5a'])}
    ${linear(`${id}cream`, ['#fffaf0', '#ffeec8', '#dcb47c'])}</defs>
    ${cord('M50-14C88-32 98 26 50 26', golden ? '#ffdf7a' : '#ffeec8', 12)}
    ${line('M56-14C82-24 88 14 58 21', '#fff', 3, 'opacity=".7" stroke-linecap="round"')}
    ${inked(boot(-26) + boot(36))}
    ${inked(
      shape('M-40 22C-72 20-62-18-86-38L-66-52C-54-42-48-24-34-24z', enamel) +
      shape('M-92-37C-90-51-76-60-63-55C-64-44-78-33-92-37z', cream) +
      dot(-77.5, -46.5, 9.5, 4.6, golden ? '#7a3510' : '#20404a', 'transform="rotate(-31 -77.5 -46.5)" stroke-width="2"') +
      shape('M0-46C44-46 63-18 63 9C63 40 35 54 0 54C-35 54-63 40-63 9C-63-18-44-46 0-46z', enamel),
    )}
    ${shape('M-58 22C-46 44-24 49 4 49C32 49 52 40 59 20C58 40 34 52 0 52C-30 52-52 42-58 22z', '#fff', 'opacity=".16"')}
    ${line('M-52-4C-49-19-41-28-30-33', '#fff', 6, 'opacity=".75" stroke-linecap="round"')}${dot(-54, 8, 3, 3.6, '#fff', 'opacity=".7"')}
    ${inked(shape('M-58-13C-40 2 40 2 58-13L52-25C34-13-34-13-52-25z', band), 2.4)}
    ${line('M-52-18C-34-5 34-5 52-18', thread, 3.4, 'stroke-dasharray="8 6"')}
    ${inked(
      shape('M-45-37C-45-62 45-62 45-37C45-25-45-25-45-37z', cream) +
      `<circle cx="0" cy="-65" r="11" fill="url(#${id}knob)"/>`,
    )}
    <defs>${round(`${id}knob`, golden ? ['#ff9db0', '#c22a4c', '#6e1230'] : ['#ffc68a', '#f0702a', '#a83a12'])}</defs>
    ${line('M-37-40C-34-50-18-55-6-55', '#fff', 4, 'opacity=".9" stroke-linecap="round"')}${dot(-4, -69, 3, 2.4, '#fff', 'opacity=".9"')}
    ${face(0, 11, 25, 1)}`;
}

/** Threads side by side, following a curve: M x y C ... drawn over and over, a step apart. */
const strands = (count: number, dx: number, dy: number, d: string, color: string, width: number) =>
  Array.from({ length: count }, (_, i) => `<g transform="translate(${i * dx} ${i * dy})">${line(d, color, width)}</g>`).join('');

/** A ball of wool with two needles. Its middle is on 0 and it is about 110 wide. */
function novelo({ id, golden }: Paint): string {
  const [deep, mid, light, bundle, shade] = golden
    ? ['#b8660f', '#eda526', '#ffd75e', '#fff3bd', '#d99a2c']
    : ['#8f2745', '#cf4766', '#f07f92', '#ffc4c6', '#e08a94'];
  const needle = (x: number, y: number, turn: number, color: string) =>
    at(x, y, inked(`<rect x="-3.6" y="-46" width="7.2" height="50" rx="3" fill="${golden ? '#a52a48' : '#c98a44'}"/><circle cx="0" cy="-50" r="9" fill="${color}"/>`) +
      dot(-3, -53, 2.6, 2.2, '#fff', 'opacity=".85"'), 1, turn);
  return `<defs><clipPath id="${id}ball"><circle r="53"/></clipPath>
      ${round(`${id}wool`, [light, mid, deep])}
      <radialGradient id="${id}dark" cx=".36" cy=".28" r=".85"><stop offset=".55" stop-color="${deep}" stop-opacity="0"/><stop offset="1" stop-color="${golden ? '#7a3208' : '#4d0f27'}" stop-opacity=".75"/></radialGradient></defs>
    ${needle(-20, -44, -30, golden ? '#ff9db0' : '#2f9aa2')}${needle(20, -44, 24, '#fff3d8')}
    ${inked(`<circle r="53" fill="url(#${id}wool)"/>`)}
    <g clip-path="url(#${id}ball)" stroke-linecap="round">
      ${strands(11, 0, 11, 'M-60-62C-30-40 30-40 62-70', deep, 2.6)}
      ${strands(11, 0, 11, 'M-60-59C-30-37 30-37 62-67', light, 2)}
      <path d="M14-60C-16-30-10 34 30 62L64 40V-50z" fill="${mid}"/>
      ${strands(8, 8.5, -2.4, 'M8-58C-18-20-8 34 26 62', deep, 2.6)}
      ${strands(8, 8.5, -2.4, 'M11-58C-15-20-5 34 29 62', light, 2)}
      <path d="M-27-56C-53-20-47 30-15 60L14 60C-14 28-16-24 6-60z" fill="${bundle}" stroke="${deep}" stroke-width="2.6"/>
      ${strands(4, 7, -0.6, 'M-21-56C-47-20-41 30-9 60', shade, 2.2)}
      <circle r="54" fill="url(#${id}dark)"/>
    </g>
    ${line('M-38-24C-33-34-24-41-15-44', '#fff', 5, 'opacity=".6" stroke-linecap="round"')}
    <circle r="53" fill="none" stroke="${INK}" stroke-width="3"/>
    ${face(9, 3, 20, 0.98)}`;
}

/** A clockwork beetle. Its middle is on 0 and it is about 170 wide. */
function relojim({ id, golden }: Paint): string {
  const brass = `url(#${id}brass)`;
  const [leg, foot] = golden ? ['#8a2744', '#5b1630'] : ['#2f2f70', '#8a4f24'];
  const legs = [[-52, 24, -78, 40], [-34, 38, -58, 62], [10, 44, -4, 68], [58, 22, 80, 36]] as const;
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const [x, y] = [Math.sin(a), -Math.cos(a)];
    const from = i % 3 ? 0.84 : 0.76;
    return `M${(x * 47 * from).toFixed(1)} ${(y * 25 * from).toFixed(1)}L${(x * 43).toFixed(1)} ${(y * 23).toFixed(1)}`;
  }).join('');
  return `<defs>${round(`${id}shell`, golden ? ['#fff6bd', '#ffcf45', '#ee971c', '#9a4a0c'] : ['#9aa2ee', '#5157b4', '#363a8a', '#1e2058'])}
      ${linear(`${id}brass`, ['#fff0a8', '#f2b63a', '#b06d16'])}${linear(`${id}dial`, ['#fffdf4', '#fbe9c4'])}
      ${round(`${id}head`, golden ? ['#e58aa0', '#a52a48', '#5b1630'] : ['#b48ad0', '#7a4a9c', '#462460'])}</defs>
    ${at(-68, -22, inked(
      `<rect x="-4" y="-5" width="36" height="10" rx="4" fill="${brass}"/>` +
      `<path fill-rule="evenodd" d="M-6-4C-20-34-44-22-34-6C-46 2-36 28-14 18C-4 14-2 4-6-4zM-16-6C-22-18-32-14-26-6zM-24 4C-30 10-22 18-14 10z" fill="${brass}"/>`,
    ), 0.9, 20)}
    ${legs.map(([x, y, fx, fy]) => cord(`M${x} ${y}Q${(x + fx) / 2} ${y - 8} ${fx} ${fy}`, leg, 8) + inked(dot(fx, fy + 3, 11, 8, foot))).join('')}
    ${inked(
      shape('M-70 22C-74-26-36-46 4-46C46-46 74-18 70 22C60 40 30 46 0 46C-34 46-62 40-70 22z', `url(#${id}shell)`) +
      shape('M-71 18C-52 36-26 42 2 42C32 42 56 34 71 18L70 29C56 44 30 52 0 52C-34 52-58 44-70 30z', brass),
    )}
    ${line('M4 41C4 22 8 4 14-6', INK, 2.4, 'opacity=".55"')}
    ${line('M-58 4C-54-14-44-24-36-29', '#fff', 7, 'opacity=".6" stroke-linecap="round"')}
    ${at(0, -34, inked(dot(0, 5, 55, 31, brass) + dot(0, 0, 55, 31, brass) + dot(0, 0, 46, 24.5, `url(#${id}dial)`, 'stroke-width="2.2"')) +
      line(ticks, INK, 3) + line('M0 0L-24 7', INK, 6.5, 'stroke-linecap="round"') + line('M0 0L17-13', INK, 5, 'stroke-linecap="round"') +
      line('M0 0L6-19', '#c2304c', 2.4, 'stroke-linecap="round"') + inked(`<circle r="4.6" fill="${brass}"/>`, 2), 1, 0)}
    ${cord('M36-6C38-20 46-26 54-28', golden ? '#8a2744' : '#5a3560', 4, 2.4)}${cord('M58-4C66-16 76-18 82-17', golden ? '#8a2744' : '#5a3560', 4, 2.4)}
    ${inked(`<circle cx="57" cy="-30" r="8.5" fill="${brass}"/><circle cx="87" cy="-17" r="8.5" fill="${brass}"/>`)}
    ${inked(shape('M4 22C4-4 22-16 42-16C64-16 82-2 82 24C82 46 64 56 42 56C20 56 4 46 4 22z', `url(#${id}head)`))}
    ${line('M12 12C14 0 22-7 30-9', '#fff', 4.4, 'opacity=".5" stroke-linecap="round"')}
    ${face(43, 18, 18, 0.95, 'M-8 0q8 9 16 0')}`;
}

/** What is on one side of the king is on the other too. */
const twice = (inside: string) => `${inside}<g transform="scale(-1 1)">${inside}</g>`;
/** A coat hanger of gold, standing on its bar. */
const hanger = (x: number, y: number, size: number, turn = 0) =>
  at(x, y, cord('M0-12V-16C0-20 6-19 6-24C6-29-2-30-4-25', '#ffe08a', 3.4, 2.6) + cord('M-15 0L0-12L15 0z', '#f0b440', 4, 2.6), size, turn);

/** The wardrobe who is king. His middle is on 0; he is about 180 wide with the cloak, and 200 high with the crown. */
function rei({ id, golden }: Paint): string {
  const [wood, door, gold, wine] = ['wood', 'door', 'brass', 'wine'].map((name) => `url(#${id}${name})`);
  const teeth = 'M0 6L-6 12L6 19L-6 26L6 33L-6 40L6 47L-6 54L0 60';
  const sleeve = 'M50-28C78-26 90 2 56 22';
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const x = (i - 5) * 5.8;
    return `M${x.toFixed(1)} ${(-62 - 6 * (x / 32) ** 2).toFixed(1)}v${i % 2 ? 5 : 8.5}`;
  }).join('');
  // Heavy lids: nobody here is worth opening them all the way.
  const eye = (x: number) => at(x, -23,
    inked('<circle r="18" fill="#fff6e0"/>', 2.6) +
    shape('M-4.8 5A7 7 0 1 1 4.8 5L7.6 14H-7.6z', '#2c1713') + dot(-2.6, -2.4, 2.6, 2.8, '#fff') +
    inked(shape('M-18.2-3C-18-24 18-24 18.2-3C8-8-8-8-18.2-3z', '#b5622f'), 2.6) + line('M-12-12C-7-17 5-17 10-13', '#eba35e', 2.6, 'opacity=".9" stroke-linecap="round"'));
  // The paper pattern goes without the cloak, or nobody would guess a wardrobe.
  const cloak = !golden ? '' : `${inked(shape('M0-46C62-46 78 10 90 66C60 84-60 84-90 66C-78 10-62-46 0-46z', wine))}
    ${twice(line('M60-14C68 12 72 40 73 70M76 24C79 38 81 52 82 66', '#4a0c22', 2.6, 'opacity=".6" stroke-linecap="round"') +
      cord('M46-40C68-30 80 14 90 66C80 72 66 76 52 78', '#fff6e2', 9, 3) +
      line('M67-9l4-2M76 18l4-1M83 44l4-1M72 74l1 4M58 76l0 4', INK, 3, 'stroke-linecap="round"'))}
    ${inked(at(-73, 44, '<rect x="-7" y="-7" width="14" height="14" rx="2" fill="#2f9aa2"/>', 1, 12) + at(71, 56, '<rect x="-6" y="-6" width="12" height="12" rx="2" fill="#f0b440"/>', 1, -9), 2)}`;
  return `<defs>${linear(`${id}wood`, ['#b4582e', '#84391d', '#56210f'])}${linear(`${id}door`, ['#f0a052', '#d07a36', '#9c4e20'])}
      ${linear(`${id}brass`, ['#fff3b0', '#f7bd3a', '#b8690f'])}${linear(`${id}wine`, ['#d8405a', '#a01c38', '#5a1028'])}
      ${round(`${id}velvet`, ['#f0647c', '#c02a46', '#6e1230'])}${round(`${id}nose`, ['#ffb08a', '#e0603c', '#96301a'])}${round(`${id}slipper`, ['#6fd0cf', '#23818b', '#0f4752'])}</defs>
    ${cloak}
    ${twice(inked(dot(24, 79, 21, 13, `url(#${id}slipper)`) + '<circle cx="26" cy="74" r="7.5" fill="#fff6e2"/>') + line('M8 80C9 75 12 72 16 71', '#fff', 2.6, 'opacity=".5" stroke-linecap="round"'))}
    ${inked(shape('M-51-42H51V67C36 62 26 75 0 75C-26 75-36 62-51 67z', wood))}
    ${inked(`<rect x="-44" y="5" width="44" height="56" rx="3" fill="${door}"/><rect x="0" y="5" width="44" height="56" rx="3" fill="${door}"/>`)}
    ${twice(inked(shape('M12 40C12 35 20 36 24 32C28 36 36 35 36 40V55H12z', '#aa5a26'), 2) + line('M39 11V55', '#ffdca4', 2.4, 'opacity=".6" stroke-linecap="round"') + line('M18 42V51M24 40V52M30 42V51', '#d98c48', 1.8, 'stroke-linecap="round"'))}
    ${cord(teeth, '#fff6e2', 5, 2.4)}
    ${twice(inked(shape('M0 13C8 6 20 8 27 12C35 17 42 12 40 3C53 7 54 22 41 29C27 37 8 33 0 22z', gold)))}
    ${line('M-30 16C-22 11-12 10-5 14M8 14C14 11 22 13 28 17', '#fff', 2.8, 'opacity=".8" stroke-linecap="round"')}
    ${inked(`<rect x="-46" y="-44" width="92" height="42" fill="#5d2415"/><rect x="-54" y="-4" width="108" height="8.5" rx="4" fill="${gold}"/>`)}
    ${twice(eye(21.5))}${inked(`<circle cx="0" cy="2" r="10.5" fill="url(#${id}nose)"/>`)}${dot(-3.4, -2, 3, 2.4, '#fff', 'opacity=".85"')}
    ${twice(cord(sleeve, '#fff6e2', 15) + line(sleeve, '#2f9aa2', 15, 'stroke-dasharray="7 7"') + inked(dot(56, 23, 5, 10, '#23818b', 'transform="rotate(52 56 23)"')) +
      inked(shape('M46-47C60-53 74-43 70-33C72-23 60-17 53-23C46-23 44-29 46-35z', '#fff6e2')) + line('M57-41l3 3M63-31l2 3M53-31l1 4', INK, 3, 'stroke-linecap="round"'))}
    ${inked(shape('M-46-70H46L61-55H-61z', '#c4683a') + shape('M-61-55H61L56-44C36-47-36-47-56-44z', wood))}
    ${line('M-55-54H54', '#ffcf8e', 2.4, 'opacity=".7" stroke-linecap="round"')}
    ${cord('M-41-43L-13-44', '#ffc94a', 6.4, 2.6)}${cord('M12-51L41-44', '#ffc94a', 6.4, 2.6)}
    ${hanger(-25, -87, 0.78, -10)}${hanger(25, -87, 0.78, 10)}
    ${inked(shape('M-29-70C-43-98-18-107 0-107C18-107 43-98 29-70C14-62-14-62-29-70z', `url(#${id}velvet)`) + `<circle cx="0" cy="-108" r="6" fill="${gold}"/>`)}
    ${line('M-3-101C-7-92-7-84-6-76M-17-99C-25-90-25-80-21-72M12-101C22-92 24-82 21-72', '#6e1230', 2.4, 'opacity=".65" stroke-linecap="round"')}
    ${hanger(-24, -73, 0.68, -7)}${hanger(24, -73, 0.68, 7)}${hanger(0, -68, 0.8)}
    ${inked(shape('M-35-75C-18-65 18-65 35-75L32-57C16-48-16-48-32-57z', '#ffdc62'))}${line(ticks, INK, 2, 'opacity=".85"')}
    ${line('M-34-73.5C-17-64 17-64 34-73.5M-32-58.5C-16-49.5 16-49.5 32-58.5', '#d98f1c', 2.6)}`;
}

// Placeholders for the new creatures until their drawings exist.
const CREATURES: Record<EnemyKind, (paint: Paint) => string> = {
  bulim, novelo, relojim, rei, valete: relojim, lebre: novelo, sopeira: bulim, marionete: rei,
};

// ---------------------------------------------------------------- places

const tuft = (x: number, y: number, size: number, color: string) =>
  at(x, y, shape('M-9 0C-9-6-11-10-14-13C-8-12-6-8-4-4C-4-10-3-15 0-20C3-15 4-10 4-4C6-8 8-12 14-13C11-10 9-6 9 0z', color), size);
const daisy = (x: number, y: number, size: number, petal = '#fffdf2', heart = '#ffc53d') =>
  at(x, y, [0, 60, 120].map((turn) => dot(0, 0, 9, 3.5, petal, `transform="rotate(${turn})"`)).join('') + dot(0, 0, 3.4, 3.2, heart), size);
const poppy = (x: number, y: number, size: number) =>
  at(x, y, line('M0 0Q2 12-1 22', '#4f8a3a', 2.6) + shape('M0 3C-12 3-13-10-6-12Q0-15 6-12C13-10 12 3 0 3z', '#ee4b3a') +
    shape('M0 3C-6-1-6-9 0-13C6-9 6-1 0 3z', '#ff7a5c') + dot(0, 1, 2.8, 2.2, '#5b1a1a'), size);
const cloud = (x: number, y: number, size: number, color = '#fff', stitch = '#bfe3ea') =>
  at(x, y, shape('M-34 8C-46 8-44-8-32-8C-30-22-10-24-4-13C4-22 22-18 20-6C34-8 36 8 24 8z', color, 'opacity=".95"') +
    line('M-30 3H20', stitch, 2, 'stroke-dasharray="6 5"'), size);
/** Four points of light. */
const spark = (x: number, y: number, size: number, color = '#fffbe0') =>
  at(x, y, shape('M0-10C1.4-2.4 2.4-1.4 10 0C2.4 1.4 1.4 2.4 0 10C-1.4 2.4-2.4 1.4-10 0C-2.4-1.4-1.4-2.4 0-10z', color), size);
/** Rays of light that open from a point. */
const rays = (x: number, y: number, count: number, reach: number, color: string, opacity: number) =>
  `<path d="${Array.from({ length: count }, (_, i) => {
    const [a, b] = [(i / count) * Math.PI * 2, ((i + 0.46) / count) * Math.PI * 2];
    const end = (turn: number) => `${(x + Math.sin(turn) * reach).toFixed(1)} ${(y - Math.cos(turn) * reach).toFixed(1)}`;
    return `M${x} ${y}L${end(a)}L${end(b)}z`;
  }).join('')}" fill="${color}" opacity="${opacity}"/>`;
const all = (color: string) => `<path d="M0 0H200V280H0z" fill="${color}"/>`;
const hill = (d: string, fill: string, edge: string) => shape(`${d}V280H0z`, fill) + line(d, edge, 3, 'opacity=".8"');
/** A curl of steam. */
const steam = (x: number, y: number, size: number, turn = 0) =>
  at(x, y, `<g opacity=".92" stroke-linecap="round">${line('M0 0C-12-8 10-16-1-26C-10-34 2-44 9-38C13-33 7-28 3-31', '#fff', 6)}</g>`, size, turn);

/** The place of each common card: the meadow by day. */
const DAY: Record<HordeKind, (id: string) => string> = {
  bulim: (id) => `<defs>${linear(`${id}sky`, ['#6cc6e6', '#b5e6ea', '#f3f6d2'])}${linear(`${id}far`, ['#a9d873', '#7dbb4f'])}${linear(`${id}near`, ['#8fcb55', '#4f9a3c'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(150, 40, 14, 190, '#fffbe0', 0.3)}${dot(150, 48, 19, 19, '#fff3b0')}${dot(150, 48, 13, 13, '#ffe07a')}
    ${cloud(62, 62, 0.8)}${hill('M0 138C50 108 90 128 128 118C160 110 186 122 200 128', `url(#${id}far)`, '#d5efa0')}
    ${at(150, 116, shape('M-13 4V-12L0-24L13-12V4z', '#fbe3b8') + shape('M-17-10L0-27L17-10L13-6L0-19L-13-6z', '#c2503f') + shape('M-4 4V-7H4V4z', '#7a4a2c'), 0.9)}
    ${hill('M0 172C44 152 120 150 200 172', `url(#${id}near)`, '#c4e58a')}${shape('M74 280C92 230 84 190 122 160C126 157 132 158 129 161C108 188 128 226 122 280z', '#f0d79c', 'opacity=".9"')}
    ${tuft(38, 190, 0.9, '#3f8436')}${tuft(172, 200, 1, '#3f8436')}${daisy(32, 171, 0.7)}${daisy(170, 176, 0.75)}`,
  novelo: (id) => `<defs>${linear(`${id}sky`, ['#7fd0de', '#cdeedd', '#fff3cf'])}${linear(`${id}far`, ['#c3df76', '#8fc350'])}${linear(`${id}near`, ['#a2d25a', '#5aa33f'])}</defs>
    ${all(`url(#${id}sky)`)}${cloud(146, 52, 0.85)}${cloud(48, 78, 0.55)}
    ${hill('M0 116C40 122 80 140 122 122C152 110 178 108 200 114', `url(#${id}far)`, '#e4f2ac')}
    ${shape('M42 122C28 122 22 110 30 101C27 88 42 80 51 88C62 82 72 94 66 104C72 114 62 124 52 122z', '#5a9b3e')}${line('M48 124V104', '#6d4a2a', 4)}
    ${hill('M0 164C60 184 130 142 200 160', `url(#${id}near)`, '#d3ec94')}
    ${cord('M206 128C176 118 160 134 172 146C182 156 170 170 148 172L110 176', '#f07f92', 4, 1.6)}
    ${poppy(33, 166, 0.95)}${poppy(48, 184, 0.75)}${poppy(172, 180, 1)}${daisy(150, 156, 0.6)}${tuft(66, 172, 0.8, '#46903a')}`,
  relojim: (id) => `<defs>${linear(`${id}sky`, ['#8fb6ee', '#cfdcf6', '#fdeccf'])}${linear(`${id}far`, ['#9fd48a', '#6bb267'])}${linear(`${id}near`, ['#93cf62', '#4a9446'])}${linear(`${id}water`, ['#c8f1f0', '#4db7cc'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(44, 44, 12, 180, '#fff', 0.28)}${dot(44, 46, 17, 17, '#fff7cf')}${cloud(140, 60, 0.75)}
    ${hill('M0 124C36 104 74 108 108 122C140 134 172 118 200 106', `url(#${id}far)`, '#cdebac')}
    ${hill('M0 150C54 136 140 138 200 152', `url(#${id}near)`, '#bfe38c')}
    ${shape('M0 158C40 146 70 164 110 156C146 148 170 158 200 152V182C160 188 130 176 92 184C56 192 30 178 0 186z', `url(#${id}water)`)}
    ${line('M12 166H40M36 176H60M140 162H168M158 174H188', '#fff', 2.6, 'opacity=".85" stroke-linecap="round"')}
    ${line('M178 176C180 150 176 138 182 120M190 178C190 154 194 144 192 130', '#3f8436', 3)}${dot(182, 116, 4, 10, '#8a4f24')}${dot(192, 126, 3.6, 9, '#8a4f24')}
    ${hill('M0 184C50 174 140 196 200 180', `url(#${id}near)`, '#d3ec94')}${daisy(26, 146, 0.7, '#ffe3ee', '#e7669a')}${daisy(160, 143, 0.7, '#ffe3ee', '#e7669a')}`,
  valete: (id) => DAY.relojim(id),
  lebre: (id) => DAY.novelo(id),
  sopeira: (id) => DAY.bulim(id),
};

/** The place of each golden card: one great light behind the creature. */
const GREAT: Record<EnemyKind, (id: string) => string> = {
  // The sun goes down behind the hills.
  bulim: (id) => `<defs>${linear(`${id}sky`, ['#5b2457', '#b83a5e', '#f47b52', '#ffc46b'])}${halo(`${id}halo`, '#fff0b0')}${linear(`${id}near`, ['#8a2f55', '#3d1638'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 128, 18, 230, '#ffe6a0', 0.24)}<circle cx="100" cy="128" r="112" fill="url(#${id}halo)"/>
    <circle cx="100" cy="128" r="76" fill="#ffd76a"/><circle cx="100" cy="128" r="68" fill="none" stroke="#fff6cf" stroke-width="3" stroke-dasharray="9 7"/>
    ${cloud(34, 66, 0.72, '#ff9c80', '#ffd9b0')}${cloud(168, 88, 0.62, '#ff9c80', '#ffd9b0')}
    ${hill('M0 196C54 168 150 172 200 192', `url(#${id}near)`, '#ff9f73')}
    ${tuft(30, 214, 1.1, '#2c0f2c')}${tuft(176, 218, 1.2, '#2c0f2c')}${daisy(60, 254, 0.9, '#ffd9b0')}${daisy(150, 252, 1.1, '#ffd9b0')}${daisy(100, 260, 0.7, '#ffd9b0')}
`,
  // Its own thread turns into the whole sky.
  novelo: (id) => `<defs>${linear(`${id}sky`, ['#0b3a4d', '#12707a', '#46b9a8', '#c9efb8'])}${halo(`${id}halo`, '#eaffd8')}${linear(`${id}near`, ['#2f8a63', '#0d3f43'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 126, 16, 230, '#d8ffe6', 0.16)}<circle cx="100" cy="126" r="116" fill="url(#${id}halo)"/>
    ${[[86, 0], [66, 30], [47, 75]].map(([r, turn]) => `<circle cx="100" cy="126" r="${r}" fill="none" stroke="#0c4a50" stroke-width="7" opacity=".5"/><circle cx="100" cy="126" r="${r}" fill="none" stroke="#ffd75e" stroke-width="4.4"/><circle cx="100" cy="126" r="${r}" fill="none" stroke="#fff6c4" stroke-width="1.8" stroke-dasharray="4 6" transform="rotate(${turn} 100 126)"/>`).join('')}
    ${hill('M0 204C60 180 140 180 200 202', `url(#${id}near)`, '#a4e6b0')}
    ${cord('M144 198C170 206 180 226 160 236C140 244 116 232 96 240C70 250 40 246 30 226C22 208 6 214-6 222', '#ffd75e', 4.4, 1.8)}
    ${poppy(28, 200, 1)}${poppy(172, 204, 1.1)}${tuft(56, 226, 1, '#0a3238')}${tuft(142, 258, 1.1, '#0a3238')}${daisy(74, 257, 0.9)}${daisy(108, 253, 0.65)}`,
  // The moon is a clock.
  relojim: (id) => `<defs>${linear(`${id}sky`, ['#161542', '#35307e', '#7a4fa8', '#e58fb0'])}${halo(`${id}halo`, '#fff2c0')}${linear(`${id}near`, ['#4a3a92', '#1a1746'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 104, 12, 230, '#fff2c0', 0.13)}<circle cx="100" cy="104" r="116" fill="url(#${id}halo)"/>
    <circle cx="100" cy="104" r="78" fill="#ffe2a0"/><circle cx="100" cy="104" r="70" fill="none" stroke="#e8a94a" stroke-width="3"/>
    <path d="${Array.from({ length: 12 }, (_, i) => {
      const [x, y] = [Math.sin((i / 12) * Math.PI * 2), -Math.cos((i / 12) * Math.PI * 2)];
      const from = i % 3 ? 60 : 54;
      return `M${(100 + x * from).toFixed(1)} ${(104 + y * from).toFixed(1)}L${(100 + x * 66).toFixed(1)} ${(104 + y * 66).toFixed(1)}`;
    }).join('')}" stroke="#c98a35" stroke-width="4" stroke-linecap="round"/>
    ${[[24, 34, 0.7], [176, 30, 0.9], [18, 92, 0.5], [184, 84, 0.6], [44, 18, 0.4], [150, 16, 0.45]].map(([x, y, size]) => spark(x, y, size, '#fff6cf')).join('')}
    ${hill('M0 206C56 184 146 186 200 204', `url(#${id}near)`, '#b9a2ee')}
    ${shape('M0 236C50 224 90 244 130 234C160 228 182 236 200 232V256C160 262 120 250 80 258C50 264 24 254 0 260z', '#6fb7e0', 'opacity=".75"')}${line('M20 246H52M92 248H126M150 244H180', '#fff', 2.4, 'opacity=".8" stroke-linecap="round"')}
    ${tuft(26, 226, 1, '#110f33')}${tuft(178, 226, 1.1, '#110f33')}`,
  // The attic where he receives: morning in the round window, curtains and a carpet.
  rei: (id) => {
    const drape = shape('M-4-4H60C58 56 46 100 25 130C38 168 36 214 32 262H-4z', `url(#${id}drape)`) +
      line('M44 10C42 60 34 100 18 126M30 10C28 60 22 96 11 124M15 136C23 170 23 214 20 256M8 136C11 170 11 214 9 256', '#5a0d28', 3.4, 'opacity=".55"') +
      line('M52 12C50 58 42 96 27 122M27 146C31 180 30 214 28 254', '#ff8f9c', 2.4, 'opacity=".6"');
    const tie = cord('M-4 122C10 134 22 134 31 126', '#f7bd3a', 6, 2.4) + inked(shape('M22 136L17 160H33L28 136z', '#f7bd3a') + '<circle cx="25" cy="135" r="6" fill="#ffe08a"/>', 2.4) + line('M22 144L20 158M25 144V158M28 144L30 158', '#a5651d', 1.8);
    const side = inked(drape) + tie;
    return `<defs>${linear(`${id}wall`, ['#241043', '#4d1c56', '#7c2a4e'])}${linear(`${id}pane`, ['#8fd8e0', '#e6f3cf', '#fff1b8', '#ffd47a'])}${halo(`${id}halo`, '#fffbe6')}
        ${linear(`${id}drape`, ['#ef4f68', '#b3213f', '#6e1230'])}${linear(`${id}floor`, ['#b8703a', '#54260f'])}</defs>
      ${all(`url(#${id}wall)`)}<circle cx="100" cy="104" r="86" fill="${INK}"/><circle cx="100" cy="104" r="81" fill="#f0b440"/><circle cx="100" cy="104" r="74" fill="${INK}"/><circle cx="100" cy="104" r="72" fill="url(#${id}pane)"/>
      ${cloud(66, 68, 0.6, '#fff', '#cfeaea')}${cloud(142, 88, 0.7, '#fff', '#cfeaea')}
      ${line('M100 32V176M28 104H172M49 53L151 155M151 53L49 155', '#8a4a22', 4.4)}<circle cx="100" cy="104" r="72" fill="none" stroke="#fff3b0" stroke-width="2.4"/>
      ${rays(100, 104, 16, 230, '#fff3c4', 0.2)}<circle cx="100" cy="112" r="112" fill="url(#${id}halo)"/>
      ${shape('M0 206H200V280H0z', `url(#${id}floor)`)}${line('M0 206H200', INK, 3)}${line('M58 206L20 280M142 206L180 280M30 206L-30 280M170 206L230 280', '#4a1f0c', 2.2, 'opacity=".6"')}
      ${inked(shape('M66 206H134L166 284H34z', '#b3213f'))}${line('M73 206L45 284M127 206L155 284', '#ffd76a', 3.4)}
      ${side}<g transform="translate(200 0) scale(-1 1)">${side}</g>`;
  },
  valete: (id) => GREAT.relojim(id),
  lebre: (id) => GREAT.novelo(id),
  sopeira: (id) => GREAT.bulim(id),
  marionete: (id) => GREAT.rei(id),
};

/** Where each creature stands on its card, and how large. */
const STAND: Record<EnemyKind, { day: [number, number, number]; great: [number, number, number] }> = {
  bulim: { day: [101, 150, 0.88], great: [99, 178, 0.98] },
  novelo: { day: [98, 144, 1.02], great: [98, 176, 1.2] },
  relojim: { day: [103, 146, 0.88], great: [104, 180, 0.94] },
  rei: { day: [100, 154, 1], great: [100, 157, 0.96] },
  valete: { day: [103, 146, 0.88], great: [104, 180, 0.94] },
  lebre: { day: [98, 144, 1.02], great: [98, 176, 1.2] },
  sopeira: { day: [101, 150, 0.88], great: [99, 178, 0.98] },
  marionete: { day: [100, 154, 1], great: [100, 157, 0.96] },
};

/** The cloth of the frame, its shade and the stitches. */
const CLOTH: Record<HordeKind, [string, string, string]> = {
  bulim: ['#2f9aa2', '#125463', '#ffeec8'],
  novelo: ['#e2617c', '#962a48', '#fff0dc'],
  relojim: ['#6a70cc', '#2f3180', '#ffdf8a'],
  valete: ['#6a70cc', '#2f3180', '#ffdf8a'],
  lebre: ['#e2617c', '#962a48', '#fff0dc'],
  sopeira: ['#2f9aa2', '#125463', '#ffeec8'],
};

/** What is sewn on the label: a cup, a spool of thread, a cog. */
const EMBLEM: Record<HordeKind, string> = {
  bulim: `<path d="M-12-7H9C9 5 4 9-1.5 9S-12 5-12-7z"/><path d="M9-4C18-6 18 5 7 4" fill="none" stroke="currentColor" stroke-width="3"/><path d="M-14 12H11" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
  novelo: `<path d="M-11-14H11V-9H-11zM-11 9H11V14H-11z"/><path d="M-7-7H7V7H-7z"/><path d="M-7-3.500L7-6M-7 1.500L7-1M-7 6L7 4" stroke="${LINEN}" stroke-width="1.8"/><path d="M7 4C16 6 22-2 17-7C13-10 11-3 17 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,
  relojim: `<path fill-rule="evenodd" d="M-3-14H3L4-9L8-12L12-8L9-4L14-3V3L9 4L12 8L8 12L4 9L3 14H-3L-4 9L-8 12L-12 8L-9 4L-14 3V-3L-9-4L-12-8L-8-12L-4-9zM0-5A5 5 0 1 0 0 5A5 5 0 1 0 0-5z"/>`,
  valete: '',
  lebre: '',
  sopeira: '',
};

/** And on the one of the king, a crown of hangers. */
const CREST = `<path d="M-18 11H18V6H-18z"/><path d="M-20-6L-10 0L0-7L10 0L20-6L17 3H-17z"/><path d="M-19-6C-19-9-14-9-14-12C-14-15-19-15-20-13M0-7V-9C0-12 5-12 5-15C5-19-2-19-3-16M19-6C19-9 24-9 24-12C24-15 19-15 18-13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`;

const box = (inset: number, radius: number, more: string) =>
  `<rect x="${inset}" y="${inset}" width="${200 - inset * 2}" height="${280 - inset * 2}" rx="${radius}" ${more}/>`;
const shadow = (x: number, y: number, size: number) => dot(x, y, 74 * size, 13 * size, '#0c2b22', 'opacity=".32"');

function common(from: HordeKind, id: string): string {
  const [cloth, shade, thread] = CLOTH[from];
  const [x, y, size] = STAND[from].day;
  const window = '<rect x="19" y="19" width="162" height="198" rx="13"';
  const button = (bx: number, by: number) =>
    at(bx, by, inked('<circle r="8.5" fill="#fff0cf"/>', 2.4) + line('M-2.6-2.600L2.6 2.600M2.6-2.600L-2.6 2.6', shade, 2.2, 'stroke-linecap="round"'));
  return `<defs>${linear(`${id}cloth`, [cloth, shade])}<clipPath id="${id}window">${window}/></clipPath></defs>
    ${box(3, 17, `fill="url(#${id}cloth)" stroke="${INK}" stroke-width="5"`)}
    ${box(10.5, 12, `fill="none" stroke="${thread}" stroke-width="2.6" stroke-dasharray="9 6"`)}
    <g clip-path="url(#${id}window)">${DAY[from](id)}${shadow(x, y + 56 * size, size)}</g>
    ${window} fill="none" stroke="${INK}" stroke-width="9"/>${window} fill="none" stroke="${LINEN}" stroke-width="5.5"/>
    ${inked(shape('M30 230L18 222V252L30 246zM170 230L182 222V252L170 246z', '#e9cf9c') + `<rect x="28" y="221" width="144" height="38" rx="7" fill="${LINEN}"/>`)}
    ${line('M36 228H164M36 252H164', cloth, 2, 'stroke-dasharray="6 5"')}
    <g transform="translate(100 240)" fill="${shade}" color="${shade}">${EMBLEM[from]}</g>
    ${[58, 142].map((cx) => at(cx, 240, line('M-14-5L-6 5M-6-5L-14 5M6-5L14 5M14-5L6 5', cloth, 2.8, 'stroke-linecap="round"'))).join('')}
    ${button(19, 19)}${button(181, 19)}
    ${at(x, y, CREATURES[from]({ id, golden: false }), size)}
    ${tuft(33, 215, 0.9, '#3f8436')}${daisy(44, 210, 0.85)}${tuft(170, 215, 1, '#3f8436')}${daisy(157, 211, 0.95)}${from === 'bulim' ? steam(27, 100, 0.8, -6) : ''}`;
}

function golden(from: HordeKind, id: string): string {
  const [x, y, size] = STAND[from].great;
  const corner = (cx: number, cy: number, turn: number) =>
    at(cx, cy, inked([12, 78, 45].map((way) => dot(19, 0, 15, 6.5, `url(#${id}gold)`, `transform="rotate(${way})"`)).join('') + '<circle r="9.5" fill="#ff8f6b"/>', 2.4) +
      dot(-2.5, -3, 3, 2.4, '#fff', 'opacity=".85"'), 1, turn);
  return `<defs>${linear(`${id}gold`, ['#fff6bd', '#f7bd3a', '#c77d16', '#ffe58a', '#b86a10'], false)}<clipPath id="${id}window">${box(8, 14, '')}</clipPath></defs>
    <g clip-path="url(#${id}window)">${GREAT[from](id)}${shadow(x, y + 56 * size, size)}</g>
    ${box(7.5, 15, `fill="none" stroke="${INK}" stroke-width="15"`)}${box(7.5, 15, `fill="none" stroke="url(#${id}gold)" stroke-width="10"`)}
    ${box(7.5, 15, 'fill="none" stroke="#fffbe0" stroke-width="2.2" stroke-dasharray="3 7" stroke-linecap="round"')}
    ${corner(12, 12, 0)}${corner(188, 12, 90)}${corner(188, 268, 180)}${corner(12, 268, 270)}
    ${at(x, y, CREATURES[from]({ id, golden: true }), size)}${from === 'bulim' ? steam(20, 122, 1, -6) + steam(40, 92, 0.6, 14) : ''}
    ${spark(166, 116, 1.3)}${spark(34, 160, 0.8)}${spark(176, 158, 0.6)}${spark(120, 34, 0.6)}`;
}

/** The card of the king. */
function royal(id: string): string {
  const [x, y, size] = STAND.rei.great;
  const gold = `url(#${id}gold)`;
  // The small dark tails of the ermine, all around.
  const tails = [...Array.from({ length: 8 }, (_, i) => [[37 + i * 18, 17.5], [37 + i * 18, 262.5]]), ...Array.from({ length: 12 }, (_, i) => [[17.5, 41 + i * 18], [182.5, 41 + i * 18]])]
    .flat().map(([tx, ty]) => `M${tx} ${ty - 1.6}v3.2`).join('');
  const corner = (cx: number, cy: number, turn: number) =>
    at(cx, cy, inked([0, 90, 22, 68].map((way) => dot(17, 0, 13, 5.5, gold, `transform="rotate(${way})"`)).join('') + dot(20, 0, 15, 7.5, gold, 'transform="rotate(45)"') + '<circle r="10.5" fill="#23a3a6"/>', 2.4) +
      dot(-3, -3.5, 3.4, 2.6, '#fff', 'opacity=".9"'), 1, turn);
  const court = (kind: HordeKind, cx: number, cy: number, tall: number) => shadow(cx, cy + 52 * tall, tall * 0.8) + at(cx, cy, CREATURES[kind]({ id: `${id}${kind}`, golden: false }), tall);
  return `<defs>${linear(`${id}gold`, ['#fff6bd', '#f7bd3a', '#c77d16', '#ffe58a', '#b86a10'], false)}${linear(`${id}cloth`, ['#d8324f', '#8e1836', '#4f0d28'])}<clipPath id="${id}window">${box(17.5, 9, '')}</clipPath></defs>
    ${box(3, 17, `fill="url(#${id}cloth)" stroke="${INK}" stroke-width="5"`)}${box(8.5, 13, `fill="none" stroke="${gold}" stroke-width="3" stroke-dasharray="1 6" stroke-linecap="round"`)}
    <g clip-path="url(#${id}window)">${GREAT.rei(id)}${shadow(x, y + 82 * size, size)}</g>
    ${box(17.5, 9, `fill="none" stroke="${INK}" stroke-width="14"`)}${box(17.5, 9, `fill="none" stroke="${gold}" stroke-width="10.5"`)}${box(17.5, 9, 'fill="none" stroke="#fff6e2" stroke-width="7"')}
    ${line(tails, '#6b4a3a', 2.6, 'stroke-linecap="round"')}
    ${corner(14, 14, 0)}${corner(186, 14, 90)}${corner(186, 266, 180)}${corner(14, 266, 270)}
    ${at(x, y, CREATURES.rei({ id, golden: true }), size)}
    ${court('bulim', 42, 230, 0.27)}${court('novelo', 160, 229, 0.34)}
    ${inked(shape('M58 246L46 259L58 272H142L154 259L142 246z', gold))}${line('M62 250.5H138M62 267.5H138', '#fffbe0', 1.6, 'stroke-dasharray="3 4" stroke-linecap="round"')}
    <g transform="translate(100 260.5) scale(.86)" fill="#7c1431" color="#7c1431">${CREST}</g>${spark(66, 259, 0.7, '#7c1431')}${spark(134, 259, 0.7, '#7c1431')}
    ${spark(166, 62, 1.3)}${spark(36, 84, 0.8)}${spark(152, 34, 0.7)}${spark(52, 38, 0.6)}`;
}

/** A pattern on brown paper: the creature is still to be sewn. */
function missing(from: EnemyKind, rare: boolean, id: string): string {
  const [x, y, size] = STAND[from].day;
  const king = from === 'rei';
  const chalk = rare ? '#ffdf7a' : '#fff4dc';
  const marks = Array.from({ length: 12 }, (_, i) => `M10 ${26 + i * 20.5}h${i % 2 ? 6 : 11}`).join('');
  return `<defs>${linear(`${id}paper`, king ? ['#c4566c', '#7a2440'] : rare ? ['#d9a95c', '#a8742f'] : ['#d3a875', '#a67a4c'])}
      <filter id="${id}cut" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="3.2" result="wide"/><feFlood flood-color="${chalk}"/><feComposite in2="wide" operator="in" result="edge"/><feFlood flood-color="${king ? '#430f24' : '#5a3820'}"/><feComposite in2="SourceAlpha" operator="in" result="body"/><feMerge><feMergeNode in="edge"/><feMergeNode in="body"/></feMerge></filter></defs>
    ${box(3, 17, `fill="url(#${id}paper)" stroke="${INK}" stroke-width="5"`)}
    ${line('M20 60C70 40 130 96 184 52M20 226C80 206 120 246 184 214M44 12V268M156 12V268', chalk, 1.6, 'opacity=".35" stroke-dasharray="7 6"')}
    ${line(marks, chalk, 2, 'opacity=".55"')}${box(10.5, 12, `fill="none" stroke="${chalk}" stroke-width="2.2" stroke-dasharray="9 6" opacity=".7"`)}
    <g filter="url(#${id}cut)">${at(x, y, CREATURES[from]({ id, golden: false }), size)}</g>
    ${at(100, 154, line('M-13-14C-13-32 15-32 15-14C15-2 1-3 1 11', chalk, 8, 'stroke-linecap="round" stroke-linejoin="round"') + dot(1, 26, 5, 5, chalk))}
    ${rare ? spark(170, 34, 1.4, chalk) + spark(150, 24, 0.6, chalk) : ''}`;
}

let drawings = 0;

/** The picture of a card, as SVG text with a side of 200 by 280. */
export function cardArt(card: CardId, found: boolean): string {
  const { from, golden: rare } = CARDS[card];
  const id = `card${++drawings}`;
  const picture = !found ? missing(from, rare, id) : isBoss(from) ? royal(id) : rare ? golden(from as HordeKind, id) : common(from as HordeKind, id);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="card-art" viewBox="0 0 200 280" aria-hidden="true">${picture}</svg>`;
}

/** Where the face of each creature is, from its middle, and how much of it a small picture shows. */
const CLOSE_UP: Record<EnemyKind, [number, number, number]> = { bulim: [0, -4, 62], novelo: [4, -8, 60], relojim: [22, -4, 68], rei: [0, -40, 68], valete: [22, -4, 68], lebre: [4, -8, 60], sopeira: [0, -4, 62], marionete: [0, -40, 68] };

/** The creature of a card alone, on a square, for the small places of the interface. */
export function cardFace(card: CardId): string {
  const { from, golden: rare } = CARDS[card];
  const id = `card${++drawings}`;
  const [x, y, size] = STAND[from][rare ? 'great' : 'day'];
  const [dx, dy, reach] = CLOSE_UP[from];
  const [left, top, side] = [x + (dx - reach) * size, y + (dy - reach) * size, reach * 2 * size];
  return `<svg xmlns="http://www.w3.org/2000/svg" class="card-face${rare ? ' golden' : ''}" viewBox="${left.toFixed(1)} ${top.toFixed(1)} ${side.toFixed(1)} ${side.toFixed(1)}" aria-hidden="true">${isBoss(from) || rare ? GREAT[from](id) : DAY[from as HordeKind](id)}${at(x, y, CREATURES[from]({ id, golden: rare }), size)}</svg>`;
}
