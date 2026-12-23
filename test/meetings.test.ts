import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tally } from '../server/game.ts';
import { CHAT_MAX, RESULT_TIME } from '../shared/constants.ts';
import { dist } from '../shared/level.ts';
import { round, run } from './helpers.ts';

/** A round where player 0 (the alien) has just killed player 1, and player 2 is standing next to the body. */
function killed(n = 6) {
  const r = round(n), { p, near, kill } = r;
  kill(p[0], p[1]);
  assert.equal(p[1].out, 'killed');
  near(p[2], p[1], -1.5);
  return r;
}
/** The same, already at the point where people vote. */
function voting(n = 6) {
  const r = killed(n);
  r.act(r.p[2], 'report');
  run(r.game, r.game.settings.discussion + 0.1);
  assert.equal(r.game.phase, 'vote');
  return r;
}

test('tally: most votes is ejected; ties, skips and silence eject nobody', () => {
  const cases: [string[], string | null][] = [
    [['a', 'a', 'b'], 'a'], [['a'], 'a'], [['a', 'a', 'b', 'skip'], 'a'],
    [['a', 'b'], null], [['a', 'a', 'b', 'b', 'c'], null], [['skip', 'skip', 'a'], null], [['a', 'skip'], null], [['a', 'a', 'skip', 'skip'], null], [['skip'], null], [[], null],
  ];
  for (const [votes, ejected] of cases) assert.equal(tally(votes).ejected, ejected, votes.join());
  assert.deepEqual(tally(['b', 'a', 'b', 'skip']).counts, [['b', 2], ['a', 1], ['skip', 1]]);
});

test('a body can be reported from nearby, not from afar, through a wall, or by a ghost', () => {
  const { game, p, act } = killed();
  act(p[3], 'report');
  assert.equal(game.phase, 'play', 'too far away');
  act(p[1], 'report');
  assert.equal(game.phase, 'play', 'nobody reports themselves');
  Object.assign(p[2], { x: 37.5, y: 14.5 }); // in the hall, behind the lower wall of the Cafeteria
  Object.assign(game.bodies[0], { x: 37.5, y: 12.2 });
  act(p[2], 'report');
  assert.equal(game.phase, 'play', 'behind the wall');
  Object.assign(p[2], { x: 35.5, y: 11 });
  act(p[2], 'report');
  assert.equal(game.phase, 'discuss');
});

test('a meeting seats everyone, says who called it and who is out, and runs on the clock', () => {
  const { game, p, act } = killed();
  act(p[2], 'report');
  const { table } = game.level.def;
  for (const q of p.filter((q) => !q.out)) assert.ok(dist(q, table) < 3.5, `${q.name} is at the table`);
  const view = game.viewFor(p[3]);
  assert.deepEqual(view.meeting, { caller: p[2].id, body: p[1].id, news: [p[1].id], voted: [] });
  assert.equal(view.players[1].out, 'killed');
  assert.deepEqual(game.bodies, []);
  act(p[3], 'move', [1, 100, 0]);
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
  assert.ok(p[0].killAt - game.now > (game.settings.killCooldown - 1) * 1000, 'the kill cooldown starts again');
  assert.equal(game.viewFor(p[3]).meeting, null);
});

test('without discussion time the vote starts at once', () => {
  const { game, p, act } = killed();
  game.settings.discussion = 0;
  act(p[2], 'report');
  assert.equal(game.phase, 'vote');
});

test('the emergency button: at the table, after its cooldown, as often as the host allows', () => {
  const { game, p, act } = round(5), press = () => {
    Object.assign(p[2], { x: 32, y: 5 });
    act(p[2], 'button');
  };
  press();
  assert.equal(game.phase, 'play', 'too early');
  run(game, game.settings.buttonCooldown);
  Object.assign(p[2], { x: 36, y: 3.5 });
  act(p[2], 'button');
  assert.equal(game.phase, 'play', 'too far from the table');
  press();
  assert.equal(game.phase, 'discuss');
  assert.deepEqual(game.viewFor(p[0]).meeting, { caller: p[2].id, body: null, news: [], voted: [] });
  run(game, game.settings.discussion + game.settings.voting + RESULT_TIME + game.settings.buttonCooldown + 1);
  press();
  assert.equal(game.phase, 'play', 'already used');
});

test('one final vote each, for the living only, and voting ends as soon as everyone voted', () => {
  const { game, p, act } = voting();
  act(p[1], 'vote', p[0].id); // out
  for (const bad of ['nobody', null, 5, p[1].id]) act(p[2], 'vote', bad);
  assert.deepEqual(game.viewFor(p[0]).meeting!.voted, []);
  act(p[2], 'vote', p[0].id);
  act(p[2], 'vote', 'skip');
  act(p[3], 'vote', p[0].id);
  act(p[5], 'vote', p[0].id);
  run(game, 1);
  assert.equal(game.phase, 'vote', 'two people have not voted');
  assert.deepEqual(game.viewFor(p[4]).meeting!.voted, [p[2].id, p[3].id, p[5].id]);
  act(p[0], 'vote', p[2].id);
  act(p[4], 'vote', 'skip');
  run(game, 0.1);
  assert.equal(game.phase, 'result');
  const { votes, ...verdict } = game.viewFor(p[4]).verdict!;
  assert.deepEqual(verdict, { ejected: p[0].id, role: 'impostor', left: 0, counts: [[p[0].id, 3], [p[2].id, 1], ['skip', 1]] });
  assert.deepEqual(votes, [[p[0].id, p[2].id], [p[2].id, p[0].id], [p[3].id, p[0].id], [p[4].id, 'skip'], [p[5].id, p[0].id]]);
  assert.equal(p[0].out, 'ejected');
});

test('anonymous votes stay secret, and roles are only shown when that setting is on', () => {
  const { game, p, act } = voting();
  game.settings.confirm = 0;
  game.settings.anonymous = 1;
  act(p[2], 'vote', p[3].id);
  for (const q of p) assert.ok(!JSON.stringify(game.viewFor(q)).includes('"vote":'), 'no view has a vote in it');
  run(game, game.settings.voting + 0.1);
  assert.deepEqual(game.viewFor(p[4]).verdict, { ejected: p[3].id, role: null, left: null, counts: [[p[3].id, 1]], votes: null });
  assert.ok(!JSON.stringify(game.viewFor(p[4])).includes('impostor"'));
});

test('an ejected crewmate who becomes a Guardian Angel is shown with the role they had', () => {
  const { game, p, act } = voting(7);
  game.angels = 1;
  p[3].role = 'engineer';
  for (const q of p) act(q, 'vote', p[3].id);
  run(game, 0.1);
  assert.deepEqual([game.verdict?.role, p[3].role], ['engineer', 'guardian']);
});

test('people who leave are not waited for, and votes by or for them do not count', () => {
  const { game, p, act } = voting(7);
  game.drop(p[5].id);
  game.drop(p[6].id);
  for (const [who, vote] of [[0, 4], [2, 4], [3, 0], [4, 0]]) act(p[who], 'vote', p[vote].id);
  game.leave(p[4].id);
  run(game, 0.1);
  assert.deepEqual([game.verdict?.ejected, game.verdict?.counts], [p[0].id, [[p[0].id, 1]]]);
});

test('votes from an earlier meeting are forgotten', () => {
  const { game, p, act } = voting();
  act(p[2], 'vote', 'skip');
  run(game, game.settings.voting + RESULT_TIME + game.settings.buttonCooldown + 0.2);
  Object.assign(p[3], { x: 32, y: 5 });
  act(p[3], 'button');
  run(game, game.settings.discussion + 0.1);
  assert.deepEqual(game.viewFor(p[0]).meeting, { caller: p[3].id, body: null, news: [], voted: [] });
});

test('chat: short, slow, only in meetings, and ghosts only reach each other', () => {
  const { game, p, act } = killed(), said = (q: (typeof p)[number]) => game.viewFor(q).chat.map((line) => line.text);
  act(p[2], 'chat', 'hello?');
  assert.deepEqual(said(p[3]), [], 'the living cannot chat while they work');
  act(p[1], 'chat', 'It was Mabel!');
  assert.deepEqual(said(p[1]), ['It was Mabel!']);
  for (const q of [p[0], p[2], p[3]]) assert.ok(!JSON.stringify(game.viewFor(q)).includes('It was Mabel!'));
  act(p[2], 'report');
  for (const bad of [null, 7, {}, '', ' \n ', '\u202e']) act(p[3], 'chat', bad);
  assert.deepEqual(said(p[0]), []);
  act(p[3], 'chat', `a\u0000b\u202e  c ${'x'.repeat(500)}`);
  act(p[3], 'chat', 'too soon');
  assert.equal(said(p[0]).length, 1);
  assert.ok(said(p[0])[0].startsWith('a b c x'));
  assert.equal(said(p[0])[0].length, CHAT_MAX);
  run(game, 1);
  act(p[3], 'chat', '<b>bold</b>');
  assert.equal(said(p[0])[1], '<b>bold</b>', 'sent as plain text');
  assert.equal(said(p[1]).length, 3, 'ghosts can read both');
  for (let i = 0; i < 60; i++) {
    act(p[4], 'chat', `line ${i}`);
    run(game, 0.9);
  }
  assert.ok(said(p[0]).length <= 40);
  assert.ok(said(p[1]).includes('It was Mabel!'), 'a busy meeting does not push out the other channel');
});
