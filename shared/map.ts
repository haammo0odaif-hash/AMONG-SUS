import type { JobType } from './types.ts';

export const W = 60, H = 40;
/** Tiles, inclusive: x0, y0, x1, y1. */
export type Rect = [number, number, number, number];

export const ROOMS = {
  design: { name: 'Design Office', rect: [15, 1, 27, 7], doors: [[20, 8, 21, 9]] },
  security: { name: 'Security Booth', rect: [34, 2, 42, 7], doors: [[37, 8, 38, 9]] },
  packing: { name: 'Packing Hall', rect: [1, 8, 11, 17], doors: [[12, 12, 13, 13]] },
  dock: { name: 'Loading Dock', rect: [1, 22, 11, 31], doors: [[12, 25, 13, 26]] },
  break: { name: 'Break Room', rect: [23, 15, 36, 24], doors: [[29, 13, 30, 14], [29, 25, 30, 26]] },
  paint: { name: 'Paint Shop', rect: [48, 8, 58, 17], doors: [[46, 12, 47, 13]] },
  boiler: { name: 'Boiler Room', rect: [48, 22, 58, 31], doors: [[46, 25, 47, 26]] },
  warehouse: { name: 'Warehouse', rect: [15, 32, 27, 38], doors: [[20, 30, 21, 31]] },
  assembly: { name: 'Assembly Line', rect: [32, 32, 44, 38], doors: [[38, 30, 39, 31]] },
} satisfies Record<string, { name: string; rect: Rect; doors: Rect[] }>;
export type RoomId = keyof typeof ROOMS;
export const ROOM_IDS = Object.keys(ROOMS) as RoomId[];

/** The corridors, which are also what the security booth can watch. */
export const HALLS: { name: string; rect: Rect }[] = [
  { name: 'North Hall', rect: [14, 10, 45, 12] },
  { name: 'East Hall', rect: [43, 10, 45, 29] },
  { name: 'South Hall', rect: [14, 27, 45, 29] },
  { name: 'West Hall', rect: [14, 10, 16, 29] },
];

/** Blocks walking, not sight. */
export const FURNITURE: { kind: string; rect: Rect }[] = [
  { kind: 'table', rect: [28, 19, 31, 20] },
  { kind: 'sofa', rect: [23, 22, 24, 23] },
  { kind: 'vending', rect: [36, 17, 36, 18] },
  { kind: 'desk', rect: [17, 3, 19, 4] },
  { kind: 'desk', rect: [23, 3, 25, 4] },
  { kind: 'monitors', rect: [35, 2, 41, 2] },
  { kind: 'packing', rect: [3, 10, 4, 11] },
  { kind: 'packing', rect: [3, 14, 4, 15] },
  { kind: 'truck', rect: [1, 25, 3, 28] },
  { kind: 'vat', rect: [54, 10, 55, 11] },
  { kind: 'vat', rect: [54, 14, 55, 15] },
  { kind: 'boiler', rect: [52, 25, 54, 28] },
  { kind: 'shelf', rect: [17, 34, 18, 36] },
  { kind: 'shelf', rect: [22, 34, 23, 36] },
  { kind: 'belt', rect: [35, 35, 41, 35] },
];

const at = (x: number, y: number) => ({ x: x + 0.5, y: y + 0.5 });
export const STATIONS = {
  heads1: at(33, 38), heads2: at(27, 6),
  paint1: at(58, 12), paint2: at(50, 8),
  wind1: at(44, 33), wind2: at(24, 15),
  marbles1: at(8, 17), marbles2: at(15, 2),
  boxes1: at(6, 22), boxes2: at(15, 33),
  wires1: at(58, 23), wires2: at(42, 6),
  labels1: at(1, 12), labels2: at(7, 31),
  carryA: at(27, 37), carryB: at(38, 38),
  breaker: at(10, 22), valveA: at(49, 22), valveB: at(57, 31),
  console: at(38, 3), buzzer: { x: 30, y: 20 },
};
export type StationId = keyof typeof STATIONS;
export const VALVES: StationId[] = ['valveA', 'valveB'];

/** Each pair of hatches is one conveyor tunnel. */
export const TUNNELS = [
  [at(2, 30), at(16, 38)], // loading dock <-> warehouse
  [at(49, 16), at(26, 2)], // paint shop <-> design office
];

/** Each job lists the places it can be; a place with two stations is a two-step job. */
export const JOBS: Record<JobType, { name: string; at: StationId[][] }> = {
  heads: { name: 'Snap heads onto dolls', at: [['heads1'], ['heads2']] },
  paint: { name: 'Match the paint', at: [['paint1'], ['paint2']] },
  wind: { name: 'Wind up a robot', at: [['wind1'], ['wind2']] },
  marbles: { name: 'Sort marbles', at: [['marbles1'], ['marbles2']] },
  boxes: { name: 'Stack boxes', at: [['boxes1'], ['boxes2']] },
  wires: { name: 'Rewire a toy train', at: [['wires1'], ['wires2']] },
  labels: { name: 'Stamp labels', at: [['labels1'], ['labels2']] },
  carry: { name: 'Carry parts', at: [['carryA', 'carryB']] },
};

const WALL = 1, BLOCK = 2;
const grid = new Uint8Array(W * H).fill(WALL);
const doorOf: (RoomId | undefined)[] = new Array(W * H);
function paint([x0, y0, x1, y1]: Rect, value: number, door?: RoomId) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    grid[y * W + x] = value;
    if (door) doorOf[y * W + x] = door;
  }
}
for (const hall of HALLS) paint(hall.rect, 0);
for (const id of ROOM_IDS) {
  paint(ROOMS[id].rect as Rect, 0);
  for (const door of ROOMS[id].doors) paint(door as Rect, 0, id);
}
for (const f of FURNITURE) paint(f.rect, BLOCK);

const outside = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H;
/** Tile checks. `sealed` is the room whose shutters are down, if any. */
export const blocksWalk = (x: number, y: number, sealed?: RoomId | null) =>
  outside(x, y) || grid[y * W + x] !== 0 || (!!sealed && doorOf[y * W + x] === sealed);
export const blocksSight = (x: number, y: number, sealed?: RoomId | null) =>
  outside(x, y) || grid[y * W + x] === WALL || (!!sealed && doorOf[y * W + x] === sealed);

export const inRect = (x: number, y: number, [x0, y0, x1, y1]: Rect) => x >= x0 && x < x1 + 1 && y >= y0 && y < y1 + 1;
export const roomAt = (x: number, y: number) => ROOM_IDS.find((id) => inRect(x, y, ROOMS[id].rect as Rect));
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where player `i` of `n` stands around the meeting table. */
export const seat = (i: number, n: number) => {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { x: 30 + Math.cos(a) * 3.2, y: 20 + Math.sin(a) * 2.2 };
};
