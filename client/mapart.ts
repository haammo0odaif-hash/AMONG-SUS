import { blocksWalk, FURNITURE, HALLS, type Rect, ROOM_IDS, ROOMS, type RoomId, STATIONS, TUNNELS } from '../shared/map.ts';
import { BLUE, GREEN, ICONS, type IconName, INK, KRAFT, PAPER, type Part, paste, RED, shade, STEEL, WOOD, YELLOW } from './art.ts';

export const TILE = 80; // world pixels per tile
export const FONT = 'ui-rounded, "Arial Rounded MT Bold", "SF Pro Rounded", system-ui, sans-serif';
const WALLS = ['#8d5c3b', '#74482d', '#5d3822']; // stacked sheets of card, lowest first
export const WALL_TOP = WALLS[2];

const FLOOR: Record<RoomId | 'hall', { color: string; w: number; h: number; vary: number }> = {
  hall: { color: '#dcb888', w: 160, h: 160, vary: 0.05 },
  design: { color: '#e5bd80', w: 200, h: 40, vary: 0.09 },
  security: { color: '#9db3a6', w: 80, h: 80, vary: 0.07 },
  packing: { color: '#e3b172', w: 160, h: 80, vary: 0.06 },
  dock: { color: '#bfac92', w: 160, h: 160, vary: 0.06 },
  break: { color: '#f2d6a2', w: 80, h: 80, vary: 0.02 },
  paint: { color: '#d8dcc0', w: 80, h: 80, vary: 0.05 },
  boiler: { color: '#cf9468', w: 80, h: 80, vary: 0.07 },
  warehouse: { color: '#cfb68f', w: 240, h: 160, vary: 0.05 },
  assembly: { color: '#e3c7a0', w: 80, h: 160, vary: 0.05 },
};
/** Where each room's name is stencilled on the floor, in tiles. */
export const LABELS: [string, number, number][] = [
  ['DESIGN OFFICE', 21.5, 6.2], ['SECURITY', 38.5, 5.6], ['PACKING', 7.6, 13], ['LOADING DOCK', 7.6, 27.4], ['BREAK ROOM', 30, 22.9],
  ['PAINT SHOP', 51.2, 13], ['BOILER ROOM', 53.5, 29.6], ['WAREHOUSE', 21, 37.6], ['ASSEMBLY', 38.5, 33.6],
];

const px = ([x0, y0, x1, y1]: Rect) => [x0 * TILE, y0 * TILE, (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE] as const;
const round = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const disc = (x: number, y: number, r: number) => round(x - r, y - r, 2 * r, 2 * r, r);
/** The same "random" number for the same place every time, so the map looks alike on every iPad. */
const chance = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

function floor(ctx: CanvasRenderingContext2D, id: RoomId | 'hall', rect: Rect) {
  const [x, y, w, h] = px(rect), f = FLOOR[id];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let row = Math.floor(y / f.h); row * f.h < y + h; row++) {
    const shift = id === 'design' ? chance(row, 9) * f.w : 0;
    for (let col = Math.floor((x - shift) / f.w); col * f.w + shift < x + w; col++) {
      const checker = id === 'break' && (row + col) % 2 ? -0.09 : 0;
      ctx.fillStyle = shade(f.color, checker + (chance(col, row) - 0.5) * f.vary * 2);
      ctx.fillRect(col * f.w + shift, row * f.h, f.w - 2, f.h - 2);
    }
  }
  ctx.restore();
}

/** Rough cardboard box, seen from above. */
const crate = (x: number, y: number, s: number, tape: string): Part[] => [[round(x, y, s, s, 5), KRAFT], [round(x + s * 0.4, y, s * 0.2, s, 1), tape]];

function furniture(ctx: CanvasRenderingContext2D, kind: string, rect: Rect) {
  const [x, y, w, h] = px(rect), cx = x + w / 2, cy = y + h / 2;
  const parts: Part[] = [];
  const legs = (color: string, r = 14) => parts.push([round(x + 4, y + 4, w - 8, h - 8, r), shade(color, -0.25)], [round(x + 10, y + 8, w - 20, h - 22, r), color]);
  switch (kind) {
    case 'table':
      parts.push([round(x + 2, y + 2, w - 4, h - 4, 70), shade(WOOD, -0.2)], [round(x + 12, y + 8, w - 24, h - 26, 60), '#c98a4b']);
      parts.push([round(x + 44, y + 44, 44, 34, 3), PAPER, undefined], [round(x + 232, y + 74, 40, 32, 3), PAPER], [disc(x + 252, y + 42, 13), BLUE], [disc(x + 76, y + 104, 13), GREEN]);
      break;
    case 'sofa':
      legs('#c2553c', 26);
      parts.push([round(x + 20, y + 40, 56, 92, 14), '#d9745a'], [round(x + 84, y + 40, 56, 92, 14), '#d9745a']);
      break;
    case 'vending':
      legs(BLUE, 8);
      parts.push([round(x + 18, y + 18, 30, 96, 4), '#bfe3ee']);
      for (let i = 0; i < 4; i++) parts.push([disc(x + 33, y + 32 + i * 23, 7), [RED, YELLOW, GREEN, '#ee7d2b'][i]]);
      break;
    case 'desk':
      legs('#b97f4a');
      parts.push([round(x + 34, y + 26, 104, 78, 3), '#7fb2d6', undefined], [round(x + 48, y + 40, 76, 4, 1), PAPER], [round(x + 48, y + 56, 50, 4, 1), PAPER], [round(x + 48, y + 72, 64, 4, 1), PAPER]);
      parts.push([disc(x + 190, y + 52, 20), YELLOW], [disc(x + 190, y + 52, 10), INK], [round(x + 164, y + 92, 58, 8, 3), RED]);
      break;
    case 'monitors':
      legs('#4a5060', 8);
      for (let i = 0; i < 4; i++) parts.push([round(x + 28 + i * 134, y + 14, 104, 42, 5), INK], [round(x + 34 + i * 134, y + 20, 92, 28, 3), ['#8fd0c4', '#f0c08d', '#8fd0c4', '#b7d68f'][i]]);
      break;
    case 'packing':
      legs('#b97f4a');
      parts.push(...crate(x + 24, y + 26, 62, RED), [disc(x + 118, y + 54, 22), '#cfa262'], [disc(x + 118, y + 54, 10), WOOD], [round(x + 96, y + 96, 44, 26, 3), PAPER]);
      break;
    case 'truck':
      parts.push([round(x + 8, y + 26, 26, 60, 6) + round(x + 8, y + h - 86, 26, 60, 6), INK], [round(x - 10, y + 6, w + 2, h - 12, 10), '#e0762c'], [round(x + 6, y + 26, w - 32, h - 52, 6), '#f0a35c']);
      parts.push(...crate(x + 22, y + 48, 76, BLUE), ...crate(x + 104, y + 60, 62, RED), ...crate(x + 34, y + 142, 70, GREEN), ...crate(x + 118, y + 140, 80, YELLOW), ...crate(x + 26, y + 224, 60, RED));
      break;
    case 'vat': {
      const color = chance(x, y) < 0.5 ? BLUE : '#f083ad';
      parts.push([disc(cx, cy, 74), STEEL], [disc(cx, cy, 60), shade(color, -0.15)], [`M${cx - 44} ${cy}Q${cx - 20} ${cy - 40} ${cx + 10} ${cy - 16}T${cx + 44} ${cy + 4}Q${cx + 10} ${cy + 44} ${cx - 44} ${cy}Z`, shade(color, 0.25)]);
      break;
    }
    case 'boiler':
      parts.push([round(x + 6, y + 6, w - 12, h - 12, 90), '#7d3b28'], [round(x + 22, y + 18, w - 44, h - 48, 78), '#b5562f']);
      for (let i = 0; i < 10; i++) parts.push([disc(cx + Math.cos(i * 0.628) * 82, cy - 6 + Math.sin(i * 0.628) * 122, 6), '#e59a5c']);
      parts.push([round(cx - 44, cy + 40, 88, 48, 12), INK], [round(cx - 34, cy + 50, 68, 28, 8), '#ff9d3c']);
      break;
    case 'shelf':
      legs('#7a4d2e', 8);
      for (let i = 0; i < 6; i++) parts.push(...crate(x + 18 + (i % 2) * 64, y + 18 + Math.floor(i / 2) * 68, 56, [RED, BLUE, YELLOW, GREEN, '#7d4bb0', '#1f9e94'][i]));
      break;
    case 'belt':
      parts.push([round(x + 2, y + 2, w - 4, h - 8, 34), '#3f4350'], [round(x + 14, y + 12, w - 28, h - 30, 24), '#5b6070']);
      for (let i = 0; i < 6; i++) parts.push([`M${x + 44 + i * 84} ${y + 18}l18 18l-18 18h12l18-18l-18-18Z`, YELLOW]);
      break;
  }
  paste(ctx, parts, 5);
  if (kind === 'table') machine(ctx, 'buzzer', cx, cy - 6, 92);
  if (kind === 'boiler') machine(ctx, 'boiler', cx, cy - 46, 96);
}

function machine(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  paste(ctx, ICONS[name], 2.5);
  ctx.restore();
}

/** Which machine picture stands at each station. The buzzer is part of the table. */
export const stationIcon = (id: string): IconName => (id === 'carryA' || id === 'carryB' ? 'carry' : (id.replace(/[12AB]$/, '') as IconName));

/** A station's picture leans against the nearest wall. */
export function stationSpot(id: keyof typeof STATIONS) {
  const { x, y } = STATIONS[id], tx = Math.floor(x), ty = Math.floor(y);
  const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dx, dy]) => blocksWalk(tx + dx, ty + dy)) ?? [0, 0];
  return { x: (x + dx * 0.3) * TILE, y: (y + dy * 0.3) * TILE };
}

/** The floor openings cut into the wall sheets, grown by `by` pixels. */
function openings(ctx: CanvasRenderingContext2D, by: number) {
  const cut = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x - by, y - by, w + 2 * by, h + 2 * by, Math.max(4, r + by));
    ctx.fill();
  };
  for (const hall of HALLS) cut(...px(hall.rect), 20);
  for (const id of ROOM_IDS) {
    cut(...px(ROOMS[id].rect as Rect), 26);
    for (const door of ROOMS[id].doors) {
      const [x, y, w, h] = px(door as Rect), upright = !blocksWalk(door[0], door[1] - 1);
      if (upright) cut(x, y - 40, w, h + 80, 4);
      else cut(x - 40, y, w + 80, h, 4);
    }
  }
}

/** Paints one square piece of the map; (ox, oy) is its top left corner in world pixels. */
export function paintMap(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.translate(-ox, -oy);
  ctx.fillStyle = shade(FLOOR.hall.color, -0.4);
  ctx.fillRect(ox, oy, width, height);
  for (const hall of HALLS) floor(ctx, 'hall', hall.rect);
  for (const id of ROOM_IDS) {
    for (const door of ROOMS[id].doors) floor(ctx, 'hall', door as Rect);
    floor(ctx, id, ROOMS[id].rect as Rect);
  }
  ctx.fillStyle = 'rgba(43,26,18,.2)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [text, x, y] of LABELS) {
    ctx.font = `900 ${text.length > 9 ? 46 : 54}px ${FONT}`;
    ctx.fillText(text, x * TILE, y * TILE);
  }
  for (const [x, y, r, c] of [[50.6, 15.6, 40, RED], [57.4, 9.2, 30, BLUE], [51.8, 10.2, 24, YELLOW], [57.2, 16.4, 34, GREEN]] as const) splat(ctx, x * TILE, y * TILE, r, c);
  hazard(ctx, 4.1 * TILE, 24.6 * TILE, 26, 4.9 * TILE);
  for (const f of FURNITURE) furniture(ctx, f.kind, f.rect);

  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const s = sheet.getContext('2d')!;
  s.translate(-ox, -oy);
  [PAPER, ...WALLS].forEach((color, i) => {
    s.globalCompositeOperation = 'source-over';
    s.fillStyle = color;
    s.fillRect(ox, oy, width, height);
    s.globalCompositeOperation = 'destination-out';
    openings(s, [-5, 3, 20, 38][i]);
    ctx.save();
    ctx.shadowColor = `rgba(43,26,18,${i ? 0.45 : 0.6})`;
    ctx.shadowBlur = i ? 8 : 22;
    ctx.shadowOffsetY = i ? 4 : 12;
    ctx.drawImage(sheet, ox, oy);
    ctx.restore();
  });

  for (const [a, b] of TUNNELS) for (const spot of [a, b]) machine(ctx, 'hatch', spot.x * TILE, spot.y * TILE, 84);
  for (const id of Object.keys(STATIONS) as (keyof typeof STATIONS)[]) {
    if (id === 'buzzer' || id === 'console') continue;
    const { x, y } = stationSpot(id);
    paste(ctx, [[round(x - 42, y - 42, 84, 84, 16), '#f0d3a0']], 4);
    machine(ctx, stationIcon(id), x, y, 66);
  }
  ctx.restore();
  ctx.fillStyle = ctx.createPattern(grain(), 'repeat')!;
  ctx.fillRect(0, 0, width, height);
}

function splat(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7, d = r * (0.5 + chance(x, i) * 0.9), s = r * (0.25 + chance(i, y) * 0.35);
    ctx.moveTo(x + Math.cos(a) * d + s, y + Math.sin(a) * d);
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, 7);
  }
  ctx.moveTo(x + r * 0.7, y);
  ctx.arc(x, y, r * 0.7, 0, 7);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function hazard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = YELLOW;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK;
  for (let i = -1; i < h / 52 + 1; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + i * 52 + 26);
    ctx.lineTo(x + w, y + i * 52);
    ctx.lineTo(x + w, y + i * 52 + 26);
    ctx.lineTo(x, y + i * 52 + 52);
    ctx.fill();
  }
  ctx.restore();
}

/** A small tile of paper fibres, laid over the map and the menus. */
export function grain(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.09)' : 'rgba(60,30,10,.07)';
    ctx.fillRect(chance(i, 1) * 128, chance(1, i) * 128, 1 + chance(i, 2) * 3, 1);
  }
  return c;
}
