import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOOR_TIME, LIGHTS_OUT_SIGHT, OXYGEN_TIME, REACTOR_TIME } from '../shared/constants.ts';
import { LEVELS } from '../shared/maps/index.ts';
import { sightOf } from '../shared/move.ts';
import { round, run } from './helpers.ts';

/** A round in which the aliens may sabotage right away. */
function ready(n = 6) {
  const r = round(n);
  run(r.game, Math.max(r.game.settings.sabotageCooldown, 26));
  return r;
}

test('sabotage: aliens only, one at a time, after a shared cooldown that starts when the trouble ends', () => {
  const r = round(6), { game, p, act, go } = r;
  act(p[0], 'sabotage', 'lights');
  assert.equal(game.sabotage, null, 'on cooldown');
  run(game, game.settings.sabotageCooldown);
  act(p[1], 'sabotage', 'lights');
  for (const bad of ['nope', null, 5, ['lights'], 'doors', 'toString']) act(p[0], 'sabotage', bad);
  assert.equal(game.sabotage, null);
  act(p[0], 'sabotage', 'lights');
  act(p[0], 'sabotage', 'reactor');
  assert.deepEqual(game.sabotage, { kind: 'lights' });
  run(game, 60);
  go(p[1], 'lights');
  act(p[1], 'repair', 'lights');
  act(p[1], 'repaired');
  assert.ok(game.sabotage, 'too fast to be true');
  run(game, 2);
  act(p[1], 'repaired');
  assert.equal(game.sabotage, null);
  act(p[0], 'sabotage', 'reactor');
  assert.equal(game.sabotage, null, 'cooldown again');
});

test('lights out: the crew sees 2 tiles, the alien sees as before', () => {
  const { game, p, act, near } = ready();
  near(p[1], p[2], 3);
  near(p[0], p[2], -3);
  assert.equal(game.snapFor(p[2]).p.length, 8);
  act(p[0], 'sabotage', 'lights');
  assert.equal(game.snapFor(p[2]).p.length, 0);
  assert.equal(game.snapFor(p[0]).p.length, 8);
  assert.equal(sightOf('engineer', game.settings, game.sabotage), LIGHTS_OUT_SIGHT);
  act(p[1], 'repair', 'lights');
  assert.equal(p[1].repair, null, 'not at the switches');
});

test('reactor: aliens win when nobody stops it', () => {
  const { game, p, act } = ready();
  act(p[0], 'sabotage', 'reactor');
  run(game, REACTOR_TIME - 0.5);
  assert.equal(game.phase, 'play');
  run(game, 1);
  assert.deepEqual([game.over?.winner, game.over?.why], ['alien', 'The reactor melted down.']);
});

test('reactor: needs two players on two pads at the same time', () => {
  const { game, p, act, go } = ready(), ok = () => (game.sabotage as { ok: boolean[] }).ok;
  act(p[0], 'sabotage', 'reactor');
  act(p[1], 'pad', 0);
  assert.equal(p[1].pad, -1, 'too far away');
  go(p[1], 'reactorA');
  act(p[1], 'pad', 0);
  act(p[1], 'pad', 1);
  run(game, 0.1);
  assert.deepEqual(ok(), [false, false], 'one player cannot reach both');
  act(p[1], 'pad', 0);
  run(game, 0.1);
  assert.deepEqual(ok(), [true, false]);
  act(p[1], 'move', [1, 100, 0]);
  run(game, 0.1);
  assert.deepEqual(ok(), [false, false], 'walking away lets go');
  go(p[1], 'reactorA');
  act(p[1], 'pad', 0);
  go(p[2], 'reactorB');
  act(p[2], 'pad', 1);
  game.drop(p[2].id);
  run(game, 0.1);
  assert.deepEqual(ok(), [true, false], 'a lost connection lets go as well');
  game.join({ key: p[2].key });
  act(p[2], 'pad', 1);
  run(game, 0.1);
  assert.equal(game.sabotage, null);
});

test('steps that were still on their way do not pull a player off a pad', () => {
  const { game, p, act, go } = ready();
  act(p[0], 'sabotage', 'reactor');
  go(p[1], 'reactorA');
  act(p[1], 'move', [1, 100, 0, 100, 0]);
  act(p[1], 'pad', 0);
  run(game, 0.1);
  assert.deepEqual([p[1].pad, p[1].ack], [0, 2]);
});

test('oxygen: the right code at both keypads saves everyone', () => {
  const { game, p, act, go } = ready();
  act(p[0], 'sabotage', 'oxygen');
  const s = game.sabotage as { code: string; ok: boolean[] };
  assert.match(s.code, /^\d{4}$/);
  act(p[1], 'code', [0, s.code]);
  go(p[1], 'oxygenA');
  for (const bad of [[0, '0000'], [1, s.code], [0, Number(s.code)], s.code, null, [2, s.code]]) act(p[1], 'code', bad);
  assert.deepEqual(s.ok, [false, false]);
  act(p[1], 'code', [0, s.code]);
  assert.deepEqual(s.ok, [true, false]);
  go(p[1], 'oxygenB');
  act(p[1], 'code', [1, s.code]);
  assert.equal(game.sabotage, null, 'one player may do both');
});

test('oxygen: aliens win when it runs out', () => {
  const { game, p, act } = ready();
  act(p[0], 'sabotage', 'oxygen');
  run(game, OXYGEN_TIME + 0.1);
  assert.deepEqual([game.over?.winner, game.over?.why], ['alien', 'The oxygen ran out.']);
});

test('communications down: the crew loses tasks, the bar and all screens until the radio works again', () => {
  const { game, p, act, go } = ready();
  go(p[1], 'cameras');
  act(p[1], 'panel', 'cameras');
  assert.equal(p[1].panel, 'cameras');
  act(p[0], 'sabotage', 'comms');
  const view = game.viewFor(p[1]);
  assert.deepEqual([view.me.tasks, view.progress, view.me.panel], [[], -1, null]);
  act(p[1], 'panel', 'cameras');
  assert.equal(p[1].panel, null);
  p[2].tasks = [{ type: 'align', at: ['align1'], step: 0 }];
  go(p[2], 'align1');
  act(p[2], 'task', 0);
  assert.equal(p[2].openTask, -1);
  assert.ok(game.viewFor(p[0]).me.tasks.length, 'the alien still sees its fake list');
  go(p[1], 'comms');
  act(p[1], 'repair', 'comms');
  run(game, 1.1);
  act(p[1], 'repaired');
  assert.equal(game.sabotage, null);
  assert.equal(game.viewFor(p[1]).me.tasks.length, 5);
});

test('doors: a locked room lets nobody through and nobody look in for 10 seconds', () => {
  const { game, p, act } = ready();
  Object.assign(p[0], { x: 40, y: 18.5 });
  Object.assign(p[1], { x: 12.5, y: 13 }); // West Hall, below the door of Medbay
  Object.assign(p[2], { x: 12.5, y: 9.5 });
  assert.equal(game.snapFor(p[1]).p.length, 4);
  act(p[1], 'doors', 'medbay');
  for (const bad of ['nope', null, 3, 'constructor']) act(p[0], 'doors', bad);
  assert.equal(game.doors, null);
  act(p[0], 'doors', 'medbay');
  act(p[0], 'doors', 'admin');
  assert.equal(game.viewFor(p[1]).doors?.room, 'medbay');
  assert.equal(game.snapFor(p[1]).p.length, 0);
  for (let i = 1; i <= 45; i++) act(p[1], 'move', [i, 0, -100]), run(game, 1 / 30);
  assert.ok(p[1].y > 12.3, `stopped at the door, not at ${p[1].y}`);
  run(game, DOOR_TIME);
  assert.equal(game.doors, null);
  for (let i = 46; i <= 90; i++) act(p[1], 'move', [i, 0, -100]), run(game, 1 / 30);
  assert.ok(p[1].y < 11);
  act(p[0], 'doors', 'admin');
  assert.equal(game.doors, null, 'on cooldown');
  act(p[0], 'sabotage', 'lights');
  assert.ok(game.sabotage, 'which other sabotage does not share');
});

test('closing doors never traps anyone in a doorway, on any map', () => {
  for (const [map, level] of LEVELS.entries()) for (const room of level.roomIds) for (const [x0, y0, x1, y1] of level.def.rooms[room].doors) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const { game, p, act } = round();
      game.settings.map = map;
      game.doorsAt = 0;
      Object.assign(p[1], { x: x + 0.1, y: y + 0.9 });
      act(p[0], 'doors', room);
      assert.equal(game.doors?.room, room);
      assert.ok(!level.blocksWalk(Math.floor(p[1].x), Math.floor(p[1].y), level.lock(room)), `${level.def.name}: ${room}`);
    }
  }
});

test('the emergency button is off during a sabotage, but a report still works and ends it', () => {
  const { game, p, act, kill } = ready();
  act(p[0], 'sabotage', 'reactor');
  Object.assign(p[2], { x: 32, y: 5 });
  act(p[2], 'button');
  assert.equal(game.phase, 'play');
  kill(p[0], p[1]);
  act(p[0], 'report');
  assert.equal(game.phase, 'discuss');
  assert.equal(game.sabotage, null);
});

test('cameras: show exactly the players in the chosen hallway, and only from the security room', () => {
  const { game, p, act, go, kill } = ready(), seen = () => game.snapFor(p[1]).p.filter((_, i) => i % 4 === 0);
  act(p[1], 'panel', 'cameras');
  assert.equal(p[1].panel, null, 'too far away');
  go(p[1], 'cameras');
  act(p[1], 'panel', 'cameras');
  Object.assign(p[2], { x: 12, y: 24 }); // West Hall
  Object.assign(p[3], { x: 32, y: 24 }); // Central Hall
  assert.deepEqual([game.viewFor(p[1]).me.watching, seen()], [0, [2]]);
  for (const bad of [99, -1, null, 'x']) act(p[1], 'watch', bad);
  act(p[1], 'watch', 1);
  assert.deepEqual(seen(), [3]);
  kill(p[0], p[1]);
  assert.equal(p[1].panel, null);
  assert.equal(game.viewFor(p[1]).me.watching, null);
});

test('room counter: counts people and bodies in each room, without names', () => {
  const { game, p, act, go, kill } = ready(), { roomIds } = game.level;
  go(p[1], 'radar');
  act(p[1], 'panel', 'radar');
  Object.assign(p[5], { x: 12, y: 34 });
  kill(p[0], p[5]); // in Electrical
  const count = Object.fromEntries(game.snapFor(p[1]).c!.map((n, i) => [roomIds[i], n]));
  assert.deepEqual([count.electrical, count.admin, count.navigation, count.storage], [2, 1, 1, 0]);
  act(p[1], 'move', [1, 0, 100]);
  run(game, 0.1);
  assert.equal(game.snapFor(p[1]).c, undefined, 'walking away closes the screen');
});

test('vitals: a map without them has none to open, a map with them shows who is alive', () => {
  const { game, p, act, kill } = ready();
  act(p[1], 'panel', 'vitals');
  assert.equal(p[1].panel, null);
  kill(p[0], p[2]);
  game.settings.map = 2;
  Object.assign(p[1], game.level.stations.vitals);
  act(p[1], 'panel', 'vitals');
  assert.deepEqual(game.snapFor(p[1]).v, [0, 0, 1, 0, 0, 0]);
});

test('stations only work from inside their own room', () => {
  const { p, act, game } = ready();
  const { wiring3 } = game.level.stations; // at the top wall of Navigation
  p[1].tasks = [{ type: 'wiring', at: ['wiring3'], step: 0 }];
  Object.assign(p[1], { x: wiring3.x, y: wiring3.y - 1.9 });
  act(p[1], 'task', 0);
  assert.equal(p[1].openTask, -1, 'close enough, but behind the wall');
  Object.assign(p[1], { x: wiring3.x, y: wiring3.y + 1.9 });
  act(p[1], 'task', 0);
  assert.equal(p[1].openTask, 0);
});
