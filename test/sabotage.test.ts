import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Player } from '../server/game.ts';
import { BOILER_TIME, LAG, SHUTTER_TIME, TUNNEL_COOLDOWN } from '../shared/constants.ts';
import { blocksWalk, dist, HALLS, inRect, type Rect, ROOM_IDS, ROOMS, STATIONS, TUNNELS } from '../shared/map.ts';
import { canSee } from '../shared/move.ts';
import { round, run } from './helpers.ts';

/** A round in which the saboteurs may break something right away. */
function ready(n = 5, saboteurs = 1) {
  const r = round(n, saboteurs);
  run(r.game, r.game.settings.sabotageCooldown);
  return r;
}
const standAt = (p: Player, station: keyof typeof STATIONS) => Object.assign(p, { x: STATIONS[station].x, y: STATIONS[station].y, inputs: [] });
let seq = 0;
const walk = (game: Game, p: Player, dx: number, dy: number, steps: number) => {
  for (let i = 0; i < steps; i++) {
    game.handle(p.id, 'move', [++seq, dx * 100, dy * 100]);
    run(game, 1 / 30);
  }
};

test('sabotage: saboteurs only, one at a time, after a shared cooldown that starts when the trouble ends', () => {
  const { game, p } = round(7, 2);
  game.handle(p[0].id, 'sabotage', ['power']);
  assert.equal(game.sabotage, null, 'starts on cooldown');
  run(game, game.settings.sabotageCooldown);
  game.handle(p[2].id, 'sabotage', ['power']);
  assert.equal(game.sabotage, null, 'workers cannot');
  for (const bad of [null, 'power', [], ['flood'], ['shutters'], ['shutters', 'roof'], ['shutters', '__proto__']]) game.handle(p[0].id, 'sabotage', bad);
  assert.equal(game.sabotage, null);
  game.handle(p[0].id, 'sabotage', ['power']);
  game.handle(p[1].id, 'sabotage', ['boiler']);
  assert.deepEqual(game.sabotage, { kind: 'power' });
  run(game, 100);
  standAt(p[3], 'breaker');
  game.handle(p[3].id, 'fix', 0);
  assert.equal(game.sabotage, null);
  game.handle(p[1].id, 'sabotage', ['boiler']);
  assert.equal(game.sabotage, null, 'the other saboteur waits too');
  run(game, game.settings.sabotageCooldown);
  game.handle(p[1].id, 'sabotage', ['boiler']);
  assert.equal(game.viewFor(p[2]).sabotage?.kind, 'boiler');
  assert.ok(game.viewFor(p[0]).me.sabotageAt > 0);
  assert.deepEqual([game.viewFor(p[2]).me.sabotageAt, game.viewFor(p[2]).me.tunnelAt, game.viewFor(p[2]).me.tapeAt], [0, 0, 0], 'workers are not told');
});

test('power cut: workers see 2 tiles until the breaker is reset, saboteurs see as before', () => {
  const { game, p } = ready();
  Object.assign(p[0], { x: 20, y: 11 });
  Object.assign(p[1], { x: 23, y: 11 });
  const sees = (a: Player) => game.snapFor(a).p.length > 0;
  assert.ok(sees(p[0]) && sees(p[1]));
  game.handle(p[0].id, 'sabotage', ['power']);
  assert.ok(sees(p[0]));
  assert.ok(!sees(p[1]));
  p[1].x = 21.9;
  assert.ok(sees(p[1]));
  game.handle(p[2].id, 'fix', 0);
  assert.ok(game.sabotage, 'not at the breaker');
  standAt(p[2], 'breaker');
  game.handle(p[2].id, 'fix', 0);
  assert.equal(game.sabotage, null);
});

test('the buzzer is off during a sabotage, but a report still works and ends it', () => {
  const { game, p, near } = ready();
  game.handle(p[0].id, 'sabotage', ['boiler']);
  Object.assign(p[2], { x: 30, y: 17.8 });
  game.handle(p[2].id, 'buzz', 0);
  assert.equal(game.phase, 'play');
  assert.equal(p[2].buzzed, false, 'and is not used up');
  near(p[0], p[1]);
  game.handle(p[0].id, 'wrap', p[1].id);
  near(p[2], p[1]);
  game.handle(p[2].id, 'report', 0);
  assert.equal(game.phase, 'discuss');
  assert.equal(game.sabotage, null);
  run(game, game.settings.discussion + game.settings.voting + 7);
  assert.equal(game.phase, 'play');
  assert.ok(game.sabotageAt > game.now, 'and the cooldown starts again');
});

test('boiler: saboteurs win when nobody stops it', () => {
  const { game, p } = ready();
  game.handle(p[0].id, 'sabotage', ['boiler']);
  run(game, BOILER_TIME - 1);
  assert.equal(game.phase, 'play');
  run(game, 1.1);
  assert.deepEqual([game.phase, game.over?.winner], ['lobby', 'saboteur']);
  assert.match(game.over!.why, /boiler/);
});

test('boiler: needs two players on two valves at the same time', () => {
  const { game, p } = ready();
  game.handle(p[0].id, 'sabotage', ['boiler']);
  const held = () => (game.sabotage as { held: boolean[] } | null)?.held;
  game.handle(p[2].id, 'valve', 0);
  run(game, 0.1);
  assert.deepEqual(held(), [false, false], 'too far away');
  standAt(p[2], 'valveA');
  game.handle(p[2].id, 'valve', 0);
  game.handle(p[2].id, 'valve', 1);
  run(game, 0.1);
  assert.deepEqual(held(), [false, false], 'reaching for the far one lets go of the near one');
  game.handle(p[2].id, 'valve', 0);
  run(game, 5);
  assert.deepEqual(held(), [true, false], 'one player is not enough');
  walk(game, p[2], 1, 0, 2);
  assert.deepEqual(held(), [false, false], 'walking away lets go');
  standAt(p[2], 'valveA');
  game.handle(p[2].id, 'valve', 0);
  run(game, 0.1);
  game.drop(p[2].id);
  run(game, 0.1);
  assert.deepEqual(held(), [false, false], 'so does losing the connection');
  standAt(p[3], 'valveA');
  standAt(p[4], 'valveB');
  game.handle(p[3].id, 'valve', 0);
  game.handle(p[3].id, 'valve', -1);
  game.handle(p[4].id, 'valve', 1);
  run(game, 0.1);
  assert.deepEqual(held(), [false, true], 'not at the same time');
  game.handle(p[3].id, 'valve', 0);
  run(game, 0.1);
  assert.equal(game.sabotage, null, 'fixed');
});

test('steps that were still on their way do not pull a player off a valve', () => {
  const { game, p } = ready();
  game.handle(p[0].id, 'sabotage', ['boiler']);
  standAt(p[2], 'valveA');
  for (let i = 0; i < 6; i++) game.handle(p[2].id, 'move', [++seq, 0, -100]);
  game.handle(p[2].id, 'valve', 0);
  run(game, 1);
  assert.equal(p[2].valve, 0);
  assert.equal(p[2].ack, seq, 'the skipped steps are confirmed, so the iPad does not wait for them');
});

test('shutters: nobody walks or sees through for 10 seconds, then they open', () => {
  const { game, p } = ready();
  Object.assign(p[2], { x: 45, y: 13, inputs: [] });
  Object.assign(p[3], { x: 49, y: 13 });
  assert.ok(game.snapFor(p[2]).p.includes(3));
  game.handle(p[0].id, 'sabotage', ['shutters', 'paint']);
  assert.ok(!game.snapFor(p[2]).p.includes(3), 'hidden behind the shutter');
  walk(game, p[2], 1, 0, 60);
  assert.ok(p[2].x < 46, 'stopped outside');
  run(game, SHUTTER_TIME - 2.2);
  assert.ok(game.sabotage);
  run(game, 0.5);
  assert.equal(game.sabotage, null);
  walk(game, p[2], 1, 0, 60);
  assert.ok(p[2].x > 48, 'open again');
});

test('closing shutters never trap anyone in a doorway', () => {
  for (const room of ROOM_IDS) for (const door of ROOMS[room].doors as Rect[]) {
    for (let x = door[0] - 0.4; x <= door[2] + 1.4; x += 0.3) for (let y = door[1] - 0.4; y <= door[3] + 1.4; y += 0.3) {
      if (blocksWalk(Math.floor(x), Math.floor(y))) continue;
      const { game, p } = round();
      game.sabotageAt = 0;
      Object.assign(p[1], { x, y, inputs: [] });
      game.handle(p[0].id, 'sabotage', ['shutters', room]);
      assert.ok(!blocksWalk(Math.floor(p[1].x), Math.floor(p[1].y), room), `${room} at ${x}, ${y}`);
      assert.ok(dist(p[1], { x, y }) < 2, 'moved only a little');
      const from = { x: p[1].x, y: p[1].y };
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) walk(game, p[1], dx, dy, 4);
      assert.ok(dist(p[1], from) < 1 && !blocksWalk(Math.floor(p[1].x), Math.floor(p[1].y), room));
    }
  }
});

test('tunnels: saboteurs only, from either end, with a cooldown', () => {
  const { game, p } = round();
  const [dock, warehouse] = TUNNELS[0];
  const at = (q: Player) => ({ x: q.x, y: q.y });
  Object.assign(p[0], dock);
  game.handle(p[0].id, 'tunnel', 0);
  assert.deepEqual(at(p[0]), dock, 'starts on cooldown');
  run(game, TUNNEL_COOLDOWN);
  Object.assign(p[1], dock);
  game.handle(p[1].id, 'tunnel', 0);
  assert.deepEqual(at(p[1]), dock, 'workers cannot');
  game.handle(p[0].id, 'tunnel', 0);
  assert.deepEqual(at(p[0]), warehouse);
  game.handle(p[0].id, 'tunnel', 0);
  assert.deepEqual(at(p[0]), warehouse, 'cooldown');
  run(game, TUNNEL_COOLDOWN);
  Object.assign(p[0], { x: 30, y: 28 });
  game.handle(p[0].id, 'tunnel', 0);
  assert.deepEqual(at(p[0]), { x: 30, y: 28 }, 'not at a hatch');
  for (const [a, b] of TUNNELS) for (const [from, to] of [[a, b], [b, a]]) {
    Object.assign(p[0], from);
    p[0].tunnelAt = 0;
    game.handle(p[0].id, 'tunnel', 0);
    assert.deepEqual(at(p[0]), to);
  }
});

test('security booth: shows exactly the players in the chosen corridor, and only from the console', () => {
  const { game, p } = ready();
  const [, , north, south] = p;
  Object.assign(p[1], { x: 38.5, y: 5 });
  Object.assign(north, { x: 16, y: 11 });
  Object.assign(south, { x: 20, y: 28 });
  Object.assign(p[4], { x: 38.5, y: 6.5 });
  Object.assign(p[0], { x: 20, y: 4 });
  const seen = () => game.snapFor(p[1]).p.filter((_, i) => i % 3 === 0).map((i) => game.players[i].name);
  Object.assign(north, { x: 24, y: 28 });
  game.handle(north.id, 'watch', 0);
  assert.equal(north.watching, null, 'not at the console');
  Object.assign(north, { x: 16, y: 11 });
  assert.deepEqual(seen(), ['P4'], 'normal sight first');
  standAt(p[1], 'console');
  for (const bad of [9, -1, 'x', 0.5]) game.handle(p[1].id, 'watch', bad);
  assert.equal(p[1].watching, null);
  game.handle(p[1].id, 'watch', 0);
  assert.deepEqual(seen(), ['P2'], 'only the north hall');
  game.handle(p[1].id, 'watch', 2);
  assert.deepEqual(seen(), ['P3'], 'only the south hall');
  game.bodies = [{ id: p[4].id, x: 21, y: 28 }];
  assert.equal(game.snapFor(p[1]).b.length, 3, 'wrapped workers show up too');
  walk(game, p[1], 0, 1, 2);
  assert.deepEqual(seen(), ['P4'], 'walking away switches it off');
  assert.equal(HALLS.length, 4);
});

test('the security booth closes when its player is wrapped or a meeting starts', () => {
  const { game, p } = ready();
  standAt(p[1], 'console');
  game.handle(p[1].id, 'watch', 1);
  Object.assign(p[0], { x: p[1].x + 0.9, y: p[1].y });
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].watching, null);
  standAt(p[2], 'console');
  game.handle(p[2].id, 'watch', 1);
  Object.assign(p[3], { x: 30, y: 17.8 });
  game.handle(p[3].id, 'buzz', 0);
  assert.equal(p[2].watching, null);
});

test('machines and hatches only work from inside their own room', () => {
  const spots = [...Object.entries(STATIONS).filter(([id]) => id !== 'buzzer'), ...TUNNELS.flat().map((s, i) => [`hatch ${i}`, s] as const)];
  for (const [id, spot] of spots) {
    const home = ROOM_IDS.find((r) => inRect(spot.x, spot.y, ROOMS[r].rect as Rect))!;
    for (let y = 0.5; y < 40; y++) for (let x = 0.5; x < 60; x++) {
      if (blocksWalk(Math.floor(x), Math.floor(y)) || dist({ x, y }, spot) > 1.5 + LAG) continue;
      assert.ok(inRect(x, y, ROOMS[home].rect as Rect) || canSee({ x, y }, spot, 3), `${id} can be used through a wall from ${x}, ${y}`);
    }
  }
});
