import { COLORS } from '../shared/constants.ts';
import { svg } from './dom.ts';

export const INK = '#2b1a12', PAPER = '#fff6e5', KRAFT = '#d9a565', YELLOW = '#efb52e', RED = '#d3412f', BLUE = '#3d8fd6', GREEN = '#4c9a3f', STEEL = '#59606e', WOOD = '#8a5a35';

/** One piece of cut paper: an SVG path, its color, and optionally where it goes (x, y, degrees). */
export type Part = [d: string, fill: string, at?: [number, number, number?]];

export const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
export const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;

/** Mixes a color towards black (by < 0) or white (by > 0). */
export function shade(hex: string, by: number) {
  const n = parseInt(hex.slice(1), 16), to = by < 0 ? 0 : 255;
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (to - c) * Math.abs(by)).toString(16).padStart(2, '0')).join('')}`;
}

// ---- Workers: paper dolls about 100 units tall, standing on (0, 0) ----

/** Hats sit on the brow. Tones: c = player color, d = darker, l = lighter, the rest are fixed. */
const HAT_ART: [string, string][][] = [
  [['M-24 2C-25-16-14-27 0-27S25-16 24 2Z', 'c'], ['M-5-29H5Q7-14 6 1H-6Q-7-14-5-29Z', 'l'], ['M-31 1Q0-9 31 1Q33 9 25 8Q0 1-25 8Q-33 9-31 1Z', 'd']],
  [['M-17 4V-10C-33-12-32-31-17-31C-12-43 12-43 17-31C32-31 33-12 17-10V4Q0 8-17 4Z', 'l'], ['M-18-6H18V5Q0 10-18 5Z', 'c']],
  [['M-16 1L-19-34Q0-40 19-34L16 1Z', 'c'], ['M-17-11H17L16.500-2H-16.500Z', YELLOW], ['M-29-1Q0-7 29-1Q31 7 24 7Q0 1-24 7Q-31 7-29-1Z', 'd']],
  [['M-19 4L-2-42H2L19 4Q0 10-19 4Z', 'c'], ['M-13-12L-8.500-24L9-18L13-9Z', PAPER], [circle(0, -43, 7), YELLOW]],
  [['M-23 4C-24-14-13-22 0-22S24-14 23 4Q0 8-23 4Z', 'c'], ['M-8 5C-9-12-4-21 0-22C4-21 9-12 8 5Z', YELLOW], [box(-2, -32, 4, 11), INK], ['M0-32C-8-42-27-38-28-32C-20-27-8-27 0-32C8-37 20-37 28-32C27-26 8-22 0-32Z', RED]],
  [['M-18 2C-20-16-18-29-10-30Q0-22 10-30C18-29 20-16 18 2Z', 'c'], [box(-18, -7, 36, 7), 'd'], ['M-40-7C-32 2-20 0 0 0S32 2 40-7C40 6 24 10 0 8S-40 6-40-7Z', 'c']],
  [['M-23 5L-27-24L-13-11L0-31L13-11L27-24L23 5Q0 10-23 5Z', 'c'], [circle(-13, 0, 3), PAPER], [circle(0, 0, 3.5), YELLOW], [circle(13, 0, 3), PAPER]],
  [[circle(0, -31, 9), PAPER], ['M-23 2C-24-17-13-27 0-27S24-17 23 2Z', 'c'], ['M-22-9L-14-17L-7-10L0-17L7-10L14-17L22-9L21-3L14-10L7-4L0-10L-7-4L-14-10L-21-3Z', PAPER], ['M-26-2Q0-7 26-2V7Q0 2-26 7Z', 'd']],
  [['M-23-22L-37-30L-13-33L-2-22Z', KRAFT], ['M23-22L37-30L13-33L2-22Z', KRAFT], ['M-21 5L-23-22H23L21 5Q0 9-21 5Z', KRAFT], [box(-6, -22, 12, 29), 'c']],
  [[box(-2, -36, 4, 18), GREEN], [circle(-7, -40, 5.5) + circle(7, -40, 5.5) + circle(-4.500, -48, 5.5) + circle(4.500, -48, 5.5) + circle(0, -34, 5.5), PAPER], [circle(0, -42, 5), YELLOW], ['M-17 5L-20-14H20L17 5Q0 9-17 5Z', 'c'], [box(-24, -21, 48, 9), 'd']],
  [['M-24 0Q0-10 24 0V7Q0-2-24 7Z', 'd'], ['M0-12C-10-36-36-33-33-14C-31 0-12-3 0-12Z', 'c'], ['M0-12C10-36 36-33 33-14C31 0 12-3 0-12Z', 'c'], [circle(0, -13, 7), 'l']],
  [['M-19 0C-27-22-23-45-13-45S-3-20-5 0Z', 'c'], ['M-15-4C-20-20-18-37-13-37S-8-18-9-4Z', PAPER], ['M19 0C27-22 23-45 13-45S3-20 5 0Z', 'c'], ['M15-4C20-20 18-37 13-37S8-18 9-4Z', PAPER], ['M-25 2Q0-12 25 2V8Q0-4-25 8Z', 'd']],
];

export const SKIN = '#f0c08d';
export const SHOE: Part[] = [['M-9-2C-9-9 9-9 10-2Q10 3 0 3T-9-2Z', '#5a3a26']];

function hatParts(color: number, hat: number, at: [number, number, number?]): Part[] {
  const c = COLORS[color].hex, tone: Record<string, string> = { c, d: shade(c, -0.28), l: shade(c, 0.4) };
  return HAT_ART[hat].map(([d, fill]) => [d, tone[fill] ?? fill, at]);
}

/** A worker without shoes, so the walk animation can move those separately. */
export function worker(color: number, hat: number): Part[] {
  const c = COLORS[color].hex;
  return [
    ['M-14-40C-28-36-31-22-27-15C-24-11-19-14-18-19L-11-34Z', shade(c, -0.18)],
    ['M14-40C28-36 31-22 27-15C24-11 19-14 18-19L11-34Z', shade(c, -0.18)],
    ['M-15-42Q0-48 15-42Q21-24 22-7Q0-2-22-7Q-21-24-15-42Z', c],
    ['M-10-32H10L11-15H-11Z', shade(c, 0.3)],
    [circle(-6, -28, 1.8) + circle(6, -28, 1.8), INK],
    [circle(0, -61, 23), SKIN],
    [circle(-14, -53, 4) + circle(14, -53, 4), '#e89a74'],
    [circle(-8, -60, 3) + circle(8, -60, 3), INK],
    ['M-6-52Q0-45 6-52Q0-49-6-52Z', INK],
    ...hatParts(color, hat, [0, -73]),
  ];
}

const TAPE = '#cfa262', TAPE2 = '#e6c48c';
/** The same worker bundled up in packing tape. */
export function wrappedWorker(color: number, hat: number): Part[] {
  const c = COLORS[color].hex;
  return [
    ['M-17-42Q0-48 17-42Q24-24 20-2Q0 4-20-2Q-24-24-17-42Z', c],
    [circle(0, -61, 23), SKIN],
    [circle(-8, -62, 4.5) + circle(8, -62, 4.5), '#fff'],
    [circle(-8, -61, 2.2) + circle(8, -61, 2.2), INK],
    ['M-22-11L21-17L22-6L-21 0Z', TAPE],
    ['M-22-26L22-20L22-9L-22-15Z', TAPE2],
    ['M-21-32L21-38L22-27L-22-21Z', TAPE],
    ['M-19-46L20-41L21-32L-21-36Z', TAPE2],
    ['M-22-55L21-51Q19-43 14-41L-16-45Q-21-49-22-55Z', TAPE],
    ...hatParts(color, hat, [5, -73, 14]),
  ];
}

// ---- Icons, on a grid from -24 to 24. Used for buttons, job lists and the machines on the map ----
export const ICONS = {
  heads: [[box(-4, 12, 8, 11), WOOD], [circle(0, 1, 15), SKIN], ['M-15 0C-17-20 17-20 15 0C8-8-8-8-15 0Z', WOOD], [circle(-5, 3, 2) + circle(5, 3, 2), INK]],
  paint: [['M-15-8H15L13 19H-13Z', PAPER], ['M-16-8a16 6 0 1 0 32 0a16 6 0 1 0-32 0Z', BLUE], ['M-16-7Q-10 0-6-2V9Q-3 13 0 9V0Q8 2 16-7Q0 3-16-7Z', BLUE]],
  wind: [[box(-2, -24, 4, 7), INK], [box(-10, -18, 20, 15), YELLOW], [box(-13, -3, 26, 21), '#ee7d2b'], [circle(-4, -11, 2.5) + circle(4, -11, 2.5), INK], ['M13 4h5v-5h6v14h-6v-5h-5Z', STEEL]],
  marbles: [[circle(0, -9, 10), GREEN], [circle(-10, 8, 10), RED], [circle(10, 8, 10), BLUE], [circle(-3, -12, 2.5) + circle(-13, 5, 2.5) + circle(7, 5, 2.5), PAPER]],
  boxes: [[box(-19, 3, 18, 17), KRAFT], [box(1, 3, 18, 17), '#c98f57'], [box(-9, -15, 18, 17), KRAFT], [box(-2, -15, 4, 7) + box(-12, 3, 4, 7) + box(8, 3, 4, 7), RED]],
  wires: [[box(-14, -11, 7, 12), STEEL], [box(-19, -1, 34, 13), RED], [box(2, -16, 15, 16), BLUE], [box(6, -12, 7, 7), PAPER], [circle(-11, 14, 6) + circle(8, 14, 6), INK]],
  labels: [['M-5-14H5L4-3H-4Z', WOOD], [circle(0, -17, 6), WOOD], [box(-14, -4, 28, 11), RED], [box(-19, 11, 38, 9), PAPER]],
  carry: [[box(-17, -4, 34, 22), KRAFT], [circle(-6, -9, 7), RED], [circle(7, -10, 8), YELLOW], [box(-19, -3, 38, 7), WOOD]],
  breaker: [[box(-15, -20, 30, 40), STEEL], ['M4-15L-9 3H-1L-4 15L9-4H1Z', YELLOW]],
  valve: [[circle(0, 0, 19), RED], [circle(0, 0, 12), '#7d2217'], [box(-18, -3, 36, 6) + box(-3, -18, 6, 36), RED], [circle(0, 0, 5), YELLOW]],
  console: [[box(-6, 8, 12, 8), STEEL], [box(-13, 14, 26, 5), STEEL], [box(-21, -16, 42, 26), INK], [box(-17, -12, 34, 18), '#8fd0c4']],
  buzzer: [['M-13 6C-13-15 13-15 13 6Z', RED], [box(-18, 5, 36, 12), WOOD]],
  hatch: [[box(-19, -19, 38, 38), STEEL], ['M-11-3L0-12L11-3V5L0-4L-11 5Z', YELLOW], ['M-11 9L0 0L11 9V17L0 8L-11 17Z', YELLOW]],
  use: [['M-6-17Q-2-22 2-17V-3L14 1Q18 3 17 8L13 21H-7L-16 8Q-16 3-11 4L-6 8Z', PAPER]],
  report: [['M-11 5L-3 8V20H-10Z', WOOD], ['M-19-6L9-18V17L-19 6Z', '#ee7d2b'], ['M13-10Q23 0 13 9Z', YELLOW]],
  wrap: [['M0 19H23V10L18 13L13 10L8 12Z', TAPE2], [circle(-2, 0, 19), TAPE], [circle(-2, 0, 9), PAPER]],
  sabotage: [['M-18 11L-3-4C-6-14 3-22 13-19L6-12L8-6L14-4L21-11C24-1 15 8 5 5L-10 20Q-14 23-18 19T-18 11Z', PAPER]],
  power: [['M5-22L-13 4H-2L-6 22L13-6H2Z', YELLOW]],
  boiler: [[circle(0, 0, 20), PAPER], ['M0 0L14-14A20 20 0 0 1 14 14Z', RED], ['M-3 3L11-11L4 5Z', INK], [circle(0, 0, 4), INK]],
  shutters: [[box(-20, -18, 40, 36), STEEL], [box(-16, -13, 32, 5) + box(-16, -4, 32, 5) + box(-16, 5, 32, 5), KRAFT]],
  map: [['M-20-13L-7-18V14L-20 19Z', PAPER], ['M-7-18L7-13V19L-7 14Z', '#f0d8ab'], ['M7-13L20-18V14L7 19Z', PAPER], [circle(1, 0, 5), RED]],
  menu: [[box(-16, -14, 32, 3) + box(-16, -1.5, 32, 3) + box(-16, 11, 32, 3), PAPER]],
  sound: [['M-20-7H-10L2-17V17L-10 7H-20Z', PAPER], ['M7-9Q14 0 7 9L11 13Q21 0 11-13Z', PAPER]],
  muted: [['M-20-7H-10L2-17V17L-10 7H-20Z', PAPER], ['M7-7L10-10L15-5L20-10L23-7L18-2L23 3L20 6L15 1L10 6L7 3L12-2Z', RED]],
  crown: [['M-19 13L-21-11L-9 0L0-17L9 0L21-11L19 13Z', YELLOW]],
  tablet: [[box(-21, -16, 42, 32), INK], [box(-17, -12, 34, 24), PAPER], ['M-9 0L-6-4L-2 1L8-9L11-5L-2 8Z', GREEN]],
  turn: [[box(-21, -16, 42, 32), INK], [box(-17, -12, 34, 24), '#8fd0c4'], ['M-9 0A9 9 0 1 1 0 9V5A5 5 0 1 0-5 0Z', INK], ['M1 1V13L-8 7Z', INK]],
  check: [['M-17 0L-10-8L-3 1L12-15L19-8L-3 15Z', GREEN]],
  bot: [[box(-2, -23, 4, 8), INK], [box(-17, -15, 34, 29), STEEL], [circle(-7, -2, 4) + circle(7, -2, 4), YELLOW]],
} satisfies Record<string, Part[]>;
export type IconName = keyof typeof ICONS;

// ---- Drawing the pieces, in a canvas or as SVG ----
const matrix = (at?: Part[2]) => (at ? new DOMMatrix().translate(at[0], at[1]).rotate(at[2] ?? 0) : undefined);

/** Glues the pieces together on a canvas with one white paper edge and soft shadows between layers. */
export function paste(ctx: CanvasRenderingContext2D, parts: readonly Part[], edge = 4) {
  const all = new Path2D();
  const paths = parts.map(([d, fill, at]) => {
    const p = new Path2D();
    p.addPath(new Path2D(d), matrix(at));
    all.addPath(p);
    return [p, fill] as const;
  });
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = edge * 2;
  ctx.shadowColor = 'rgba(43,26,18,.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 4;
  if (edge) ctx.stroke(all);
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1.5;
  for (const [p, fill] of paths) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
  ctx.restore();
}

/** The same pieces as SVG markup. */
export const pieces = (parts: readonly Part[], edge: number) => {
  const path = ([d, fill, at]: Part) => `<path d="${d}" fill="${fill}"${at ? ` transform="translate(${at[0]} ${at[1]}) rotate(${at[2] ?? 0})"` : ''}/>`;
  const body = parts.map(path).join('');
  return (edge ? `<g stroke="${PAPER}" stroke-width="${edge * 2}" stroke-linejoin="round">${body}</g>` : '') + body;
};
export const icon = (name: IconName, className = 'icon') => svg(pieces(ICONS[name], 3), '-28 -28 56 56', className);
export const avatar = (color: number, hat: number, className = 'avatar') =>
  svg(pieces([...SHOE.map(([d, f]): Part => [d, f, [-11, 0]]), ...SHOE.map(([d, f]): Part => [d, f, [11, 0]]), ...worker(color, hat)], 4), '-46 -134 92 146', className);
export const hatIcon = (color: number, hat: number) => svg(pieces(hatParts(color, hat, [0, 0]), 3), '-46 -58 92 76', 'hat');
