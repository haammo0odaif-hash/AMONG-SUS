import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RECONNECT_TIME, REVEAL_TIME } from '../shared/constants.ts';
import type { Player } from '../server/game.ts';
import { lobby, run } from './helpers.ts';

/** Starts a round with player 0 as the only saboteur (and 1 too, if asked), everyone far apart. */
export function round(n = 4, saboteurs = 1) {
  const { game, p } = lobby(n);
  game.handle(p[0].id, 'start', 0);
  p.forEach((q, i) => (q.role = i < saboteurs ? 'saboteur' : 'worker'));
  run(game, REVEAL_TIME + 0.1);
  assert.equal(game.phase, 'play');
  p.forEach((q, i) => Object.assign(q, { x: 18 + i * 3, y: i % 2 ? 11 : 28 }));
  const near = (a: Player, b: Player, d = 0.9) => Object.assign(a, { x: b.x + d, y: b.y });
  return { game, p, near };
}

test('saboteurs: 1 for 4-6 players, 2 for 7-10, and never enough to win at once', () => {
  for (let n = 4; n <= 10; n++) for (const setting of [0, 1, 2]) {
    const { game, p } = lobby(n);
    game.handle(p[0].id, 'setting', ['saboteurs', setting]);
    game.handle(p[0].id, 'start', 0);
    const count = p.filter((q) => q.role === 'saboteur').length;
    assert.equal(count, setting === 0 ? (n <= 6 ? 1 : 2) : n === 4 ? 1 : setting, `${n} players, setting ${setting}`);
    assert.ok(count < n - count);
  }
});

test('everyone becomes the saboteur equally often', () => {
  const times = [0, 0, 0, 0];
  for (let i = 0; i < 2000; i++) {
    const { game, p } = lobby(4);
    game.handle(p[0].id, 'start', 0);
    times[p.findIndex((q) => q.role === 'saboteur')]++;
  }
  for (const t of times) assert.ok(t > 400 && t < 600, String(times));
});

test('wrapping needs a saboteur, tape, and a worker within reach', () => {
  const { game, p, near } = round();
  near(p[0], p[1]);
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].out, null, 'the tape starts on cooldown');
  run(game, game.settings.tapeCooldown);
  game.handle(p[2].id, 'wrap', p[1].id);
  assert.equal(p[1].out, null, 'workers have no tape');
  near(p[0], p[1], 2);
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].out, null, 'too far away');
  near(p[0], p[1]);
  for (const bad of ['nope', 7, null, p[0].id]) game.handle(p[0].id, 'wrap', bad);
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].out, 'wrapped');
  near(p[0], p[2]);
  game.handle(p[0].id, 'wrap', p[2].id);
  assert.equal(p[2].out, null, 'cooldown again');
});

test('saboteurs cannot wrap each other', () => {
  const { game, p, near } = round(7, 2);
  run(game, 40);
  near(p[0], p[1]);
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].out, null);
});

test('a wrapped worker stays put, sees everything, and is not announced', () => {
  const { game, p, near } = round();
  run(game, 31);
  near(p[0], p[1]);
  game.handle(p[0].id, 'wrap', p[1].id);
  const { x, y } = p[1];
  game.handle(p[1].id, 'move', [1, 100, 0]);
  run(game, 1);
  assert.deepEqual([p[1].x, p[1].y], [x, y]);
  assert.equal(game.viewFor(p[1]).me.out, 'wrapped');
  assert.equal(game.viewFor(p[2]).players[1].out, null, 'others find out at the next meeting');
  assert.equal(game.snapFor(p[1]).p.length, 9, 'out players see everyone');
  assert.deepEqual(game.snapFor(p[0]).b, [1, Math.round(x * 100), Math.round(y * 100)], 'the saboteur stands next to it');
  assert.deepEqual(game.snapFor(p[2]).b, [], 'behind walls it stays hidden');
});

test('a worker is sent exactly the same data whoever the saboteur is', () => {
  const seen = [0, 2, 3].map((saboteur) => {
    const { game, p } = lobby(4);
    game.handle(p[0].id, 'start', 0);
    p.forEach((q, i) => (q.role = i === saboteur ? 'saboteur' : 'worker'));
    const sent: string[] = [];
    for (let i = 0; i < 40; i++) {
      run(game, 1);
      sent.push(JSON.stringify([game.viewFor(p[1]), game.snapFor(p[1])]));
    }
    return sent.join();
  });
  assert.equal(seen[1], seen[0]);
  assert.equal(seen[2], seen[0]);
  assert.ok(!seen[0].includes('saboteur"'));
});

test('saboteurs know each other; the seat key is never sent', () => {
  const { game, p } = round(7, 2);
  assert.deepEqual(game.viewFor(p[0]).me.mates, [p[1].id]);
  assert.deepEqual(game.viewFor(p[2]).me.mates, []);
  for (const q of p) assert.ok(!JSON.stringify([game.viewFor(q), game.snapFor(q)]).includes('key-of'));
});

test('reconnecting within 30 seconds keeps the role; later the player is out', () => {
  const { game, p } = round();
  game.drop(p[0].id);
  run(game, RECONNECT_TIME - 1);
  assert.equal(game.join({ key: p[0].key }), p[0].id);
  assert.equal(game.viewFor(p[0]).me.role, 'saboteur');
  assert.equal(p[0].out, null);
  game.drop(p[1].id);
  run(game, RECONNECT_TIME + 1);
  assert.equal(p[1].out, 'left');
  assert.throws(() => game.join({ key: p[1].key }), /running/);
});

test('bots walk around, and a saboteur bot wraps people', () => {
  const { game, p } = lobby(1);
  for (let i = 0; i < 5; i++) game.handle(p[0].id, 'bot', 0);
  assert.equal(game.players.length, 6);
  game.handle(p[0].id, 'start', 0);
  game.players.forEach((q, i) => (q.role = i === 1 ? 'saboteur' : 'worker'));
  run(game, 240);
  const moved = game.players.filter((q) => q.bot && q.ack > 100);
  assert.equal(moved.length, 5);
  assert.ok(game.players.some((q) => q.out === 'wrapped'));
});
