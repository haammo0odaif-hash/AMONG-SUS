import { corners, inShape, kindOf, type Level, type Rect, type Spot } from '../shared/level.ts';
import { BLUE, box, circle, DARK, GOLD, GREEN, ICONS, type IconName, INK, ORANGE, oval, paint, type Part, PINK, RED, shade, SKY, SLIME, STEEL, WHITE, YELLOW } from './art.ts';

export const TILE = 80; // world pixels per tile
export const FONT = '"Fredoka Variable", ui-rounded, system-ui, sans-serif';
const FACE = 62; // how much of a wall's front can be seen above the floor below it
const WALL = 0.62 * TILE; // how far walls reach beyond the floor
const UPPER = 20; // the Airship's floor is golden above this row

type Ctx = CanvasRenderingContext2D;
type Theme = Level['def']['theme'];
interface Colors { hull: string; rim: string; yard: string; wall: string; face: string; hall: string; accent: string; style: Style; round: number }
type Style = 'tile' | 'panel' | 'grate' | 'plank' | 'carpet' | 'checker';
/** `yard` is the ground between the rooms, `round` how round the corners of the body are, in tiles. */
const THEMES: Record<Theme, Colors> = {
  ship: { hull: '#333c55', rim: '#5b6888', yard: '#1b2136', wall: '#3f4a68', face: '#6a78a0', hall: '#adb2c1', accent: '#ffb52e', style: 'tile', round: 0.5 },
  base: { hull: '#6f82ad', rim: '#c9e0ff', yard: '#4a7f52', wall: '#3e4d73', face: '#8799c2', hall: '#dfe2e8', accent: '#46d18a', style: 'tile', round: 1.2 },
  snow: { hull: '#4b5e82', rim: '#93b3dd', yard: '#e2edfa', wall: '#3c4c6e', face: '#768db7', hall: '#c0cadb', accent: '#5fd0ff', style: 'tile', round: 0.8 },
  airship: { hull: '#9c2233', rim: '#d5505f', yard: '#5f1726', wall: '#4d2738', face: '#8f4555', hall: '#b7b0b6', accent: '#ffcf3a', style: 'tile', round: 3.6 },
  lab: { hull: '#443a76', rim: '#8072cb', yard: '#2b2157', wall: '#3d356c', face: '#766abb', hall: '#b7b6d6', accent: '#d17bff', style: 'tile', round: 1 },
};
/** The floor of each room: color and pattern. Dark, so the rooms stand out from the bright hallways, except where people meet, heal or do research. */
const FLOORS: Record<string, [string, Style]> = {
  medbay: ['#bfe0e0', 'checker'], medical: ['#d9e6e4', 'checker'], laboratory: ['#c9d6ea', 'checker'], labA: ['#bdc4ea', 'checker'], labB: ['#c9bdea', 'checker'], cafeteria: ['#c9ccd6', 'tile'], greenhouse: ['#a5cc93', 'tile'],
  navigation: ['#36497f', 'panel'], cockpit: ['#414b78', 'panel'], reactor: ['#584b6e', 'grate'], engine: ['#4f5677', 'grate'], chamber: ['#493d78', 'grate'],
  security: ['#37456c', 'panel'], admin: ['#2f478f', 'carpet'], administration: ['#2d4f8a', 'carpet'], control: ['#3a3b87', 'panel'], office: ['#6b4a30', 'plank'],
  electrical: ['#575860', 'panel'], storage: ['#5d5a50', 'panel'], cargo: ['#5e4835', 'panel'], communications: ['#48447d', 'panel'], specimen: ['#53438a', 'checker'],
  dropship: ['#43517a', 'panel'], vault: ['#6d5726', 'checker'], kitchen: ['#565062', 'checker'], emergency: ['#6c3048', 'panel'], bay: ['#7c89ad', 'panel'],
};

const area = ([x0, y0, x1, y1]: Rect) => [x0 * TILE, y0 * TILE, (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE] as const;
/** The same "random" number for the same place every time, so a map looks alike on every screen. */
const chance = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

const once = <T>(make: (level: Level) => T) => {
  const made = new Map<Level, T>();
  return (level: Level) => made.get(level) ?? made.set(level, make(level)).get(level)!;
};
const trace = (path: Path2D | Ctx, points: [number, number][]) => {
  points.forEach(([x, y], i) => (i ? path.lineTo(x * TILE, y * TILE) : path.moveTo(x * TILE, y * TILE)));
  path.closePath();
};
/** The line around all floor, and the floor outside the rooms. */
const floorShape = once((level) => { const { edge, halls } = level.draw(TILE); return { edge: new Path2D(edge), halls: new Path2D(halls) }; });
/** The body of the map as one path. */
const bodyShape = once(({ def: { hull, theme } }) => {
  const path = new Path2D(), n = hull.length, half = (i: number) => { const [ax, ay] = hull[i % n], [bx, by] = hull[(i + 1) % n]; return [((ax + bx) / 2) * TILE, ((ay + by) / 2) * TILE] as const; };
  path.moveTo(...half(n - 1));
  hull.forEach(([x, y], i) => path.arcTo(x * TILE, y * TILE, ...half(i), THEMES[theme].round * TILE));
  path.closePath();
  return path;
});
/** The ground between the rooms: tiles inside the body with nothing but wall around them. */
const yards = once((level) => {
  const tiles = new Set<number>(), near = [-1, 0, 1], key = (x: number, y: number) => (y + 9) * 999 + x + 9, { w, h, def } = level;
  for (let y = -3; y < h + 3; y++) for (let x = -3; x < w + 3; x++) {
    if (near.every((dy) => near.every((dx) => level.blocksSight(x + dx, y + dy) && inShape(x + 0.5 + dx * 1.3, y + 0.5 + dy * 1.3, def.hull)))) tiles.add(key(x, y));
  }
  return (x: number, y: number) => tiles.has(key(x, y));
});
const steel = document.createElement('canvas'); // the plates of one piece of a map are painted here first

// ---- Floors ----
function floor(ctx: Ctx, rect: Rect, color: string, style: Style, view: Rect, shape?: Path2D) {
  const [x, y, w, h] = area(rect);
  ctx.save();
  if (!shape) (shape = new Path2D()).rect(x, y, w, h);
  ctx.clip(shape);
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
  else {
    each(TILE / 2, TILE / 2, (px, py, col, row) => {
      if ((col + row) % 2) return;
      ctx.fillStyle = shade(color, -0.06);
      ctx.fillRect(px + 12, py + 12, 16, 16);
    });
    ctx.strokeStyle = shade(color, 0.3);
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 26, y + 26, w - 52, h - 52);
  }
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

/** The yellow and black ring under the emergency button. */
const hazard = (x: number, y: number, s = 1): Part[] => {
  const at = (a: number, r: number) => `${x + Math.cos(a) * r * s} ${y + Math.sin(a) * r * 0.7 * s}`;
  return [[oval(x, y, 66 * s, 46 * s), YELLOW, null, 3], flat([0, 1, 2, 3, 4, 5].map((i) => `M${at(i * 1.047, 66)}L${at(i * 1.047 + 0.45, 66)}L${at(i * 1.047 + 0.45, 44)}L${at(i * 1.047, 44)}Z`).join(''), INK), [oval(x, y, 44 * s, 30 * s), DARK, null, 3]];
};
const leaf = (x: number, y: number, dx: number, dy: number, wide: number, color: string): Part[] => [[`M${x} ${y}Q${x + dx / 2 - dy * wide} ${y + dy / 2 + dx * wide} ${x + dx} ${y + dy}Q${x + dx / 2 + dy * wide} ${y + dy / 2 - dx * wide} ${x} ${y}Z`, color], [`M${x + dx * 0.15} ${y + dy * 0.15}L${x + dx * 0.8} ${y + dy * 0.8}`, 'none', null, 2.5]];
const sprout = (x: number, y: number, s: number): Part[] => ([[-98, -52, '#2f9a4a'], [98, -52, '#2f9a4a'], [-62, -112, '#45b558'], [62, -112, '#45b558'], [0, -150, '#6fd66e']] as const).flatMap(([dx, dy, c]) => leaf(x, y, dx * s, dy * s, 0.3, c));
const pine = (x: number, y: number, s: number): Part[] => [[`M${x - 9 * s} ${y}V${y - 30 * s}H${x + 9 * s}V${y}Z`, '#7a5a45'], ...[[70, 22, '#7fc4e6'], [56, 62, '#a5dcf3'], [40, 100, '#d9f3ff']].flatMap(([r, up, c]): Part[] => {
  const w = Number(r) * s, b = y - Number(up) * s, t = b - 66 * s;
  return [[`M${x - w} ${b}Q${x - w * 0.5} ${b + 12 * s} ${x} ${b + 4 * s}T${x + w} ${b}L${x} ${t}Z`, String(c)], flat(`M${x - w * 0.55} ${b - 22 * s}L${x} ${t}L${x + w * 0.55} ${b - 22 * s}Q${x + w * 0.25} ${b - 34 * s} ${x} ${b - 24 * s}T${x - w * 0.55} ${b - 22 * s}Z`, WHITE)];
})];
const shard = (x: number, y: number, r: number, tall: number, lean: number, c: string): Part[] => [[`M${x - r} ${y}L${x - r + lean} ${y - tall * 0.7}L${x + lean} ${y - tall}L${x + r + lean} ${y - tall * 0.66}L${x + r} ${y}Z`, c], flat(`M${x - r} ${y}L${x - r + lean} ${y - tall * 0.7}L${x + lean} ${y - tall}L${x - r * 0.1} ${y}Z`, 'rgba(255,255,255,.35)')];
/** An engine pod that points to the right. */
const pod = (w: number, h: number, color: string, band: string): Part[] => [
  [`M0 ${h * 0.1}H${w * 0.5}Q${w * 0.86} ${h * 0.16} ${w * 0.98} ${h * 0.5}Q${w * 0.86} ${h * 0.84} ${w * 0.5} ${h * 0.9}H0Z`, color], flat(`M0 ${h * 0.66}H${w * 0.5}Q${w * 0.84} ${h * 0.64} ${w * 0.97} ${h * 0.5}Q${w * 0.86} ${h * 0.84} ${w * 0.5} ${h * 0.9}H0Z`, 'rgba(8,12,44,.22)'), flat(`M${w * 0.1} ${h * 0.2}H${w * 0.5}Q${w * 0.72} ${h * 0.24} ${w * 0.82} ${h * 0.36}Q${w * 0.7} ${h * 0.3} ${w * 0.5} ${h * 0.29}H${w * 0.1}Z`, 'rgba(255,255,255,.32)'),
  [`M${w * 0.79} ${h * 0.24}Q${w * 0.93} ${h * 0.34} ${w * 0.98} ${h * 0.5}Q${w * 0.93} ${h * 0.66} ${w * 0.79} ${h * 0.76}Q${w * 0.84} ${h * 0.5} ${w * 0.79} ${h * 0.24}Z`, band],
  [`M${w * 0.5} ${h * 0.05}H${w * 0.57}Q${w * 0.63} ${h * 0.5} ${w * 0.57} ${h * 0.95}H${w * 0.5}Q${w * 0.56} ${h * 0.5} ${w * 0.5} ${h * 0.05}Z`, band],
];

const PAINT: Record<string, (w: number, h: number, theme: Theme, seed: number) => Part[]> = {
  bed: (w, h) => (h > w
    ? [...block(8, 4, w - 16, h - 10, STEEL), [box(16, 12, w - 32, 32, 8), WHITE, null, 2.5], [box(14, 50, w - 28, h - 84, 8), '#3bb8b0', null, 2.5], flat(box(14, 54, w - 28, 10), '#7fe0d8')]
    : [...block(4, 8, w - 10, h - 14, STEEL), [box(12, 14, 34, h - 42, 8), WHITE, null, 2.5], [box(52, 13, w - 72, h - 40, 8), '#3bb8b0', null, 2.5], flat(box(56, 13, 10, h - 40), '#7fe0d8')]),
  cabinet: (w, h) => [...block(6, 4, w - 16, h - 8, '#dfe7f7', 20), [`M10 ${h * 0.34}H${w - 14}M10 ${h * 0.62}H${w - 14}`, 'none', null, 3], [box(w / 2 - 18, 22, 27, 27, 5), RED, null, 2], flat(box(w / 2 - 8, 26, 7, 19) + box(w / 2 - 14, 32, 19, 7), WHITE), ...leds(w / 2 - 5, h * 0.48, 1, 0, 1)],
  table: (w, h, theme) => {
    const x = w / 2, y = h / 2 - 8;
    if (theme === 'ship') return [...[0, 1, 2, 3, 4, 5].flatMap((i) => drum(x + Math.cos(i * 1.047) * (w / 2 - 30), y + Math.sin(i * 1.047) * (h / 2 - 22), 29, 22, '#2450c4', 11)), ...drum(x, y, 112, 82, '#2f6bff', 20), ...hazard(x, y)];
    if (theme === 'airship') return [...drum(x, y, w / 2 - 34, h / 2 - 26, '#a8622f', 22), ...hazard(x, y)];
    const [stone, top, line] = { base: ['#7f98c8', '#3d8fe8', '#c4e6ff'], snow: ['#8aa3cb', '#e4f1ff', '#a9c8ea'], lab: ['#5a4da0', '#7c6bd6', '#d9b8ff'] }[theme];
    return [...drum(x, y + 4, w / 2 - 4, h / 2 - 14, stone, 24), [oval(x, y, w / 2 - 30, h / 2 - 34), line, null, 3], [oval(x, y, w / 2 - 44, h / 2 - 44), top, null, 3], ...hazard(x, y + 58, 0.8),
      ...(theme === 'base' ? sprout(x, y + 6, 1.05) : theme === 'snow' ? pine(x, y + 14, 1.05) : [[box(x - 14, y - 22, 28, 32, 4), STEEL], [box(x - 40, y + 2, 80, 16, 8), STEEL], [box(x - 92, y - 130, 184, 112, 14), '#2c3566'], ...screen(x - 80, y - 120, 160, 90, SKY)] satisfies Part[])];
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
  /** A long box of plants, or of crystals in the lab, that stands along a wall. */
  garden: (w, h, theme, seed) => {
    const lab = theme === 'lab', n = Math.round(Math.max(w, h) / 62), at = (i: number) => (w >= h ? [(w / n) * (i + 0.5), h * 0.42] : [w / 2, (h / n) * (i + 0.5) - 6]);
    return [...block(3, 12, w - 6, h - 16, { base: '#e5ebf7', airship: '#a8622f', lab: '#4a4186', snow: '#8fb4e0', ship: STEEL }[theme], 20, 13), ...Array.from({ length: n }, (_, i) => {
      const [x, y] = at(i), c = Math.floor(chance(i, seed) * 3);
      return lab ? [...shard(x - 12, y + 16, 9, 40, -6, '#7dd8ff'), ...shard(x + 6, y + 18, 13, 66, 3, ['#c86bff', '#ff9bf0', '#b45cff'][c])] : leafy(x, y, 30, ['#3fae52', '#66c24a', '#38a35e'][c]);
    }).flat()];
  },
  tree: (w, h, theme) => (theme === 'snow'
    ? [...drum(w / 2, h - 34, 60, 22, '#8fb4e0', 12), ...pine(w / 2, h - 30, 0.8)]
    : [...drum(w / 2, h - 44, 46, 24, theme === 'airship' ? '#b5703a' : WHITE, 22), ...leafy(w / 2, h / 2 - 14, 64, theme === 'airship' ? '#4aa04f' : '#4dbb5f')]),
  lockers: (w, h) => Array.from({ length: Math.round(h / 80) }, (_, i) => [...block(8, 3 + i * 80, w - 18, 75, [BLUE, '#e8574f', '#f2b928'][i % 3], 14), flat(box(20, 16 + i * 80, w - 46, 5, 2) + box(20, 26 + i * 80, w - 46, 5, 2), 'rgba(8,12,44,.45)'), flat(circle(w - 26, 46 + i * 80, 4), INK)]).flat(),
  desk: (w, h) => [...block(4, 12, w - 8, h - 16, '#a86f3e', 26), [`M66 28H138L148 76H56Z`, '#39426b'], [box(72, 14, 60, 42, 5), '#16204f'], flat(box(77, 19, 50, 32, 3), SKY), [box(164, 40, 44, 34, 3), WHITE, [0, 0, 0], 2], flat(box(171, 48, 28, 4) + box(171, 57, 20, 4), STEEL), [box(22, 34, 20, 26, 5), RED, null, 2]],
  sofa: (w, h, theme) => { const c = theme === 'airship' ? '#d13b45' : '#3f7ddb'; return h > w ? [...block(2, 4, w - 4, h - 8, c, 16, 18), [box(16, 26, w - 32, h - 68, 12), shade(c, 0.22), null, 3], [`M18 ${h / 2 - 8}H${w - 18}`, 'none', null, 3], [box(6, 4, w - 12, 26, 12) + box(6, h - 48, w - 12, 26, 12), shade(c, -0.12)]] : [...block(4, 2, w - 8, h - 6, c, 14, 18), [box(26, 24, w - 52, h - 44, 12), shade(c, 0.22), null, 3], [`M${w / 2} 26V${h - 22}`, 'none', null, 3], [box(4, 10, 24, h - 20, 11) + box(w - 28, 10, 24, h - 20, 11), shade(c, -0.12)]]; },
  specimen: (w, h, _t, seed) => [...block(6, 4, w - 12, h - 8, '#4b4a78', 26, 22), [box(22, 18, w - 44, h - 78, 40), '#b98bff'], flat(box(34, 34, 12, h - 130, 6), 'rgba(255,255,255,.55)'),
    [`M${w / 2 - 26} ${h / 2 + 24}Q${w / 2 - 34} ${h / 2 - 34} ${w / 2} ${h / 2 - 38}T${w / 2 + 26} ${h / 2 + 24}q-8 14-14 0q-6 16-13 0q-7 15-12 0q-7 14-13 0Z`, chance(seed, 2) < 0.5 ? SLIME : '#6fe3d0'], [circle(w / 2 - 9, h / 2 - 8, 7) + circle(w / 2 + 11, h / 2 - 8, 7), INK, null, 0], flat(circle(w - 46, 60, 6) + circle(w - 54, h - 110, 5) + circle(w - 42, h - 150, 4), 'rgba(255,255,255,.7)')],
  rock: (w, h) => [[`M10 ${h - 8}L22 30L58 8L100 20L138 14L${w - 6} 48L${w - 12} ${h - 8}Z`, '#6f84a8'], flat(`M10 ${h - 8}L22 30L44 44L40 ${h - 8}Z`, 'rgba(8,12,44,.22)'), [`M20 34L58 6L100 18L138 11L${w - 6} 46Q${w - 30} 36 126 44T72 34T20 34Z`, WHITE, null, 2.5]],
  safe: (w, h) => [...block(4, 6, w - 8, h - 10, '#7d89ad', 30, 14), [box(20, 18, w - 40, h - 74, 10), '#a5b1d0', null, 3], [circle(w / 2, h / 2 - 20, 30), GOLD], [circle(w / 2, h / 2 - 20, 11), '#c98d1a', null, 2.5], [`M${w / 2} ${h / 2 - 50}V${h / 2 + 10}M${w / 2 - 30} ${h / 2 - 20}H${w / 2 + 30}`, 'none', null, 4], [box(30, h - 46, 40, 18, 3) + box(78, h - 46, 40, 18, 3) + box(52, h - 62, 40, 18, 3), GOLD, null, 2.5]],
  counter: (w, h) => [...block(4, 8, w - 8, h - 12, '#e8d8bd', 28), [circle(62, 58, 36), '#e8a44a'], [circle(62, 58, 27), '#d8412f', null, 2], flat(circle(52, 50, 6) + circle(74, 54, 6) + circle(60, 72, 6) + circle(72, 38, 4), '#ffe08a'), [box(128, 36, 52, 42, 10), STEEL], [box(116, 48, 12, 8, 3) + box(180, 48, 12, 8, 3), DARK, null, 2], flat(oval(154, 42, 19, 6), '#c9ddf5'), [`M222 78V44Q222 34 230 34T238 44V78ZM250 78V40H262V78Z`, WHITE, null, 2.5], flat(circle(280, 66, 10), SLIME)],
  stove: (w, h) => [...block(6, 4, w - 14, h - 8, '#59638a', 18), ...[0, 1, 2].flatMap((i): Part[] => [[circle(w / 2 - 2, 48 + i * 76, 25), '#232b52', null, 2.5], [circle(w / 2 - 2, 48 + i * 76, 15), i === 1 ? '#ff6a2e' : '#4a5585', null, 2.5]]), ...leds(24, h - 44, 3, 16, 4)],
  crystal: (w, h) => [...drum(w / 2, h - 62, w / 2 - 8, 44, '#5a4da0', 16), ...shard(w / 2 - 62, h - 60, 20, 92, -18, '#7dd8ff'), ...shard(w / 2 + 62, h - 58, 22, 100, 20, '#ff9bf0'), ...shard(w / 2, h - 44, 32, 176, 4, '#c86bff'), ...shard(w / 2 - 34, h - 32, 18, 74, -8, '#e6a8ff'), ...shard(w / 2 + 40, h - 34, 16, 62, 10, '#9fe6ff')],
  helm: (w, h) => {
    const x = w / 2, y = h / 2 - 12, spokes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * 0.785 + 0.39; return `M${x + Math.cos(a) * 16} ${y + Math.sin(a) * 16}L${x + Math.cos(a) * 72} ${y + Math.sin(a) * 72}`; }).join('');
    return [...block(w / 2 - 34, h / 2, 68, h / 2 - 8, '#6b3f22', 20), [spokes, 'none', null, 17], [circle(x, y, 56) + circle(x, y, 40), '#c98d4f'], [spokes, 'none', null, 7], [circle(x, y, 19), GOLD], [circle(x, y, 7), '#a8622f', null, 2.5]];
  },
  // On the body and around it
  nozzle: (w, h) => [
    [`M${w} ${h * 0.24}H${w * 0.5}L${w * 0.16} ${h * 0.06}V${h * 0.94}L${w * 0.5} ${h * 0.76}H${w}Z`, '#56627f'], flat(`M${w} ${h * 0.56}H${w * 0.2}V${h * 0.92}L${w * 0.5} ${h * 0.76}H${w}Z`, 'rgba(8,12,44,.25)'), [box(w * 0.46, h * 0.14, 40, h * 0.72, 12), '#7d8bad'], [box(w * 0.64, h * 0.18, 30, h * 0.64, 10), ORANGE],
    [oval(w * 0.16, h / 2, w * 0.1, h * 0.44), '#2a3148'], [oval(w * 0.16, h / 2, w * 0.072, h * 0.34), ORANGE, null, 3], flat(oval(w * 0.165, h / 2, w * 0.04, h * 0.2), '#ffe38a'),
  ],
  tower: (w, h) => [[`M${w * 0.18} ${h}V${h * 0.5}L${w * 0.32} ${h * 0.34}H${w * 0.68}L${w * 0.82} ${h * 0.5}V${h}Z`, '#56627f'], [box(w * 0.3, h * 0.14, w * 0.4, h * 0.26, 10), '#7d8bad'], [box(w * 0.38, h * 0.2, w * 0.24, h * 0.12, 5), SKY, null, 3], [circle(w / 2, h * 0.08, 10), RED, null, 3], flat(box(w * 0.3, h * 0.6, w * 0.4, 9, 4), ORANGE)],
  cabin: (w, h, theme) => {
    const c = theme === 'airship' ? '#7f1c2c' : '#4c5876';
    return [[`M10 ${h * 0.46}L46 10H${w - 46}L${w - 10} ${h * 0.46}V${h * 0.6}L${w - 40} ${h - 8}H40L10 ${h * 0.6}Z`, c], flat(`M10 ${h * 0.52}H${w - 10}V${h * 0.6}L${w - 40} ${h - 8}H40L10 ${h * 0.6}Z`, 'rgba(8,12,44,.25)'), [box(58, 28, w - 116, h * 0.32, 14), '#16204f'], flat(box(67, 36, w - 134, h * 0.32 - 16, 9), '#3f9be0'), flat(`M${w * 0.32} 36h${w * 0.07}l-26 ${h * 0.32 - 16}h${-w * 0.07}Z`, 'rgba(255,255,255,.4)'), [box(w * 0.42, h * 0.68, w * 0.16, 14, 6), theme === 'airship' ? GOLD : ORANGE, null, 3]];
  },
  pod: (w, h) => pod(w, h, '#b52a3c', '#e8a13c'),
  goldpod: (w, h) => pod(w, h, '#dba44a', '#b52a3c'),
  vat: (w, h, theme) => {
    const c = theme === 'lab' ? '#8f5cf0' : '#3fb2f5';
    return [[box(w * 0.08, h * 0.78, w * 0.84, h * 0.2, 18), '#4a4f7d'], [box(w * 0.16, h * 0.14, w * 0.68, h * 0.7, w * 0.16), c], flat(box(w * 0.22, h * 0.2, w * 0.56, h * 0.58, w * 0.12), 'rgba(255,255,255,.16)'), ...shard(w * 0.54, h * 0.74, w * 0.13, h * 0.42, 6, theme === 'lab' ? '#e6a8ff' : '#c9f1ff'), ...shard(w * 0.36, h * 0.75, w * 0.08, h * 0.24, -6, theme === 'lab' ? '#ff9bf0' : '#8fe0ff'),
      flat(circle(w * 0.68, h * 0.36, 8) + circle(w * 0.32, h * 0.44, 6) + circle(w * 0.62, h * 0.27, 5), 'rgba(255,255,255,.6)'), flat(box(w * 0.23, h * 0.26, 12, h * 0.42, 6), 'rgba(255,255,255,.6)'), [box(w * 0.08, h * 0.05, w * 0.84, h * 0.16, 18), '#6f76a8'], ...leds(w * 0.3, h * 0.88, 4, w * 0.13, w)];
  },
  shards: (w, h) => ([[0.24, 0.8, 0.07, 0.36, -0.06, '#7dd8ff'], [0.78, 0.8, 0.08, 0.42, 0.07, '#ff9bf0'], [0.5, 0.84, 0.13, 0.8, 0.02, '#b45cff'], [0.36, 0.9, 0.09, 0.5, -0.05, '#d98cff'], [0.65, 0.92, 0.08, 0.4, 0.05, '#8fd8ff'], [0.5, 0.96, 0.07, 0.24, 0, '#ffb8f4']] as const).flatMap(([x, y, r, tall, lean, c]) => shard(w * x, h * y, w * r, h * tall, w * lean, c)),
  boulder: (w, h) => {
    const p = (list: number[]) => `M${list.map((n, i) => (n * (i % 2 ? h : w)).toFixed(1)).join(' ')}Z`;
    return [[p([0.02, 0.94, 0.05, 0.58, 0.2, 0.34, 0.38, 0.44, 0.5, 0.94]), '#667ca2'], flat(p([0.02, 0.94, 0.05, 0.58, 0.14, 0.68, 0.16, 0.94]), 'rgba(8,12,44,.2)'), [p([0.05, 0.6, 0.2, 0.33, 0.38, 0.43, 0.4, 0.56, 0.3, 0.52, 0.22, 0.62, 0.13, 0.56]), WHITE],
      [p([0.28, 0.98, 0.33, 0.36, 0.52, 0.06, 0.76, 0.2, 0.93, 0.56, 0.98, 0.98]), '#7a90b6'], flat(p([0.28, 0.98, 0.33, 0.36, 0.47, 0.52, 0.5, 0.98]), 'rgba(8,12,44,.2)'), flat(p([0.7, 0.98, 0.74, 0.58, 0.93, 0.56, 0.98, 0.98]), 'rgba(255,255,255,.12)'), [p([0.33, 0.38, 0.52, 0.05, 0.76, 0.19, 0.88, 0.45, 0.77, 0.42, 0.69, 0.54, 0.58, 0.4, 0.47, 0.5, 0.4, 0.38]), WHITE]];
  },
  drift: (w, h, _t, seed) => { // no outline: it melts into the snow around it
    const top = [0, 0.32, 0.16, 0.42, 0.06, 0.3, 0.2, 0.4, 0].map((n, i) => [(i / 8) * w, i % 8 ? h * (n + chance(i, seed) * 0.16) : h * 0.8]);
    const heap = (by: number) => `M0 ${h * 0.8 + by}${top.slice(1).map(([x, y], i) => { const [ax, ay] = top[i]; return `C${i ? ax + w / 18 : ax} ${(i ? ay : h * 0.55) + by} ${i < 7 ? x - w / 18 : x} ${(i < 7 ? y : h * 0.55) + by} ${x} ${y + by}`; }).join('')}C${w} ${h * 0.97 + by} ${w * 0.8} ${h * 0.86 + by} ${w * 0.56} ${h * 0.92 + by}S0 ${h + by} 0 ${h * 0.8 + by}Z`;
    return [flat(heap(h * 0.06), '#bfd2ec'), flat(heap(0), WHITE), flat(oval(w * 0.3, h * 0.66, w * 0.12, h * 0.05) + oval(w * 0.66, h * 0.72, w * 0.16, h * 0.05), '#dbe7f7')];
  },
  // Between the rooms
  pipes: (w, h, theme) => { const c = theme === 'airship' ? '#8a5a35' : '#3f4a67'; return [0, 1, 2].flatMap((i): Part[] => [[box(6, 12 + i * (h / 3.1), w - 12, h / 4.6, h / 9), shade(c, i * 0.07), null, 4], flat(box(16, 17 + i * (h / 3.1), w - 32, 6, 3), 'rgba(255,255,255,.16)'), [box(w * 0.2, 6 + i * (h / 3.1), 16, h / 3.5, 4) + box(w * 0.7, 6 + i * (h / 3.1), 16, h / 3.5, 4), theme === 'airship' ? '#b98a4e' : '#5d6a8c', null, 3]]); },
  fan: (w, h, theme) => [[box(8, 8, w - 16, h - 16, 16), theme === 'airship' ? '#74192a' : '#38435e'], [circle(w / 2, h / 2, w * 0.38), '#121730'], ...[0, 1, 2, 3, 4].flatMap((i) => leaf(w / 2, h / 2, Math.cos(i * 1.257) * w * 0.33, Math.sin(i * 1.257) * w * 0.33, 0.34, '#55617f')), [circle(w / 2, h / 2, w * 0.09), STEEL, null, 3]],
  box: (w, h, theme, seed) => [...block(10, 12, w - 20, h - 22, theme === 'airship' ? '#74192a' : '#38435e', 24), [box(26, 28, w - 52, h * 0.3, 7), '#16204f', null, 3], flat(box(34, 36, (w - 68) * (0.3 + chance(seed, 4) * 0.6), h * 0.3 - 16, 3), theme === 'airship' ? '#b5703a' : '#2f6fb0'), ...leds(34, h * 0.62, 4, 22, seed)],
  capsule: (w, h) => [[box(10, 6, w - 20, h - 10, 58), '#c9d3ea'], [box(26, 22, w - 52, 104, 42), '#5fc9ff'], flat(box(40, 36, 14, 62, 7), 'rgba(255,255,255,.6)'), [box(30, h - 92, w - 60, 40, 10), RED], [`M${w / 2} ${h - 86}V${h - 58}`, 'none', null, 3], flat(box(36, h - 40, w - 72, 9, 4), STEEL)],
};

/** Draws a list of shapes with its corner at (x, y). */
function put(ctx: Ctx, parts: Part[], x: number, y: number, scale = 1, line = 4.5, edge = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  paint(ctx, parts, edge, line);
  ctx.restore();
}
const ROUND = ['table', 'bistro', 'tree', 'dish', 'crystal', 'helm'];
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
  // Red is for repairs after a sabotage, blue for the security systems, green for tasks
  const [frame, back] = ['reactor', 'oxygen', 'lights', 'comms'].includes(kind) ? ['#e0384a', '#5a1430'] : ['cameras', 'vitals', 'radar'].includes(kind) ? ['#2f86ff', '#0d2a66'] : ['#2fc15a', '#0d3b2a'];
  put(ctx, [[box(-38, -38, 76, 76, 14), frame], flat(box(-32, -34, 64, 5, 2.5), 'rgba(255,255,255,.4)'), [box(-28, -28, 56, 56, 8), back, null, 2.5]], x, y);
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
  const { width, height } = ctx.canvas, { def } = level, colors = THEMES[def.theme], { edge, halls } = floorShape(level);
  const view: Rect = [ox, oy, ox + width, oy + height], shown = ([x, y, w, h]: readonly number[], margin = 90) => x + w + margin > ox && y + h + margin > oy && x - margin < ox + width && y - margin < oy + height;
  const isFloor = (x: number, y: number) => !level.blocksSight(x, y), isWall = (x: number, y: number) => level.blocksSight(x, y) && !level.slope(x, y);
  const [fx, fy, tx, ty] = [Math.floor(ox / TILE) - 1, Math.floor(oy / TILE) - 1, Math.ceil((ox + width) / TILE) + 1, Math.ceil((oy + height) / TILE) + 1];
  const outline = (width: number, color: string, path = edge) => {
    ctx.lineWidth = width * 2;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  };
  ctx.save();
  ctx.translate(-ox, -oy);
  ctx.lineJoin = 'round';

  // The body. Engines stick out from under it. Inside is the ground between the rooms, with plants, pipes or snow
  const body = bodyShape(level), yard = yards(level), under = (kind: string) => kind === 'nozzle' || kind === 'tower' || kind.endsWith('pod');
  for (const item of def.decor) if (under(item[0])) ornament(ctx, level, item);
  outline(9, INK, body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = shade(colors.hull, -0.2);
  ctx.fillRect(ox, oy, width, height);
  ctx.fillStyle = colors.yard;
  for (let y = fy - 1; y <= ty; y++) for (let x = fx - 1; x <= tx; x++) if (yard(x, y)) ctx.fillRect((x - 0.5) * TILE, (y - 0.5) * TILE, 2 * TILE, 2 * TILE);
  for (let y = fy - 1; y < ty; y++) for (let x = fx - 1; x < tx; x++) if (yard(x, y)) grow(ctx, def.theme, x, y, !(x % 2 || y % 2) && yard(x + 1, y) && yard(x, y + 1) && yard(x + 1, y + 1));

  // Riveted plates around the rooms and along the edge, in one piece
  steel.width = width;
  steel.height = height;
  const plates = steel.getContext('2d')!;
  plates.translate(-ox, -oy);
  plates.lineJoin = plates.lineCap = 'round';
  for (const [grow, color] of [[6, INK], [0, shade(colors.hull, 0.3)], [-5, colors.hull]] as const) for (const [path, size] of [[body, 84], [edge, 82]] as const) { // two tiles of wall between rooms are all steel
    plates.lineWidth = (size + grow) * 2;
    plates.strokeStyle = color;
    plates.stroke(path);
  }
  plates.globalCompositeOperation = 'source-atop';
  for (let y = fy; y < ty; y++) for (let x = fx; x < tx; x++) {
    if (x % 2 || y % 2) continue;
    plates.fillStyle = chance(x, y) < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(8,12,44,.1)';
    plates.fillRect(x * TILE, y * TILE, TILE * 2, TILE * 2);
    plates.fillStyle = 'rgba(8,12,44,.28)';
    plates.fillRect(x * TILE, y * TILE, TILE * 2, 3);
    plates.fillRect(x * TILE, y * TILE, 3, TILE * 2);
    plates.fillRect(x * TILE + 12, y * TILE + 12, 6, 6);
    plates.fillRect(x * TILE + 142, y * TILE + 12, 6, 6);
  }
  ctx.drawImage(steel, ox, oy);

  // A bright rim with lamps
  outline(34, INK, body);
  outline(29, colors.rim, body);
  ctx.setLineDash([54, 380]);
  outline(20, colors.accent, body);
  ctx.setLineDash([]);
  outline(13, colors.rim, body);
  outline(6, shade(colors.rim, 0.35), body);
  ctx.restore();
  for (const item of def.decor) if (!under(item[0]) && item[0] !== 'dome') ornament(ctx, level, item);

  // The tops of the walls, then the floor inside them
  ctx.lineCap = 'round';
  outline(WALL + 6, INK);
  outline(WALL, shade(colors.wall, 0.35));
  outline(WALL - 7, colors.wall);
  outline(6, INK);
  floor(ctx, [0, 0, level.w - 1, level.h - 1], colors.hall, colors.style, view, halls);
  if (def.theme === 'airship') { // the upper decks shine like gold
    ctx.save();
    ctx.clip(halls);
    floor(ctx, [0, 0, level.w - 1, UPPER - 1], '#d6ad5f', 'checker', view);
    ctx.fillStyle = '#8f4555';
    ctx.fillRect(0, UPPER * TILE - 6, level.w * TILE, 12);
    ctx.restore();
  }
  for (const [id, room] of Object.entries(def.rooms)) {
    const [color, style] = id === 'main' ? { ship: ['#c3cade', 'tile'], base: ['#e7ebf5', 'tile'], snow: ['#dfe8f4', 'tile'], airship: ['#d0a064', 'plank'], lab: ['#b6b0dc', 'tile'] }[def.theme] as [string, Style] : FLOORS[id];
    for (const door of room.doors) if (shown(area(door))) floor(ctx, door, shade(colors.hall, -0.12), 'tile', view);
    for (const [i, rect] of room.rects.entries()) if (shown(area(rect))) {
      const path = new Path2D();
      trace(path, corners(rect, i ? undefined : room.cut));
      floor(ctx, rect, color, style, view, path);
    }
  }
  extras(ctx, level);

  // Dashes along the hallways, and chevrons pointing into the rooms
  ctx.strokeStyle = 'rgba(47,107,255,.34)';
  ctx.lineWidth = 7;
  for (const { rect } of def.halls) {
    const [x, y, w, h] = area(rect);
    if (Math.min(w, h) > 5 * TILE) continue; // a square, not a hallway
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
    if (isWall(x, y - 1)) {
      const g = ctx.createLinearGradient(0, py, 0, py + 38);
      g.addColorStop(0, 'rgba(8,12,44,.42)');
      g.addColorStop(1, 'rgba(8,12,44,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px, py, TILE, 38);
    }
    ctx.fillStyle = 'rgba(8,12,44,.13)';
    if (isWall(x - 1, y)) ctx.fillRect(px, py, 11, TILE);
    if (isWall(x + 1, y)) ctx.fillRect(px + TILE - 11, py, 11, TILE);
  }
  for (let y = fy; y <= ty; y++) for (let x = fx - 40; x < tx; x++) {
    if (!isFloor(x, y) || !isWall(x, y - 1) || (isFloor(x - 1, y) && isWall(x - 1, y - 1))) continue; // only the left end of each run
    let end = x;
    while (isFloor(end, y) && isWall(end, y - 1)) end++;
    wallFront(ctx, x * TILE, y * TILE, (end - x) * TILE, colors, x + y);
  }

  // The same for slanted walls: a straight piece of wall, leaning to one side
  for (let y = fy - 9; y <= ty + 9; y++) for (let x = fx - 9; x < tx; x++) {
    const wall = level.slope(x, y), lean = wall?.x ?? 0, same = (i: number) => { const next = level.slope(x + i, y + i * lean); return next?.y === -1 && next.x === lean; };
    if (wall?.y !== -1 || same(-1)) continue; // only the left end of each run
    let size = 1;
    while (same(size)) size++;
    ctx.save();
    ctx.transform(1, lean, 0, 1, x * TILE, (y + +(lean < 0)) * TILE);
    const g = ctx.createLinearGradient(0, 0, 0, 38);
    g.addColorStop(0, 'rgba(8,12,44,.42)');
    g.addColorStop(1, 'rgba(8,12,44,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size * TILE, 38);
    wallFront(ctx, 0, 0, size * TILE, colors, x + y);
    ctx.restore();
  }

  for (const at of signSpots(level)) if (shown([(at.x - 3) * TILE, at.y * TILE, 6 * TILE, 4 * TILE])) sign(ctx, at);
  for (const spot of level.vents) if (shown([spot.x * TILE, spot.y * TILE, 0, 0])) vent(ctx, spot);
  for (const [kind, ...rect] of def.props) {
    const [x, y, w, h] = area(rect);
    if (!shown([x, y, w, h])) continue;
    softShadow(ctx, kind, x, y, w, h);
    put(ctx, PAINT[kind](w, h, def.theme, x + y), x, y);
    if (kind === 'table') put(ctx, ICONS.button as Part[], x + w / 2, y + h / 2 + (def.theme === 'ship' || def.theme === 'airship' ? -22 : 36), 1.5, 2.6, 1);
  }
  for (const id of Object.keys(level.stations)) {
    const { x, y } = stationSpot(level, id);
    if (shown([x, y, 0, 0])) station(ctx, level, id);
  }
  for (const item of def.decor) if (item[0] === 'dome') dome(ctx, item);
  ctx.restore();
}

/** Something that stands on the body or around it. Engines on the left side point to the left. */
function ornament(ctx: Ctx, { def }: Level, [kind, x, y, w, h]: [string, number, number, number, number]) {
  ctx.save();
  ctx.translate(x * TILE, y * TILE);
  if (kind === 'nozzle' ? x > def.w / 2 : kind.endsWith('pod') && x < def.w / 2) ctx.scale(-1, 1);
  put(ctx, PAINT[kind](w * TILE, h * TILE, def.theme, x + y), (-w / 2) * TILE, (-h / 2) * TILE, 1, 6);
  ctx.restore();
}

/** What stands on one tile of the ground between the rooms. `big` is the first of four tiles in a square. */
function grow(ctx: Ctx, theme: Theme, x: number, y: number, big: boolean) {
  const px = x * TILE, py = y * TILE, a = chance(x, y * 3), b = chance(y, x * 7), at = (by: number) => [px + (b - 0.5) * by, py + (a - 0.5) * by] as const;
  if (theme === 'base') {
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 3; i++) ctx.beginPath(), ctx.ellipse(px + chance(x, i) * TILE, py + chance(i, y) * TILE, 16, 6, 0, 0, 7), ctx.fill();
    if (a < 0.5) put(ctx, leafy(40, 44, 26 + a * 40, ['#4aa653', '#3b8f58', '#6bb24f'][Math.floor(b * 3)]), ...at(26), 1, 3.5);
    else if (a > 0.88) put(ctx, [[circle(28, 34, 9) + circle(56, 46, 9) + circle(36, 62, 8), b < 0.5 ? PINK : YELLOW, null, 2.5], flat(circle(28, 34, 3) + circle(56, 46, 3) + circle(36, 62, 3), WHITE)], px, py);
  } else if (theme === 'snow') {
    if (a < 0.3) put(ctx, [flat(oval(40, 45, 40 + b * 26, 13), '#c9dbf1'), flat(oval(38, 41, 38 + b * 26, 12), WHITE)], ...at(30));
    else if (a > 0.84) put(ctx, pine(40, 70, 0.6 + b * 0.25), ...at(16), 1, 3.5);
    else if (b > 0.9) put(ctx, PAINT.rock(160, 80, theme, 0), px, py + 16, 0.55);
  } else if (theme === 'lab') {
    const home = chance(x & ~1, (y & ~1) * 3); // four tiles share one crystal or tank, or have rocks
    if (home < 0.3 || home > 0.94) {
      if (big) put(ctx, home < 0.3 ? PAINT.shards(170 + b * 60, 170 + b * 70, theme, 0) : PAINT.vat(130, 180, theme, x), px - 10 + b * 26, py - 30 - b * 40, 1, 4);
    } else if (b < 0.24) put(ctx, [['M-40 26L-32-10L-6-28L26-18L42 8L36 26Z', '#54469a'], flat('M-40 26L-32-10L-14 2L-12 26Z', 'rgba(8,12,44,.3)')], px + 40, py + 44, 0.6 + a * 0.9);
  } else if (big && a < 0.72) put(ctx, PAINT[a < 0.36 ? 'pipes' : a < 0.54 ? 'fan' : 'box'](160, 160, theme, x + y), px, py, 1, 4);
}

/** A glass dome over a room: a faint tint, a bright rim, ribs and two reflections. */
function dome(ctx: Ctx, [, x, y, w, h]: [string, number, number, number, number]) {
  const cx = x * TILE, base = (y + h * 0.26) * TILE, rx = (w / 2) * TILE, ry = h * 0.76 * TILE; // from the top of its box to the wall below the room
  const arc = (r: number, from = Math.PI, to = Math.PI * 2, up = 1) => { ctx.beginPath(); ctx.ellipse(cx, base, rx * r, ry * up, 0, from, to); };
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(cx, base, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(cx, base, rx, ry * 0.31, 0, 0, Math.PI);
  ctx.fillStyle = 'rgba(120,205,255,.13)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,17,48,.75)';
  ctx.lineWidth = 15;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(178,232,255,.95)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(205,240,255,.32)';
  ctx.lineWidth = 6;
  for (const r of [0.36, 0.72]) arc(r), ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.55)';
  ctx.lineWidth = 16;
  arc(0.9, Math.PI * 1.14, Math.PI * 1.32, 0.9), ctx.stroke();
  arc(0.9, Math.PI * 1.36, Math.PI * 1.4, 0.9), ctx.stroke();
}

/** The picture on the sign of each room, about 40 units wide. */
const SIGNS: Record<string, readonly Part[]> = {
  medbay: ICONS.vitals, medical: ICONS.vitals, security: ICONS.shield, reactor: ICONS.reactor, communications: ICONS.comms, electrical: ICONS.sabotage, vault: ICONS.lock, engine: ICONS.gear, navigation: ICONS.map, main: ICONS.people,
  laboratory: flask(0, 4, SKY), labA: flask(0, 4, SKY), labB: flask(0, 4, PINK), chamber: flask(0, 4, SLIME), storage: crate(-19, -19, 38, 38, '#4fb56a'), cargo: crate(-19, -19, 38, 38, '#c98d4f'),
  greenhouse: leaf(-16, 18, 34, -36, 0.42, GREEN), cafeteria: [['M-16-20V-6Q-16 0-11 1V20H-6V1Q-1 0-1-6V-20H-5V-7H-7V-20H-10V-7H-12V-20ZM8 20V-20Q18-14 17 3H13V20Z', WHITE]],
  admin: [[box(-16, -18, 32, 39, 5), '#dfe7fb'], [box(-9, -23, 18, 10, 3), STEEL], flat('M-9-6H9V-2H-9ZM-9 3H9V7H-9ZM-9 12H3V16H-9Z', '#4a66b8')],
  office: [['M-9-9V-17Q-9-20-6-20H6Q9-20 9-17V-9H4V-15H-4V-9Z', STEEL], [box(-22, -10, 44, 29, 5), '#d2975a'], flat(box(-22, 1, 44, 4), '#8a5a34'), [box(-5, -2, 10, 10, 2), GOLD, null, 2]],
  emergency: [['M0-21L22 18H-22Z', RED], ['M0-8V5M0 11V12', 'none', null, 0]], specimen: [[box(-13, -12, 26, 32, 7), '#a56bff'], [box(-15, -20, 30, 9, 3), STEEL]], dropship: [['M0-22Q14-8 12 12H-12Q-14-8 0-22Z', WHITE], ['M-12 4L-20 18H-10ZM12 4L20 18H10Z', RED], [circle(0, -4, 5), SKY]],
  cockpit: [[circle(0, 0, 17) + circle(0, 0, 11), GOLD], ['M0-22V22M-22 0H22M-15-15L15 15M15-15L-15 15', 'none', null, 3.5], [circle(0, 0, 5), GOLD]],
};
SIGNS.kitchen = SIGNS.cafeteria;
SIGNS.administration = SIGNS.admin;
SIGNS.bay = SIGNS.dropship;
const MONITOR: Part[] = [[box(-20, -17, 40, 27, 5), DARK], [box(-15, -12, 30, 17, 2), SKY, null, 0], ['M-10 18H10M0 11V17', 'none', null, 4]];
const PLATE = 0.76; // height of a name plate, in tiles
/** Where each room has space for a big icon with its name below: as large and as close to the middle as furniture, panels and vents allow. In tiles. */
const signSpots = once((level) => {
  const { def } = level, taken: Rect[] = def.props.map(([, x0, y0, x1, y1]) => [x0 - 0.1, y0 - 0.2, x1 + 1.1, y1 + 1.15]);
  for (const id of Object.keys(level.stations)) { const { x, y } = stationSpot(level, id), r = id.startsWith('scan') ? 0.85 : 0.56; taken.push([x / TILE - r, y / TILE - r, x / TILE + r, y / TILE + r]); }
  for (const { x, y } of level.vents) taken.push([x - 0.55, y - 0.5, x + 0.55, y + 0.5]);
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = `600 44px ${FONT}`;
  return Object.entries(def.rooms).map(([id, { name, rects }]) => {
    const wide = (ctx.measureText(name).width + 44) / TILE, [x0, y0, x1, y1] = [Math.min(...rects.map((r) => r[0])), Math.min(...rects.map((r) => r[1])), Math.max(...rects.map((r) => r[2])) + 1, Math.max(...rects.map((r) => r[3])) + 1];
    /** Is there nothing but this room's floor between these edges? */
    const free = (l: number, t: number, r: number, b: number) => [[l, t], [r, t], [l, b], [r, b], [(l + r) / 2, t], [(l + r) / 2, b]].every(([x, y]) => level.roomAt({ x, y }) === id && !level.blocksSight(Math.floor(x), Math.floor(y)))
      && !taken.some((k) => k[0] < r && k[2] > l && k[1] < b && k[3] > t);
    let best = { x: (x0 + x1) / 2, y: y1 - 2, size: 1, name, id }, score = -Infinity;
    for (const size of [2.7, 2.3, 1.9, 1.5, 1.2]) for (let y = y0 + 0.1; y < y1; y += 0.25) for (let x = x0 + wide / 2; x <= x1 - wide / 2; x += 0.25) {
      const worth = size * 2.4 - Math.hypot((x - (x0 + x1) / 2) * 1.4, y + (size + PLATE) / 2 - (y0 + y1) / 2);
      if (worth > score && free(x - size / 2, y, x + size / 2, y + size) && free(x - wide / 2, y + size + 0.02, x + wide / 2, y + size + PLATE)) best = { x, y, size, name, id }, score = worth;
    }
    return { ...best, wide };
  });
});
function sign(ctx: Ctx, { x, y, size, wide, name, id }: ReturnType<typeof signSpots>[number]) {
  const cx = x * TILE, top = y * TILE, big = size * TILE, w = wide * TILE, plate = top + big + 4;
  ctx.fillStyle = 'rgba(8,12,44,.2)';
  ctx.beginPath();
  ctx.arc(cx, top + big / 2, big / 2, 0, 7);
  ctx.fill();
  put(ctx, (SIGNS[id] ?? MONITOR) as Part[], cx, top + big / 2, big / 50, 2.4, 1);
  put(ctx, [[box(-w / 2, 0, w, PLATE * TILE - 6, 15), '#15235f'], flat(box(-w / 2 + 12, 5, w - 24, 4, 2), 'rgba(255,255,255,.22)')], cx, plate, 1, 4.5);
  ctx.font = `600 44px ${FONT}`;
  ctx.fillStyle = WHITE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, cx, plate + PLATE * TILE / 2);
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
  if (theme === 'airship') { // the red carpet, shaped like a T: across the Main Hall, and from there down to the lower deck
    const [x0, , x1] = level.def.rooms.main.rects[0], end = level.def.halls.find((hall) => hall.name === 'Promenade')!.rect[3] + 1;
    const carpet = (inset: number) => {
      const l = (x0 + 0.5) * TILE + inset, r = (x1 + 0.5) * TILE - inset, half = 1.95 * TILE - inset, top = y - 1.7 * TILE + inset, low = y + 1.7 * TILE - inset;
      ctx.beginPath();
      for (const [px, py] of [[l, top], [r, top], [r, low], [x + half, low], [x + half, end * TILE - inset], [x - half, end * TILE - inset], [x - half, low], [l, low]]) ctx.lineTo(px, py);
      ctx.closePath();
    };
    carpet(0);
    ctx.fillStyle = '#c22f3f';
    ctx.fill();
    carpet(15);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 9;
    ctx.stroke();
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
export const SKY_COLOR: Record<Theme, string> = { ship: '#0b1040', base: '#5b6a92', snow: '#d6e5f6', airship: '#4f86de', lab: '#2f2459' };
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
    if (theme === 'lab') scatter(11, 31, (i, s) => (i % 3 ? put(ctx, [['M-40 26L-32-10L-6-28L26-18L42 8L36 26Z', '#54469a'], flat('M-40 26L-32-10L-14 2L-12 26Z', 'rgba(8,12,44,.3)')], 0, 0, 0.7 + s) : put(ctx, PAINT.shards(240, 240, theme, 0), -120, -120, 0.35 + s * 0.3)));
  }
  ctx.globalAlpha = 1;
}
