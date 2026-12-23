import { kindOf, type Level, type Rect, type Spot } from '../shared/level.ts';
import { BLUE, box, circle, DARK, GOLD, GREEN, ICONS, type IconName, INK, ORANGE, oval, paint, type Part, PINK, RED, shade, SKY, SLIME, STEEL, WHITE, YELLOW } from './art.ts';

export const TILE = 80; // world pixels per tile
export const FONT = '"Fredoka Variable", ui-rounded, system-ui, sans-serif';
const FACE = 62; // how much of a wall's front can be seen above the floor below it
const WALL = 0.62 * TILE, HULL = 1.75 * TILE; // how far walls and the hull reach beyond the floor

type Ctx = CanvasRenderingContext2D;
type Theme = Level['def']['theme'];
interface Colors { hull: string; wall: string; face: string; hall: string; accent: string; style: Style }
type Style = 'tile' | 'panel' | 'grate' | 'plank' | 'carpet' | 'snow' | 'checker';
const THEMES: Record<Theme, Colors> = {
  ship: { hull: '#39425f', wall: '#59668f', face: '#7785b0', hall: '#a5afc9', accent: '#ffb52e', style: 'tile' },
  base: { hull: '#7486ad', wall: '#4d5f8c', face: '#93a5cc', hall: '#dbe1ee', accent: '#46d18a', style: 'tile' },
  snow: { hull: '#5f7cab', wall: '#46608f', face: '#86a3cf', hall: '#e3edf9', accent: '#5fd0ff', style: 'snow' },
  airship: { hull: '#9c2434', wall: '#6d1c30', face: '#b8434f', hall: '#c99a62', accent: '#ffcf3a', style: 'plank' },
  lab: { hull: '#443a7d', wall: '#5a4da0', face: '#8577cf', hall: '#b6b0dc', accent: '#d17bff', style: 'tile' },
};
/** Floors that differ from the hallway: color and pattern. */
const FLOORS: Record<string, [string, Style]> = {
  medbay: ['#bfe0e0', 'checker'], medical: ['#d9e6e4', 'checker'], laboratory: ['#c9d6ea', 'checker'], labA: ['#bdc4ea', 'checker'], labB: ['#c9bdea', 'checker'],
  cafeteria: ['#c3cade', 'tile'], navigation: ['#7f93cc', 'panel'], cockpit: ['#8a93bd', 'panel'], reactor: ['#77708f', 'grate'], engine: ['#7b7f99', 'grate'], chamber: ['#7a70a6', 'grate'],
  security: ['#7d8cb0', 'panel'], admin: ['#5d78c4', 'carpet'], administration: ['#5d86c4', 'carpet'], control: ['#5e60b8', 'carpet'], office: ['#c0915c', 'plank'],
  electrical: ['#94907f', 'panel'], storage: ['#a0967f', 'panel'], cargo: ['#9a7f64', 'panel'], communications: ['#8f8bc2', 'panel'], greenhouse: ['#a5cc93', 'tile'], specimen: ['#9d8fcb', 'checker'],
  dropship: ['#8d9bbd', 'panel'], vault: ['#c2a55e', 'checker'], kitchen: ['#dcd6c6', 'checker'], emergency: ['#b0647c', 'panel'], bay: ['#7c89ad', 'panel'],
};

const area = ([x0, y0, x1, y1]: Rect) => [x0 * TILE, y0 * TILE, (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE] as const;
/** The same "random" number for the same place every time, so a map looks alike on every screen. */
const chance = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** All floor of a level as one path, made once. */
const shapes = new Map<Level, Path2D>();
function floorShape(level: Level) {
  let path = shapes.get(level);
  if (path) return path;
  shapes.set(level, (path = new Path2D()));
  const { rooms, halls } = level.def;
  for (const rect of [...halls.map((h) => h.rect), ...Object.values(rooms).flatMap((r) => [...r.rects, ...r.doors])]) path.rect(...area(rect));
  return path;
}

// ---- Floors ----
function floor(ctx: Ctx, rect: Rect, color: string, style: Style, view: Rect) {
  const [x, y, w, h] = area(rect);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  const each = (sx: number, sy: number, draw: (px: number, py: number, col: number, row: number) => void) => {
    for (let row = Math.floor(Math.max(y, view[1]) / sy); row * sy < Math.min(y + h, view[3]); row++) for (let col = Math.floor(Math.max(x, view[0]) / sx) - 1; col * sx < Math.min(x + w, view[2]); col++) draw(col * sx, row * sy, col, row);
  };
  const line = shade(color, -0.16), bright = shade(color, 0.28);
  if (style === 'tile' || style === 'checker') each(TILE, TILE, (px, py, col, row) => {
    ctx.fillStyle = shade(color, (style === 'checker' && (col + row) % 2 ? -0.1 : 0) + (chance(col, row) - 0.5) * 0.05);
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = line;
    ctx.fillRect(px, py, TILE, 3);
    ctx.fillRect(px, py, 3, TILE);
    ctx.fillStyle = bright;
    ctx.fillRect(px + 3, py + 3, TILE - 3, 2);
  });
  else if (style === 'panel') each(TILE * 2, TILE, (px, py, col, row) => {
    const sx = px + (row % 2) * TILE;
    ctx.fillStyle = shade(color, (chance(col, row) - 0.5) * 0.09);
    ctx.fillRect(sx, py, TILE * 2, TILE);
    ctx.fillStyle = line;
    ctx.fillRect(sx, py, TILE * 2, 3);
    ctx.fillRect(sx, py, 3, TILE);
    ctx.fillStyle = bright;
    ctx.fillRect(sx + 3, py + 3, TILE * 2 - 3, 2);
    ctx.fillStyle = shade(color, -0.3);
    for (const [dx, dy] of [[12, 13], [148, 13], [12, 69], [148, 69]]) ctx.fillRect(sx + dx, py + dy, 4, 4);
  });
  else if (style === 'grate') each(TILE, TILE, (px, py) => {
    ctx.fillStyle = shade(color, -0.32);
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10, py + 12 + i * 17, 60, 7);
    ctx.fillStyle = shade(color, 0.2);
    ctx.fillRect(px, py, TILE, 3);
    ctx.fillRect(px, py, 3, TILE);
  });
  else if (style === 'plank') each(TILE * 3, TILE / 2, (px, py, col, row) => {
    const sx = px + chance(row, 9) * TILE * 3;
    ctx.fillStyle = shade(color, (chance(col, row) - 0.5) * 0.18);
    ctx.fillRect(sx, py, TILE * 3, TILE / 2);
    ctx.fillStyle = shade(color, -0.24);
    ctx.fillRect(sx, py, TILE * 3, 2.5);
    ctx.fillRect(sx, py, 2.5, TILE / 2);
  });
  else if (style === 'carpet') {
    each(TILE / 2, TILE / 2, (px, py, col, row) => {
      if ((col + row) % 2) return;
      ctx.fillStyle = shade(color, -0.06);
      ctx.fillRect(px + 12, py + 12, 16, 16);
    });
    ctx.strokeStyle = shade(color, 0.3);
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 26, y + 26, w - 52, h - 52);
  } else each(TILE, TILE, (px, py, col, row) => { // snow, blown into soft waves
    ctx.fillStyle = shade(color, -0.05 - chance(col, row) * 0.05);
    ctx.beginPath();
    ctx.ellipse(px + chance(row, col) * TILE, py + chance(col, 3 + row) * TILE, 34 + chance(col, row) * 30, 9, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + chance(col + i, row) * TILE, py + chance(row, col + i) * TILE, 4, 4);
  });
  ctx.restore();
}

// ---- Furniture. Each painter draws into a box of w x h pixels ----
/** A solid thing seen from above and a little from the front. */
const block = (x: number, y: number, w: number, h: number, color: string, front = 16, r = 9): Part[] => [
  [box(x, y, w, h, r), shade(color, -0.36)], [box(x, y, w, h - front, r), color], [box(x + 8, y + 6, w - 16, 5, 2.5), 'rgba(255,255,255,.3)', null, 0],
];
/** A round one. */
const drum = (x: number, y: number, rx: number, ry: number, color: string, front = 16): Part[] => [
  [`M${x - rx} ${y}V${y + front}A${rx} ${ry} 0 0 0 ${x + rx} ${y + front}V${y}Z`, shade(color, -0.36)], [oval(x, y, rx, ry), color], [oval(x, y, rx - 9, ry - 8), 'rgba(255,255,255,.13)', null, 0],
];
const flat = (d: string, color: string): Part => [d, color, null, 0];
const LIGHTS = [GREEN, YELLOW, SKY, RED];
const leds = (x: number, y: number, n: number, gap: number, seed: number, down = false) => Array.from({ length: n }, (_, i): Part => flat(circle(x + (down ? 0 : i * gap), y + (down ? i * gap : 0), 4.5), LIGHTS[Math.floor(chance(i, seed) * 4)]));
const screen = (x: number, y: number, w: number, h: number, glow = SKY): Part[] => [[box(x, y, w, h, 6), '#16204f'], flat(box(x + 6, y + 6, w - 12, h - 12, 3), shade(glow, -0.25)), flat(`M${x + 8} ${y + h - 9}l${w * 0.22} ${-h * 0.3}l${w * 0.18} ${h * 0.15}l${w * 0.22} ${-h * 0.3}l${w * 0.16} ${h * 0.2}V${y + h - 8}Z`, 'rgba(255,255,255,.55)')];
const flask = (x: number, y: number, color: string): Part[] => [[`M${x - 5} ${y - 22}H${x + 5}V${y - 10}L${x + 15} ${y + 8}Q${x + 15} ${y + 13} ${x + 10} ${y + 13}H${x - 10}Q${x - 15} ${y + 13} ${x - 15} ${y + 8}L${x - 5} ${y - 10}Z`, '#e8f6ff', null, 2.5], flat(`M${x - 9} ${y - 1}H${x + 9}L${x + 13} ${y + 8}Q${x + 13} ${y + 11} ${x + 9} ${y + 11}H${x - 9}Q${x - 13} ${y + 11} ${x - 13} ${y + 8}Z`, color)];
const crate = (x: number, y: number, w: number, h: number, color: string): Part[] => [...block(x, y, w, h, color, h * 0.32, 5), flat(box(x + 9, y + 12, w - 18, 5, 2) + box(x + 9, y + h * 0.68 - 14, w - 18, 5, 2), shade(color, -0.22)), [box(x + w / 2 - 9, y + h * 0.68 - 6, 18, 14, 3), shade(color, 0.45), null, 2]];
const leafy = (x: number, y: number, r: number, color: string): Part[] => [
  [[0, 1, 2, 3, 4, 5].map((i) => circle(x + Math.cos(i * 1.05) * r * 0.62, y + Math.sin(i * 1.05) * r * 0.55, r * 0.52)).join(''), shade(color, -0.2)], [circle(x, y - r * 0.12, r * 0.72), color], flat(circle(x - r * 0.25, y - r * 0.35, r * 0.22) + circle(x + r * 0.22, y - r * 0.2, r * 0.14), shade(color, 0.3)),
];

const PAINT: Record<string, (w: number, h: number, theme: Theme, seed: number) => Part[]> = {
  bed: (w, h) => (h > w
    ? [...block(8, 4, w - 16, h - 10, STEEL), [box(16, 12, w - 32, 32, 8), WHITE, null, 2.5], [box(14, 50, w - 28, h - 84, 8), '#3bb8b0', null, 2.5], flat(box(14, 54, w - 28, 10), '#7fe0d8')]
    : [...block(4, 8, w - 10, h - 14, STEEL), [box(12, 14, 34, h - 42, 8), WHITE, null, 2.5], [box(52, 13, w - 72, h - 40, 8), '#3bb8b0', null, 2.5], flat(box(56, 13, 10, h - 40), '#7fe0d8')]),
  cabinet: (w, h) => [...block(6, 4, w - 16, h - 8, '#dfe7f7', 20), [`M10 ${h * 0.34}H${w - 14}M10 ${h * 0.62}H${w - 14}`, 'none', null, 3], [box(w / 2 - 18, 22, 27, 27, 5), RED, null, 2], flat(box(w / 2 - 8, 26, 7, 19) + box(w / 2 - 14, 32, 19, 7), WHITE), ...leds(w / 2 - 5, h * 0.48, 1, 0, 1)],
  table: (w, h, theme) => {
    const color = { ship: '#2f6bff', base: '#e9eefb', snow: '#6fa8dc', airship: '#a8622f', lab: '#6a55c9' }[theme], cy = h / 2 - 8;
    return [...drum(w / 2, cy, w / 2 - 6, h / 2 - 14, color, 22), [oval(w / 2, cy, 66, 46), YELLOW, null, 3], flat([0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.047; return `M${w / 2 + Math.cos(a) * 66} ${cy + Math.sin(a) * 46}L${w / 2 + Math.cos(a + 0.45) * 66} ${cy + Math.sin(a + 0.45) * 46}L${w / 2 + Math.cos(a + 0.45) * 44} ${cy + Math.sin(a + 0.45) * 30}L${w / 2 + Math.cos(a) * 44} ${cy + Math.sin(a) * 30}Z`; }).join(''), INK), [oval(w / 2, cy, 46, 32), '#39426b', null, 2.5]];
  },
  bistro: (w, h, _t, seed) => [...[[22, 28], [w - 22, 28], [22, h - 34], [w - 22, h - 34]].flatMap(([x, y]) => drum(x, y, 19, 15, ORANGE, 9)), ...drum(w / 2, h / 2 - 8, 56, 46, '#4b7cf0', 14), [circle(w / 2 - 18, h / 2 - 16, 13), WHITE, null, 2], flat(circle(w / 2 - 18, h / 2 - 16, 7), chance(seed, 1) < 0.5 ? SLIME : ORANGE), [box(w / 2 + 10, h / 2 - 22, 15, 20, 4), RED, null, 2]],
  console: (w, h, theme, seed) => {
    const side = h > w, glow = { ship: SKY, base: GREEN, snow: SKY, airship: ORANGE, lab: PINK }[theme], long = Math.max(w, h), parts = block(4, 4, w - 8, h - 8, '#46537f', 18);
    for (let i = 0; i < Math.floor(long / 80); i++) parts.push(...(side ? [...screen(10, 14 + i * 78, 34, 58, glow), ...leds(58, 24 + i * 78, 3, 17, seed + i, true)] : [...screen(12 + i * 78, 8, 62, 34, glow), ...leds(24 + i * 78, 51, 3, 19, seed + i)]));
    return parts;
  },
  seat: (w, h) => [[box(8, 14, w - 16, h - 22, 16), '#2c3560'], [box(17, 26, w - 34, h - 42, 11), '#e8574f', null, 2.5], [box(12, 6, w - 24, 24, 11), '#c9403c']],
  reactor: (w, h, theme) => {
    const hot = theme === 'lab' ? '#e06bff' : '#ff7a2f', core = theme === 'lab' ? '#ffd6ff' : '#ffe38a', n = Math.round(w / 105), gap = (w - 40) / n, parts = block(4, 4, w - 8, h - 8, '#4b4a68', 26, 18);
    for (let i = 0; i < n; i++) parts.push([box(24 + i * gap, 22, gap - 10, h - 72, (gap - 10) / 2), hot], flat(box(24 + i * gap + gap * 0.24, 38, gap * 0.4, h - 104, gap * 0.2), core), [box(20 + i * gap, h * 0.3, gap - 2, 13, 4) + box(20 + i * gap, h * 0.58, gap - 2, 13, 4), STEEL, null, 2.5]);
    return parts;
  },
  monitors: (w, h, _t, seed) => [...block(4, 26, w - 8, h - 30, '#3d4a78', 16), ...Array.from({ length: Math.floor(w / 80) }, (_, i) => screen(8 + i * 79, -14, 70, 56, [SKY, GREEN, ORANGE, SKY][Math.floor(chance(i, seed) * 4)])).flat()],
  holotable: (w, h, theme) => [...block(4, 6, w - 8, h - 10, '#36457c', 24, 20), [box(24, 18, w - 48, h - 66, 14), theme === 'base' ? '#0f5a4c' : '#123c86', null, 3], flat(`M44 ${h - 76}V44H96V32H150V52H196V34H${w - 44}V${h - 76}H${w - 90}V${h - 64}H110V${h - 76}Z`, theme === 'base' ? 'rgba(110,255,190,.6)' : 'rgba(120,220,255,.6)'), [circle(118, 58, 6), RED, null, 1.5], [circle(w - 92, 62, 6), GOLD, null, 1.5]],
  engine: (w, h) => [
    ...block(6, 10, w - 12, h - 14, '#6b7699', 26, 26), [box(26, 0, w - 52, h - 38, 40), '#ffb02e'], flat(box(40, 12, w - 80, 14, 7), 'rgba(255,255,255,.5)'), [box(20, 48, w - 40, 26, 8), STEEL, null, 3], [box(20, h - 96, w - 40, 26, 8), STEEL, null, 3],
    [circle(w / 2, h / 2 - 8, 42), '#39426b'], [circle(w / 2, h / 2 - 8, 29), '#ff6a2e', null, 3], flat(circle(w / 2, h / 2 - 8, 15), '#ffe38a'),
  ],
  generator: (w, h) => [...block(8, 6, w - 16, h - 10, '#f2b928', 30, 12), [box(26, 22, w - 52, 74, 8), '#3a4468'], [`M${w / 2 + 6} 30l-26 32h16l-6 26l26-32h-16Z`, YELLOW, null, 2], [box(26, 112, w - 52, 12, 5) + box(26, 134, w - 52, 12, 5) + box(26, 156, w - 52, 12, 5), '#b3821a', null, 2], ...leds(36, 184, 4, 30, 5)],
  crates: (w, h, theme, seed) => {
    const wood = { ship: ['#4f9d86', '#c98d4f', '#5f78c9'], base: ['#7fa2d9', '#c98d4f', '#6cb58c'], snow: ['#5fa7d4', '#c9a06b', '#e88f4a'], airship: ['#c98d4f', '#b5703a', '#d8ae62'], lab: ['#8a6fd6', '#5fa7a0', '#c98d4f'] }[theme], n = Math.round(w / 100);
    return Array.from({ length: n }, (_, i) => crate(6 + i * ((w - 8) / n), 8 + chance(i, seed) * 18, (w - 8) / n - 8, h - 34, wood[i % 3])).flat().concat(n > 2 ? crate(w * 0.3, -14, 74, 70, wood[(seed + 1) % 3]) : crate(w * 0.28, h - 88, 66, 70, wood[2]));
  },
  servers: (w, h, _t, seed) => Array.from({ length: Math.round(h / 80) }, (_, i) => [...block(6, 4 + i * 80, w - 14, 74, '#39436c', 14), flat(box(14, 16 + i * 80, w - 40, 6, 3) + box(14, 29 + i * 80, w - 40, 6, 3) + box(14, 42 + i * 80, w - 40, 6, 3), '#59689c'), ...leds(w - 18, 19 + i * 80, 3, 13, seed + i, true)]).flat(),
  dish: (w, h) => [...block(24, h - 66, w - 48, 58, '#56638f', 18), [`M${w / 2 - 9} ${h - 60}L${w / 2 - 4} 62H${w / 2 + 6}L${w / 2 + 11} ${h - 60}Z`, STEEL], [oval(w / 2, 54, 66, 48), WHITE], [oval(w / 2, 54, 48, 33), '#c6d2ef', null, 2.5], [`M${w / 2} 54L${w / 2 + 34} 14`, 'none', null, 6], [circle(w / 2 + 35, 13, 9), RED, null, 3]],
  labtable: (w, h) => [...block(4, 10, w - 8, h - 14, '#eef3ff', 26), ...flask(44, 60, SLIME), ...flask(92, 54, PINK), [box(136, 30, 52, 40, 6), '#3a4468'], flat(box(142, 36, 40, 26, 3), '#59e0a0'), ...flask(222, 58, SKY), [`M258 74h34v-8h-12V36h8V26h-20v10h6v30h-16Z`, STEEL, null, 2.5]],
  tanks: (w, h, theme) => Array.from({ length: Math.round(h / 80) }, (_, i): Part[] => {
    const c = theme === 'lab' ? ['#c86bff', '#5fe0ff', '#7dff9a'][i % 3] : ['#5fe0ff', '#7dff9a'][i % 2], y = i * 80;
    return [[box(10, y + 2, w - 20, 74, 12), '#3f4b78'], [box(16, y + 10, w - 32, 50, 14), c, null, 2.5], flat(circle(w / 2 - 6, y + 44, 5) + circle(w / 2 + 8, y + 30, 4) + circle(w / 2 - 2, y + 22, 3), 'rgba(255,255,255,.7)'), flat(box(22, y + 16, 6, 34, 3), 'rgba(255,255,255,.5)')];
  }).flat(),
  planter: (w, h) => [...block(6, 6, w - 12, h - 10, '#e5ebf7', 20, 14), [box(18, 18, w - 36, h - 56, 10), '#6b4a2f', null, 3], ...Array.from({ length: Math.floor(h / 70) }, (_, i) => [...leafy(48, 52 + i * 66, 28, i % 2 ? '#3fae52' : '#66c24a'), ...leafy(w - 50, 44 + i * 66, 27, i % 2 ? '#7acb3f' : '#38a35e')]).flat(), [circle(48, 40, 7) + circle(w - 44, 100, 7) + circle(56, 180, 7), PINK, null, 2]],
  tree: (w, h, theme) => (theme === 'snow'
    ? [...drum(w / 2, h - 34, 60, 22, '#8fb4e0', 12), [`M${w / 2 - 8} ${h - 34}V${h - 60}H${w / 2 + 8}V${h - 34}Z`, '#7a5a45'], ...[[62, h - 54, 0], [50, h - 86, 1], [36, h - 116, 2]].map(([r, y, i]): Part => [`M${w / 2 - r} ${y}Q${w / 2} ${y + 16} ${w / 2 + r} ${y}L${w / 2} ${y - 56}Z`, ['#8fd0ee', '#b5e4f8', '#e2f6ff'][i]])]
    : [...drum(w / 2, h - 44, 46, 24, theme === 'airship' ? '#b5703a' : WHITE, 22), ...leafy(w / 2, h / 2 - 14, 64, theme === 'airship' ? '#4aa04f' : '#4dbb5f')]),
  lockers: (w, h) => Array.from({ length: Math.round(h / 80) }, (_, i) => [...block(8, 3 + i * 80, w - 18, 75, [BLUE, '#e8574f', '#f2b928'][i % 3], 14), flat(box(20, 16 + i * 80, w - 46, 5, 2) + box(20, 26 + i * 80, w - 46, 5, 2), 'rgba(8,12,44,.45)'), flat(circle(w - 26, 46 + i * 80, 4), INK)]).flat(),
  desk: (w, h) => [...block(4, 12, w - 8, h - 16, '#a86f3e', 26), [`M66 28H138L148 76H56Z`, '#39426b'], [box(72, 14, 60, 42, 5), '#16204f'], flat(box(77, 19, 50, 32, 3), SKY), [box(164, 40, 44, 34, 3), WHITE, [0, 0, 0], 2], flat(box(171, 48, 28, 4) + box(171, 57, 20, 4), STEEL), [box(22, 34, 20, 26, 5), RED, null, 2]],
  sofa: (w, h, theme) => { const c = theme === 'airship' ? '#d13b45' : '#3f7ddb'; return [...block(4, 2, w - 8, h - 6, c, 14, 18), [box(26, 24, w - 52, h - 44, 12), shade(c, 0.22), null, 3], [`M${w / 2} 26V${h - 22}`, 'none', null, 3], [box(4, 10, 24, h - 20, 11) + box(w - 28, 10, 24, h - 20, 11), shade(c, -0.12)]]; },
  specimen: (w, h, _t, seed) => [...block(6, 4, w - 12, h - 8, '#4b4a78', 26, 22), [box(22, 18, w - 44, h - 78, 40), '#b98bff'], flat(box(34, 34, 12, h - 130, 6), 'rgba(255,255,255,.55)'),
    [`M${w / 2 - 26} ${h / 2 + 24}Q${w / 2 - 34} ${h / 2 - 34} ${w / 2} ${h / 2 - 38}T${w / 2 + 26} ${h / 2 + 24}q-8 14-14 0q-6 16-13 0q-7 15-12 0q-7 14-13 0Z`, chance(seed, 2) < 0.5 ? SLIME : '#6fe3d0'], [circle(w / 2 - 9, h / 2 - 8, 7) + circle(w / 2 + 11, h / 2 - 8, 7), INK, null, 0], flat(circle(w - 46, 60, 6) + circle(w - 54, h - 110, 5) + circle(w - 42, h - 150, 4), 'rgba(255,255,255,.7)')],
  rock: (w, h) => [[`M10 ${h - 8}L22 30L58 8L100 20L138 14L${w - 6} 48L${w - 12} ${h - 8}Z`, '#6f84a8'], flat(`M10 ${h - 8}L22 30L44 44L40 ${h - 8}Z`, 'rgba(8,12,44,.22)'), [`M20 34L58 6L100 18L138 11L${w - 6} 46Q${w - 30} 36 126 44T72 34T20 34Z`, WHITE, null, 2.5]],
  safe: (w, h) => [...block(4, 6, w - 8, h - 10, '#7d89ad', 30, 14), [box(20, 18, w - 40, h - 74, 10), '#a5b1d0', null, 3], [circle(w / 2, h / 2 - 20, 30), GOLD], [circle(w / 2, h / 2 - 20, 11), '#c98d1a', null, 2.5], [`M${w / 2} ${h / 2 - 50}V${h / 2 + 10}M${w / 2 - 30} ${h / 2 - 20}H${w / 2 + 30}`, 'none', null, 4], [box(30, h - 46, 40, 18, 3) + box(78, h - 46, 40, 18, 3) + box(52, h - 62, 40, 18, 3), GOLD, null, 2.5]],
  counter: (w, h) => [...block(4, 8, w - 8, h - 12, '#e8d8bd', 28), [circle(62, 58, 36), '#e8a44a'], [circle(62, 58, 27), '#d8412f', null, 2], flat(circle(52, 50, 6) + circle(74, 54, 6) + circle(60, 72, 6) + circle(72, 38, 4), '#ffe08a'), [box(128, 36, 52, 42, 10), STEEL], [box(116, 48, 12, 8, 3) + box(180, 48, 12, 8, 3), DARK, null, 2], flat(oval(154, 42, 19, 6), '#c9ddf5'), [`M222 78V44Q222 34 230 34T238 44V78ZM250 78V40H262V78Z`, WHITE, null, 2.5], flat(circle(280, 66, 10), SLIME)],
  stove: (w, h) => [...block(6, 4, w - 14, h - 8, '#59638a', 18), ...[0, 1, 2].flatMap((i): Part[] => [[circle(w / 2 - 2, 48 + i * 76, 25), '#232b52', null, 2.5], [circle(w / 2 - 2, 48 + i * 76, 15), i === 1 ? '#ff6a2e' : '#4a5585', null, 2.5]]), ...leds(24, h - 44, 3, 16, 4)],
  crystal: (w, h) => {
    const shard = (x: number, y: number, r: number, tall: number, lean: number, c: string): Part[] => [[`M${x - r} ${y}L${x - r + lean} ${y - tall * 0.7}L${x + lean} ${y - tall}L${x + r + lean} ${y - tall * 0.66}L${x + r} ${y}Z`, c], flat(`M${x - r} ${y}L${x - r + lean} ${y - tall * 0.7}L${x + lean} ${y - tall}L${x - r * 0.1} ${y}Z`, 'rgba(255,255,255,.35)')];
    return [...drum(w / 2, h - 62, w / 2 - 8, 44, '#5a4da0', 16), ...shard(w / 2 - 62, h - 60, 20, 92, -18, '#7dd8ff'), ...shard(w / 2 + 62, h - 58, 22, 100, 20, '#ff9bf0'), ...shard(w / 2, h - 44, 32, 176, 4, '#c86bff'), ...shard(w / 2 - 34, h - 32, 18, 74, -8, '#e6a8ff'), ...shard(w / 2 + 40, h - 34, 16, 62, 10, '#9fe6ff')];
  },
  pod: (w, h) => [[box(10, 6, w - 20, h - 10, 58), '#c9d3ea'], [box(26, 22, w - 52, 104, 42), '#5fc9ff'], flat(box(40, 36, 14, 62, 7), 'rgba(255,255,255,.6)'), [box(30, h - 92, w - 60, 40, 10), RED], [`M${w / 2} ${h - 86}V${h - 58}`, 'none', null, 3], flat(box(36, h - 40, w - 72, 9, 4), STEEL)],
};

/** Draws a list of shapes with its corner at (x, y). */
function put(ctx: Ctx, parts: Part[], x: number, y: number, scale = 1, line = 4.5, edge = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  paint(ctx, parts, edge, line);
  ctx.restore();
}
const ROUND = ['table', 'bistro', 'tree', 'dish', 'crystal'];
function softShadow(ctx: Ctx, kind: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(8,12,44,.28)';
  ctx.beginPath();
  if (ROUND.includes(kind)) ctx.ellipse(x + w / 2 + 6, y + h - Math.min(h / 2, 62) + 12, w / 2, Math.min(h / 2, 54), 0, 0, 7);
  else ctx.roundRect(x + 2, y + 14, w + 8, h - 2, 22);
  ctx.fill();
}

// ---- Stations ----
/** Which picture stands at each station. */
export const stationIcon = (id: string) => kindOf(id) as IconName;

/** A station's panel hangs on the wall behind it, or leans on the nearest wall or machine. In world pixels. */
export function stationSpot(level: Level, id: string): Spot {
  const { x, y } = level.stations[id], tx = Math.floor(x), ty = Math.floor(y);
  if (kindOf(id) === 'scan') return { x: x * TILE, y: y * TILE };
  if (level.blocksSight(tx, ty - 1)) return { x: x * TILE, y: ty * TILE - 22 };
  const [dx, dy] = [[0, -1], [-1, 0], [1, 0], [0, 1]].find(([dx, dy]) => level.blocksWalk(tx + dx, ty + dy)) ?? [0, 0];
  return { x: (x + dx * 0.34) * TILE, y: (y + dy * 0.34) * TILE };
}

function station(ctx: Ctx, level: Level, id: string) {
  const { x, y } = stationSpot(level, id), kind = stationIcon(id);
  if (kind === 'scan') return put(ctx, [...drum(0, -4, 60, 40, '#3f8fd6', 9), [oval(0, -4, 44, 28), '#9fe6ff', null, 3], flat(oval(0, -4, 27, 16), WHITE)], x, y);
  const urgent = kind === 'reactor' || kind === 'oxygen' || kind === 'lights' || kind === 'comms', watch = kind === 'cameras' || kind === 'vitals' || kind === 'radar';
  put(ctx, [[box(-37, -37, 74, 74, 13), urgent ? '#c23446' : watch ? '#1f7a5c' : '#2b3a78'], [box(-29, -29, 58, 58, 9), urgent ? '#5a1430' : watch ? '#0c3b33' : '#101a54', null, 2.5]], x, y);
  put(ctx, ICONS[kind] as Part[], x, y, 1.02, 2.2, 1);
}

const vent = (ctx: Ctx, { x, y }: Spot) => {
  put(ctx, [[box(-37, -31, 74, 62, 8), '#59668f'], [box(-29, -23, 58, 46, 5), '#c23446', null, 3], [box(-23, -17, 46, 8, 3) + box(-23, -4, 46, 8, 3) + box(-23, 9, 46, 8, 3), '#3d0f22', null, 2]], x * TILE, y * TILE);
};

/** The leaves of a closed door, drawn over the doorway of a locked room. */
export function paintDoor(ctx: Ctx, w: number, h: number) {
  const wide = w >= h, half = (wide ? w : h) / 2, leaf = (at: number): Part[] => (wide
    ? [...block(at + 2, 8, half - 4, h - 16, '#4f8cf0', 18, 6), [box(at + 16, 20, half - 32, h * 0.3, 5), '#a9dcff', null, 3]]
    : [...block(8, at + 2, w - 16, half - 4, '#4f8cf0', 14, 6), [box(w * 0.32, at + 16, w * 0.36, half - 44, 5), '#a9dcff', null, 3]]);
  put(ctx, [...leaf(0), ...leaf(half), [circle(w / 2, h / 2, 15), RED, null, 4], [circle(w / 2 - 4, h / 2 - 4, 4), 'rgba(255,255,255,.7)', null, 0]], 0, 0);
}

/** Paints one square piece of a level. (ox, oy) is its top left corner in world pixels. */
export function paintMap(ctx: Ctx, level: Level, ox: number, oy: number) {
  const { width, height } = ctx.canvas, { def } = level, colors = THEMES[def.theme], shape = floorShape(level);
  const view: Rect = [ox, oy, ox + width, oy + height], shown = ([x, y, w, h]: readonly number[], margin = 90) => x + w + margin > ox && y + h + margin > oy && x - margin < ox + width && y - margin < oy + height;
  const isFloor = (x: number, y: number) => !level.blocksSight(x, y);
  const [fx, fy, tx, ty] = [Math.floor(ox / TILE) - 1, Math.floor(oy / TILE) - 1, Math.ceil((ox + width) / TILE) + 1, Math.ceil((oy + height) / TILE) + 1];
  const outline = (width: number, color: string) => {
    ctx.lineWidth = width * 2;
    ctx.strokeStyle = color;
    ctx.stroke(shape);
  };
  ctx.save();
  ctx.translate(-ox, -oy);
  ctx.lineJoin = 'round';

  // The hull: the shape of the floor grown outwards, with plates riveted onto it
  outline(HULL + 10, INK);
  outline(HULL + 3, shade(colors.hull, 0.22));
  outline(HULL - 5, colors.hull);
  ctx.globalCompositeOperation = 'source-atop';
  for (let y = fy; y < ty; y++) for (let x = fx; x < tx; x++) {
    if (x % 2 || y % 2) continue;
    ctx.fillStyle = chance(x, y) < 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(8,12,44,.09)';
    ctx.fillRect(x * TILE, y * TILE, TILE * 2, TILE * 2);
    ctx.fillStyle = 'rgba(8,12,44,.28)';
    ctx.fillRect(x * TILE, y * TILE, TILE * 2, 3);
    ctx.fillRect(x * TILE, y * TILE, 3, TILE * 2);
    ctx.fillRect(x * TILE + 12, y * TILE + 12, 6, 6);
    ctx.fillRect(x * TILE + 142, y * TILE + 12, 6, 6);
  }
  ctx.globalCompositeOperation = 'source-over';

  // The tops of the walls, then the floor inside them
  outline(WALL + 6, INK);
  outline(WALL, shade(colors.wall, 0.35));
  outline(WALL - 7, colors.wall);
  outline(6, INK);
  for (const { rect } of def.halls) if (shown(area(rect))) floor(ctx, rect, colors.hall, colors.style, view);
  for (const [id, room] of Object.entries(def.rooms)) {
    const [color, style] = id === 'main' ? { ship: ['#c3cade', 'tile'], base: ['#e7ebf5', 'tile'], snow: ['#eef5fd', 'snow'], airship: ['#d0a064', 'plank'], lab: ['#b6b0dc', 'tile'] }[def.theme] as [string, Style] : FLOORS[id];
    for (const door of room.doors) if (shown(area(door))) floor(ctx, door, shade(colors.hall, -0.12), 'tile', view);
    for (const rect of room.rects) if (shown(area(rect))) floor(ctx, rect, color, style, view);
  }
  extras(ctx, level);

  // Dashes along the hallways, and chevrons pointing into the rooms
  ctx.strokeStyle = 'rgba(47,107,255,.34)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const { rect } of def.halls) {
    const [x, y, w, h] = area(rect);
    ctx.setLineDash([30, 34]);
    ctx.beginPath();
    if (w >= h) ctx.moveTo(x + 40, y + h / 2), ctx.lineTo(x + w - 40, y + h / 2);
    else ctx.moveTo(x + w / 2, y + 40), ctx.lineTo(x + w / 2, y + h - 40);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const doors = Object.values(def.rooms).flatMap((room) => room.doors.map((door) => ({ door, inside: room.rects[0], key: String(door) })));
  for (const { door, inside, key } of doors) doorway(ctx, level, door, inside, doors.filter((d) => d.key === key).length > 1 ? null : colors.accent);

  // Shade where walls meet the floor, then the front of every wall that faces us
  for (let y = fy; y < ty; y++) for (let x = fx; x < tx; x++) {
    if (!isFloor(x, y)) continue;
    const px = x * TILE, py = y * TILE;
    if (!isFloor(x, y - 1)) {
      const g = ctx.createLinearGradient(0, py, 0, py + 38);
      g.addColorStop(0, 'rgba(8,12,44,.42)');
      g.addColorStop(1, 'rgba(8,12,44,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px, py, TILE, 38);
    }
    ctx.fillStyle = 'rgba(8,12,44,.13)';
    if (!isFloor(x - 1, y)) ctx.fillRect(px, py, 11, TILE);
    if (!isFloor(x + 1, y)) ctx.fillRect(px + TILE - 11, py, 11, TILE);
  }
  for (let y = fy; y <= ty; y++) for (let x = fx - 40; x < tx; x++) {
    if (!isFloor(x, y) || isFloor(x, y - 1) || (isFloor(x - 1, y) && !isFloor(x - 1, y - 1))) continue; // only the left end of each run
    let end = x;
    while (isFloor(end, y) && !isFloor(end, y - 1)) end++;
    wallFront(ctx, x * TILE, y * TILE, (end - x) * TILE, colors, x + y);
  }

  // The names of the rooms, painted on the floor
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const room of Object.values(def.rooms)) {
    const [x, y, w, h] = area(room.rects[0]), size = Math.min(54, (w / room.name.length) * 1.25);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillStyle = 'rgba(12,17,48,.42)';
    const half = ctx.measureText(room.name.toUpperCase()).width / 2 / TILE, cx = (x + w / 2) / TILE;
    // The lowest row of tiles where nothing stands on the name
    const free = (row: number) => ![...level.vents, ...Object.keys(level.stations).map((id) => { const s = stationSpot(level, id); return { x: s.x / TILE, y: s.y / TILE }; })].some((s) => Math.abs(s.y - row - 0.5) < 0.95 && Math.abs(s.x - cx) < half + 0.55)
      && Array.from({ length: Math.ceil(half * 2) + 1 }, (_, i) => Math.floor(cx - half + i)).every((tx) => !level.blocksWalk(tx, row) && !level.blocksWalk(tx, row - 1));
    let row = (y + h) / TILE - 1;
    while (row > y / TILE && !free(row)) row--;
    ctx.fillText(room.name.toUpperCase(), x + w / 2, (row > y / TILE ? row + 0.5 : (y + h) / TILE - 0.5) * TILE);
  }

  for (const spot of level.vents) if (shown([spot.x * TILE, spot.y * TILE, 0, 0])) vent(ctx, spot);
  for (const [kind, ...rect] of def.props) {
    const [x, y, w, h] = area(rect);
    if (!shown([x, y, w, h])) continue;
    softShadow(ctx, kind, x, y, w, h);
    put(ctx, PAINT[kind](w, h, def.theme, x + y), x, y);
    if (kind === 'table') put(ctx, ICONS.button as Part[], x + w / 2, y + h / 2 - 22, 1.5, 2.6, 1);
  }
  for (const id of Object.keys(level.stations)) {
    const { x, y } = stationSpot(level, id);
    if (shown([x, y, 0, 0])) station(ctx, level, id);
  }
  ctx.restore();
}

/** The front of a wall: panels, a light strip and now and then a window or a pipe. */
function wallFront(ctx: Ctx, x: number, y: number, w: number, { face, wall, accent }: Colors, seed: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(x - 6, y - FACE - 5, w + 12, FACE + 9);
  ctx.fillStyle = face;
  ctx.fillRect(x, y - FACE, w, FACE);
  ctx.fillStyle = shade(face, 0.3);
  ctx.fillRect(x, y - FACE, w, 6);
  ctx.fillStyle = shade(face, -0.28);
  ctx.fillRect(x, y - 14, w, 14);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y - 16, w, 3);
  for (let i = 0; i * 160 < w; i++) {
    const px = x + i * 160, roll = chance(i, seed), room = w - i * 160;
    ctx.fillStyle = shade(wall, -0.1);
    if (i) ctx.fillRect(px - 2, y - FACE, 4, FACE - 14);
    if (room < 130) continue;
    if (roll < 0.34) put(ctx, [[box(0, 0, 92, 24, 7), '#16204f', null, 3], flat(box(5, 5, 82, 14, 4), '#2f5fd0'), flat(circle(20, 11, 2) + circle(48, 14, 1.6) + circle(70, 9, 2), WHITE)], px + 34, y - FACE + 14);
    else if (roll < 0.6) put(ctx, [[box(0, 0, 100, 8, 4), accent, null, 2.5]], px + 30, y - FACE + 20);
    else if (roll < 0.8) put(ctx, [[box(0, 0, 130, 10, 5), shade(face, -0.35), null, 2.5], [box(24, -3, 12, 16, 3) + box(94, -3, 12, 16, 3), STEEL, null, 2]], px + 14, y - FACE + 18);
  }
}

/** A doorway: a colored frame on both sides, and chevrons that point into the room. A door between two rooms has none. */
function doorway(ctx: Ctx, level: Level, door: Rect, inside: Rect, accent: string | null) {
  const [x, y, w, h] = area(door), wide = !level.blocksSight(door[0], door[1] - 1) || !level.blocksSight(door[0], door[3] + 1);
  const post = (px: number, py: number, pw: number, ph: number) => put(ctx, [[box(0, 0, pw, ph, 5), '#4f8cf0', null, 4], flat(pw > ph ? box(6, 4, pw - 12, 4, 2) : box(4, 6, 4, ph - 12, 2), 'rgba(255,255,255,.55)')], px, py);
  if (wide) post(x - 3, y, 15, h), post(x + w - 12, y, 15, h);
  else post(x, y - 3, w, 15), post(x, y + h - 12, w, 15);
  if (!accent) return;
  const dx = wide ? 0 : Math.sign(inside[0] - door[0]) || (inside[0] <= door[0] ? -1 : 1), dy = wide ? (inside[1] > door[1] ? 1 : -1) : 0;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 9;
  ctx.beginPath();
  for (const at of [-15, 11]) ctx.moveTo(at - 8, -15), ctx.lineTo(at + 7, 0), ctx.lineTo(at - 8, 15);
  ctx.stroke();
  ctx.restore();
}

/** One-off decorations that make a map its own place. */
function extras(ctx: Ctx, level: Level) {
  const { theme, table } = level.def, x = table.x * TILE, y = table.y * TILE;
  if (theme === 'airship') { // the red carpet through the Main Hall
    ctx.fillStyle = '#c22f3f';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 9;
    for (const [cx, cy, w, h] of [[29.7, 3, 4.6, 10], [22, 5.4, 20, 5.2]]) {
      ctx.fillRect(cx * TILE, cy * TILE, w * TILE, h * TILE);
      ctx.strokeRect(cx * TILE + 14, cy * TILE + 14, w * TILE - 28, h * TILE - 28);
    }
    ctx.fillRect(29.9 * TILE + 16, 3 * TILE + 24, 4.2 * TILE - 32, 10 * TILE - 48);
    return;
  }
  // rings around the meeting table
  ctx.strokeStyle = { ship: 'rgba(47,107,255,.3)', base: 'rgba(70,209,138,.4)', snow: 'rgba(95,160,230,.35)', lab: 'rgba(209,123,255,.45)' }[theme];
  for (const [r, width] of [[1, 16], [1.35, 6]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, table.rx * TILE * r, table.ry * TILE * r, 0, 0, 7);
    ctx.stroke();
  }
}

// ---- What lies outside: a square picture that repeats without seams ----
export const SKY_SIZE = 1024;
export const SKY_COLOR: Record<Theme, string> = { ship: '#0b1040', base: '#5b6a92', snow: '#d6e5f6', airship: '#4f86de', lab: '#372a68' };
export function paintSky(ctx: Ctx, theme: Theme) {
  ctx.fillStyle = SKY_COLOR[theme];
  ctx.fillRect(0, 0, SKY_SIZE, SKY_SIZE);
  /** Draws something, and again across every edge it touches. */
  const around = (x: number, y: number, draw: () => void) => {
    for (const dx of [-SKY_SIZE, 0, SKY_SIZE]) for (const dy of [-SKY_SIZE, 0, SKY_SIZE]) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw();
      ctx.restore();
    }
  };
  const scatter = (n: number, seed: number, draw: (i: number, size: number) => void) => {
    for (let i = 0; i < n; i++) around(chance(i, seed) * SKY_SIZE, chance(seed, i) * SKY_SIZE, () => draw(i, chance(i, seed + 7)));
  };
  const blob = (r: number, color: string) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color.slice(0, 7)}00`);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  };
  if (theme === 'ship') {
    scatter(5, 3, (i, s) => blob(260 + s * 160, ['#2b2a9a66', '#6a37c455', '#1f5fc055'][i % 3]));
    ctx.fillStyle = '#fff';
    scatter(230, 11, (i, s) => { ctx.globalAlpha = 0.35 + s * 0.65; ctx.beginPath(); ctx.arc(0, 0, 0.9 + (i % 9 === 0 ? 2.4 : s * 1.3), 0, 7); ctx.fill(); });
  } else if (theme === 'airship') {
    ctx.globalAlpha = 0.5;
    scatter(9, 5, (_, s) => blob(210 + s * 90, '#7fb2ffcc'));
    for (const [n, seed, alpha, up] of [[7, 13, 0.55, 0], [6, 23, 0.95, 7]]) scatter(n, seed, (i, s) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = up ? '#fff' : '#bcd8ff';
      ctx.beginPath();
      for (let k = 0; k < 5; k++) ctx.ellipse((k - 2) * (34 + s * 22), Math.sin(k + i) * 8 - (k === 2 ? 16 : 0), 38 + s * 20, 26 + (k === 2 ? 14 : 0), 0, 0, 7);
      ctx.fill();
    });
  } else {
    const ground = { base: ['#4e5c84', '#6d7da6', '#46527a'], snow: ['#bfd4ec', '#f2f8ff', '#8fa9cc'], lab: ['#2c2156', '#47388a', '#241a49'] }[theme as 'base' | 'snow' | 'lab'];
    scatter(26, 3, (i, s) => { ctx.fillStyle = ground[i % 2]; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(0, 0, 70 + s * 110, 22 + s * 34, s, 0, 7); ctx.fill(); });
    if (theme === 'base') scatter(13, 17, (_, s) => put(ctx, [[oval(0, 0, 30 + s * 44, 19 + s * 28), ground[1], null, 4], flat(oval(3, 5, 23 + s * 36, 13 + s * 21), ground[2])], 0, 0));
    if (theme === 'snow') scatter(12, 19, (_, s) => put(ctx, PAINT.rock(160, 80, theme, 0), 0, 0, 0.55 + s * 0.75));
    if (theme === 'lab') scatter(11, 31, (i, s) => (i % 3 ? put(ctx, [['M-40 26L-32-10L-6-28L26-18L42 8L36 26Z', '#54469a'], flat('M-40 26L-32-10L-14 2L-12 26Z', 'rgba(8,12,44,.3)')], 0, 0, 0.7 + s) : put(ctx, PAINT.crystal(240, 240, theme, 0).slice(3), -120, -120, 0.35 + s * 0.3)));
  }
  ctx.globalAlpha = 1;
}
