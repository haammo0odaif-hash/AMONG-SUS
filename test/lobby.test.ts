import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PLAYERS, ROLES } from '../shared/constants.ts';
import { lobby, run } from './helpers.ts';

test('no two players share a nickname or a color, but anyone may wear any hat', () => {
  const { game, p } = lobby(3);
  const join = (name: string, look = {}) => game.get(game.join({ key: `another-key-${name}-xxxx`, name, look }))!;
  assert.equal(join('p1').name, 'p1 2');
  assert.throws(() => join('   '), /nickname/);
  const late = join('Late', { color: 0, hat: 1, skin: 2, visor: 3, pet: 4 });
  assert.equal(new Set([...p, late].map((q) => q.look.color)).size, 4);
  assert.deepEqual({ ...late.look, color: 0 }, { color: 0, hat: 1, skin: 2, visor: 3, pet: 4 });
  game.handle(late.id, 'look', { ...late.look, color: p[0].look.color, hat: 9 });
  assert.notEqual(late.look.color, p[0].look.color);
  assert.equal(late.look.hat, 9);
  for (const bad of [null, 7, 'x', { color: -1 }, { hat: 99, color: 1.5 }]) game.handle(late.id, 'look', bad);
  assert.ok(Object.values(late.look).every((part) => Number.isInteger(part) && part >= 0));
});

test('nicknames are cut to 12 characters and stripped of control characters', () => {
  const { game } = lobby(0);
  const name = (text: string) => game.get(game.join({ key: `seat-key-for-name-${text.length}`, name: text }))!.name;
  assert.equal(name('  Star\n\tOwl  '), 'Star Owl');
  assert.equal(name('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKL');
  assert.equal(name('\u202eevil'), 'evil');
});

test('no two nicknames look the same, and none is invisible', () => {
  const { game } = lobby(1);
  const join = (name: string, key = name) => game.get(game.join({ key: `a-key-of-their-own-${key}`, name }))!.name;
  assert.deepEqual(['p0', 'P\u200b0', 'P0\u2060', '\uff300'].map((same) => join(same).slice(-2)), [' 2', ' 3', ' 4', ' 5'], 'each gets a number of its own');
  assert.deepEqual(['a', 'b'].map((key) => join('ABCDEFGHIJKL', key)), ['ABCDEFGHIJKL', 'ABCDEFGHIJ 2'], 'which has to fit, too');
  for (const blank of ['\u200b', '\u3164', ' \u00ad ']) assert.throws(() => join(blank), /nickname first/, JSON.stringify(blank));
});

test('a room holds at most 15 players, all in different colors', () => {
  const { game, p } = lobby(MAX_PLAYERS);
  assert.equal(new Set(p.map((q) => q.look.color)).size, 15);
  assert.throws(() => game.join({ key: 'the-sixteenth-player', name: 'Late' }), /full/);
});

test('only the host changes settings and roles, and values stay in range', () => {
  const { game, p } = lobby(2), set = (who: number, ...data: unknown[]) => game.handle(p[who].id, 'setting', data);
  set(1, 'tasks', 8);
  assert.equal(game.settings.tasks, 5);
  set(0, 'tasks', 99);
  assert.equal(game.settings.tasks, 10);
  set(0, 'speed', 1.3);
  assert.equal(game.settings.speed, 1.25);
  for (const bad of [['nope', 1], ['tasks', 'x'], ['tasks', NaN], ['__proto__', 1], ['toString', 1]]) set(0, ...bad);
  game.handle(p[0].id, 'setting', null);
  assert.equal(game.settings.tasks, 10);
  game.handle(p[1].id, 'role', ['engineer', 3, 100]);
  assert.deepEqual(game.roles.engineer, [1, 50]);
  game.handle(p[0].id, 'role', ['engineer', 3, 100]);
  assert.deepEqual(game.roles.engineer, [3, 100]);
  for (const bad of [['engineer', 4, 50], ['engineer', 1, 101], ['impostor', 1, 50], ['crewmate', 1, 50], ['__proto__', 1, 1], null]) game.handle(p[0].id, 'role', bad);
  assert.deepEqual(game.roles.engineer, [3, 100]);
  assert.equal(Object.keys(game.roles).length, Object.keys(ROLES).length - 2);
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

test('a round needs 4 players who are all ready, and closes the room to newcomers', () => {
  const { game, p } = lobby(3);
  game.handle(p[0].id, 'start', 0);
  assert.equal(game.phase, 'lobby');
  const last = game.join({ key: 'fourth-player-key-xx', name: 'Four' });
  game.handle(p[0].id, 'start', 0);
  assert.equal(game.phase, 'lobby', 'not everyone is ready');
  game.handle(last, 'ready', true);
  game.handle(p[0].id, 'ready', false); // the host says so by starting
  game.handle(last, 'start', 0);
  assert.equal(game.phase, 'lobby', 'only the host starts');
  game.handle(p[0].id, 'start', 0);
  assert.equal(game.phase, 'reveal');
  assert.throws(() => game.join({ key: 'fifth-player-key-xxx', name: 'Five' }), /running/);
});

test('everyone can walk around the launch bay and sees everyone else there', () => {
  const { game, p } = lobby(4), from = p[1].x;
  game.handle(p[1].id, 'move', [1, -100, 0, -100, 0, -100, 0]);
  run(game, 0.2);
  assert.ok(from - p[1].x > 0.4 && from - p[1].x < 0.5, `three steps of 15 cm, not ${from - p[1].x}`);
  assert.equal(game.snapFor(p[0]).p.length, 12);
  assert.equal(game.snapFor(p[1]).ack, 3);
});
