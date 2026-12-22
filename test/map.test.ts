import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RADIUS, USE_RANGE } from '../shared/constants.ts';
import { blocksWalk, dist, H, HALLS, inRect, JOBS, type Rect, ROOM_IDS, type RoomId, roomAt, seat, STATIONS, TUNNELS, VALVES, W } from '../shared/map.ts';
import { canSee, step } from '../shared/move.ts';
import { lobby, run } from './helpers.ts';

/** Every tile reachable from the break room, optionally with a room sealed or a tile rule added. */
function reach(sealed: RoomId | null = null, closed = (_x: number, _y: number) => false) {
  const seen = new Set<number>([22 * W + 30]), queue = [22 * W + 30];
  for (const at of queue) {
    const x = at % W, y = Math.floor(at / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = (y + dy) * W + x + dx;
      if (seen.has(next) || blocksWalk(x + dx, y + dy, sealed) || closed(x + dx, y + dy)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}
const open = () => Array.from({ length: W * H }, (_, i) => i).filter((i) => !blocksWalk(i % W, Math.floor(i / W)));
const roomsIn = (tiles: Set<number>) => ROOM_IDS.filter((id) => [...tiles].some((i) => roomAt((i % W) + 0.5, Math.floor(i / W) + 0.5) === id));

test('every floor tile can be reached', () => {
  assert.equal(reach().size, open().length);
});

test('sealing one room never cuts off another', () => {
  for (const id of ROOM_IDS.filter((r) => r !== 'break')) assert.equal(roomsIn(reach(id)).length, ROOM_IDS.length - 1, id);
});

test('two loops: blocking any stretch of corridor still leaves a way to every room', () => {
  const cuts: Rect[] = [[24, 10, 26, 12], [33, 10, 35, 12], [24, 27, 26, 29], [33, 27, 35, 29], [14, 17, 16, 19], [43, 17, 45, 19]];
  for (const cut of cuts) assert.equal(roomsIn(reach(null, (x, y) => inRect(x, y, cut))).length, ROOM_IDS.length, String(cut));
});

test('every station, tunnel end and meeting seat can be used', () => {
  const walkable = [...reach()].map((i) => ({ x: (i % W) + 0.5, y: Math.floor(i / W) + 0.5 }));
  for (const [id, spot] of Object.entries(STATIONS)) assert.ok(walkable.some((t) => dist(t, spot) <= (id === 'buzzer' ? 2.8 : USE_RANGE)), id);
  for (const spot of TUNNELS.flat()) assert.ok(!blocksWalk(Math.floor(spot.x), Math.floor(spot.y)));
  for (let n = 4; n <= 10; n++) for (let i = 0; i < n; i++) {
    const s = seat(i, n), nudged = { ...s };
    step(nudged, 0, 0, 1);
    assert.ok(dist(s, nudged) < 0.01, `seat ${i} of ${n} touches furniture`);
  }
  assert.equal(Object.keys(JOBS).length, 8);
  assert.ok(dist(STATIONS[VALVES[0]], STATIONS[VALVES[1]]) > 2 * USE_RANGE + 2, 'one player cannot hold both valves');
});

test('nobody walks through walls, whatever they press', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const p = { x: 30, y: 22.2 };
  let dx = 0, dy = 0;
  for (let i = 0; i < 60_000; i++) {
    if (i % 20 === 0) [dx, dy] = [random() * 2 - 1, random() * 2 - 1];
    step(p, dx, dy, 1.5);
    for (const [ox, oy] of [[0, 0], [RADIUS - 0.02, 0], [0.02 - RADIUS, 0], [0, RADIUS - 0.02], [0, 0.02 - RADIUS]]) {
      assert.ok(!blocksWalk(Math.floor(p.x + ox), Math.floor(p.y + oy)), `inside a wall at ${p.x}, ${p.y}`);
    }
  }
});

test('diagonal walking is not faster', () => {
  const straight = { x: 20, y: 11 }, diagonal = { x: 20, y: 11 };
  for (let i = 0; i < 6; i++) {
    step(straight, 1, 0, 1);
    step(diagonal, 1, 1, 1);
  }
  assert.ok(Math.abs(straight.x - 20 - Math.hypot(diagonal.x - 20, diagonal.y - 11)) < 0.001);
});

test('walls block sight, furniture does not, shutters do', () => {
  assert.ok(canSee({ x: 20, y: 11 }, { x: 24, y: 11 }, 5));
  assert.ok(!canSee({ x: 20, y: 11 }, { x: 26, y: 11 }, 5), 'too far');
  assert.ok(!canSee({ x: 25, y: 12.5 }, { x: 25, y: 15.5 }, 5), 'through the break room wall');
  assert.ok(canSee({ x: 30, y: 18.5 }, { x: 30, y: 21.5 }, 5), 'across the table');
  assert.ok(canSee({ x: 30, y: 12.5 }, { x: 30, y: 15.5 }, 5), 'through the open door');
  assert.ok(!canSee({ x: 30, y: 12.5 }, { x: 30, y: 15.5 }, 5, 'break'), 'through a shutter');
});

test('a player is only told about people they can see', () => {
  const { game, p } = lobby(4);
  game.handle(p[0].id, 'start', 0);
  run(game, 6);
  Object.assign(p[0], { x: 20, y: 11 });
  Object.assign(p[1], { x: 23, y: 11 });
  Object.assign(p[2], { x: 40, y: 11 });
  Object.assign(p[3], { x: 18, y: 6.8 }); // close, but behind the design office wall
  assert.deepEqual(game.snapFor(p[0]).p, [1, 2300, 1100]);
  assert.equal(HALLS.length, 4);
});
