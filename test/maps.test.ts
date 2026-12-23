import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PLAYERS, RADIUS, TASKS } from '../shared/constants.ts';
import { corners, dist, inShape, type Level } from '../shared/level.ts';
import { LEVELS, LOBBY } from '../shared/maps/index.ts';
import { ray, step } from '../shared/move.ts';
import type { TaskType } from '../shared/types.ts';

const around = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Every tile that can be walked to from (x, y). `shut` closes extra tiles. */
function reach(level: Level, x: number, y: number, locked = 0, shut: (x: number, y: number) => boolean = () => false) {
  const seen = new Set<number>(), todo = [[Math.floor(x), Math.floor(y)]];
  for (let at = todo.pop(); at; at = todo.pop()) {
    const [cx, cy] = at, key = cy * level.w + cx;
    if (seen.has(key) || level.blocksWalk(cx, cy, locked) || shut(cx, cy)) continue;
    seen.add(key);
    for (const [dx, dy] of around) todo.push([cx + dx, cy + dy]);
  }
  return seen;
}
const free = (level: Level, locked = 0) => {
  const tiles: number[] = [];
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) if (!level.blocksWalk(x, y, locked)) tiles.push(y * level.w + x);
  return tiles;
};
const inside = (level: Level, key: number) => level.roomAt({ x: (key % level.w) + 0.5, y: Math.floor(key / level.w) + 0.5 });

for (const level of [...LEVELS, LOBBY]) {
  const { def } = level, game = level !== LOBBY;

  test(`${def.name}: every tile can be reached, and meetings have 15 free seats`, () => {
    const start = level.seat(0, 1), seen = reach(level, start.x, start.y);
    assert.deepEqual(free(level).filter((key) => !seen.has(key)), []);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const seat = level.seat(i, MAX_PLAYERS), moved = { ...seat };
      step(level, moved, 0, 0, 1);
      assert.ok(dist(seat, moved) < 0.01, `seat ${i} is inside something`);
    }
  });
  if (!game) continue;

  test(`${def.name}: the open floor is at least 3 tiles wide everywhere, and cameras see nothing else`, () => {
    /** Floor outside the rooms. Half of a slanted tile is enough. */
    const open = (x: number, y: number) => (!level.blocksWalk(x, y) || !!level.slope(x, y)) && !level.roomAt({ x: x + 0.5, y: y + 0.5 }) && !doors.has(y * level.w + x);
    const doors = new Set<number>(), square = [-1, 0, 1], wide = new Set<number>();
    for (const [x0, y0, x1, y1] of Object.values(def.rooms).flatMap((room) => room.doors)) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) doors.add(y * level.w + x);
    const middles = free(level).map((key) => [key % level.w, Math.floor(key / level.w)]).filter(([x, y]) => square.every((dy) => square.every((dx) => open(x + dx, y + dy))));
    for (const [x, y] of middles) for (const dy of square) for (const dx of square) wide.add((y + dy) * level.w + x + dx);
    for (const key of free(level)) if (open(key % level.w, Math.floor(key / level.w))) assert.ok(wide.has(key), `narrow at ${key % level.w},${Math.floor(key / level.w)}`);
    // Someone three tiles wide gets everywhere too.
    const seen = new Set<string>(), all = new Set(middles.map(String)), todo = [middles[0]];
    for (let at = todo.pop(); at; at = todo.pop()) if (all.has(String(at)) && !seen.has(String(at))) seen.add(String(at)), todo.push(...around.map(([dx, dy]) => [at![0] + dx, at![1] + dy]));
    assert.deepEqual([...all].filter((at) => !seen.has(at)), [], 'there is a narrow passage');

    for (const { name, rect: [x0, y0, x1, y1] } of def.halls) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      for (const [px, py] of [[x + 0.01, y + 0.01], [x + 0.99, y + 0.01], [x + 0.01, y + 0.99], [x + 0.99, y + 0.99]]) assert.ok(!level.roomAt({ x: px, y: py }), `${name} looks into a room at ${x},${y}`);
      assert.ok(!level.blocksSight(x, y) || level.slope(x, y), `${name} has a wall in it at ${x},${y}`);
      assert.ok(!doors.has(y * level.w + x), `${name} has a door in it at ${x},${y}`);
    }
  });

  test(`${def.name}: a blocked hallway always leaves a way round`, () => {
    for (const { name, rect: [x0, y0, x1, y1] } of def.halls) {
      const wide = x1 - x0 > y1 - y0, middle = Math.floor(wide ? (x0 + x1) / 2 : (y0 + y1) / 2);
      const shut = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && (wide ? x : y) === middle;
      const start = level.seat(0, 1), seen = reach(level, start.x, start.y, 0, shut);
      const lost = free(level).filter((key) => !seen.has(key) && !shut(key % level.w, Math.floor(key / level.w)));
      assert.deepEqual(lost, [], `${name} is the only way`);
    }
  });

  test(`${def.name}: locking a room traps nobody outside it`, () => {
    for (const room of level.roomIds) {
      const locked = level.lock(room), outside = free(level, locked).filter((key) => inside(level, key) !== room);
      const seen = reach(level, outside[0] % level.w, Math.floor(outside[0] / level.w), locked);
      // Tiles of the door on the far side of another room's shared doorway stay reachable too.
      assert.deepEqual(outside.filter((key) => !seen.has(key)), [], `${room} cuts the map in two`);
      const within = free(level, locked).find((key) => inside(level, key) === room)!;
      assert.ok(!seen.has(within), `${room} does not close`);
    }
  });

  test(`${def.name}: has every task, repair and security system, and all of them can be used`, () => {
    for (const type of Object.keys(TASKS) as TaskType[]) assert.ok(level.places(type).length, `no ${type}`);
    assert.ok(level.places('wiring').length >= 3 && level.stations.fuelA && level.stations.fuelB1);
    for (const id of ['lights', 'comms', 'reactorA', 'reactorB', 'oxygenA', 'oxygenB', 'cameras']) assert.ok(level.stations[id], `no ${id}`);
    assert.equal(+!!level.stations.radar + +!!level.stations.vitals, 1);
    const spots = Object.entries(level.stations);
    for (const [id, at] of spots) {
      assert.ok(!level.blocksWalk(Math.floor(at.x), Math.floor(at.y)), `${id} is inside something`);
      assert.ok(id.startsWith('scan') || around.some(([dx, dy]) => level.blocksWalk(Math.floor(at.x) + dx, Math.floor(at.y) + dy)), `${id} leans on nothing`);
      assert.ok(level.roomAt(at), `${id} is in no room`);
      for (const [other, there] of spots) assert.ok(id === other || dist(at, there) >= 2, `${id} is too close to ${other}`);
      for (const vent of level.vents) assert.ok(dist(at, vent) >= 1, `${id} is on a vent`);
    }
    for (const room of level.roomIds) assert.ok(spots.some(([, at]) => level.roomAt(at) === room), `nothing to do in ${room}`);
  });

  test(`${def.name}: vents, doors and furniture are where they can be`, () => {
    assert.ok(level.roomIds.length <= 16); // one bit per room in Level.lock
    for (const net of def.vents) assert.ok(net.length >= 2);
    for (const vent of level.vents) assert.ok(!level.blocksWalk(Math.floor(vent.x), Math.floor(vent.y)));
    for (const room of Object.values(def.rooms)) {
      assert.ok(room.doors.length);
      for (const [x0, y0, x1, y1] of room.doors) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) assert.ok(!level.blocksWalk(x, y), `${room.name} has a blocked door`);
    }
    for (const [kind, x0, y0, x1, y1] of def.props) {
      assert.ok(x0 <= x1 && y0 <= y1, `${kind} is inside out`);
      assert.equal(level.roomAt({ x: x0 + 0.5, y: y0 + 0.5 }), level.roomAt({ x: x1 + 0.5, y: y1 + 0.5 }), `${kind} at ${x0},${y0} is only half in a room`);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) assert.ok(!level.blocksSight(x, y), `${kind} at ${x0},${y0} stands in a wall`);
    }
    const floor = [...def.floor.map(([rect, cut]) => corners(rect, cut)), ...Object.values(def.rooms).flatMap((r) => [corners(r.rects[0], r.cut), ...r.rects.slice(1).map((rect) => corners(rect))])];
    for (const [x, y] of floor.flat()) for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) assert.ok(inShape(x + dx * 0.7, y + dy * 0.7, def.hull), `the wall at ${x},${y} sticks out of the body`);
  });
}

test('what a slanted corner cuts off does not belong to the room', () => {
  const [level] = LEVELS, { rects: [[x0, y0]], cut } = level.def.rooms.storage, size = cut![0];
  assert.ok(size >= 3);
  assert.equal(level.roomAt({ x: x0 + size / 2 + 0.3, y: y0 + size / 2 + 0.3 }), 'storage', 'inside, close to the slanted wall');
  assert.equal(level.roomAt({ x: x0 + 0.5, y: y0 + 0.5 }), undefined, 'outside, in the corner');
  assert.ok(!level.blocksWalk(x0, y0), 'that corner is open floor');
});

test('slanted walls: players slide along them, and nobody sees through them', () => {
  const [level] = LEVELS, { rects: [[x0, , , y1]], cut } = level.def.rooms.cafeteria, size = cut![3], bottom = y1 + 1;
  assert.ok(size);
  const face = (p: { x: number; y: number }) => (p.x - x0 + bottom - p.y - size) / Math.SQRT2; // how far a point is from the slanted wall in the bottom left corner
  const p = { x: x0 + 5.5, y: bottom - 0.5 };
  for (let i = 0; i < 90; i++) { // walking left
    step(level, p, -1, 0, 1);
    assert.ok(face(p) > RADIUS - 0.01, `inside the wall at ${p.x}, ${p.y}`);
  }
  assert.ok(p.x < x0 + 0.5 && p.y < bottom - size + 0.2, `did not slide along the wall: ${p.x}, ${p.y}`);
  const eye = { x: x0 + 4, y: bottom - 4 }, s = Math.SQRT1_2, half = { x: x0 + 0.9, y: bottom - size + 0.4 }; // `half` is in the open half of a slanted tile
  assert.ok(Math.abs(ray(level, eye.x, eye.y, -s, s, 20) - face(eye)) < 1e-6);
  assert.equal(ray(level, eye.x, eye.y, -s, s, 1), 1);
  assert.ok(Math.abs(ray(level, half.x, half.y, -s, s, 20) - face(half)) < 1e-6);
  assert.equal(ray(level, half.x, half.y, s, -s, 2), 2);
});
