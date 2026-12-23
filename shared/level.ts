/** Tiles, inclusive: left, top, right, bottom. */
export type Rect = [x0: number, y0: number, x1: number, y1: number];
export interface Spot { x: number; y: number }
/** How many tiles each corner is cut off by: top left, top right, bottom right, bottom left. */
export type Cut = [number, number, number, number];

/** A map as plain data, written by hand in shared/maps/. One tile is about as wide as one player. */
export interface MapDef {
  name: string;
  theme: 'ship' | 'base' | 'snow' | 'airship' | 'lab';
  w: number;
  h: number;
  /** The body of the ship or building, as corner points. Whatever is not floor inside it is solid. */
  hull: [x: number, y: number][];
  /** Things to look at, on the body or around it, where nobody can walk. Placed by their middle. */
  decor: [kind: string, x: number, y: number, w: number, h: number][];
  /** Open floor that flows around the rooms. Every room cuts its own wall out of it, one tile thick. */
  floor: [rect: Rect, cut?: Cut][];
  /** A room can be made of several rectangles, and the first one can have slanted corners. A door between two rooms is listed in both. */
  rooms: Record<string, { name: string; rects: Rect[]; cut?: Cut; doors: Rect[] }>;
  /** Parts of the open floor that have a name. They are what the security cameras can watch, so none may reach into a room. */
  halls: { name: string; rect: Rect }[];
  /** Furniture, in the rooms and along the walls of the open floor. It blocks walking, but not sight. */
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

const FREE = 0, BLOCK = 1, WALL = 2, SLANTED = 3; // SLANTED and up: half wall, half floor, one number for each corner
/** Where the wall is in a slanted tile: -1 is left or up, 1 is right or down. In the order of `Cut`. */
const CORNERS: Spot[] = [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];

/** What a tile of a rectangle with cut corners is: WALL where the corner is missing, SLANTED and its number along the cut, or FREE. */
function part(x: number, y: number, [x0, y0, x1, y1]: Rect, cut: Cut = [0, 0, 0, 0]) {
  for (const [i, corner] of CORNERS.entries()) {
    const missing = cut[i] - 1 - (corner.x < 0 ? x - x0 : x1 - x) - (corner.y < 0 ? y - y0 : y1 - y);
    if (missing >= 0) return missing ? WALL : SLANTED + i;
  }
  return FREE;
}
/** The corner points of a rectangle with its corners cut off, clockwise from the top left. */
export function corners([x0, y0, x1, y1]: Rect, [a, b, c, d]: Cut = [0, 0, 0, 0]): [number, number][] {
  const r = x1 + 1, u = y1 + 1;
  return [[x0, y0 + a], [x0 + a, y0], [r - b, y0], [r, y0 + b], [r, u - c], [r - c, u], [x0 + d, u], [x0, u - d]];
}
/** True inside a shape given by its corner points: a line to the left crosses its edge an odd number of times. */
export const inShape = (x: number, y: number, shape: [number, number][]) =>
  shape.reduce((inside, [ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length];
    return ay > y !== by > y && x > ax + ((y - ay) / (by - ay)) * (bx - ax) ? !inside : inside;
  }, false);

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
    for (const [rect, cut] of def.floor) this.open(rect, cut);
    const rooms = Object.values(def.rooms);
    for (const { rects, cut } of rooms) rects.forEach((rect, i) => this.enclose(rect, i ? undefined : cut));
    rooms.forEach(({ rects, cut, doors }, n) => {
      rects.forEach((rect, i) => this.open(rect, i ? undefined : cut));
      for (const door of doors) this.paint(door, FREE, 1 << n);
    });
    for (const [, ...rect] of def.props) this.paint(rect, BLOCK);
  }

  private paint([x0, y0, x1, y1]: Rect, value: number, door = 0) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      this.grid[y * this.w + x] = value;
      this.doors[y * this.w + x] |= door;
    }
  }

  /** Adds floor. What is floor already stays floor, so shapes can overlap. */
  private open(rect: Rect, cut?: Cut) {
    for (let y = rect[1]; y <= rect[3]; y++) for (let x = rect[0]; x <= rect[2]; x++) {
      const at = y * this.w + x, is = part(x, y, rect, cut);
      if (is === FREE || (is !== WALL && this.grid[at] === WALL)) this.grid[at] = is;
    }
  }
  /** Puts a wall around a room, slanted like the room itself. Outside, the wall half of a slanted tile is the one towards the room. */
  private enclose([x0, y0, x1, y1]: Rect, cut?: Cut) {
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      const at = y * this.w + x, is = part(x, y, [x0 - 1, y0 - 1, x1 + 1, y1 + 1], cut);
      if (is !== WALL) this.grid[at] = is === FREE || this.grid[at] !== FREE ? WALL : SLANTED + ((is - SLANTED + 2) % 4);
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
    return this.outside(x, y) || this.grid[y * this.w + x] > FREE || (this.doors[y * this.w + x] & locked) !== 0;
  }
  blocksSight(x: number, y: number, locked = 0) {
    return this.outside(x, y) || this.grid[y * this.w + x] >= WALL || (this.doors[y * this.w + x] & locked) !== 0;
  }
  /** For a tile that is half wall: which corner the wall is in. Such a tile counts as blocked, although a player can stand in its open half. */
  slope(x: number, y: number): Spot | undefined {
    return this.outside(x, y) ? undefined : CORNERS[this.grid[y * this.w + x] - SLANTED];
  }
  /** The room a place is in. What a slanted corner cuts off is outside, up to the middle of the wall. */
  roomAt({ x, y }: Spot) {
    return this.roomIds.find((id) => {
      const { rects, cut } = this.def.rooms[id];
      return rects.some((rect, i) => inRect(x, y, rect) && (i || !cut || CORNERS.every((corner, c) => (corner.x < 0 ? x - rect[0] : rect[2] + 1 - x) + (corner.y < 0 ? y - rect[1] : rect[3] + 1 - y) >= cut[c] - 1)));
    });
  }
  /** Two SVG paths: the line between the walls and all floor, and the floor outside the rooms. `u` is the size of a tile. */
  draw(u = 1) {
    let edge = '', halls = '';
    const { w, h } = this, hall = (x: number, y: number) => !this.roomAt({ x: x + 0.5, y: y + 0.5 });
    /** Is there floor along the side of this tile that looks in that direction? */
    const floor = (x: number, y: number, dx: number, dy: number) => { const wall = this.slope(x, y); return wall ? (dx ? wall.x === -dx : wall.y === -dy) : !this.blocksSight(x, y); };
    /** Finds the runs of neighbors in every line that have something in common. */
    const runs = (lines: number, length: number, is: (line: number, i: number) => boolean, draw: (line: number, from: number, to: number) => void) => {
      for (let line = 0; line < lines; line++) for (let i = 0, from = -1; i <= length; i++) {
        const on = i < length && is(line, i);
        if (on && from < 0) from = i;
        if (!on && from >= 0) draw(line * u, from * u, i * u), from = -1;
      }
    };
    runs(h + 1, w, (y, x) => floor(x, y - 1, 0, 1) !== floor(x, y, 0, -1), (y, a, b) => { edge += `M${a} ${y}H${b}`; });
    runs(w + 1, h, (x, y) => floor(x - 1, y, 1, 0) !== floor(x, y, -1, 0), (x, a, b) => { edge += `M${x} ${a}V${b}`; });
    runs(h, w, (y, x) => !this.blocksSight(x, y) && hall(x, y), (y, a, b) => { halls += `M${a} ${y}H${b}V${y + u}H${a}Z`; });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wall = this.slope(x, y);
      if (!wall) continue;
      const slant = wall.x === wall.y ? `M${x * u} ${(y + 1) * u}L${(x + 1) * u} ${y * u}` : `M${x * u} ${y * u}L${(x + 1) * u} ${(y + 1) * u}`;
      edge += slant;
      if (hall(x, y)) halls += `${slant}L${(x + +(wall.x < 0)) * u} ${(y + +(wall.y < 0)) * u}Z`;
    }
    return { edge, halls };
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
