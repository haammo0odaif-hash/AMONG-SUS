import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT_MAX, RECONNECT_TIME, RESULT_TIME } from '../shared/constants.ts';
import { dist } from '../shared/map.ts';
import { tally } from '../server/game.ts';
import { round, run } from './helpers.ts';

/** A round where player 0 (the saboteur) has just wrapped player 1, and player 2 is standing next to it. */
function wrapped(n = 5) {
  const r = round(n), { game, p, near } = r;
  run(game, game.settings.tapeCooldown + 1);
  near(p[0], p[1]);
  game.handle(p[0].id, 'wrap', p[1].id);
  assert.equal(p[1].out, 'wrapped');
  near(p[2], p[1], 1.5);
  return r;
}
/** The same, already at the point where people vote. */
function voting(n = 5) {
  const r = wrapped(n);
  r.game.handle(r.p[2].id, 'report', 0);
  run(r.game, r.game.settings.discussion + 0.1);
  assert.equal(r.game.phase, 'vote');
  return r;
}

test('tally: most votes is removed; ties, skips and silence remove nobody', () => {
  const cases: [string[], string | null][] = [
    [['a', 'a', 'b'], 'a'],
    [['a'], 'a'],
    [['a', 'a', 'b', 'skip'], 'a'],
    [['a', 'b'], null],
    [['a', 'a', 'b', 'b', 'c'], null],
    [['skip', 'skip', 'a'], null],
    [['a', 'skip'], null],
    [['a', 'a', 'skip', 'skip'], null],
    [['skip'], null],
    [[], null],
  ];
  for (const [votes, removed] of cases) assert.equal(tally(votes).removed, removed, votes.join());
  assert.deepEqual(tally(['b', 'a', 'b', 'skip']).counts, [['b', 2], ['a', 1], ['skip', 1]]);
});

test('a wrapped worker can be reported from nearby, not from afar, through a wall, or by someone who is out', () => {
  const { game, p } = wrapped();
  game.handle(p[3].id, 'report', 0);
  assert.equal(game.phase, 'play', 'too far away');
  game.handle(p[1].id, 'report', 0);
  assert.equal(game.phase, 'play', 'wrapped players cannot report themselves');
  Object.assign(p[1], { x: 25, y: 12.5 });
  game.bodies = [{ id: p[1].id, x: 25, y: 12.5 }];
  Object.assign(p[2], { x: 25, y: 15.4 });
  assert.ok(dist(p[2], p[1]) > 2.5);
  game.handle(p[2].id, 'report', 0);
  assert.equal(game.phase, 'play', 'behind the wall');
  Object.assign(p[2], { x: 23.5, y: 12 });
  game.handle(p[2].id, 'report', 0);
  assert.equal(game.phase, 'discuss');
});

test('a meeting seats everyone, says who called it and who is out, and runs on the clock', () => {
  const { game, p } = wrapped();
  game.handle(p[2].id, 'report', 0);
  const living = p.filter((q) => !q.out);
  for (const q of living) assert.ok(dist(q, { x: 30, y: 20 }) < 3.5, `${q.name} is at the table`);
  const view = game.viewFor(p[3]);
  assert.deepEqual(view.meeting, { caller: p[2].id, body: p[1].id, news: [p[1].id], voted: [] });
  assert.equal(view.players[1].out, 'wrapped');
  assert.deepEqual(game.bodies, []);
  game.handle(p[3].id, 'move', [1, 100, 0]);
  const before = p[3].x;
  run(game, game.settings.discussion - 1);
  assert.equal(p[3].x, before, 'nobody walks during a meeting');
  assert.equal(game.phase, 'discuss');
  run(game, 1.1);
  assert.equal(game.phase, 'vote');
  run(game, game.settings.voting);
  assert.equal(game.phase, 'result');
  run(game, RESULT_TIME);
  assert.equal(game.phase, 'play');
  assert.ok(p[0].tapeAt - game.now > (game.settings.tapeCooldown - 1) * 1000, 'the tape cooldown starts again');
  assert.equal(game.viewFor(p[3]).meeting, null);
});

test('the buzzer works once per player and only at the table', () => {
  const { game, p } = round(5);
  game.handle(p[2].id, 'buzz', 0);
  assert.equal(game.phase, 'play', 'too far from the table');
  const press = () => {
    Object.assign(p[2], { x: 30, y: 17.8 });
    game.handle(p[2].id, 'buzz', 0);
  };
  press();
  assert.equal(game.phase, 'discuss');
  assert.deepEqual(game.viewFor(p[0]).meeting, { caller: p[2].id, body: null, news: [], voted: [] });
  run(game, game.settings.discussion + game.settings.voting + RESULT_TIME + 1);
  assert.equal(game.phase, 'play');
  press();
  assert.equal(game.phase, 'play', 'already used');
});

test('one final vote each, for the living only, and voting ends as soon as everyone voted', () => {
  const { game, p } = voting();
  game.handle(p[1].id, 'vote', p[0].id); // out
  for (const bad of ['nobody', null, 5, p[1].id]) game.handle(p[2].id, 'vote', bad);
  assert.deepEqual(game.viewFor(p[0]).meeting!.voted, []);
  game.handle(p[2].id, 'vote', p[0].id);
  game.handle(p[2].id, 'vote', 'skip');
  game.handle(p[3].id, 'vote', p[0].id);
  run(game, 1);
  assert.equal(game.phase, 'vote', 'two people have not voted');
  assert.deepEqual(game.viewFor(p[4]).meeting!.voted, [p[2].id, p[3].id]);
  game.handle(p[0].id, 'vote', p[2].id);
  game.handle(p[4].id, 'vote', 'skip');
  run(game, 0.1);
  assert.equal(game.phase, 'result');
  assert.deepEqual(game.viewFor(p[4]).verdict, { removed: p[0].id, role: 'saboteur', counts: [[p[0].id, 2], [p[2].id, 1], ['skip', 1]] });
  assert.equal(p[0].out, 'removed');
});

test('votes stay secret, and roles are only revealed when that setting is on', () => {
  const { game, p } = voting();
  game.settings.reveal = 0;
  game.handle(p[2].id, 'vote', p[3].id);
  for (const q of p) assert.ok(!JSON.stringify(game.viewFor(q)).includes('"vote":'), 'no view has a vote in it');
  run(game, game.settings.voting + 0.1);
  assert.deepEqual(game.viewFor(p[4]).verdict, { removed: p[3].id, role: null, counts: [[p[3].id, 1]] });
  assert.ok(!JSON.stringify(game.viewFor(p[4])).includes('saboteur"'));
});

test('people who leave are not waited for, and votes by or for them do not count', () => {
  const { game, p } = voting(6);
  game.drop(p[5].id);
  for (const [who, vote] of [[0, 4], [2, 4], [3, 0], [4, 0]]) game.handle(p[who].id, 'vote', p[vote].id);
  game.leave(p[4].id);
  run(game, 0.1);
  assert.deepEqual(game.verdict, { removed: p[0].id, counts: [[p[0].id, 1]] });
  run(game, RECONNECT_TIME + 1);
  assert.equal(p[5].out, 'left');
});

test('votes from an earlier meeting are forgotten', () => {
  const { game, p } = voting();
  game.handle(p[2].id, 'vote', 'skip');
  run(game, game.settings.voting + RESULT_TIME + 0.2);
  Object.assign(p[3], { x: 30, y: 17.8 });
  game.handle(p[3].id, 'buzz', 0);
  run(game, game.settings.discussion + 0.1);
  assert.deepEqual(game.viewFor(p[0]).meeting, { caller: p[3].id, body: null, news: [], voted: [] });
});

test('chat: short, slow, only in meetings, and players who are out only reach each other', () => {
  const { game, p } = wrapped();
  const said = (q: (typeof p)[number]) => game.viewFor(q).chat.map((line) => line.text);
  game.handle(p[2].id, 'chat', 'hello?');
  assert.deepEqual(said(p[3]), [], 'the living cannot chat while they work');
  game.handle(p[1].id, 'chat', 'It was Mabel!');
  assert.deepEqual(said(p[1]), ['It was Mabel!']);
  for (const q of [p[0], p[2], p[3]]) assert.ok(!JSON.stringify(game.viewFor(q)).includes('It was Mabel!'));
  game.handle(p[2].id, 'report', 0);
  for (const bad of [null, 7, {}, '', ' \n ', '\u202e']) game.handle(p[3].id, 'chat', bad);
  assert.deepEqual(said(p[0]), []);
  game.handle(p[3].id, 'chat', `a\u0000b\u202e  c ${'x'.repeat(500)}`);
  game.handle(p[3].id, 'chat', 'too soon');
  assert.equal(said(p[0]).length, 1);
  assert.ok(said(p[0])[0].startsWith('a b c x'));
  assert.equal(said(p[0])[0].length, CHAT_MAX);
  run(game, 1);
  game.handle(p[3].id, 'chat', '<b>bold</b>');
  assert.equal(said(p[0])[1], '<b>bold</b>', 'sent as plain text');
  assert.equal(said(p[1]).length, 3, 'players who are out can read both');
  for (let i = 0; i < 60; i++) {
    game.handle(p[4].id, 'chat', `line ${i}`);
    run(game, 0.9);
  }
  assert.ok(said(p[0]).length <= 40);
  assert.ok(said(p[1]).includes('It was Mabel!'), 'a busy meeting does not push out the other channel');
});
