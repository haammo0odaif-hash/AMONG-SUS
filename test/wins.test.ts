import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Player } from '../server/game.ts';
import { RESULT_TIME } from '../shared/constants.ts';
import { lobby, round, run } from './helpers.ts';

const winner = (game: Game) => (game.phase === 'lobby' ? game.over?.winner : undefined);
/** Everyone alive votes for the same player, and the result has been shown. */
function voteOut(game: Game, p: Player[], target: Player) {
  const caller = p.find((q) => !q.out && !q.buzzed)!;
  Object.assign(caller, { x: 30, y: 17.8 });
  game.handle(caller.id, 'buzz', 0);
  run(game, game.settings.discussion + 0.1);
  for (const q of p) game.handle(q.id, 'vote', target.id);
  run(game, 0.1);
  assert.equal(game.phase, 'result', 'the result is shown before the round can end');
  run(game, RESULT_TIME);
}
const wrap = (game: Game, by: Player, target: Player) => {
  by.tapeAt = 0;
  Object.assign(by, { x: target.x + 0.9, y: target.y });
  game.handle(by.id, 'wrap', target.id);
  assert.ok(target.out || game.phase === 'lobby');
};

test('workers win when every job is done, including those of players who are out', () => {
  const { game, p } = round(5);
  p[1].out = 'wrapped';
  for (const q of p.slice(1)) {
    q.jobs = [{ type: 'heads', at: ['heads1'], step: 0 }];
    Object.assign(q, { x: 33.5, y: 38.5 });
  }
  for (const q of p.slice(1)) {
    assert.equal(game.phase, 'play');
    game.handle(q.id, 'job', 0);
    run(game, 3);
    game.handle(q.id, 'jobDone', 0);
  }
  assert.equal(winner(game), 'worker');
  assert.match(game.over!.why, /order/);
});

test('fake jobs do not win the round', () => {
  const { game, p } = round();
  for (const q of p) q.jobs = [{ type: 'heads', at: ['heads1'], step: q === p[3] ? 0 : 1 }];
  game.handle(p[0].id, 'job', 0);
  run(game, 3);
  assert.equal(game.phase, 'play');
});

test('the work of a worker who left for good is forgiven', () => {
  const { game, p } = round(6);
  for (const q of p) q.jobs = [{ type: 'heads', at: ['heads1'], step: q === p[5] ? 0 : 1 }];
  game.leave(p[5].id);
  assert.equal(winner(game), 'worker');
  assert.match(game.over!.why, /still here/, 'the bar was not full, so the ending explains it');
});

test('the progress bar does not tell whether a player who left was a worker', () => {
  for (const who of [1, 2]) { // a saboteur, then a worker
    const { game, p } = round(7, 2);
    p[3].jobs[0].step = 1;
    const before = game.viewFor(p[3]).progress;
    game.leave(p[who].id);
    assert.equal(game.phase, 'play');
    assert.equal(game.viewFor(p[3]).progress, before);
  }
});

test('workers win when the last saboteur is voted out, not before', () => {
  const { game, p } = round(7, 2);
  voteOut(game, p, p[0]);
  assert.equal(game.phase, 'play', 'one saboteur is left');
  voteOut(game, p, p[1]);
  assert.equal(winner(game), 'worker');
});

test('workers win when the last saboteur leaves', () => {
  const { game, p } = round();
  game.leave(p[0].id);
  assert.equal(winner(game), 'worker');
});

test('saboteurs win as soon as they equal the workers, by tape', () => {
  const { game, p } = round(5);
  wrap(game, p[0], p[1]);
  wrap(game, p[0], p[2]);
  assert.equal(game.phase, 'play', '1 against 2');
  wrap(game, p[0], p[3]);
  assert.equal(winner(game), 'saboteur');
});

test('saboteurs win as soon as they equal the workers, by vote', () => {
  const { game, p } = round(4);
  voteOut(game, p, p[1]);
  assert.equal(game.phase, 'play', '1 against 2');
  voteOut(game, p, p[2]);
  assert.equal(winner(game), 'saboteur');
});

test('saboteurs win when too many workers leave', () => {
  const { game, p } = round(6, 2);
  game.leave(p[2].id);
  assert.equal(game.phase, 'play', '2 against 3');
  game.leave(p[3].id);
  assert.equal(winner(game), 'saboteur');
});

test('after a round everyone sees the ending, returns to the same lobby, and can play again', () => {
  const { game, p } = round(5);
  const code = game.code;
  game.leave(p[4].id);
  wrap(game, p[0], p[1]);
  wrap(game, p[0], p[2]);
  assert.equal(winner(game), 'saboteur');
  const view = game.viewFor(p[1]);
  assert.equal(view.phase, 'lobby');
  assert.deepEqual(view.over!.cast.map((c) => [c.name, c.role]), [['P0', 'saboteur'], ['P1', 'worker'], ['P2', 'worker'], ['P3', 'worker'], ['P4', 'worker']]);
  assert.equal(view.players.length, 4, 'players who left are not in the lobby');
  assert.ok(view.players.every((q) => !q.out));
  game.handle(p[1].id, 'again', 0);
  assert.equal(game.viewFor(p[1]).over, null);
  assert.ok(game.viewFor(p[2]).over, 'each player leaves the ending on their own');
  assert.equal(game.join({ key: 'someone-brand-new', name: 'New' }), 'p6');
  game.handle(p[0].id, 'start', 0);
  assert.equal(game.phase, 'reveal');
  assert.equal(game.code, code);
  for (const q of game.players) {
    const v = game.viewFor(q);
    assert.deepEqual([v.over, v.me.out, v.progress, v.chat.length], [null, null, 0, 0]);
  }
});

test('rounds with bots end by themselves', () => {
  const { game, p } = lobby(1);
  for (let i = 0; i < 6; i++) game.handle(p[0].id, 'bot', 0);
  game.handle(p[0].id, 'start', 0);
  for (let i = 0; i < 40 && game.phase !== 'lobby'; i++) run(game, 30);
  assert.ok(winner(game), 'over within 20 minutes');
});
