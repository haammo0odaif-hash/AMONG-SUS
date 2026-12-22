import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lobby, run } from './helpers.ts';

test('no two players share a nickname, color or hat', () => {
  const { game, p } = lobby(3);
  const join = (name: string, color = 0, hat = 0) => game.get(game.join({ key: `another-key-${name}-xxxx`, name, color, hat }))!;
  assert.throws(() => join('p1'), /taken/);
  assert.throws(() => join('   '), /nickname/);
  const late = join('Late', 0, 1);
  assert.equal(new Set([...p, late].map((q) => q.color)).size, 4);
  assert.equal(new Set([...p, late].map((q) => q.hat)).size, 4);
  game.handle(late.id, 'look', [p[0].color, 9]);
  assert.notEqual(late.color, p[0].color);
  assert.equal(late.hat, 9);
});

test('nicknames are cut to 12 characters and stripped of control characters', () => {
  const { game } = lobby(0);
  const name = (text: string) => game.get(game.join({ key: `seat-key-for-name-${text.length}`, name: text }))!.name;
  assert.equal(name('  Night\n\tOwl  '), 'Night Owl');
  assert.equal(name('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL');
  assert.equal(name('\u202eevil'), 'evil');
});

test('no two nicknames look the same, and none is invisible', () => {
  const { game, p } = lobby(1);
  const join = (name: string) => game.join({ key: 'the-second-player-key', name });
  for (const same of ['p0', 'P\u200b0', 'P0\u2060', '\uff300']) assert.throws(() => join(same), /taken/, JSON.stringify(same));
  for (const blank of ['\u200b', '\u3164', ' \u00ad ']) assert.throws(() => join(blank), /nickname first/, JSON.stringify(blank));
  p[0].name = 'bolt';
  for (let i = 0; i < 9; i++) game.handle(p[0].id, 'bot', 0);
  assert.equal(new Set(game.players.map((q) => q.name.toLowerCase())).size, 10);
});

test('a room holds at most 10 players', () => {
  const { game } = lobby(10);
  assert.throws(() => game.join({ key: 'the-eleventh-player', name: 'Eleven' }), /full/);
});

test('only the host changes settings, and values stay in range', () => {
  const { game, p } = lobby(2);
  game.handle(p[1].id, 'setting', ['jobs', 8]);
  assert.equal(game.settings.jobs, 5);
  game.handle(p[0].id, 'setting', ['jobs', 99]);
  assert.equal(game.settings.jobs, 8);
  game.handle(p[0].id, 'setting', ['speed', 1.3]);
  assert.equal(game.settings.speed, 1.25);
  for (const bad of [['nope', 1], ['jobs', 'x'], ['jobs', NaN], ['__proto__', 1], 7, null]) game.handle(p[0].id, 'setting', bad);
  assert.equal(game.settings.jobs, 8);
});

test('only the host kicks, never themselves', () => {
  const { game, p } = lobby(3);
  game.handle(p[1].id, 'kick', p[2].id);
  game.handle(p[0].id, 'kick', p[0].id);
  assert.equal(game.players.length, 3);
  game.handle(p[0].id, 'kick', p[2].id);
  assert.equal(game.get(p[2].id), undefined);
});

test('a dropped seat is held for 30 seconds, then someone else hosts', () => {
  const { game, p } = lobby(4);
  game.drop(p[0].id);
  run(game, 29);
  assert.equal(game.host, p[0].id);
  assert.equal(game.join({ key: p[0].key }), p[0].id, 'same key, same seat');
  run(game, 60);
  assert.equal(game.players.length, 4);
  game.drop(p[0].id);
  run(game, 31);
  assert.equal(game.players.length, 3);
  assert.equal(game.host, p[1].id);
});

test('a round needs 4 players and closes the room to newcomers', () => {
  const { game, p } = lobby(3);
  game.handle(p[0].id, 'start', 0);
  assert.equal(game.phase, 'lobby');
  const last = game.join({ key: 'fourth-player-key-xx', name: 'Four' });
  game.handle(last, 'start', 0);
  assert.equal(game.phase, 'lobby', 'only the host starts');
  game.handle(p[0].id, 'start', 0);
  assert.notEqual(game.phase, 'lobby');
  assert.throws(() => game.join({ key: 'fifth-player-key-xxx', name: 'Five' }), /running/);
});
