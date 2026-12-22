import { box, circle, ICONS, INK, PAPER, type Part, pieces, STEEL, worker, wrappedWorker, YELLOW } from './art.ts';
import { h, svg } from './dom.ts';

const at = (parts: readonly Part[], x: number, y: number, scale: number, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${pieces(parts, 4)}</g>`;
const sheet = (d: string, fill: string, extra = '') => `<g class="sheet"><path d="${d}" fill="${fill}"/>${extra}</g>`;
const each = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

/** A roof like saw teeth, from x to x + n * w. */
const saw = (x: number, y: number, n: number, w: number, tall: number) => `M${x} 800V${y}${each(n, () => `l${w * 0.72} ${-tall}V${y}h${w * 0.28}`).join('')}V800Z`;
const chimney = (x: number, top: number, w: number) => `M${x} 800L${x + w * 0.12} ${top}H${x + w * 0.88}L${x + w} 800Z` + box(x + 2, top - 12, w - 4, 16);
const windows = (x: number, y: number, cols: number, rows: number, dark: number[]) => each(cols * rows, (i) =>
  `<path d="${box(x + (i % cols) * 46, y + Math.floor(i / cols) * 52, 30, 36)}" fill="${dark.includes(i) ? '#5d2c42' : '#ffd071'}"/>`).join('');

// The factory at night, in sheets of paper from back to front. Drawn once: only the smoke and the belt move.
const STARS = [[90, 330], [180, 210], [265, 400], [330, 120], [455, 190], [520, 90], [610, 300], [700, 130], [770, 390], [900, 110], [1090, 350], [860, 250], [60, 120], [985, 420]];
const night = svg(`
  <defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset=".05" stop-color="#2b1a3d"/><stop offset=".5" stop-color="#7a3a52"/><stop offset=".82" stop-color="#e58f4e"/></linearGradient></defs>
  <path d="${box(-200, -200, 1600, 1000)}" fill="url(#dusk)"/>
  <g fill="#ffe6ad"><path d="${circle(1058, 190, 175)}" opacity=".1"/><path d="${circle(1058, 190, 128)}" opacity=".16"/><g class="sheet"><path d="${circle(1058, 190, 84)}"/></g><path d="${circle(1033, 170, 14) + circle(1083, 210, 19) + circle(1078, 155, 8)}" fill="#eec47f"/></g>
  <g fill="${PAPER}">${STARS.map(([x, y], i) => `<path d="M0-9L2.500-2.500L9 0L2.500 2.500L0 9L-2.500 2.500L-9 0L-2.500-2.500Z" transform="translate(${x} ${y}) scale(${1 + (i % 3) * 0.4})"/>`).join('')}</g>
  ${sheet(saw(-60, 560, 5, 130, 62) + chimney(150, 420, 44) + chimney(1010, 400, 50) + saw(640, 575, 5, 140, 58), '#8a4350')}
  ${sheet(`${chimney(262, 350, 62)}${chimney(850, 330, 70)}${saw(120, 612, 4, 170, 74)}M480 800V500H760V800Z${saw(745, 620, 3, 180, 70)}`, '#5a2a42', `<path d="${box(262, 392, 62, 22) + box(258, 440, 70, 22) + box(850, 376, 70, 24) + box(846, 430, 78, 24)}" fill="#d3572f"/>${windows(506, 522, 5, 2, [1, 6, 8])}${windows(150, 634, 7, 1, [2, 5])}${windows(780, 640, 8, 1, [0, 4])}`)}
  ${at(worker(4, 2), 1004, 742, 1.5)}${at(ICONS.wrap, 1062, 668, 1.15, -12)}${at(worker(0, 1), 176, 744, 1.5)}${at(worker(1, 4), 300, 750, 1.5)}`, '0 0 1200 800', 'night');

const PUFF = 'M20 74C-6 74-6 40 20 40C18 8 66 2 76 28C96 4 136 16 132 42C160 40 164 76 136 76Z';
const smoke = each(4, (i) => svg(sheet(PUFF, ['#f7dcc0', '#eec3a6', '#f7dcc0', '#e3ab95'][i]), '-10 -6 184 96', `smoke smoke${i}`));

const TOYS: [readonly Part[], number][] = [[ICONS.boxes, 2.1], [ICONS.wires, 2.1], [ICONS.wind, 2], [ICONS.heads, 1.9], [ICONS.carry, 2]];
const belt = svg(each(3, (n) => {
  const x = n * 1200;
  return `${TOYS.map(([parts, s], i) => at(parts, x + 90 + i * 176, 74, s)).join('')}${at(wrappedWorker(3, 11), x + 1130, 92, 1.25, -90)}`;
}).join('') + `<g class="sheet"><path d="${box(-10, 116, 3620, 60)}" fill="${INK}"/></g><path d="${box(0, 122, 3600, 12)}" fill="${STEEL}"/><path d="${each(60, (i) => `M${i * 60 + 10} 142l14 12l-14 12h12l14-12l-14-12Z`).join('')}" fill="${YELLOW}"/>`, '0 0 3600 170', 'belt');

const frame = svg(['#8d5c3b', '#74482d', '#5d3822'].map((color, i) => {
  const a = [2.6, 1.7, 0.8][i], b = 100 - a, r = [9, 7, 5][i];
  return sheet(`M-5-5V105H105V-5ZM${a} ${a + r}Q${a} ${a} ${a + r * 0.7} ${a + 0.4}Q50 ${a - 0.9} ${b - r * 0.7} ${a + 0.3}Q${b} ${a} ${b - 0.2} ${a + r}Q${b + 0.5} 50 ${b} ${b - r}Q${b} ${b} ${b - r * 0.7} ${b}Q50 ${b + 0.8} ${a + r * 0.7} ${b - 0.2}Q${a} ${b} ${a} ${b - r}Q${a - 0.5} 50 ${a} ${a + r}Z`, color);
}).join(''), '0 0 100 100', 'frame');
frame.setAttribute('preserveAspectRatio', 'none');

/** The picture behind the title and the join screen. */
export const scene = h('div', { className: 'scene', 'aria-hidden': 'true' }, h('div', {}, night, ...smoke, belt), frame);

const letters = (text: string) => h('span', { className: 'letters', 'aria-hidden': 'true' }, ...[...text].map((c) => h('i', {}, c)));
export const title = h('section', { className: 'screen title' },
  h('h1', { 'aria-label': 'Night Shift Sabotage' }, letters('NIGHT SHIFT'), letters('SABOTAGE')),
  h('button', { className: 'big' }, 'Tap to Play'));
