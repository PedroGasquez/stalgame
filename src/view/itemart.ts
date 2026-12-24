import type { Drop, ItemId, ItemPlace } from '../sim/types';
import { at, dot, down, INK, inked, line, shape } from './hudart';

// The 15 items as SVG text, one drawing for every size, from 24 to 96 pixels. Each is told by its
// outline before its colour: one big shape, one material and one detail that says what it does.
// 0 is the middle, and a drawing goes from -32 to 32.

/** Width of the outline. */
const EDGE = 3.4;

/** Light that runs across something round: metal, wood. */
const across = (id: string, stops: string[]) =>
  `<linearGradient id="${id}">${stops.map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
/** A ball lit from the upper left. */
const round = (id: string, stops: string[]) =>
  `<radialGradient id="${id}" cx=".36" cy=".3" r=".78">${stops.map((color, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color}"/>`).join('')}</radialGradient>`;
/** Shows only what is inside of a shape. */
const within = (id: string, d: string, inside: string) =>
  `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inside}</g>`;
/** A line with the outline of the drawing: cords, threads, wire. */
const cord = (d: string, color: string, width: number, edge = 2.6) => line(d, INK, width + edge * 2) + line(d, color, width);
const seam = (d: string, color = '#fff4da', width = 1.8) => line(d, color, width, 'stroke-dasharray="3.4 3.2"');
/** A glint with four points. */
const glint = (x: number, y: number, size: number, color = '#fffbe0') =>
  shape(`M${x} ${y - size}Q${x + size * 0.12} ${y - size * 0.12} ${x + size} ${y}Q${x + size * 0.12} ${y + size * 0.12} ${x} ${y + size}Q${x - size * 0.12} ${y + size * 0.12} ${x - size} ${y}Q${x - size * 0.12} ${y - size * 0.12} ${x} ${y - size}z`, color);

const STEEL = ['#8496a4', '#fbfdfe', '#c9d5dd', '#8799a8', '#5f7485', '#a3b5c1'];
const GOLD = ['#b5700f', '#fff3b0', '#ffce45', '#e39a1c', '#a35f0c', '#e8b04a'];
const WOOD = ['#9a5a28', '#e8b06c', '#c98440', '#8a4d1f'];

const HAT = 'M-17.5 9L-14-13Q-12.5-26 0-26Q12.5-26 14-13L17.5 9Q0 15-17.5 9z';
const BRIM = 'M-29 9.5C-27 5.5-21 7-18 10.5Q0 16.5 18 10.5C21 7 27 5.5 29 9.5C31 18 15 25 0 25C-15 25-31 18-29 9.5z';
const CAP = 'M-24 12C-24-11-10-27 7-27C21-27 30-15 28 3L20 4C20-5 16-9 13.5-6C11-2 14 6 17 12z';
const VEST = 'M-8-26L-20.5-27C-17-19-17-12-20-6C-27-5-28 3-24.5 5.5C-29 8-29 15.5-25 17.5C-28 21-25 27-20 27H20C25 27 28 21 25 17.5C29 15.5 29 8 24.5 5.5C28 3 27-5 20-6C17-12 17-19 20.5-27L8-26L0-12z';
const MITT = 'M-12 15C-18 6-19-4-17-13C-14-27 7-29 10-13C10.6-10 10.6-7 10.4-4C14-11 21-15 25.5-11C30-6 22 4 13 15z';
const BOOT = 'M-12-22H10C9-12 9-6 12-2C16 3 20 1 22-7C23-12 30-11 29.5-5C29 10 22 19 12 19H-11Q-17 19-16 13C-12 2-12-12-12-22z';
const SOCK = 'M-1-19H12V4C12 7 14 8 18 9C27 11 28 23 18 24H5C-1 24-3 20-2.4 14C-1.6 6-1-6-1-19z';
const CLOAK = 'M-3-15C-9-20-17-19-20-12C-25 0-28 11-30.5 22C-27 27-22 23-17.5 27C-13 25-10 22-8 18C-7 6-5-5-3-15z';
const COLLAR = 'M-1-11C-9-13-14.5-19-16-30C-9-30-3-26 0-20z';
const APRON = 'M-10-22H10C10-14 12-8 17-3L22.6 18Q22 28 12 28H-12Q-22 28-22.6 18L-17-3C-12-8-10-14-10-22z';
const FIST = 'M-14 9C-14 3-9 1.6-7 4.4C-6 1-1.4.6 0 4C1.4.6 6 1 7 4.4C9 1.6 14 3 14 9V15Q14 23 6 23H-6Q-14 23-14 15z';
const CLOVER = 'M0-2C-9-7-14-15-9-21C-6-25-2-24 0-20C2-24 6-25 9-21C14-15 9-7 0-2z';

const DRAWINGS: Record<ItemId, (id: string) => string> = {
  // A thimble with a brim and a ribbon.
  chapeuDeDedal: (id) => at(0, 1, `<defs>${across(`${id}a`, STEEL)}${down(`${id}b`, ['#f4f8fa', '#b9c7d1', '#74899a'])}</defs>
    ${inked(shape(HAT, `url(#${id}a)`), EDGE)}
    ${[[-18, 2, 7], [-11, 2.5, 7.4], [-4, 2.5, 7.8]].map(([y, half, gap], row) => Array.from({ length: 5 }, (_, i) => (i - 2 + (row % 2) / 2) * gap)
      .filter((x) => Math.abs(x) < half * 6 && Math.abs(x) < 13).map((x) => dot(x, y, 2.1, 2.3, '#5b7082') + dot(x + 0.5, y + 0.9, 1.3, 1.2, '#f2f7fa')).join('')).join('')}
    ${inked(shape('M-17.6 1Q0 7.5 17.6 1L18.8 11Q0 17-18.8 11z', '#d63c36'), EDGE)}
    ${line('M-14.5 6.4Q-6 9-1 9', '#ff9b86', 2.2)}
    ${inked(shape(BRIM, `url(#${id}b)`), EDGE)}${line('M-24 12.6C-20 17-10 19.6 0 19.8', '#fff', 2.6)}
    ${inked(shape('M9 6C15-1 22-2 23 2C24 6 17 8 12 8C17 10 22 14 20 17C17 20 10 14 9 6z', '#ff6a55'), 2.6)}${dot(10.5, 7.4, 3, 3, '#d63c36', `stroke="${INK}" stroke-width="2.2"`)}`, -7),

  // A nightcap that falls to one side.
  toucaDeDormir: (id) => `<defs>${down(`${id}a`, ['#7fa4f0', '#4a6fd0', '#2b428f'])}${down(`${id}b`, ['#fffdf4', '#f1e2c0', '#cfae7c'])}${round(`${id}c`, ['#fffdf4', '#ffe9b8', '#d3a765'])}</defs>
    ${shape(CAP, `url(#${id}a)`)}
    ${within(`${id}d`, CAP, line('M-13 14C-14-8 0-24 27-6M2 14C-1-3 8-17 26 0', '#a9c6ff', 5) + line('M-24 12C-24-11-10-27 7-27C21-27 30-15 28 3', '#fff', 5, 'opacity=".25"'))}
    ${inked(shape(CAP, 'none'), EDGE)}
    ${shape('M-10-17A8 8 0 1 0 0-6A8.6 8.6 0 0 1-10-17z', '#ffe07a', `stroke="${INK}" stroke-width="2"`)}
    ${inked(shape('M-25 8C-14 12 8 12 18 8C24 8 24 20 18 22C8 26.5-14 26.5-25 22C-31 20-31 8-25 8z', `url(#${id}b)`), EDGE)}
    ${line('M-22 13v6M-14.5 14.5v7M-6.5 15v7.4M1.5 15v7.2M9 14.4v6.8', '#b98f58', 2)}
    ${inked(`<circle cx="24" cy="8" r="7.4" fill="url(#${id}c)"/>`, EDGE)}${line('M20.6 5.4l2 1.6M25.6 3.6l-.4 2.6M27.8 9.4l-2.6-.4M22 11.6l1.6-1.8', '#b98f58', 1.8)}`,

  // Glasses on a handle, with a spark that they make larger.
  oculosDeLupa: (id) => `<defs>${across(`${id}a`, GOLD)}${round(`${id}b`, ['#f4fffd', '#a5ece6', '#3fa9b5'])}${across(`${id}c`, WOOD)}</defs>
    ${at(11, -1, inked(`<rect x="-4.4" y="15" width="8.8" height="17" rx="4" fill="url(#${id}c)"/><rect x="-3.4" y="11" width="6.8" height="6" rx="1.6" fill="url(#${id}a)"/>`, 3) + line('M-1.4 20V27', '#ffe0b0', 1.8), -42)}
    ${cord('M-5-6Q-2-11 1-7', '#ffce45', 3)}${cord('M-27-6L-29.5-13', '#ffce45', 2.6)}
    ${inked(`<circle cx="-15.5" cy="-1" r="13" fill="url(#${id}a)"/><circle cx="11" cy="-1" r="17" fill="url(#${id}a)"/>`, EDGE)}
    ${inked(`<circle cx="-15.5" cy="-1" r="8.6" fill="url(#${id}b)"/><circle cx="11" cy="-1" r="12.4" fill="url(#${id}b)"/>`, 2.4)}
    ${glint(11.5, -0.5, 10.5, '#fff')}${glint(11.5, -0.5, 6, '#ffd23e')}
    ${line('M-20.6-1.6C-20-4.6-18-6.4-15.6-6.6M2-4C3-7.6 5.6-10 8.6-10.6', '#fff', 2.6)}`,

  // A padded vest: it is all cushions.
  coleteAcolchoado: (id) => `<defs>${down(`${id}a`, ['#ffb45c', '#ef7d2c', '#b04a14'])}</defs>
    ${inked(shape('M-9-25Q0-19 9-25L6-10H-6z', '#8c3a16'), EDGE)}
    ${shape(VEST, `url(#${id}a)`)}
    ${within(`${id}b`, VEST, `${line('M-28-2C-22 4-6 4 0 3C6 4 22 4 28-2M-28 10C-20 15-6 15 0 14C6 15 20 15 28 10', '#a3430f', 2.6)}
      ${line('M-17-20L-10-21M-22-1C-18 1-12 1.4-7 1M-23 10C-19 12-12 12.6-7 12M-22 21C-18 22-12 22.4-7 22M12 0.6C16 .6 19 0 22-1.4M12 12C16 12 19 11 22 9.6', '#ffd9a0', 2.8)}`)}
    ${inked(shape(VEST, 'none') + line('M0-12V27', INK, 2.6), EDGE)}
    ${[-3, 8.4, 20].map((y) => dot(4.6, y, 2.1, 2.1, '#ffe08a', `stroke="${INK}" stroke-width="1.8"`)).join('')}
    ${shape('M-12.4-3C-18-7.4-17-12.4-14-12.4C-12.6-12.4-12.4-11-12.4-10.4C-12.4-11-12.2-12.4-10.8-12.4C-7.8-12.4-6.8-7.4-12.4-3z', '#e2304a', `stroke="${INK}" stroke-width="2.2"`)}`,

  // A cloak made of a curtain, tied with the cord of the curtain.
  capaDeCortina: (id) => `<defs>${down(`${id}a`, ['#ff8fa6', '#dc4a72', '#8f2450'])}</defs>
    ${inked(shape('M-9-14H9L13 24C8 27 5 22 0 25C-5 22-8 27-13 24z', '#5e1737'), EDGE)}
    ${[-1, 1].map((side) => `<g transform="scale(${side} 1)">${shape(CLOAK, `url(#${id}a)`)}
      ${within(`${id}${side}`, CLOAK, `${line('M-10-20C-13-4-17 10-20 28M-6-14C-8 0-11 12-14 27', '#8a1f4c', 3, 'opacity=".8"')}${line('M-16-15C-20-4-23 8-26 21', '#ffc1cd', 3)}
        ${line('M-32 19.6C-27 25-22 20.6-17.5 24.6C-13 22.6-9.6 20-7 14', '#ffe9c4', 4.6)}`)}
      ${inked(shape(CLOAK, 'none') + shape(COLLAR, '#ffb7c5'), EDGE)}</g>`).join('')}
    ${cord('M-1-13C-6-8-6-4-5 0M1-13C5-8 6-2 5.4 4', '#ffce45', 2.4, 2.2)}
    ${inked([[-5, 0], [5.4, 4]].map(([x, y]) => shape(`M${x - 2} ${y}h4l1.8 8h-7.6z`, '#ffce45')).join('') + '<circle cy="-14" r="4.6" fill="#ffce45"/>', 2.6)}${dot(-1.4, -15.4, 1.5, 1.2, '#fffbe0')}`,

  // An apron tied with a bow behind, whose pockets are full.
  aventalDeBolsos: (id) => `<defs>${down(`${id}a`, ['#7fb4e8', '#4a86cb', '#28559a'])}</defs>
    ${cord('M-7.4-21C-7.4-31 7.4-31 7.4-21', '#fff0cf', 3)}
    ${[-1, 1].map((side) => `<g transform="scale(${side} 1)">${inked(shape('M-15 1C-20 5-23 10-29 13L-23 17.6C-19 14-16 9-13 6z', '#e8d2a2') + shape('M-14-1C-19-10-30-11-31-4C-31 3-21 4-14 2z', '#fff0cf'), 2.8)}</g>`).join('')}
    ${inked(shape(APRON, `url(#${id}a)`), EDGE)}${line('M-17.4-2.4Q0 2 17.4-2.4', '#fff0cf', 3.2)}${seam('M-6.6-18H6.6M-18.6 22Q-17 24.6-12 24.6H12Q17 24.6 18.6 22')}
    ${inked(shape('M-13 .6h6v4h-6z', '#fff4da') + shape('M-15 4.4h10v7h-10z', '#ef4f6e') + shape('M5.4-1h3l1 12h-5zM11-1.6h3l-1.4 12h-3z', '#dfe8ee'), 2.4)}
    ${inked(shape('M-18 8H-2.4V17Q-2.4 21-6.4 21H-14Q-18 21-18 17zM2.4 8H18V17Q18 21 14 21H6.4Q2.4 21 2.4 17z', '#ffd98a'), 3)}
    ${seam('M-15 11.6H-5.4M5.4 11.6H15', '#b4682a', 2)}`,

  // Two thick mitts, and the fire they are not afraid of.
  luvasDeForno: (id) => `<defs>${down(`${id}a`, ['#ff8a72', '#e2402f', '#9a1f1c'])}</defs>
    ${at(-7, -1, inked(shape(MITT, '#9a1f1c') + shape('M-14 14H13L14 24H-15z', '#d9b98a'), EDGE), -24, 0.9)}
    ${at(4, 1, `${shape(MITT, `url(#${id}a)`)}${within(`${id}b`, MITT, line('M-24-6L8 26M-24-20L20 24M-14-26L26 14M-2-30L30 2', '#b32a22', 2) + line('M-20 14L20-26M-26 6L8-28M-10 18L30-22', '#b32a22', 2) + line('M-14-9C-12-20-5-23 1-21', '#ffd2c4', 3.6))}
    ${inked(shape(MITT, 'none'), EDGE)}
    ${inked(shape('M-3.4-18C2-11 6-8 6-1.6A8.6 8.6 0 0 1-11.4-1.6C-11.4-6-8-7-8-11C-6-10-4.6-9.6-4.4-8C-3-11-3-15-3.4-18z', '#ffc93f'), 2.4)}${shape('M-2.6-6C1-2 2-1 1.4 1.6A4.6 4.6 0 0 1-7 1.6C-6.6-1-3.4-2-2.6-6z', '#fff6cf')}
    ${inked(shape('M-14 13Q0 17 14.4 13L15.6 24Q0 28-15 24z', '#fff0cf'), EDGE)}${seam('M-11 20.4Q0 23 12 20.4', '#d63c36', 2)}`, 6)}`,

  // Four quick fingers with a cap on each tip.
  dedeiras: (id) => {
    const finger = (x: number, y: number, turn: number, long: number) => at(x, y, inked(`<rect x="-5" y="${-long}" width="10" height="${long + 6}" rx="5" fill="url(#${id}h)"/>`, 3) +
      inked(shape(`M-6 ${-long + 13}V${-long + 2}C-6 ${-long - 8} 6 ${-long - 8} 6 ${-long + 2}V${-long + 13}Q0 ${-long + 16}-6 ${-long + 13}z`, `url(#${id}c)`), 3) +
      line(`M-2.6 ${-long + 8}V${-long + 1}`, '#eafffb', 2.4), turn);
    return `<defs>${across(`${id}c`, ['#1f8f92', '#7ff0e0', '#2bb8b4', '#0f6a74'])}${across(`${id}h`, ['#a8652f', '#d9995a', '#a8652f'])}${down(`${id}p`, ['#d9995a', '#a8652f', '#6e3b18'])}</defs>
    ${finger(-10, 4, -24, 20)}${finger(-1, 1, -4, 25)}${finger(8.6, 4, 16, 20)}${finger(15, 13, 52, 13)}
    ${inked(shape('M-15 1C-8-4 8-4 14 3C17 8 14 16 12 20H-11C-14 14-17 7-15 1z', `url(#${id}p)`), EDGE)}
    ${inked(shape('M-13 18Q0 22 14 18L15 27Q0 31-14 27z', '#fff0cf'), EDGE)}${seam('M-9 24.4Q0 26.6 10 24.4', '#1f8f92', 2)}${line('M-9 5C-4 2 4 2 9 5', '#f3c48e', 2.4)}`;
  },

  // A fist with a magnet, and the crystal that comes to it.
  luvaDeIma: (id) => `<defs>${across(`${id}a`, ['#b0261e', '#ff7a62', '#e03c2c', '#96180f'])}${down(`${id}b`, ['#6fdcd6', '#2b9aa2', '#135f6e'])}</defs>
    ${inked(shape('M-19-18V-4C-19 20 19 20 19-4V-18H9V-4C9 7-9 7-9-4V-18z', `url(#${id}a)`) + shape('M-19-28H-9V-17H-19zM9-28H19V-17H9z', '#eef4f7'), EDGE)}
    ${line('M-15.2-14V-5C-15.2 0-14 3-12 5M12.6-14V-5', '#ffc4b4', 2.6)}
    ${inked(shape('M0-24.6L5-18L0-9.6L-5-18z', '#59e0e8'), 2.8)}${shape('M0-21.4L-2.6-18L0-14z', '#eaffff')}
    ${inked(shape(FIST, `url(#${id}b)`) + line('M-7 5V12.6M0 4.6V12.6M7 5V12.6', INK, 2.4), EDGE)}${line('M-10.6 7.4V10M-3.6 6.6V9.4M3.4 6.6V9.4M10.4 7.4V10', '#d8fffa', 2)}
    ${inked(shape('M-14 14C-8 11.6 2 12 5.4 15C8 18.4 4 21.4 0 20.6C-6 19.6-10 21-14 19.6z', '#4fc0c0'), 2.8)}
    ${inked(shape('M-11 22Q0 25.6 11 22L13 30Q0 33.4-13 30z', '#fff0cf'), 3)}${seam('M-8 27.4Q0 29.4 8 27.4', '#e0762c', 2)}`,

  // A felt boot with a bell on its curled tip, and a wing.
  botasDeFeltro: (id) => `<defs>${down(`${id}a`, ['#a4d06a', '#639c39', '#35621f'])}</defs>
    ${at(1, 5, `${shape(BOOT, `url(#${id}a)`)}${within(`${id}b`, BOOT, line('M-17 21H14C24 19 31 8 31-6', '#24491a', 6) + line('M-8-12C-8-4-9 4-11 10', '#d8f0a4', 3.4))}
    ${inked(shape(BOOT, 'none'), EDGE)}${seam('M5-11C4-3 5 3 9 6.6C5 9 3 12 2 15.4', '#fff4da', 2)}
    ${inked('<circle cx="26" cy="-10.6" r="5" fill="#ffce45"/>', EDGE)}${dot(24.4, -12.2, 1.6, 1.4, '#fffbe0')}
    ${inked(shape('M-16-34H13L12-19L6.6-23L1.4-18L-3.8-23L-9-18L-14.6-22z', '#fff4da'), EDGE)}
    ${inked(shape('M-10 1C-15-10-23-16-32-16C-32-11-30-8-27-6.4C-29.6-6.4-31-6-32-5C-30.4-1-27.6 1-24 1.6C-26 2-27.4 3-28 4C-23 9-15 9-9 5z', '#fff4da'), EDGE)}${line('M-26-11.6C-21-9.6-17-6-14-1.6M-24-3C-20-2.4-17-1-14.6 1', '#d3b27a', 2.2)}`)}`,

  // Thick socks on a clothesline.
  meiasGrossas: (id) => `<defs>${down(`${id}a`, ['#fff8e4', '#f2ddb0', '#c79f66'])}</defs>
    ${cord('M-31-23Q0-17 31-23', '#fff0cf', 2)}
    ${[-1, 1].map((side) => `<g transform="translate(${side * 2.4} 2) scale(${side} 1)">${shape(SOCK, `url(#${id}a)`)}
      ${within(`${id}${side}`, SOCK, line('M-3-7H14M-4 1H14', '#e0762c', 4) + shape('M-6 13C-1 12 4 16 4 26H-6zM17 6C15 12 16 20 20 26H30V6z', '#c4472a') + line('M2-17V-12M6-17V-12M10-17V-12', '#b98f58', 1.8))}
      ${inked(shape(SOCK, 'none') + line('M-1-10.6H12', INK, 2.2), EDGE)}</g>`).join('')}
    ${inked(shape('M-4.6-29H4.6V-14Q4.6-11 2-11V-19H-2V-11Q-4.6-11-4.6-14z', '#e8b06c'), 2.8)}`,

  // A boot on two spools of thread, one of them running out.
  patinsDeCarretel: (id) => `<defs>${down(`${id}a`, ['#8fd8f0', '#3c9fd0', '#1f6296'])}${round(`${id}b`, ['#f6cc92', '#d29150', '#955824'])}</defs>
    ${cord('M-10 25C-18 30-20 20-26 22C-30 23-30 28-31 29', '#e8384f', 2.6, 2.2)}
    ${inked(shape('M-15-27H5C5-19 5-13 9-10C15-6 25-7 26 3Q26 8 21 8H-15Q-18 8-18 4C-15-6-15-16-15-27z', `url(#${id}a)`), EDGE)}
    ${shape('M12-7.6C19-7 25-6 24.6 4.6H14C15 0 14-4 12-7.6z', '#fff4da')}${inked(shape('M-17-29H7V-21H-17z', '#fff4da'), 3)}
    ${line('M0-17L7-14M-.6-11L6-8.4', '#fff', 2.8)}${line('M-11-17C-11-9-12-4-13 1', '#d4f3ff', 3)}
    ${cord('M-18 10H25', '#c98440', 4.4)}
    ${[-10, 16].map((x) => inked(dot(x + 2.6, 19.6, 9, 9, '#955824') + dot(x + 1.4, 19.4, 6.6, 7, '#e8384f') + dot(x - 0.6, 19.6, 9, 9, `url(#${id}b)`), 3) + dot(x - 0.6, 19.6, 3, 3, INK) + line(`M${x - 6} 17C${x - 5} 14.6 ${x - 3.4} 13.4 ${x - 1} 13.2`, '#fff', 2)).join('')}`,

  // A button cut like a clover of four leaves.
  botaoDaSorte: (id) => `<defs>${round(`${id}a`, ['#c9f27e', '#62b83a', '#26701f'])}</defs>
    ${cord('M0-20C-9-34 9-34 0-20', '#ffd98a', 2.6)}
    ${at(0, 3, `${inked([0, 90, 180, 270].map((turn) => at(0, 0, shape(CLOVER, `url(#${id}a)`), turn, 1.08)).join(''), EDGE)}
    ${[0, 90, 180, 270].map((turn) => at(0, 0, shape(CLOVER, `url(#${id}a)`), turn, 1.02)).join('')}
    ${line('M-6-20C-9-18-9.6-14-8-10.6M-20-6.6C-18-9.6-14-9.4-11-8', '#f2ffd0', 2.8)}
    ${inked('<circle r="10.4" fill="#8bd350"/>', 2.6)}
    ${[-1, 1].flatMap((x) => [-1, 1].map((y) => dot(x * 3.7, y * 3.7, 2.5, 2.5, '#1d4a18'))).join('')}${cord('M-3.7-3.7L3.7 3.7M3.7-3.7L-3.7 3.7', '#ffe08a', 1.9, 1)}`, 45)}`,

  // A pocket watch, with a piece of its time already given back.
  relogioDeBolso: (id) => `<defs>${down(`${id}a`, ['#fff0a0', '#f5b833', '#a8650f'])}${round(`${id}b`, ['#fffef6', '#fff3d2', '#e6c88c'])}</defs>
    ${cord('M5-27C14-32 20-25 25-29', '#ffce45', 3, 2.4)}${line('M5-27C14-32 20-25 25-29', '#8a5210', 1.5, 'stroke-dasharray="1.4 3.6"')}
    ${cord('M0-21a4.6 4.6 0 1 1 .1 0', '#ffce45', 2.4, 2.4)}
    ${inked(`<rect x="-4.4" y="-20" width="8.8" height="8" rx="2" fill="#ffce45"/><circle cy="8" r="21" fill="url(#${id}a)"/>`, EDGE)}
    ${line('M-16-1C-13-7-8-10.4-2-11', '#fffbe0', 2.8)}
    ${inked(`<circle cy="8" r="15" fill="url(#${id}b)"/>`, 2.6)}
    ${shape('M0 8V-5.4A13.4 13.4 0 0 1 13.4 8z', '#35bdb6')}${line('M0-3.6V-1.6M0 17.6v2M-11.6 8h2', INK, 2.2)}
    ${line('M0 8V-3M0 8H9', INK, 3)}${dot(0, 8, 2.4, 2.4, '#d63c36')}`,

  // A golden needle that has just gone through.
  agulhaDourada: (id) => `<defs>${across(`${id}a`, ['#fff6bd', '#ffd24a', '#d98a14', '#9a5a0c'])}</defs>
    ${cord('M17-19C31-14 26 0 13-3C0-6-8 6 2 12C10 17 20 13 28 20', '#e8384f', 3.4)}
    ${at(-2, 1, inked(shape('M0 34C-3 22-4.8 4-4.8-18C-4.8-33 4.8-33 4.8-18C4.8 4 3 22 0 34z', `url(#${id}a)`), EDGE) +
      shape('M0-12C-2.4-15-2.4-23 0-25.4C2.4-23 2.4-15 0-12z', '#5b2410') + line('M-1.6-4C-1.8 4-1.4 12-.6 19', '#fffbe0', 2), 45)}
    ${cord('M12.4-20.6C15-21.4 17-20.6 18.4-18.6', '#e8384f', 3.4, 0)}
    ${inked(glint(-19, -18, 9, '#ffd24a'), 2.8)}`,
};

let drawings = 0;

/** The drawing of an item. No two of the page share the names of their colours. */
export function itemArt(id: ItemId): string {
  return `<svg class="item-svg" viewBox="-32 -32 64 64" aria-hidden="true">${DRAWINGS[id](`item${++drawings}`)}</svg>`;
}

const CHALK: Record<ItemPlace, string> = {
  cabeca: `${HAT}${BRIM}`,
  corpo: VEST,
  maos: `${MITT}M-12 18H12V26H-12z`,
  pes: BOOT,
  amuleto: 'M0-10A17 17 0 1 0 .1-10zM-7-10C-9-32 9-32 7-10',
};

/** An empty place: only the chalk marks of what could be there. */
export const placeArt = (place: ItemPlace): string =>
  `<svg class="item-svg empty" viewBox="-32 -32 64 64" aria-hidden="true">${line(CHALK[place], '#96703f', 2.6, 'stroke-dasharray="5 4.4"')}</svg>`;

const BUNDLE = 'M-38 4C-45 20-46 44-41 58C-30 67 30 67 41 58C46 44 45 20 38 4C26-5-26-5-38 4z';
/** One half of the bow, on the right. */
const LOOP = 'M2 0C10-24 30-37 41-28C50-20 44-2 30 3C20 7 8 6 2 0z';
const PETROL = ['#a6fbf3', '#25b9c4', '#0e7085'];
const WINE = ['#ff8d7e', '#cf2d45', '#7a1529'];
/** Cloth, dots, ribbon and the light on it. One that gives more has the cloth of the usual ribbon, and a ribbon of gold. */
const PARCEL_CLOTHS = {
  horde: [['#ffd27a', '#ff9632', '#c9571b'], '#fff4d6', PETROL, '#e2fffb'],
  rei: [['#fff6b8', '#ffd043', '#c98412'], '#fffdf0', WINE, '#ffd0c4'],
  hordeOfLuck: [PETROL, '#eafffb', ['#fff6b0', '#ffd23c', '#b9720c'], '#fffbe2'],
  reiOfLuck: [WINE, '#ffe6a8', ['#fff6b0', '#ffd23c', '#b9720c'], '#fffbe2'],
} as const;

/**
 * The parcel that lies on the field: a soft bundle of dotted cloth with a bow larger than its knot, on a
 * picture as tall as a card. The one of a boss is of golden cloth, with a crown of pins. takes is how many
 * of its items it gives: with 2 or 3 the bow is of gold and has four loops, and a card says how many.
 */
export function parcelArt(royal: boolean, takes = 1): string {
  const id = `item${++drawings}`;
  const lucky = takes > 1;
  const [cloth, dots, ribbon, light] = PARCEL_CLOTHS[lucky ? (royal ? 'reiOfLuck' : 'hordeOfLuck') : royal ? 'rei' : 'horde'];
  const loop = shape(LOOP, `url(#${id}b)`);
  const inside = shape('M9-3C16-17 28-25 35-21C39-16 33-5 25-2C19 0 13 0 9-3z', ribbon[2]);
  const half = inked(loop, 5) + inked(inside, 3) + line('M12-13C17-22 25-28 32-29', light, 3.4);
  const bothSides = (drawing: string) => [1, -1].map((side) => `<g transform="scale(${side} 1)">${drawing}</g>`).join('');
  const pip = (x: number, y: number) => shape(`M${x} ${y - 7}L${x + 5.4} ${y}L${x} ${y + 7}L${x - 5.4} ${y}z`, '#d8324a');
  const card = () =>
    at(28, 42, inked('<rect x="-15" y="-18" width="30" height="36" rx="5" fill="#fff8e6"/>', 4) + (takes > 2 ? pip(-6.5, -8) + pip(6.5, -8) + pip(0, 7.5) : pip(-6, -6) + pip(6, 6)), 9);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -70 100 140"><defs>${down(`${id}a`, [...cloth])}${down(`${id}b`, [...ribbon])}</defs>
    ${shape(BUNDLE, `url(#${id}a)`)}
    ${within(`${id}c`, BUNDLE, `${[[-29, 14], [-20, 34], [-33, 50], [22, 13], [33, 30], [18, 50], [36, 53]].map(([x, y]) => dot(x, y, 5.6, 5.4, dots)).join('')}
      ${line('M-46 60C-28 71 28 71 46 60', cloth[2], 9, 'opacity=".7"')}${line('M-36 9C-41 24-41 38-39 48', '#fff', 5, 'opacity=".5"')}
      ${line('M-9 7C-16 5-22 5-27 7M9 7C16 5 22 5 27 7', cloth[2], 3, 'opacity=".8"')}
      ${line('M0-6V72M-48 38C-24 43 24 43 48 38', INK, 19)}${line('M0-6V72M-48 38C-24 43 24 43 48 38', ribbon[1], 11)}${line('M-3 6V33M-3 45V62M-40 36.6C-28 39-18 40-10 40', light, 2.6)}`)}
    ${inked(shape(BUNDLE, 'none'), 5)}
    ${inked(shape('M-3 2C-16 8-22 18-24 29L-14 24L-9 31C-7 20-2 12 4 5zM3 2C16 8 22 18 24 29L14 24L9 31C7 20 2 12-4 5z', ribbon[1]), 4.6)}${lucky ? card() : ''}
    ${lucky ? bothSides(at(1, -3, half, -46, 0.94)) : ''}${bothSides(half)}
    ${inked(shape('M-9-8C-4-11 4-11 9-8C12-3 12 3 9 8C4 11-4 11-9 8C-12 3-12-3-9-8z', `url(#${id}b)`), 5)}${line('M-5-4C-3-6 0-6.6 3-6', light, 3)}
    ${royal ? inked(shape('M-18-17L-23-40L-10-29L0-46L10-29L23-40L18-17Q0-12-18-17z', '#ffc93c'), 4.6) + line('M-14-21Q0-17 14-21', '#fff3b8', 3.4) + [-23, 0, 23].map((x) => dot(x, x ? -42 : -48, 4, 4, '#d8433a', `stroke="${INK}" stroke-width="3"`)).join('') : ''}</svg>`;
}

const HORSESHOE = 'M-35-13V25A35 35 0 0 0 35 25V-13H13V25A13 13 0 0 1-13 25V-13z';

/** The golden magnet of the sewing box: it stands on its curve, with the pins that it caught on its two ends. */
export function magnetArt(): string {
  const id = `item${++drawings}`;
  const pin = (x: number, turn: number, long: number, color: string) =>
    at(x, -28, line(`M0 0V${-long}`, INK, 6.4) + line(`M0 0V${-long}`, '#eef3f6', 2.4) + dot(0, -long, 6.4, 6.4, color, `stroke="${INK}" stroke-width="4"`) + dot(-2, -long - 2, 1.8, 1.8, '#fff'), turn);
  const end = (x: number) => inked(`<rect x="${x}" y="-31" width="22" height="20" rx="3" fill="url(#${id}b)"/>`, 5);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -70 100 140"><defs>${across(`${id}a`, ['#c67f12', '#fff0a0', '#ffd040', '#f0a821', '#ffdc5e', '#a8650c'])}${across(`${id}b`, STEEL)}</defs>
    ${pin(-31, -26, 20, '#e0475a')}${pin(-17, 15, 24, '#25b9c4')}${pin(-25, -5, 31, '#fff1cf')}${pin(17, -14, 23, '#ff9632')}${pin(31, 24, 21, '#8f62bd')}${pin(25, 6, 31, '#e0475a')}
    ${shape(HORSESHOE, `url(#${id}a)`)}
    ${within(`${id}c`, HORSESHOE, `${line('M-24-14V25A24 24 0 0 0-6 48', '#fffbe0', 5, 'opacity=".8"')}${line('M-38 34A38 38 0 0 0 38 34', '#a8620a', 10, 'opacity=".45"')}
      ${line('M20 4L28 0M21 10L26 7.500M-20 50L-14 53', '#a8620a', 2.6, 'opacity=".75"')}`)}
    ${inked(shape(HORSESHOE, 'none'), 5)}${end(-35)}${end(13)}</svg>`;
}

/**
 * What lies on the field until the hero fetches it, one drawing for each: the parcels, of the horde and of a boss,
 * that give 1, 2 or 3 items, and the golden magnet.
 */
export const FETCHED: (() => string)[] = [...[false, true].flatMap((royal) => [1, 2, 3].map((takes) => () => parcelArt(royal, takes))), magnetArt];
/** Which of them a drop is. */
export const fetchedOf = ({ kind, value, takes = 1 }: Pick<Drop, 'kind' | 'value' | 'takes'>): number =>
  kind === 'imaDourado' ? FETCHED.length - 1 : (value > 0 ? 3 : 0) + takes - 1;
