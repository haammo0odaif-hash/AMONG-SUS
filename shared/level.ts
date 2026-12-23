/** Tiles, inclusive: left, top, right, bottom. */
export type Rect = [x0: number, y0: number, x1: number, y1: number];
export interface Spot { x: number; y: number }

/** A map as plain data, written by hand in shared/maps/. One tile is about as wide as one player. */
export interface MapDef {
  name: string;
  theme: 'ship' | 'base' | 'snow' | 'airship' | 'lab';
  w: number;
  h: number;
  /** A room can be made of several rectangles. A door between two rooms is listed in both. */
  rooms: Record<string, { name: string; rects: Rect[]; doors: Rect[] }>;
  /** Hallways, which are also what the security cameras can watch. */
  halls: { name: string; rect: Rect }[];
  /** Furniture. It blocks walking, but not sight. */
  props: [kind: string, ...rect: Rect][];
  /** Everything that can be used. The name says what for: "wiring2" is the second wiring panel. */
  stations: Record<string, [x: number, y: number]>;
  /** Each list is one network of vents that are connected to each other. */
  vents: [x: number, y: number][][];
  /** The meeting table with the emergency button, and how far from it people stand in a meeting. */
  table: Spot & { rx: number; ry: number };
}

export const inRect = (x: number, y: number, [x0, y0, x1, y1]: Rect) => x >= x0 && x < x1 + 1 && y >= y0 && y < y1 + 1;
export const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

const FREE = 0, WALL = 1, BLOCK = 2;

/** A map turned into a grid, which answers questions about walls, doors and rooms quickly. */
export class Level {
  def: MapDef;
  w: number;
  h: number;
  roomIds: string[];
  stations: Record<string, Spot>;
  vents: (Spot & { net: number })[];
  private grid: Uint8Array;
  private doors: Uint16Array; // for each tile: the rooms it is a door of, one bit per room

  constructor(def: MapDef) {
    this.def = def;
    this.w = def.w;
    this.h = def.h;
    this.roomIds = Object.keys(def.rooms);
    this.grid = new Uint8Array(def.w * def.h).fill(WALL);
    this.doors = new Uint16Array(def.w * def.h);
    const middle = ([x, y]: [number, number]) => ({ x: x + 0.5, y: y + 0.5 });
    this.stations = Object.fromEntries(Object.entries(def.stations).map(([id, at]) => [id, middle(at)]));
    this.vents = def.vents.flatMap((list, net) => list.map((at) => ({ ...middle(at), net })));
    for (const hall of def.halls) this.paint(hall.rect, FREE);
    this.roomIds.forEach((id, i) => {
      for (const rect of def.rooms[id].rects) this.paint(rect, FREE);
      for (const door of def.rooms[id].doors) this.paint(door, FREE, 1 << i);
    });
    for (const [, ...rect] of def.props) this.paint(rect, BLOCK);
  }

  private paint([x0, y0, x1, y1]: Rect, value: number, door = 0) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      this.grid[y * this.w + x] = value;
      this.doors[y * this.w + x] |= door;
    }
  }

  /** Locked rooms are passed around as one number with a bit for each room. 0 means every door is open. */
  lock(room: string | null | undefined) {
    return room ? 1 << this.roomIds.indexOf(room) : 0;
  }
  private outside(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h;
  }
  blocksWalk(x: number, y: number, locked = 0) {
    return this.outside(x, y) || this.grid[y * this.w + x] !== FREE || (this.doors[y * this.w + x] & locked) !== 0;
  }
  blocksSight(x: number, y: number, locked = 0) {
    return this.outside(x, y) || this.grid[y * this.w + x] === WALL || (this.doors[y * this.w + x] & locked) !== 0;
  }
  roomAt({ x, y }: Spot) {
    return this.roomIds.find((id) => this.def.rooms[id].rects.some((rect) => inRect(x, y, rect)));
  }
  /** Names of all stations of one kind, for example every "wiring" panel. */
  places(kind: string) {
    return Object.keys(this.stations).filter((id) => kindOf(id) === kind);
  }
  /** Where player `i` of `n` stands around the meeting table. */
  seat(i: number, n: number): Spot {
    const { x, y, rx, ry } = this.def.table, a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry };
  }
}

/** "wiring2" is a "wiring", "oxygenB" is an "oxygen". */
export const kindOf = (station: string) => station.replace(/[A-Z]?\d*$/, '');
