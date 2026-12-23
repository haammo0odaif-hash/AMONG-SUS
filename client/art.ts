import { COLORS } from '../shared/constants.ts';
import type { Look } from '../shared/types.ts';

export const INK = '#0c1130', WHITE = '#f3f6ff', STEEL = '#8d9bc0', DARK = '#3a4468', NAVY = '#16225c', SKY = '#4cc3ff', YELLOW = '#ffc928', RED = '#ef3e4a', GREEN = '#35c759', BLUE = '#2f6bff', ORANGE = '#ff8a24',
  PURPLE = '#8b4be8', PINK = '#ff6fbd', SLIME = '#86e04f', BROWN = '#8a5a34', GOLD = '#ffcf3a';

/** One shape: an SVG path, its color, where it goes (x, y, degrees), and the width of its dark outline. 0 is for shine and shade. */
export type Part = [d: string, fill: string, at?: [number, number, number?] | null, line?: number];

export const circle = (x: number, y: number, r: number) => oval(x, y, r, r);
export const oval = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
export const box = (x: number, y: number, w: number, h: number, r = 0) =>
  r ? `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
export const star = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r * 0.48 : r; return `${(x + Math.cos(a) * d).toFixed(1)} ${(y + Math.sin(a) * d).toFixed(1)}`; }).join('L')}Z`;

/** Mixes a color towards black (by < 0) or white (by > 0). */
export function shade(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16), to = by < 0 ? 0 : 255;
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (to - c) * Math.abs(by)).toString(16).padStart(2, '0')).join('')}`;
}
const SHINE = 'rgba(255,255,255,.75)', GLOW = 'rgba(255,255,255,.28)', DIM = 'rgba(8,12,44,.2)';

// ---- Hats. They sit on the helmet: (0, 0) is the middle of the brow, about 48 units wide ----
export const HAT_ART: Part[][] = [
  [],
  [['M-21 5L-25-19L-12-8L0-26L12-8L25-19L21 5Q0 11-21 5Z', GOLD], [circle(-12, 0, 3.2), RED, null, 1], [circle(0, 1, 3.8), SKY, null, 1], [circle(12, 0, 3.2), RED, null, 1], ['M-20-10L-18 2L-14 3L-13-3Z', GLOW, null, 0]],
  [['M-33 3Q0-10 33 3Q36 11 27 11Q0 3-27 11Q-36 11-33 3Z', '#4d2ba8'], ['M-20 2Q-13-20-7-40Q-1-55 14-47Q8-43 9-36Q14-16 20 2Q0-6-20 2Z', '#6a40d8'], ['M-19-3Q0-10 18.500-3L20 2Q0-6-20 2Z', GOLD, null, 1.5], [star(-2, -20, 6), GOLD, null, 1], [star(7, -31, 3.5), GOLD, null, 1]],
  [['M-24 5C-26-16-14-25 0-25S25-17 24 5Q0-2-24 5Z', RED], ['M8 0Q28-4 42 6Q43 11 34 11Q20 4 4 7Z', '#c92a37'], ['M-6-25Q-8-10-7 1.500L4 2Q6-12 5-25Z', WHITE, null, 1.5], [circle(0, -25, 3), WHITE, null, 1.5]],
  [['M-29 18C-34-30 34-30 29 18L22 16C25-19-25-19-22 16Z', '#39406b'], [box(-35, 8, 14, 24, 6), SKY], [box(21, 8, 14, 24, 6), SKY], [box(-32, 13, 4, 12, 2) + box(24, 13, 4, 12, 2), SHINE, null, 0]],
  [['M6 4Q16 12 30 6Q22-2 10-2Z', '#2f9e4f'], [[0, 1, 2, 3, 4].map((i) => circle(14 + Math.cos(i * 1.257 - 1.57) * 9, -9 + Math.sin(i * 1.257 - 1.57) * 9, 7.5)).join(''), PINK], [[0, 1, 2, 3, 4].map((i) => circle(14 + Math.cos(i * 1.257 - 1.57) * 8, -9 + Math.sin(i * 1.257 - 1.57) * 8, 5.5)).join(''), '#ff94d0', null, 0], [circle(14, -9, 5.5), GOLD, null, 1.5]],
  [['M-17 4L-1-42L17 4Q0 9-17 4Z', SKY], ['M-13.500-6L10-11L14-3L-16 3Z', PINK, null, 0], ['M-8-22L5-25L8-17L-11-13Z', GOLD, null, 0], [circle(-1, -43, 6.5), GOLD]],
  [['M-17 1L-20-34Q0-41 20-34L17 1Z', '#2a3054'], ['M-18-12Q0-6 18-12L17.500-3Q0 3-17.500-3Z', RED, null, 1.5], ['M-31 0Q0-8 31 0Q33 8 26 8Q0 1-26 8Q-33 8-31 0Z', '#2a3054'], ['M-15-31L-13-14L-8-13L-9-32Z', GLOW, null, 0]],
  [['M-23 5C-24-14-14-22 0-22S24-14 23 5Q0 10-23 5Z', BLUE], ['M-8 7C-9-11-4-20 0-22C4-20 9-11 8 7Z', GOLD, null, 1.5], [box(-2, -32, 4, 11), STEEL], ['M0-32C-9-42-28-39-29-32C-20-27-8-27 0-32C9-37 20-37 29-32C28-25 9-22 0-32Z', RED]],
  [['M-19 3C-37-2-34-26-17-25C-14-42 14-42 17-25C34-26 37-2 19 3Q0 8-19 3Z', WHITE], [box(-19, -5, 38, 12, 4), WHITE], ['M-8-24Q-10-14-7-7M8-24Q10-14 7-7', 'none', null, 1.5]],
  [['M-17-3C-20-22-17-32-9-32Q0-24 9-32C17-32 20-22 17-3Z', '#a8692f'], ['M-17-10Q0-5 17-10L17-3Q0 2-17-3Z', '#5b3618', null, 1.5], ['M-41-8C-31 2-20-1 0-1S31 2 41-8C41 8 24 11 0 9S-41 8-41-8Z', '#a8692f']],
  [[circle(0, -31, 9), WHITE], ['M-24 3C-25-17-14-28 0-28S25-17 24 3Z', GREEN], ['M-23-9L-15-17L-7-9L0-17L7-9L15-17L23-9L22-3L15-10L7-3L0-10L-7-3L-15-10L-22-3Z', WHITE, null, 0], [box(-27, -4, 54, 12, 5), WHITE]],
  [['M-20 2C-28-20-25-46-14-46S-4-22-6 0Z', WHITE], ['M-16-4C-21-20-19-38-14-38S-9-20-10-5Z', PINK, null, 0], ['M20 2C28-20 25-46 14-46S4-22 6 0Z', WHITE], ['M16-4C21-20 19-38 14-38S9-20 10-5Z', PINK, null, 0]],
  [['M-24-22a24 8 0 1 0 48 0a24 8 0 1 0-48 0ZM-16-22a16 4 0 1 1 32 0a16 4 0 1 1-32 0Z', GOLD], ['M-19-25Q-10-28 0-28', 'none', null, 0]],
  [['M-11-4L-19-32M11-4L19-32', 'none', null, 4], ['M-25 7Q0-12 25 7L23 11Q0-5-23 11Z', '#39406b'], [circle(-20, -35, 8), PINK], [circle(20, -35, 8), PINK], [circle(-23, -38, 2.5) + circle(17, -38, 2.5), SHINE, null, 0]],
  [['M-23 3C-24-17-13-26 0-26S24-17 23 3Z', GOLD], ['M-6-26Q-7-10-6 2H6Q7-10 6-26Q0-30-6-26Z', '#ffe07a', null, 1.5], ['M-30 2Q0-6 30 2Q32 10 25 10Q0 3-25 10Q-32 10-30 2Z', '#f2ab18'], [circle(0, -10, 7), STEEL], [circle(0, -10, 4), WHITE, null, 1]],
];

// ---- Suits, drawn over the plain body. (0, 0) is between the boots ----
const BODY = 'M-17-46Q0-52 17-46Q23-30 19-14Q0-8-19-14Q-23-30-17-46Z';
/** `whole` adds the body, to show a suit on its own. */
export const suit = (skin: number, c: string, whole = false): Part[] => [...(whole ? ([[BODY, c]] satisfies Part[]) : []), ...([

  [[box(-7, -41, 18, 14, 3), WHITE, null, 2], [circle(-2, -36, 1.8), RED, null, 0], [circle(3, -36, 1.8), GOLD, null, 0], [circle(8, -36, 1.8), GREEN, null, 0], [box(-3.5, -32.5, 11, 2.6, 1), SKY, null, 0]],
  [['M-17-45L-19-37L-9-41ZM17-45L20-37L10-41Z', GOLD, null, 1.5], ['M0-47L4-46L5-15L-1-15Z', GOLD, null, 1.5], [circle(-7, -36, 2.2) + circle(-8, -28, 2.2) + circle(11, -36, 2.2) + circle(12, -28, 2.2), GOLD, null, 1]],
  [['M-11-34H15L18-14Q0-9-16-14Z', '#4b72b8', null, 2], ['M-11-34L-13-46L-8-47L-6-34ZM15-34L15-46L11-47L10-34Z', '#4b72b8', null, 1.5], [box(-4, -30, 13, 9, 2), '#6f95d8', null, 1.5], ['M-1-31V-25M4-31V-26', 'none', null, 1.8]],
  [['M-17-46L-3-47L-4-13Q-13-12-20-15Q-22-30-17-46Z', WHITE, null, 2], ['M17-46L7-47L8-13Q14-13 19-15Q22-30 17-46Z', WHITE, null, 2], [box(-14, -29, 7, 7, 1), '#d5ddf2', null, 1.2], ['M-12-30V-34', 'none', null, 2]],
  [['M-17-46L-6-48L14-13Q9-12 1-12Z', WHITE, null, 0], [circle(5, -33, 7.5), WHITE, null, 1.8], ['M2.500-36.500H8V-34L5-28.500H2.500L5-34H2.500Z', INK, null, 0]],
  [['M-17-47L12-14L18-15L-10-49Z', BROWN, null, 1.5], [box(6, -38, 9, 9, 2), '#b98247', null, 1.5], [box(-15, -28, 9, 8, 2), '#b98247', null, 1.5], ['M-16-47Q0-39 17-47L14-41Q0-34-13-41Z', '#e4483a', null, 1.5]],
  [['M-18-46Q0-36 18-46L20-38Q0-27-20-38Z', WHITE, null, 1.8], [circle(-12, -38, 1.5) + circle(-4, -35, 1.5) + circle(5, -35, 1.5) + circle(13, -38, 1.5), INK, null, 0], [star(1, -23, 6.5), GOLD, null, 1.5]],
  [[star(1, -30, 11.5), shade(c, 0.55), null, 2]],
] satisfies Part[][])[skin]];

// ---- Visors, in front of the face. (0, 0) is the middle of the window ----
export const VISOR_ART: Part[][] = [
  [],
  [[oval(0, 0, 18, 16), '#f2ac20', null, 0], ['M-18 0A18 16 0 0 1 18 0Q0-8-18 0Z', '#ffe08a', null, 0], ['M-9 7L4-13H9L-4 9Z', GLOW, null, 0]],
  [['M-16-5H17L15 4Q10 8 4 4L1-1L-2 4Q-9 8-14 4Z', '#1b2142', null, 1.5], ['M-12-3H-6L-9 2ZM5-3H11L8 2Z', GLOW, null, 0]],
  [['M-18-5H18V3H-18Z', BROWN, null, 1.2], [circle(-6, -1, 7.5) + circle(8, -1, 7.5), GOLD, null, 1.5], [circle(-6, -1, 5) + circle(8, -1, 5), '#8fe3ff', null, 1], [circle(-8, -3, 1.6) + circle(6, -3, 1.6), SHINE, null, 0]],
  [[star(-6, -1, 9), GOLD, null, 1.5], [star(8, -1, 9), GOLD, null, 1.5], [circle(-6, 0, 2.4) + circle(8, 0, 2.4), '#1b2142', null, 0]],
  [[oval(0, 0, 18, 16), 'rgba(46,214,110,.62)', null, 0], ['M-14-3H14M0-14V14', 'none', null, 0.8], [circle(0, 0, 6), 'rgba(214,255,226,.5)', null, 1]],
  [['M-6 6C-17-2-13-10-9-9C-7-9-6-7-6-6C-6-7-5-9-3-9C1-10 5-2-6 6Z', RED, null, 1.2], ['M8 6C-3-2 1-10 5-9C7-9 8-7 8-6C8-7 9-9 11-9C15-10 19-2 8 6Z', RED, null, 1.2]],
  [['M-17-8L18-3', 'none', null, 2], ['M2-6Q9-9 15-4Q15 5 9 6Q3 5 2-6Z', '#1b2142', null, 1.2]],
];

// ---- Pets, about 40 units wide, standing on (0, 0) ----
export const PET_ART: Part[][] = [
  [],
  [['M-19-19Q-28-26-23-32Q-17-29-14-21Z', GOLD], [box(-14, -9, 7, 9, 2) + box(5, -9, 7, 9, 2), STEEL], [box(-18, -23, 32, 16, 7), WHITE], ['M4-36Q2-45 9-44L13-36ZM22-36Q26-44 19-45L16-37Z', STEEL], [box(0, -39, 27, 21, 9), WHITE], [box(6, -34, 19, 11, 5), '#1b2142', null, 1.5], [circle(12, -29, 2.2) + circle(20, -29, 2.2), SKY, null, 0]],
  [['M-20-3C-23-25-12-34 0-34S23-25 20-3Q15 2 10-2Q5 2 0-2Q-5 2-10-2Q-15 2-20-3Z', SLIME], [circle(-6, -18, 5) + circle(8, -18, 5), WHITE, null, 1.5], [circle(-5, -17, 2.4) + circle(9, -17, 2.4), INK, null, 0], ['M-4-9Q1-5 6-9', 'none', null, 2], ['M-14-24Q-10-30-4-30', 'none', null, 0]],
  [['M-11-30C-11-45 11-45 11-30Z', '#9fe8ff'], [circle(-3, -34, 1.7) + circle(4, -34, 1.7), INK, null, 0], ['M-25-22C-22-33 22-33 25-22C22-14-22-14-25-22Z', PURPLE], [circle(-14, -22, 2.6) + circle(0, -20, 2.6) + circle(14, -22, 2.6), GOLD, null, 1], ['M-9-13L-14-1H14L9-13Z', 'rgba(255,233,120,.4)', null, 0]],
  [['M-18-2L-22-14L-13-27L3-30L18-22L21-9L15-1Z', '#a3adc6'], [circle(-9, -19, 3.5) + circle(12, -9, 3), '#7c87a6', null, 0], [circle(-4, -13, 3) + circle(8, -14, 3), WHITE, null, 1.2], [circle(-3, -12.5, 1.5) + circle(9, -13.5, 1.5), INK, null, 0], ['M0-6Q3-3 6-6', 'none', null, 1.8]],
  [['M14-8C27-10 28-26 21-30C22-20 16-16 10-14Z', '#5b4a9e'], [box(-13, -9, 6, 9, 2) + box(5, -9, 6, 9, 2), '#5b4a9e'], [box(-16, -21, 31, 15, 7), '#7461c4'], ['M-22-33L-24-45L-13-38ZM-4-38L6-45L5-33Z', '#7461c4'], [oval(-9, -29, 15, 12), '#7461c4'], [oval(-14, -30, 3, 4) + oval(-4, -30, 3, 4), SLIME, null, 1], [box(-14.6, -33, 1.4, 6) + box(-4.6, -33, 1.4, 6), INK, null, 0], ['M-10.500-24H-7.500L-9-22.500Z', PINK, null, 0]],
  [[star(0, -20, 21), GOLD], [circle(-5, -20, 2) + circle(5, -20, 2), INK, null, 0], ['M-4-14Q0-10 4-14', 'none', null, 1.8], ['M-3-34L-7-24L-11-23Z', SHINE, null, 0]],
];

// ---- Astronauts, about 100 units tall, standing on (0, 0) and turned a little to the right ----
const FACES = ['#f7cfa6', '#c98d5e', '#8d5b3b', '#ffdfc0', '#a87048'];
const WINDOW: [number, number] = [4, -66];

/** One leg with its boot. Drawn apart from the rest, so the walk animation can move it. */
export const leg = (color: number): Part[] => [['M-6.500-17H5.500L6.500-4H-7.500Z', shade(COLORS[color].hex, -0.24)], ['M-7.500-8H5Q8-8 8.500-5Q12-4 12-0.500Q12 3 8.500 3H-6.500Q-9.500 3-9 0Z', WHITE, null, 2], ['M-9 0H12Q12 3 8.500 3H-6.500Q-9.500 3-9 0Z', STEEL, null, 1]];

/** Everything but the legs. */
export function astronaut({ color, hat, skin, visor }: Look, alien = false): Part[] {
  const c = COLORS[color].hex, dark = shade(c, -0.24), glove = alien ? SLIME : WHITE, at = WINDOW;
  const face: Part[] = alien
    ? [[oval(0, 1, 17, 15), '#0f3a2a', null, 0], [oval(0, 2, 14.5, 13), SLIME, null, 1.2], [oval(-6, 0, 4.5, 6.5), INK, [0, 0, -14], 0], [oval(6.5, 0, 4.5, 6.5), INK, [0, 0, 14], 0], [circle(-7, -3, 1.4) + circle(6, -3, 1.4), WHITE, null, 0], ['M-7 9Q0 14 8 9Q0 11-7 9Z', INK, null, 0.8], ['M-3 10L-1.500 13.500L0 10.600ZM3 10.600L4.500 13L6 10Z', WHITE, null, 0]]
    : [[oval(0, 4, 13.5, 12), FACES[color % FACES.length], null, 0], [oval(-5, 1, 2.1, 3) + oval(7, 1, 2.1, 3), INK, null, 0], [oval(-9, 7, 2.6, 1.6) + oval(11, 7, 2.6, 1.6), 'rgba(240,90,90,.35)', null, 0], ['M-2 8Q1 11.500 5 8', 'none', null, 1.6], ...VISOR_ART[visor]];
  return [
    [box(-27, -50, 19, 32, 7), STEEL], [box(-24, -55, 9, 7, 3), DARK], [box(-24, -45, 4, 20, 2), GLOW, null, 0],
    ['M13-44C23-43 28-33 27-24L18-22C18-29 16-34 11-37Z', dark], [circle(23, -21, 6), glove],
    [BODY, c], ['M-17-46Q-23-30-19-14Q-12-11-5-11Q-14-26-9-48Z', DIM, null, 0],
    ...suit(skin, c),
    ['M-19.500-20Q0-13.500 20-20L19-14Q0-8-19-14Z', dark, null, 2],
    ['M-13-45C-24-43-29-32-27-23L-18-21C-18-28-16-33-10-37Z', shade(c, -0.1)], [circle(-23, -20, 6), glove],
    ['M-15-48Q0-41 16-48L15-43Q0-36-14-43Z', WHITE, null, 2],
    ...(alien ? ([['M-8-90L-15-111M9-90L17-110', 'none', null, 4.5], [circle(-16, -113, 5.5), SLIME], [circle(18, -112, 5.5), SLIME]] satisfies Part[]) : []),
    [circle(0, -67, 26), c], ['M0-41A26 26 0 0 1-17-87A30 30 0 0 0-2-43Z', DIM, null, 0], ['M-13-86Q-4-92 6-91Q-5-88-10-82Z', GLOW, null, 0],
    [circle(-24, -66, 6), STEEL, null, 2.5], [circle(-24, -66, 2.4), RED, null, 0],
    [oval(...at, 20.5, 18.5), WHITE, null, 2], [oval(...at, 17, 15), '#bdeaff', null, 1.5],
    ...face.map(([d, f, move, line]): Part => [d, f, [at[0] + (move?.[0] ?? 0), at[1] + (move?.[1] ?? 0), move?.[2] ?? 0], line]),
    ['M-12-4Q-9-11-1-12L1-9.500Q-7-8-9.500-2Z', SHINE, at, 0], ['M13 5Q11 9 7 10.500L8 8.500Q10.500 7 11.500 4Z', SHINE, at, 0],
    ...(alien ? [] : HAT_ART[hat].map(([d, f, , line]): Part => [d, f, [0, -82], line])),
  ];
}
/** With both legs, for menus and other still pictures. */
export const standing = (look: Look, alien = false): Part[] => [...[-10, 10].flatMap((x) => leg(look.color).map(([d, f, , line]): Part => [d, f, [x, 0], line])), ...astronaut(look, alien)];

/** What is left of somebody the alien got: an empty suit on the floor. */
export function emptySuit({ color, hat }: Look): Part[] {
  const c = COLORS[color].hex, dark = shade(c, -0.24);
  return [
    ['M-46 2Q-50-14-36-17L-14-20Q-6-8-14 3Z', STEEL], ['M-40-2Q-60-2-61 5Q-60 11-40 8Z', dark], [circle(-61, 5, 6), WHITE],
    ['M-16-24Q8-30 26-22Q32-10 27 6Q6 12-16 7Q-22-8-16-24Z', c], ['M-16 7Q-20-2-18-10Q0 2 27 0L27 6Q6 12-16 7Z', DIM, null, 0], [box(-2, -16, 14, 12, 3), WHITE, null, 2],
    ['M24-20Q46-24 55-16Q58-10 52-8Q40-12 28-8ZM25 5Q44 12 56 7Q60 2 54-2Q42 0 28-4Z', dark], [box(52, -20, 12, 14, 4) + box(53, -3, 12, 14, 4), STEEL],
    [circle(-32, -19, 24), c], [oval(-35, -20, 18, 16.5), WHITE, null, 2], [oval(-35, -20, 15, 13.5), '#10183f', null, 1.5], ['M-45-24Q-42-31-34-32L-32-29Q-40-28-42-22Z', GLOW, null, 0], ['M-30-16L-26-19M-28-12L-23-13', 'none', null, 0],
    ...HAT_ART[hat].map(([d, f, , line]): Part => [d, f, [-50, -36, -62], line]),
  ];
}

// ---- Icons, on a grid from -24 to 24: buttons, task lists and the machines on the map ----
export const ICONS = {
  // actions
  use: [['M-7-18Q-3-23 1-18V-3L14 1Q18 3 17 8L13 20H-7L-16 8Q-16 3-11 4L-7 8Z', WHITE]],
  kill: [['M-17-3Q-18-21 0-21T17-3Q17 5 11 8V16Q0 21-11 16V8Q-17 5-17-3Z', WHITE], [circle(-7, -3, 5) + circle(7, -3, 5), INK, null, 0], ['M0 3L3 8H-3Z', INK, null, 0], ['M-4 13V18M4 13V18', 'none', null, 2]],
  report: [['M-11 5L-3 8V20H-10Z', STEEL], ['M-20-6L9-18V17L-20 6Z', WHITE], ['M9-18V17L15 14V-15Z', RED], ['M18-9Q25 0 18 9', 'none', null, 3]],
  sabotage: [['M6-23L-14 4H-2L-6 23L15-7H2Z', YELLOW]],
  vent: [[box(-20, -17, 40, 34, 5), '#c23446'], [box(-14, -11, 28, 5, 2) + box(-14, -2.5, 28, 5, 2) + box(-14, 6, 28, 5, 2), INK, null, 0]],
  map: [['M-21-13L-7-18V14L-21 19Z', WHITE], ['M-7-18L7-13V19L-7 14Z', '#b9c6ea'], ['M7-13L21-18V14L7 19Z', WHITE], [circle(1, 0, 4.5), RED, null, 1.5]],
  chat: [['M-20-16H20Q23-16 23-12V7Q23 11 20 11H0L-11 20V11H-20Q-23 11-23 7V-12Q-23-16-20-16Z', WHITE], [circle(-9, -2, 3) + circle(0, -2, 3) + circle(9, -2, 3), BLUE, null, 0]],
  // abilities
  shield: [['M0-21L18-14Q18 11 0 22Q-18 11-18-14Z', SKY], ['M0-21L18-14Q18 11 0 22Z', '#2f9be0', null, 0], ['M-8 0L-2 6L9-7', 'none', null, 0]],
  track: [[circle(0, 0, 19), WHITE], [circle(0, 0, 12), RED, null, 2], [circle(0, 0, 5), WHITE, null, 2], ['M0-24V-15M0 24V15M-24 0H-15M24 0H15', 'none', null, 3.5]],
  shift: [[oval(-9, 0, 11, 14), RED], [oval(10, 0, 11, 14), GREEN], ['M-9-21Q2-27 12-20L15-24L17-12L6-14L9-17Q2-21-6-17Z', WHITE, null, 1.8], ['M9 21Q-2 27-12 20L-15 24L-17 12L-6 14L-9 17Q-2 21 6 17Z', WHITE, null, 1.8]],
  vanish: [['M-15 18V-4C-15-26 15-26 15-4V18L8 13L0 19L-8 13Z', 'rgba(190,215,255,.75)'], [circle(-5, -5, 3) + circle(6, -5, 3), INK, null, 0]],
  inspect: [['M8 5L20 17L15 22L3 10Z', BROWN], [circle(-4, -6, 14), GOLD], [circle(-4, -6, 9.5), '#c7efff', null, 2], ['M-10-8Q-8-13-3-13', 'none', null, 0]],
  vitals: [['M0 19C-29-1-20-20-9-19C-4-19 0-15 0-11C0-15 4-19 9-19C20-20 29-1 0 19Z', RED], ['M-19 0H-7L-3-8L3 8L7 0H19', 'none', null, 3]],
  // tasks
  wiring: [[box(-20, -19, 40, 38, 5), DARK], ['M-20-10C-4-10 4 0 20 0V6C2 6-6-4-20-4Z', RED, null, 1.5], ['M-20 8C-4 8 4-11 20-11V-5C6-5-2 14-20 14Z', YELLOW, null, 1.5]],
  download: [[box(-20, 9, 40, 11, 4), STEEL], ['M-6-20H6V-6H15L0 9L-15-6H-6Z', SKY]],
  upload: [[box(-20, 9, 40, 11, 4), STEEL], ['M-6 6H6V-6H15L0-21L-15-6H-6Z', GREEN]],
  fuel: [[box(-15, -12, 27, 32, 4), ORANGE], [box(-9, -20, 15, 9, 2), DARK], ['M12-14L21-20L23-15L12-6Z', DARK], ['M-2-6C5 2 6 6 5 9C4 15-8 15-9 9C-10 6-8 2-2-6Z', WHITE, null, 1.5]],
  filters: [[box(-20, -18, 40, 36, 5), STEEL], ['M-13-12V12M-6-12V12M1-12V12M8-12V12M14-12V12', 'none', null, 3], ['M-20 5Q-6-3 4 7T20 5V18H-20Z', SLIME, null, 2]],
  align: [[circle(0, 0, 20), DARK], [circle(0, 0, 13), ORANGE, null, 2], [circle(0, 0, 6), GOLD, null, 1.5], ['M-23 0H-14M23 0H14M0-23V-14M0 23V14', 'none', null, 3.5]],
  scan: [[box(-19, 12, 38, 9, 4), STEEL], [circle(0, -13, 6.5), SKY], ['M-10 10Q-11-5 0-5T10 10Z', SKY], [box(-20, -3, 40, 4, 2), GREEN, null, 2]],
  electrical: [[box(-17, -21, 34, 42, 5), YELLOW], ['M4-14L-9 3H-1L-4 15L9-4H1Z', INK, null, 0]],
  unlock: [['M-10-3V-10C-10-24 10-24 10-10', 'none', null, 6], [box(-16, -4, 32, 25, 5), GOLD], [circle(0, 6, 4), INK, null, 0], [box(-1.7, 6, 3.4, 9), INK, null, 0]],
  cables: [[box(-22, -8, 13, 16, 3), DARK], [box(9, -8, 13, 16, 3), DARK], ['M-10-5H-5Q3-5 3 2Q3 6 7 6H10V12H5Q-3 12-3 5Q-3 1-6 1H-10Z', PURPLE, null, 2]],
  // sabotage and security
  lights: [[circle(0, -6, 15), YELLOW], [box(-8, 8, 16, 12, 3), STEEL], ['M-5-3L0 3L5-3M0 3V8', 'none', null, 2]],
  reactor: [[circle(0, 0, 20), RED], ['M0 0L-9-16A18 18 0 0 1 9-16ZM0 0L18 0A18 18 0 0 1 9 16ZM0 0L-9 16A18 18 0 0 1-18 0Z', YELLOW, null, 1.5], [circle(0, 0, 5), INK, null, 0]],
  oxygen: [[circle(-8, -1, 12), SKY], [circle(10, 3, 8), SKY], [circle(4, -13, 5), SKY], [circle(-11, -5, 3) + circle(8, 0, 2), SHINE, null, 0]],
  comms: [[circle(0, 14, 5), WHITE], ['M-9 6Q0-3 9 6L13 2Q0-11-13 2Z', WHITE, null, 2], ['M-17-3Q0-19 17-3L21-7Q0-27-21-7Z', WHITE, null, 2]],
  doors: [[box(-20, -19, 40, 38, 4), DARK], [box(-16, -15, 15, 30, 2), SKY, null, 2], [box(1, -15, 15, 30, 2), SKY, null, 2], [box(-5, -3, 2, 6) + box(3, -3, 2, 6), INK, null, 0]],
  cameras: [['M-16 20L-8 6L-2 10L-6 20Z', STEEL], ['M-20-15L12-19L15 0L-16 8Z', WHITE], [circle(17, -9, 7), SKY], [circle(-10, -5, 3), RED, null, 1]],
  radar: [[circle(0, 0, 20), '#0f4a3a'], ['M0 0L14-14A20 20 0 0 1 20 0Z', '#4fe38f', null, 0], ['M-20 0H20M0-20V20', 'none', null, 1.2], [circle(-8, 7, 3) + circle(9, 10, 2.5), WHITE, null, 0]],
  button: [[box(-20, 5, 40, 14, 5), STEEL], ['M-14 7C-14-15 14-15 14 7Z', RED], ['M-8-3Q-5-8 0-8', 'none', null, 0]],
  melt: [['M-17-4Q-17-20 0-20T17-4V4Q17 12 12 12Q8 12 8 17Q8 21 4 21T0 16Q0 12-4 12T-8 9Q-8 5-12 5T-17 0Z', SLIME], [circle(-6, -7, 4) + circle(6, -7, 4), INK, null, 0]],
  siren: [[box(-19, 8, 38, 11, 4), STEEL], ['M-13 9V-3C-13-20 13-20 13-3V9Z', RED], ['M-7 4V-3Q-6-9-1-10', 'none', null, 0], ['M-22-9L-17-7M22-9L17-7M-14-21L-11-17M14-21L11-17', 'none', null, 3]],
  // menus
  play: [['M-12-18L18 0L-12 18Z', INK]],
  shirt: [['M-9-17Q0-9 9-17L22-9L16 2L11-1V18H-11V-1L-16 2L-22-9Z', WHITE]],
  drop: [['M0-22C12-6 17 0 17 7A17 15 0 0 1-17 7C-17 0-12-6 0-22Z', SKY], ['M-10 7Q-9 14-2 16', 'none', null, 0]],
  paw: [[oval(0, 9, 12, 10), WHITE], [oval(-15, -4, 5.5, 7) + oval(15, -4, 5.5, 7) + oval(-6, -14, 5.5, 7) + oval(6, -14, 5.5, 7), WHITE]],
  gear: [[`M${Array.from({ length: 32 }, (_, i) => { const a = (i - 0.5) * (Math.PI / 16), r = i % 4 < 2 ? 21 : 15; return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join('L')}Z`, WHITE], [circle(0, 0, 7), NAVY, null, 2]],
  book: [['M0-12C-8-19-18-17-22-15V15C-17 13-8 12 0 18C8 12 17 13 22 15V-15C18-17 8-19 0-12Z', WHITE], ['M0-12V18', 'none', null, 2.5]],
  info: [[circle(0, 0, 20), WHITE], [circle(0, -9, 3.2), NAVY, null, 0], [box(-3, -3, 6, 15, 2), NAVY, null, 0]],
  people: [[circle(0, -9, 9), WHITE], ['M-17 19Q-17 2 0 2T17 19Z', WHITE]],
  copy: [[box(-15, -19, 23, 28, 4), '#b9c6ea'], [box(-7, -10, 23, 29, 4), WHITE], ['M-2-2H10M-2 5H10M-2 12H6', 'none', null, 2.2]],
  crown: [['M-20 13L-23-12L-10-1L0-18L10-1L23-12L20 13Z', GOLD]],
  check: [['M-19 1L-11-8L-4 1L13-17L21-9L-4 17Z', GREEN]],
  cross: [['M-17-10L-10-17L0-7L10-17L17-10L7 0L17 10L10 17L0 7L-10 17L-17 10L-7 0Z', WHITE]],
  no: [['M-17-10L-10-17L0-7L10-17L17-10L7 0L17 10L10 17L0 7L-10 17L-17 10L-7 0Z', RED]],
  back: [['M-21 0L-3-18V-7H20V7H-3V18Z', WHITE]],
  music: [['M-6-19L17-23V10', 'none', null, 4.5], ['M-6-19L17-23V-14L-6-10Z', WHITE], [oval(-11, 14, 7, 5.5), WHITE], [oval(12, 10, 7, 5.5), WHITE]],
  sound: [['M-21-7H-11L1-17V17L-11 7H-21Z', WHITE], ['M6-9Q12 0 6 9L9 12Q18 0 9-12Z', WHITE, null, 2], ['M13-15Q23 0 13 15L16 18Q29 0 16-18Z', WHITE, null, 2]],
  globe: [[circle(0, 0, 19), SKY], ['M-19 0H19M0-19Q-13 0 0 19Q13 0 0-19', 'none', null, 2]],
  lock: [['M-9-3V-9C-9-22 9-22 9-9V-3', 'none', null, 5], [box(-15, -4, 30, 24, 5), WHITE], [circle(0, 7, 3.5), NAVY, null, 0]],
  hide: [['M-22 1Q0-22 22 1Q0 21-22 1Z', WHITE], [circle(0, 0, 8.5), SKY, null, 2], [circle(0, 0, 3.8), INK, null, 0], ['M-17 18L17-18', 'none', null, 4]],
  seek: [['M-22 1Q0-22 22 1Q0 21-22 1Z', WHITE], [circle(0, 0, 8.5), RED, null, 2], [circle(0, 0, 3.8), INK, null, 0]],
  megaphone: [['M-11 5L-3 8V20H-10Z', STEEL], ['M-20-6L9-18V17L-20 6Z', WHITE], ['M9-18V17L15 14V-15Z', RED]],
  ghost: [['M-15 18V-4C-15-26 15-26 15-4V18L8 13L0 19L-8 13Z', WHITE], [circle(-5, -5, 3) + circle(6, -5, 3), INK, null, 0]],
  turn: [[box(-22, -15, 44, 30, 5), WHITE], [box(-17, -10, 34, 20, 2), NAVY, null, 0], ['M-7 4A8 8 0 1 1 4 6', 'none', null, 0]],
  signal: [[box(-19, 6, 8, 12, 2) + box(-7, -2, 8, 20, 2) + box(5, -11, 8, 29, 2), WHITE]],
} satisfies Record<string, Part[]>;
export type IconName = keyof typeof ICONS;

// ---- Drawing: every shape gets a dark outline, and the whole picture a thicker one around it ----
const matrix = (at?: Part[2]) => (at ? new DOMMatrix().translate(at[0], at[1]).rotate(at[2] ?? 0) : undefined);
/** Lines without a fill are drawn in ink, or in white where they are meant as shine. */
const lineColor = (fill: string, line: number) => (fill === 'none' && !line ? 'rgba(255,255,255,.8)' : INK);
const lineWidth = (fill: string, line: number) => (fill === 'none' && !line ? 2.4 : line);

/** Draws a picture on a canvas. `edge` is the width of the outline around everything. */
export function paint(ctx: CanvasRenderingContext2D, parts: readonly Part[], edge = 2.4, line = 2.4) {
  const paths = parts.map(([d, fill, at, own = line]) => {
    const p = new Path2D();
    p.addPath(new Path2D(d), matrix(at));
    return { p, fill, own };
  });
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  for (const { p, own } of paths) {
    if (!own) continue;
    ctx.lineWidth = own + edge * 2;
    ctx.stroke(p);
  }
  for (const { p, fill, own } of paths) {
    if (fill !== 'none') {
      ctx.fillStyle = fill;
      ctx.fill(p, 'evenodd');
    }
    const width = lineWidth(fill, own);
    if (!width) continue;
    ctx.strokeStyle = lineColor(fill, own);
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
  ctx.restore();
}

/** The same picture as SVG markup. Only for drawings from this file, never for anything a player typed. */
export function markup(parts: readonly Part[], edge = 2.4, line = 2.4) {
  const place = (at: Part[2]) => (at ? ` transform="translate(${at[0]} ${at[1]}) rotate(${at[2] ?? 0})"` : '');
  const outline = parts.map(([d, , at, own = line]) => (own ? `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${own + edge * 2}"${place(at)}/>` : '')).join('');
  const body = parts.map(([d, fill, at, own = line]) => {
    const width = lineWidth(fill, own);
    return `<path d="${d}" fill="${fill}" fill-rule="evenodd"${width ? ` stroke="${lineColor(fill, own)}" stroke-width="${width}"` : ''}${place(at)}/>`;
  }).join('');
  return `<g stroke-linejoin="round" stroke-linecap="round">${edge ? outline : ''}${body}</g>`;
}
