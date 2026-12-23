import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Player } from '../server/game.ts';
import { RESULT_TIME } from '../shared/constants.ts';
import type { Role } from '../shared/types.ts';
import { round, run } from './helpers.ts';

const winner = (game: Game) => (game.phase === 'lobby' ? game.over?.winner : undefined);
const task = (step = 0) => [{ type: 'align' as const, at: ['align1'], step }];
/** Everyone alive votes for the same player, and the result has been shown. */
function voteOut(game: Game, p: Player[], target: Player) {
  run(game, game.settings.buttonCooldown + 0.1);
  const caller = p.find((q) => !q.out && q.buttons)!;
  Object.assign(caller, { x: 32, y: 5 });
  game.handle(caller.id, 'button', 0);
  run(game, game.settings.discussion + 0.1);
  for (const q of p) game.handle(q.id, 'vote', target.id);
  run(game, 0.1);
  assert.equal(game.phase, 'result', 'the result is shown before the round can end');
  run(game, RESULT_TIME);
}

test('the crew wins when every task is done, including those of ghosts', () => {
  const { game, p, kill, go, act } = round(5);
  kill(p[0], p[1]);
  for (const q of p) q.tasks = task();
  for (const q of p.slice(1)) {
    assert.equal(game.phase, 'play');
    go(q, 'align1');
    act(q, 'task', 0);
    run(game, 3);
    act(q, 'taskDone', 0);
  }
  assert.equal(winner(game), 'crew');
  assert.match(game.over!.why, /Every task/);
});

test('fake tasks do not win the round', () => {
  const { game, p, go, act } = round();
  for (const q of p) q.tasks = task(q === p[3] || q === p[0] ? 0 : 1);
  go(p[0], 'align1');
  act(p[0], 'task', 0);
  run(game, 3);
  act(p[0], 'taskDone', 0);
  assert.equal(game.phase, 'play');
});

test('the tasks of a crewmate who left for good are forgiven', () => {
  const { game, p } = round(6);
  for (const q of p) q.tasks = task(q === p[5] ? 0 : 1);
  game.leave(p[5].id);
  assert.equal(winner(game), 'crew');
  assert.match(game.over!.why, /still here/, 'the bar was not full, so the ending explains it');
});

test('the progress bar does not tell whether a player who left was crew', () => {
  for (const who of [1, 2]) { // an alien, then a crewmate
    const { game, p } = round(8, ['impostor', 'impostor']);
    p[3].tasks[0].step = 1;
    const before = game.viewFor(p[3]).progress;
    game.leave(p[who].id);
    assert.equal(game.phase, 'play');
    assert.equal(game.viewFor(p[3]).progress, before);
  }
});

test('the crew wins when the last alien is voted out, not before', () => {
  const { game, p } = round(8, ['impostor', 'viper']);
  voteOut(game, p, p[0]);
  assert.equal(game.phase, 'play', 'one alien is left');
  voteOut(game, p, p[1]);
  assert.equal(winner(game), 'crew');
});

test('the crew wins when the last alien leaves', () => {
  const { game, p } = round();
  game.leave(p[0].id);
  assert.equal(winner(game), 'crew');
});

test('the aliens win as soon as they equal the crew: by killing, by vote, or because people left', () => {
  const ways: ((r: ReturnType<typeof round>, i: number) => void)[] = [
    ({ p, kill }, i) => kill(p[0], p[i]), ({ game, p }, i) => voteOut(game, p, p[i]), ({ game, p }, i) => game.leave(p[i].id),
  ];
  for (const way of ways) {
    const r = round(5);
    way(r, 1);
    way(r, 2);
    assert.equal(r.game.phase, 'play', '1 against 2');
    way(r, 3);
    assert.equal(winner(r.game), 'alien');
  }
});

test('after a round everyone sees the ending, is back in the lobby, and can play again once they are ready', () => {
  const { game, p, act } = round(6, ['shapeshifter', 'scientist']);
  game.settings.tasks = 3;
  game.leave(p[5].id);
  game.leave(p[0].id);
  assert.equal(game.phase, 'lobby');
  assert.equal(game.players.length, 4);
  const { over } = game.viewFor(p[1]);
  assert.equal(over?.winner, 'crew');
  assert.deepEqual(over!.cast.map((c) => c.role), ['shapeshifter', 'scientist', 'crewmate', 'crewmate', 'crewmate', 'crewmate'] satisfies Role[]);
  assert.equal(game.host, p[1].id);
  assert.deepEqual([p[1].role, p[1].battery, p[1].tasks], ['crewmate', 0, []], 'nothing is left of the old round');
  act(p[1], 'again');
  assert.equal(game.viewFor(p[1]).over, null);
  assert.ok(game.viewFor(p[2]).over, 'everyone goes on in their own time');
  act(p[1], 'start');
  assert.equal(game.phase, 'lobby', 'the others are not ready yet');
  for (const q of p.slice(2, 5)) act(q, 'ready', true);
  act(p[1], 'start');
  assert.equal(game.phase, 'reveal');
  assert.equal(game.viewFor(p[2]).over, null);
  assert.equal(p[2].tasks.length, 3);
});
