import type { TornKind } from './tornacts';
import {
  all, at, cloud, cord, daisy, dot, halo, hill, INK, inked, line, linear, type Paint, poppy, rays, round, shape, spark, tuft, twice,
} from './cardkit';

// The torn deck on its own cards, in the same hand as the others: old cardboard, coarse seams, cracked
// china and amber light. What they are is in scripts/bake/{valete,lebre,sopeira,marionete}.mjs.

/** Where something hangs from, always over the top of a card. */
const SKY = -200;

/** An eye that glows in the dark, with the pupil of a cat. */
const ember = (id: string, x: number, y: number, size: number, turn = 0) =>
  dot(x, y, 15 * size, 14 * size, '#ff9d2e', 'opacity=".28"') +
  at(x, y, inked(dot(0, 0, 9.5, 8, `url(#${id}ember)`), 2.6) + dot(0.5, 0.5, 1.9, 6.2, '#2a0f08') + dot(-3.4, -3, 2.2, 1.8, '#fff8d8'), size, turn);
const embers = (id: string) => `<radialGradient id="${id}ember" cx=".42" cy=".36" r=".7"><stop offset="0" stop-color="#fff6b8"/><stop offset=".5" stop-color="#ffb52e"/><stop offset="1" stop-color="#d9600f"/></radialGradient>`;
/** Coarse stitches across a line that goes from one side to the other. */
const across = (points: [number, number, number][], color: string, width: number, reach = 5) =>
  line(points.map(([x, y, turn]) => {
    const [dx, dy] = [Math.sin(turn) * reach, Math.cos(turn) * reach];
    return `M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`;
  }).join(''), color, width, 'stroke-linecap="round"');

/** A card of the torn deck, who guards nobody. His middle is on 0; he is about 150 wide and 180 high. */
function valete({ id, golden }: Paint): string {
  const [thread, wire] = golden ? ['#ffe9a8', '#e8b04a'] : ['#f2dcb0', '#9a97a8'];
  const rag = `url(#${id}rag)`;
  const coil = (d: string) => cord(d, golden ? '#8a5210' : '#3a3846', 10, 2.6) + line(d, wire, 10, 'stroke-dasharray="3 3.4"');
  const boot = (x: number, y: number, turn: number) => at(x, y, inked(shape('M-10-14C-11-4-9 2-13 6C-16 13-11 16-2 16H16C27 16 27 5 17 3C11 1 9-5 9-14z', rag)) +
    line('M-9-7H8M-12 10H22', thread, 2.2, 'stroke-dasharray="4 3" opacity=".85"'), 1, turn);
  const board = 'M-41-58C-41-65-37-68-30-67L-13-69L-9-64L-4-68L27-66C36-66 41-62 41-53L43-22L38-17L42-11L41 36C41 45 36 49 28 48L8 50L3 44L-2 49H-31C-38 49-42 45-41 37L-43 9L-37 3L-42-2z';
  return `<defs>${linear(`${id}board`, golden ? ['#fffbd6', '#ffd95f', '#e39a22'] : ['#fbf0cd', '#ecd6a4', '#c9a468'])}${embers(id)}
      ${linear(`${id}rag`, golden ? ['#2f93a0', '#1b626f', '#0c3a47'] : ['#c93a4c', '#9a1f36', '#5c0f24'])}${linear(`${id}heart`, golden ? ['#e0405c', '#a01c3c', '#5c0f28'] : ['#b52b41', '#821a32', '#4d0c20'])}</defs>
    ${coil('M36-14C62-22 74-6 66 14')}${inked(shape('M58 12C52 24 56 40 66 42C70 43 71 38 70 32C75 38 80 36 79 28C78 18 74 10 68 9C64 8 60 9 58 12z', rag))}${line('M60 14C64 12 70 13 74 17', thread, 2.4, 'stroke-dasharray="3 3"')}
    ${coil('M18 46C22 56 32 54 34 62')}${boot(36, 72, -13)}${coil('M-20 46C-30 54-18 62-26 70')}${boot(-28, 82, 0)}
    ${at(0, -4, `
      ${inked(shape(board, golden ? '#b06c12' : '#8d6233', 'transform="translate(6 4)"') + shape(board, `url(#${id}board)`))}
      ${line('M-34-59H22C31-59 34-57 34-50V32C34 39 31 41 24 41H-26C-32 41-34 39-34 32V-50', golden ? '#a52a48' : '#8d5a3a', 2.2, 'opacity=".6" stroke-dasharray="15 3 22 5 9 4"')}
      ${golden ? '' : `<circle cx="20" cy="24" r="12" fill="none" stroke="#8d5a2c" stroke-width="3.4" opacity=".28" stroke-dasharray="46 9"/>${shape('M-41 37C-38 30-28 38-26 49H-31C-38 49-42 45-41 37zM43-22L30-13L41-8z', '#7d5426', 'opacity=".45"')}`}
      ${at(-27, -46, shape('M0 7C-9 1-7-6-3-5C-1-5 0-3 0-2C0-3 1-5 3-5C7-6 9 1 0 7z', `url(#${id}heart)`))}${at(27, 32, shape('M0 7C-9 1-7-6-3-5C-1-5 0-3 0-2C0-3 1-5 3-5C7-6 9 1 0 7z', `url(#${id}heart)`), 1, 180)}
      ${shape('M-31-39C-22-46-8-37-2-26C-9-16-26-15-31-24zM31-41C22-47 8-38 3-27C10-17 27-17 31-26z', '#2a1620')}
      ${ember(id, -15, -26, 1, 12)}${ember(id, 16, -27, 1, -12)}
      ${line('M-34-40L-4-29M-32-44L-6-34M34-42L5-30M32-46L8-36', INK, 4.6, 'stroke-linecap="round"')}
      ${line('M-25-9C-12 0 12 0 26-11', INK, 4, 'stroke-linecap="round"')}${across([[-20, -6, 0.3], [-11, -2.6, 0.15], [-1, -1.8, 0], [9, -2.8, -0.15], [19, -6.4, -0.3]], INK, 3)}
      ${inked(shape('M0 37C-27 20-22 3-10 4C-4 5-1 9 0 12C1 9 4 5 10 4C22 3 27 20 0 37z', `url(#${id}heart)`), 2.6)}${line('M0 32C-22 18-18 7-9 8C-4 9-1 13 0 16C1 13 4 9 9 8C18 7 22 18 0 32z', thread, 2.2, 'stroke-dasharray="4 3.4" stroke-linecap="round"')}
      ${at(22, -67, inked(shape('M-19 8L-24-15L-12-6L-6-22L2-8L12-21L14-5L25-11L19 9C8 14-8 14-19 8z', rag)) + line('M-17 5C-6 10 8 10 17 6', thread, 2.4, 'stroke-dasharray="4 3"') + line('M-14 0L-16-8M-3-1L-5-12M9-1L10-11', '#fff', 2, 'opacity=".28" stroke-linecap="round"'), 1, 13)}`, 1, -5)}
    ${line('M-62 62C-76 74-60 86-74 92', '#c22a4c', 3.4, 'stroke-linecap="round"')}
    ${inked('<rect x="-64.500" y="-70" width="7" height="140" rx="3" fill="#dfe4ea"/>' + shape('M-61-96L-52-70L-61-75L-70-70z', '#f4f7fa'), 2.6)}${line('M-61 54V64', INK, 2.4, 'stroke-linecap="round"')}${line('M-59-64V40', '#fff', 1.6, 'opacity=".8"')}
    ${coil('M-38-12C-52-20-58-8-50 4')}${inked(shape('M-70 2C-72-6-64-12-56-10C-46-12-44 2-48 8C-48 16-58 20-65 17C-72 16-73 8-70 2z', rag))}${line('M-68 4C-60 1-54 1-48 4M-68 11C-60 8-54 8-49 10', INK, 2, 'opacity=".6" stroke-linecap="round"')}`;
}

/** A hare made of what was left. Her middle is on 0; she is about 170 wide and 210 high with the ear that still stands. */
function lebre({ id, golden }: Paint): string {
  const [wine, teal, ochre] = golden ? ['#a52a48', '#1f7f8c', '#fff0c0'] : ['#9a2f48', '#3f8794', '#d9a03c'];
  const seam = '#f6e6c4';
  const fur = `url(#${id}fur)`;
  const button = (x: number, y: number, size: number, color: string, thread: string) =>
    at(x, y, inked(`<circle r="14" fill="${color}"/>`, 3) + `<circle r="9.5" fill="none" stroke="#fff" stroke-width="1.8" opacity=".35"/>` +
      [[-3.600, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].map(([hx, hy]) => dot(hx, hy, 2, 2, '#1d0f0c')).join('') + line('M-3.6-3.600L3.6 3.600M3.6-3.600L-3.6 3.6', thread, 2.4, 'stroke-linecap="round"'), size);
  const hook = (side: number, y: number, turn: number) => at(side * 57, y, cord('M0 4V-12C-1-22-8-24-8-33C-8-46 14-48 16-33', '#d5dce3', 5, 2.4) + line('M-2-10C-4-20-10-24-10-33', '#fff', 1.6, 'opacity=".9" stroke-linecap="round"') +
    inked(dot(0, 10, 11, 11, '#e9d6b0')) + line('M-7 6L-3 12M0 3V10M7 6L3 12', INK, 2, 'opacity=".55" stroke-linecap="round"'), 1, turn);
  const leg = (x: number, side: number) => {
    const way = `M${x} 58C${x + side * 3} 68 ${x + side * 5} 72 ${x + side * 5} 82`;
    return cord(way, '#f3e3c2', 13) + line(way, wine, 13, 'stroke-dasharray="6 6"') + inked(shape(`M${x + side * 5 - 13} 98C${x + side * 5 - 16} 84 ${x + side * 5 - 6} 80 ${x + side * 5} 80C${x + side * 5 + 6} 80 ${x + side * 5 + 16} 84 ${x + side * 5 + 13} 98z`, golden ? '#7b2340' : '#7a432a')) + line(`M${x + side * 5 - 9} 93H${x + side * 5 + 9}`, seam, 2, 'stroke-dasharray="3 3" opacity=".8"');
  };
  return `<defs>${round(`${id}fur`, golden ? ['#fff3b4', '#ffd05a', '#ee9f2a', '#a65e10'] : ['#ead0a2', '#c69e6c', '#94693f', '#5f3f26'])}${linear(`${id}face`, ['#fff8e6', '#f1dfba', '#cfae7c'])}${linear(`${id}inner`, golden ? ['#e8607c', '#a52a48'] : ['#f0a79a', '#c0675f'])}</defs>
    ${inked(shape('M-34-52C-54-72-62-104-48-114C-32-120-16-92-13-58z', fur))}${shape('M-32-60C-46-78-52-100-45-106C-36-108-24-86-20-64z', `url(#${id}inner)`)}${across([[-54, -88, 1.3], [-51, -77, 1.2], [-45, -67, 1.1]], seam, 2.4, 4)}${line('M-55-107C-46-101-38-101-29-104M-56-102C-47-96-38-96-28-99', '#c98a3c', 2.6, 'stroke-linecap="round"')}
    ${inked(shape('M12-56C10-84 20-104 36-104C54-104 70-88 74-66C70-58 60-60 56-68C52-80 44-86 38-82C32-76 32-64 34-52z', fur))}${shape('M58-70C54-82 46-88 40-86C50-94 64-84 70-67C66-62 60-64 58-70z', `url(#${id}inner)`)}${across([[17, -84, -1.2], [23, -94, -0.8], [33, -99, -0.2]], seam, 2.4, 4)}
    ${leg(-17, -1)}${leg(17, 1)}
    ${inked(shape('M-28 28C-36 44-30 64 0 66C30 64 36 44 28 28z', wine) + shape('M2 28H28C36 44 31 58 14 64L6 48z', teal) + shape('M-30 48C-24 44-12 46-8 54L-10 65C-22 63-30 58-30 48z', ochre), 2.6)}
    ${line('M4 30L7 48L14 62M-29 48C-22 44-12 46-9 56', seam, 2.4, 'stroke-dasharray="4 3" stroke-linecap="round"')}
    ${cord('M-26 34C-38 38-50 36-56 28', teal, 13)}${cord('M26 34C40 36 52 28 57 18', wine, 13)}${line('M-34 30L-32 42M40 27L43 39', seam, 2.4, 'stroke-linecap="round"')}
    ${hook(-1, 20, -14)}${hook(1, 10, 10)}
    ${inked(shape('M0-62C32-62 48-42 48-16C48 14 28 32 0 32C-28 32-48 14-48-16C-48-42-32-62 0-62z', fur))}
    ${inked(shape('M0-36C26-40 42-24 42-6C42 16 24 28 0 28C-24 28-42 16-42-6C-42-24-26-40 0-36z', `url(#${id}face)`), 2.4)}
    ${inked(shape('M-30-53L-10-61L-4-44L-22-38z', teal) + shape('M34-44L46-28L34-20L24-34z', ochre), 2.4)}${line('M-26-51L-11-57L-8-46L-21-42zM34-40L42-28L34-24L28-33z', seam, 2, 'stroke-dasharray="3 2.6"')}
    ${across([[0, -58, 1.57], [0, -51, 1.57], [0, -44, 1.57]], seam, 2.4, 4.500)}
    ${dot(-19, -12, 20, 20, '#ffb52e', 'opacity=".34"')}${button(-19, -12, 1.06, golden ? '#e2273f' : '#ffae26', '#4a1f10')}${button(20, -11, 0.98, '#33222b', '#f6e6c4')}
    ${shape('M-3 2H3L0 6z', INK)}
    ${inked(shape('M-9 13H-0.500V24C-3 26-7 26-9 24zM0.500 13H9V24C7 26 3 26 0.500 24z', '#fffaf0'), 2.4)}${line('M-33 5C-20 18 20 18 34 3', INK, 4, 'stroke-linecap="round"')}${across([[-28, 9, 0.6], [-19, 13, 0.3], [20, 12.500, -0.3], [29, 7.500, -0.6]], INK, 3)}`;
}

/** A fork, by its handle: its teeth look up. */
const fork = (x: number, y: number, turn: number, size = 1) =>
  at(x, y, cord('M0 0V-18', '#d5dce3', 4, 2.2) + inked(shape('M-10-42C-11-30-9-20 0-17C9-20 11-30 10-42L7-42L6-29H4.500L4-42H1.500L1.500-29H-1.500L-1.500-42H-4L-4.500-29H-6L-7-42z', '#e9eef2'), 2), size, turn);

/** A tureen that nobody washed. Its middle is on 0; it is about 200 wide and 170 high. */
function sopeira({ id, golden }: Paint): string {
  const [blue, gilt] = golden ? ['#b8324f', '#fff3cf'] : ['#4a6cb8', '#e0a63f'];
  const china = `url(#${id}china)`;
  const bone = golden ? '#fff1cf' : '#ecdcb4';
  const leg = (d: string, x: number, y: number, turn: number, size = 0.78) => cord(d, bone, 8, 2.6) + fork(x, y, turn, size);
  const pot = 'M-64-4C-66 34-40 56 0 56C40 56 66 34 64-4z';
  const petal = (x: number, y: number) => dot(x, y, 3.6, 5.6, blue);
  return `<defs>${round(`${id}china`, golden ? ['#fff8c8', '#ffd550', '#ee9f22', '#a05a0e'] : ['#ffffff', '#fbf3e0', '#ddd0b8', '#9c8f80'])}${embers(id)}
      <radialGradient id="${id}broth" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#b56ae6"/><stop offset="1" stop-color="#5a2487"/></radialGradient></defs>
    ${leg('M-48 12C-66-2-76-8-86-4', -86, -4, 186)}${leg('M48 12C66-2 76-8 86-4', 86, -4, 174)}${leg('M-40 34C-54 26-62 28-66 38', -66, 38, 184, 0.9)}${leg('M40 34C54 26 62 28 66 38', 66, 38, 176, 0.9)}${leg('M-18 48C-24 50-28 52-30 56', -30, 54, 182, 0.76)}${leg('M18 48C24 50 28 52 30 56', 30, 54, 178, 0.76)}
    ${cord('M40-12L66-62', '#c3cad2', 5, 2.4)}${at(72, -76, inked(dot(0, 0, 11, 16, '#d5dce3')) + dot(-2, -3, 5, 9, '#fff', 'opacity=".6"'), 1, 26)}
    ${shape('M-60-50C-66-30-66-14-62-4H62C66-14 66-30 60-50z', '#1d0d1c')}
    ${inked(shape('M-9 54H9L14 63H-14z', china))}${inked(shape(pot, china))}
    ${line('M-59 22C-55 40-40 34-36 45M-36 45C-28 34-12 42-7 53M59 22C55 40 40 34 36 45M36 45C28 34 12 42 7 53', blue, 4.4, 'stroke-linecap="round" opacity=".9"')}${petal(-50, 22)}${petal(-30, 30)}${petal(-10, 34)}${petal(10, 34)}${petal(30, 30)}${petal(50, 22)}
    ${golden ? '' : line('M-40 8L-33 17L-38 25L-28 37M42 6L36 14L41 20', '#6b5648', 1.8, 'opacity=".75" stroke-linecap="round" stroke-linejoin="round"')}${line('M-54 6C-53 24-42 38-28 44', '#fff', 5, 'opacity=".6" stroke-linecap="round"')}
    ${inked(dot(0, -4, 66, 17, gilt))}${inked(dot(0, -5, 57, 12.500, `url(#${id}broth)`), 2.4)}${line('M-34-8C-20-12-8-3 4-7M14-2C24-5 32-9 42-6', '#d9a2f5', 2.4, 'opacity=".7" stroke-linecap="round"')}
    ${shape('M-44 2C-46 14-40 22-39 14C-38 8-34 8-33 14C-32 26-25 27-25 16C-25 10-22 8-20 9L-18 7zM24 8C24 20 31 22 32 13C33 9 37 9 38 14C39 20 44 18 43 7L42 3z', '#7a37ad')}
    ${dot(-47, -9, 4, 4, '#b56ae6')}${dot(47, -10, 3, 3, '#c98af0')}${dot(3, -13, 4.500, 4.500, '#b56ae6')}
    ${ember(id, -21, -13, 1.3, 8)}${ember(id, 24, -13, 1.3, -8)}${inked(shape('M-38-19C-34-28-14-26-7-15C-16-19-28-21-38-19zM41-19C37-28 17-26 10-15C19-19 31-21 41-19z', '#5a2487'), 2.4)}
    ${inked(shape('M-52-44L-47-30L-41-42L-33-25L-25-40L-15-22L-5-39L5-22L15-39L25-24L33-41L41-29L47-42L52-32L55-47z', '#fbeecb'), 2.4)}
    ${inked(shape('M-62-46C-62-84-34-98 0-98C34-98 62-84 62-46C44-37-44-37-62-46z', china))}
    ${line('M-54-60C-47-76-38-58-31-68M-31-68C-22-84-10-64 0-72M0-72C10-64 22-84 31-68M31-68C38-58 47-76 54-60', blue, 4.4, 'stroke-linecap="round" opacity=".9"')}${petal(-43, -72)}${petal(-18, -82)}${petal(18, -82)}${petal(43, -72)}
    ${golden ? '' : line('M10-96L15-86L9-78L17-70', '#6b5648', 1.8, 'opacity=".75" stroke-linecap="round" stroke-linejoin="round"')}${line('M-50-64C-46-78-34-88-20-91', '#fff', 5, 'opacity=".65" stroke-linecap="round"')}
    ${inked(shape('M-65-49C-44-38 44-38 65-49L63-41C42-31-42-31-63-41z', gilt))}${cord('M-9-99C-14-116 14-116 9-99', gilt, 5, 2.4)}
    ${cord('M-52 14C-70 10-78-2-78-14', bone, 10)}${fork(-79, -12, -10, 1.25)}${cord('M52 14C70 12 82 4 84-6', bone, 10)}${fork(85, -4, 14, 1.25)}`;
}

/** Dona Fiapo, who pulls the threads and hangs from them. Her middle is on 0; she is about 170 wide and 210 high. */
function marionete({ id, golden }: Paint): string {
  const [silk, bone, hair] = [`url(#${id}silk)`, `url(#${id}bone)`, `url(#${id}hair)`];
  const old = '#e8d9b4';
  // The paper pattern goes without them.
  const strings = !golden ? '' : line([[-68, -44], [70, -26], [-26, -30], [28, -30], [-15, 62], [20, 58]].map(([x, y]) => `M${x} ${y}L${(x * 0.55).toFixed(1)} ${SKY}`).join(''), '#f6ecd6', 1.6, 'opacity=".9"');
  const hand = (x: number, y: number, turn: number) => at(x, y, inked(shape('M-8 0C-10 10-11 17-10 24L-12 40C-12 44-8 44-7 40L-5 27L-4 45C-4 49 0 49 0 45L1 28L5 43C6 47 10 45 9 41L6 25L12 35C14 38 17 35 15 32L8 16C9 9 9 4 8 0z', bone), 2.4) +
    line('M-9 23H7M-9 34L-6 34M-3 37H0M4 35L7 34', INK, 1.6, 'opacity=".55"') + inked(shape('M-13-1L-9-9L-4-5L0-11L5-5L10-9L13-1L7 5L0 1L-7 5z', old), 2.2), 1, turn);
  const shoe = (x: number, y: number, side: number) => inked(shape(`M${x - 6} ${y - 6}L${x + 6} ${y - 6}C${x + 7} ${y + 2} ${x + side * 16} ${y + 4} ${x + side * 16} ${y + 10}H${x - side * 9}C${x - side * 10} ${y + 2} ${x - 6} ${y} ${x - 6} ${y - 6}z`, '#2c2230'));
  return `<defs>${linear(`${id}silk`, ['#d23a52', '#9a1c38', '#4d0c22'])}${linear(`${id}bone`, ['#ffffff', '#e6e6ea', '#aeb0bf'])}${round(`${id}hair`, ['#7a6590', '#4b3a5e', '#251a33'])}${embers(id)}</defs>
    ${strings}
    ${cord('M-13 44L-17 66', '#8a4a26', 9)}${cord('M14 44L22 64', '#8a4a26', 9)}${cord('M-17 68L-20 88', '#eeeef2', 9)}${cord('M22 66L15 88', '#eeeef2', 9)}${inked(dot(-17, 67, 6.500, 6.500, '#8a4a26') + dot(22, 65, 6.500, 6.500, '#8a4a26'), 2.4)}${shoe(-20, 92, -1)}${shoe(15, 92, 1)}
    ${inked(shape('M-34 22L-58 60L-46 57L-44 74L-34 58L-26 80L-17 60L-6 77L2 59L14 81L22 58L36 74L41 55L58 63L36 22z', old))}
    ${inked(shape('M-28 4C-40 20-52 36-55 46L-43 45L-38 60L-29 46L-19 64L-10 47L0 62L9 47L20 66L28 46L39 60L43 44L56 48C52 36 40 20 28 4z', silk))}${line('M-20 12L-32 38M-7 12L-11 40M7 12L11 40M20 12L33 38', '#3a0818', 2.4, 'opacity=".6" stroke-linecap="round"')}
    ${cord('M-46 26C-34 40 34 40 46 26', '#8a4a26', 5, 2.4)}
    ${inked(shape('M-20-26H20L16 10C8 15-8 15-16 10z', silk))}${line('M-7-20L7-12M7-20L-7-12M-6-8L6 0M6-8L-6 0', old, 2, 'stroke-linecap="round"')}
    ${cord('M-36-14L-56-6L-68-34', '#eeeef2', 8)}${cord('M36-14L60 2L70-18', '#eeeef2', 8)}${inked(dot(-56, -6, 6.500, 6.500, '#8a4a26') + dot(60, 2, 6.500, 6.500, '#8a4a26'), 2.4)}${hand(-69, -36, 14)}${hand(71, -18, -10)}
    ${twice(inked(dot(30, -20, 15, 13.500, silk)) + line('M24-32C20-24 20-16 24-9M32-33C31-24 31-16 33-8M39-29C42-23 42-17 40-11', '#3a0818', 2, 'opacity=".65" stroke-linecap="round"'))}
    ${inked(shape('M-16-24L-10-34H10L16-24L8-18L0-25L-8-18z', old), 2.4)}
    ${at(0, -34, `
      ${line('M-27-30C-34-10-30 8-34 20M-24-24C-28-8-25 0-27 12M28-30C34-12 30 4 35 16', '#251a33', 5, 'stroke-linecap="round"')}
      ${inked(shape('M-13-6H13L10 11C6 16-6 16-10 11z', bone), 2.6)}${shape('M-7 1C-4-2-2-1 0 0C2-1 4-2 7 1C3 6-3 6-7 1z', '#c22a4c')}${line('M-11-5L-9 10M11-5L9 10', INK, 1.8, 'opacity=".6"')}
      ${shape('M-15-16H15L13-4H-13z', '#1a0b14')}
      ${inked(shape('M-28-40C-30-66 30-66 28-40C28-26 20-14 13-11L9-16L5-10L0-16L-5-10L-9-16L-13-11C-20-14-28-26-28-40z', bone))}
      ${inked(shape('M3-59C16-62 27-54 27-40C26-29 21-19 15-15L12-21L16-26L7-29L10-35L3-40L7-47L1-52z', '#1d0d16'), 2.2)}${line('M1-52L-8-56L-10-62M3-40L-3-36M7-29L1-24L2-18', INK, 1.8, 'opacity=".8" stroke-linecap="round"')}
      ${ember(id, 16, -40, 1.12)}
      ${inked('<circle cx="-13" cy="-37" r="8.500" fill="#fffdf4"/>', 2.4)}${dot(-12, -34.500, 3.600, 3.600, '#2c1713')}${inked(shape('M-22-38C-22-50-4-50-4-38C-9-41-17-41-22-38z', '#b9bccb'), 2.2)}${line('M-22-38L-26-42M-19-42L-22-47M-4-38L-1-41', INK, 2.2, 'stroke-linecap="round"')}
      ${dot(-19, -22, 5, 3.400, '#e2738a', 'opacity=".7"')}
      ${inked(shape('M-31-38C-40-74 38-76 31-40C27-54 16-58 6-57C-8-60-24-56-31-38z', hair))}${inked(shape('M-22-66C-32-92 24-96 23-68C14-58-10-56-22-66z', hair))}${line('M-14-68C-14-82 6-86 12-76M-6-66C-4-74 6-76 8-70M-26-50C-20-60-8-64 2-63', '#a08fbb', 2.4, 'opacity=".7" stroke-linecap="round"')}
      ${cord('M-36-80L36-66', '#dfe4ea', 3.4, 2.2)}${inked('<circle cx="-38" cy="-80.500" r="6.500" fill="#ffa02e"/>', 2.4)}${dot(-40, -82.500, 2, 1.700, '#fff')}`, 1.04, 7)}`;
}

/** Creatures of the torn deck and their boss, as SVG text for a drawing with those ids. */
export const TORN: Record<TornKind | 'marionete', (paint: Paint) => string> = { valete, lebre, sopeira, marionete };

/** How far under its middle each one touches the ground. */
export const TORN_FEET: Record<TornKind | 'marionete', number> = { valete: 94, lebre: 95, sopeira: 62, marionete: 102 };

/** Where each one stands on its card, and how large. */
export const TORN_STAND: Record<TornKind | 'marionete', { day: [number, number, number]; great: [number, number, number] }> = {
  valete: { day: [103, 128, 0.94], great: [102, 158, 1.06] },
  lebre: { day: [100, 136, 0.86], great: [100, 168, 0.98] },
  sopeira: { day: [100, 142, 0.76], great: [100, 172, 0.86] },
  marionete: { day: [100, 148, 0.92], great: [100, 164, 0.96] },
};

// ---------------------------------------------------------------- places

/** The back of a card, stuck in the ground. */
const stake = (x: number, y: number, size: number, turn: number) =>
  at(x, y, inked('<rect x="-13" y="-38" width="26" height="40" rx="3.500" fill="#f4e4bd"/><rect x="-9.500" y="-34.500" width="19" height="33" rx="2" fill="#a5324a"/>', 2.4) +
    line('M-9.500-26L0-34M-9.500-14L9.500-30M-9.500-2L9.500-18M0-2L9.500-9M9.500-26L0-34M9.500-14L-9.500-30M9.500-2L-9.500-18M0-2L-9.500-9', '#f4e4bd', 1.500), size, turn);

/** The place of each common card: a day that is ending, and somebody left things in the field. */
export const TORN_DAY: Record<TornKind, (id: string) => string> = {
  // A fence of old cards, and the poppies that they guard.
  valete: (id) => `<defs>${linear(`${id}sky`, ['#e8a45c', '#f7cf86', '#fbeec4'])}${linear(`${id}far`, ['#b8bf5e', '#87983f'])}${linear(`${id}near`, ['#9db34c', '#566f2f'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(44, 52, 14, 200, '#fff3cf', 0.28)}${dot(44, 58, 21, 21, '#fff2c0')}${dot(44, 58, 15, 15, '#ffd98a')}${cloud(140, 50, 0.8, '#fff0d2', '#e0a868')}
    ${hill('M0 134C46 112 96 126 132 120C164 114 186 118 200 126', `url(#${id}far)`, '#e4dc9a')}
    ${[[26, 134, 0.8, -9], [54, 129, 0.8, 5], [148, 126, 0.8, -4], [176, 129, 0.8, 8]].map(([x, y, size, turn]) => stake(x, y, size, turn)).join('')}${line('M10 118C24 124 40 112 54 116C66 119 76 116 84 112M122 110C136 118 160 108 176 114C184 116 192 112 198 110', '#c23a4c', 2, 'opacity=".9"')}
    ${hill('M0 170C50 150 130 154 200 168', `url(#${id}near)`, '#d9d684')}${poppy(34, 170, 0.9)}${poppy(50, 186, 0.7)}${poppy(166, 172, 0.95)}${poppy(181, 188, 0.7)}${tuft(70, 172, 0.8, '#4d6a2c')}${tuft(138, 170, 0.8, '#4d6a2c')}`,
  // Hills of scraps sewn together.
  lebre: (id) => `<defs>${linear(`${id}sky`, ['#6fb3bd', '#bfe0cf', '#f8ecc4'])}</defs>
    ${all(`url(#${id}sky)`)}${cloud(48, 48, 0.85, '#fff6e2', '#c9a06a')}${cloud(150, 70, 0.65, '#fff6e2', '#c9a06a')}
    ${shape('M0 128C30 108 60 112 84 124L70 170L0 170z', '#cf9c4a')}${shape('M84 124C112 138 150 104 200 116V170H70z', '#8fae5a')}${line('M84 124L70 170M0 128C30 108 60 112 84 124C112 138 150 104 200 116', '#fff3d8', 2.6, 'stroke-dasharray="7 5"')}
    ${shape('M0 156C40 142 70 150 96 158L82 280H0z', '#a9566a')}${shape('M96 158C130 168 170 146 200 152V280H82z', '#5f9a8c')}${shape('M0 190C40 176 60 184 90 190L84 280H0z', '#7c9a4a')}${line('M0 156C40 142 70 150 96 158C130 168 170 146 200 152M96 158L82 250M0 190C40 176 60 184 90 190', '#fff3d8', 2.8, 'stroke-dasharray="7 5"')}
    ${[[30, 172, 9, '#ffc53d'], [172, 176, 10, '#fff3d8'], [152, 164, 6, '#e8607c']].map(([x, y, r, color]) => line(`M${x} ${y}V${Number(y) + 22}`, '#4f7a3a', 2.6) + inked(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`, 2.2) + dot(Number(x) - 2.4, Number(y), 1.4, 1.4, INK) + dot(Number(x) + 2.4, Number(y), 1.4, 1.4, INK)).join('')}`,
  // The picnic that nobody took home.
  sopeira: (id) => `<defs>${linear(`${id}sky`, ['#8b79b8', '#d6b6cf', '#fbe2c0'])}${linear(`${id}far`, ['#9bb873', '#5f8a55'])}${linear(`${id}near`, ['#8cae5c', '#46743f'])}<clipPath id="${id}picnic"><path d="M22 186L60 150H146L186 186L200 280H0z"/></clipPath></defs>
    ${all(`url(#${id}sky)`)}${dot(152, 54, 20, 20, '#fff1d0')}${cloud(56, 58, 0.8, '#fbeef6', '#a98ac0')}${cloud(118, 84, 0.5, '#fbeef6', '#a98ac0')}
    ${hill('M0 126C40 104 80 122 118 114C154 106 180 116 200 122', `url(#${id}far)`, '#cfe0a0')}${hill('M0 150C54 138 140 138 200 150', `url(#${id}near)`, '#cfe39a')}
    <g clip-path="url(#${id}picnic)">${all('#fff4e4')}${line('M70 140L-10 290M94 140L62 290M118 140L138 290M140 140L212 290', '#d8485c', 13, 'opacity=".72"')}${line('M0 160H200', '#d8485c', 7, 'opacity=".6"')}${line('M0 182H200', '#d8485c', 11, 'opacity=".6"')}${line('M0 210H200', '#d8485c', 14, 'opacity=".6"')}</g>${line('M22 186L60 150H146L186 186', INK, 3, 'stroke-linejoin="round"')}
    ${shape('M20 206C30 196 50 200 52 208C54 216 36 220 26 216C18 214 16 210 20 206zM150 200C162 194 182 198 180 206C178 214 160 214 152 210C146 208 146 203 150 200z', '#7a37ad')}${dot(34, 206, 5, 2, '#c98af0')}${dot(164, 202, 5, 2, '#c98af0')}
    ${fork(34, 164, 172, 0.7)}${tuft(176, 158, 0.9, '#3f6d38')}${tuft(14, 160, 0.9, '#3f6d38')}`,
};

/** A tower of cards that leans on itself. */
const tower = (x: number, y: number, size: number) => at(x, y, inked([[0, 0], [22, 0], [11, -27], [33, 0], [22, -27], [16, -54]].map(([cx, cy]) =>
  `<path d="M${cx - 9} ${cy}L${cx}-${26 - cy}L${cx + 3}-${25 - cy}L${cx - 5} ${cy}z" fill="#f4e4bd"/><path d="M${cx + 9} ${cy}L${cx}-${26 - cy}L${cx - 3}-${25 - cy}L${cx + 5} ${cy}z" fill="#c23a4c"/>`).join(''), 2), size);

/** The place of each golden card: one great light behind the creature. */
export const TORN_GREAT: Record<TornKind | 'marionete', (id: string) => string> = {
  // The sun has the shape of what he lost.
  valete: (id) => `<defs>${linear(`${id}sky`, ['#2b0f2e', '#6e1a3c', '#c23a48', '#f58a4e'])}${halo(`${id}halo`, '#ffd98a')}${linear(`${id}sun`, ['#fff2b0', '#ffc24e', '#f0743a'])}${linear(`${id}near`, ['#6b1f3c', '#260c26'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 118, 16, 240, '#ffd98a', 0.16)}<circle cx="100" cy="118" r="122" fill="url(#${id}halo)" opacity=".8"/>
    ${shape('M100 228C-22 146 6 38 60 36C84 36 96 52 100 68C104 52 116 36 140 36C194 38 222 146 100 228z', `url(#${id}sun)`)}${line('M100 214C-6 138 18 48 62 47C84 47 96 66 100 84C104 66 116 47 138 47C182 48 206 138 100 214z', '#fff6cf', 3, 'stroke-dasharray="9 7" stroke-linecap="round"')}
    ${tower(14, 208, 0.9)}${tower(150, 210, 1)}${hill('M0 210C56 186 146 188 200 208', `url(#${id}near)`, '#f5835a')}
    ${poppy(28, 226, 1.1)}${poppy(174, 230, 1.2)}${poppy(48, 250, 0.8)}${poppy(152, 256, 0.9)}${tuft(20, 254, 1, '#170718')}${tuft(184, 258, 1.1, '#170718')}`,
  // The moon is a button, and the night is sewn to it.
  lebre: (id) => `<defs>${linear(`${id}sky`, ['#12283c', '#1f5560', '#5f9a86', '#e8cf94'])}${halo(`${id}halo`, '#ffe9b0')}${round(`${id}moon`, ['#fff8dc', '#ffe0a0', '#e8ab58'])}${linear(`${id}near`, ['#3d5a4a', '#14282c'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 108, 12, 240, '#ffe9b0', 0.13)}<circle cx="100" cy="108" r="120" fill="url(#${id}halo)"/>
    <circle cx="100" cy="108" r="80" fill="url(#${id}moon)"/><circle cx="100" cy="108" r="66" fill="none" stroke="#c98a42" stroke-width="4" opacity=".75"/><circle cx="100" cy="108" r="80" fill="none" stroke="#c98a42" stroke-width="3"/>
    ${[[62, 66], [138, 66]].map(([x, y]) => dot(x, y, 8, 8, '#1f5560')).join('')}${line('M62 66C34 48 14 26-6 18M138 66C166 48 188 26 206 18M62 66C84 58 116 58 138 66', '#c22a4c', 4.4, 'stroke-linecap="round"')}
    ${[[26, 60, 0.7], [178, 72, 0.8], [18, 118, 0.5], [186, 122, 0.6], [46, 22, 0.5], [156, 20, 0.5]].map(([x, y, size]) => spark(x, y, size, '#fff2c8')).join('')}
    ${hill('M0 208C50 188 150 184 200 204', `url(#${id}near)`, '#9ac49a')}${line('M0 222C50 202 150 198 200 218', '#f6e6c4', 2.4, 'stroke-dasharray="8 6" opacity=".55"')}
    ${daisy(30, 228, 1, '#ffe3c0', '#e8607c')}${daisy(172, 232, 1.1, '#ffe3c0', '#e8607c')}${tuft(24, 256, 1, '#0c1c20')}${tuft(180, 258, 1.1, '#0c1c20')}`,
  // The best plate of the house, and what boils in front of it.
  sopeira: (id) => `<defs>${linear(`${id}sky`, ['#1f0f33', '#4a2170', '#9a4aa8', '#f0a48e'])}${halo(`${id}halo`, '#f6d2ff')}${linear(`${id}near`, ['#4d2a72', '#1c0d30'])}${round(`${id}plate`, ['#ffffff', '#f7edf8', '#d2bfe0'])}</defs>
    ${all(`url(#${id}sky)`)}${rays(100, 112, 14, 240, '#f6d2ff', 0.14)}<circle cx="100" cy="112" r="122" fill="url(#${id}halo)" opacity=".85"/>
    <circle cx="100" cy="112" r="82" fill="url(#${id}plate)"/><circle cx="100" cy="112" r="82" fill="none" stroke="#e8b04a" stroke-width="5"/><circle cx="100" cy="112" r="56" fill="none" stroke="#5b6fc4" stroke-width="3"/>
    <path d="${Array.from({ length: 12 }, (_, i) => {
      const [a, b, c] = [i, i + 0.5, i + 1].map((k) => (k / 12) * Math.PI * 2);
      const on = (angle: number, r: number) => `${(100 + Math.sin(angle) * r).toFixed(1)} ${(112 - Math.cos(angle) * r).toFixed(1)}`;
      return `M${on(a, 74)}Q${on(b, 54)} ${on(c, 74)}`;
    }).join('')}" fill="none" stroke="#5b6fc4" stroke-width="4" stroke-linecap="round"/>
    ${line('M24 200C6 170 40 150 22 118C10 96 30 78 24 54M178 204C198 176 160 152 180 122C194 98 172 82 180 60', '#e6b8f5', 7, 'opacity=".42" stroke-linecap="round"')}
    ${hill('M0 214C56 196 146 196 200 212', `url(#${id}near)`, '#d59ae0')}${shape('M36 240C56 226 146 224 168 238C180 250 150 262 100 262C54 262 24 252 36 240z', '#7a37ad')}${line('M58 244C76 238 100 248 122 240', '#d9a2f5', 3, 'opacity=".8" stroke-linecap="round"')}
    ${fork(22, 236, 0, 1.1)}${fork(180, 240, 8, 1.1)}`,
  // Her theatre: curtains that nobody mends, and the moon in the hole of the roof.
  marionete: (id) => {
    const side = inked(shape('M-4-4H58C54 40 52 70 34 104C50 130 44 160 36 176L30 164L26 190L18 172L12 200L-4 184z', `url(#${id}drape)`)) + line('M42 4C40 44 34 78 20 104M26 4C26 40 20 74 10 98M22 118C32 134 28 152 24 166M10 116C16 136 14 160 10 180', '#1d0620', 3.4, 'opacity=".55" stroke-linecap="round"') +
      cord('M-4 100C10 112 24 112 36 103', '#c98a3c', 5, 2.4);
    return `<defs>${linear(`${id}wall`, ['#0f0a1c', '#251436', '#43204a'])}${halo(`${id}halo`, '#ffe2a8')}${linear(`${id}drape`, ['#8a2048', '#571234', '#2a0822'])}${linear(`${id}floor`, ['#6e4030', '#2c1420'])}${round(`${id}moon`, ['#fff9e2', '#ffe6b0', '#dba86a'])}</defs>
      ${all(`url(#${id}wall)`)}${shape('M100 14L62 0H138zM40 30L100 6L160 30L190 90L176 150L140 188H60L24 150L10 90z', '#1b1230')}<circle cx="100" cy="98" r="66" fill="url(#${id}moon)"/>${dot(78, 78, 9, 7, '#dba86a', 'opacity=".45"')}${dot(124, 112, 12, 9, '#dba86a', 'opacity=".4"')}${dot(116, 66, 5, 4, '#dba86a', 'opacity=".45"')}
      <circle cx="100" cy="104" r="118" fill="url(#${id}halo)" opacity=".7"/>${rays(100, 98, 12, 240, '#ffe2a8', 0.1)}
      ${line('M0 0L58 62L34 128M200 0L144 60L170 132M58 62C80 50 122 50 144 60M46 48C74 30 128 30 156 46', '#cbbad8', 1.4, 'opacity=".5"')}
      ${shape('M0 208H200V280H0z', `url(#${id}floor)`)}${line('M0 208H200', INK, 3)}${line('M58 208L26 280M100 208V280M142 208L174 280M22 208L-30 280M178 208L230 280', '#1d0a14', 2.2, 'opacity=".7"')}${dot(100, 246, 78, 18, '#ffd98a', 'opacity=".2"')}
      ${side}<g transform="translate(200 0) scale(-1 1)">${side}</g>${spark(150, 34, 0.5, '#ffe9b0')}${spark(52, 24, 0.4, '#ffe9b0')}`;
  },
};
