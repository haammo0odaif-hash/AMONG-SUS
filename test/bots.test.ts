import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../server/game.ts';
import { blocksWalk, ROOM_IDS, STATIONS, TUNNELS } from '../shared/map.ts';
import { lobby, run } from './helpers.ts';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** Plays one whole round among bots and returns it when it is over. */
function botRound(n: number) {
  const game = new Game('BOTS'), host = game.join({ key: 'the-host-of-bots', name: 'Host' });
  for (let i = 0; i < n; i++) game.handle(host, 'bot', 0);
  game.handle(host, 'start', 0);
  game.leave(host);
  for (let minutes = 0; game.phase !== 'lobby' && minutes < 30; minutes++) run(game, 60);
  return game;
}

test('rounds among bots always end, and either side can win', () => {
  const wins = { worker: 0, saboteur: 0 };
  for (let i = 0; i < 60; i++) {
    const game = botRound(4 + (i % 6));
    assert.equal(game.phase, 'lobby', `round ${i} did not end`);
    wins[game.over!.winner]++;
  }
  assert.ok(wins.worker >= 8 && wins.saboteur >= 8, JSON.stringify(wins));
});

test('players sending anything at any time never break a round or learn a role', () => {
  const types = ['move', 'look', 'setting', 'kick', 'start', 'wrap', 'job', 'jobDone', 'sabotage', 'fix', 'valve', 'watch', 'tunnel', 'again', 'report', 'buzz', 'vote', 'chat', 'toString', 3];
  const seen = new Set<string>();
  for (let r = 0; r < 25; r++) {
    const { game, p } = lobby(4 + (r % 7));
    let seq = 0;
    const values = [
      () => null, () => undefined, () => NaN, () => -1, () => pick([0, 1, 2, 3]), () => 1e99, () => '', () => 'skip', () => pick(p).id, () => ({}), () => [], () => [[]],
      () => [++seq, pick([-100, 0, 100]), pick([-100, 0, 100])], () => [2 ** 40, 0, 0], () => ['shutters', pick(ROOM_IDS)], () => ['power'], () => ['boiler'], () => ['jobs', 1e9], () => ['constructor', 1],
    ];
    game.handle(p[0].id, 'start', 0);
    for (let i = 0; i < 6000; i++) {
      const q = pick(p);
      if (i % 9 === 0 && game.phase === 'play') Object.assign(q, pick([...Object.values(STATIONS), ...TUNNELS.flat(), pick(p)].filter(({ x, y }) => !blocksWalk(Math.floor(x), Math.floor(y))).map(({ x, y }) => ({ x, y }))));
      game.handle(q.id, pick(types), pick(values)());
      if (i % 4 === 0) run(game, pick([0.04, 0.5]));
      seen.add(`${game.phase} ${game.sabotage?.kind}`);
      if (game.phase === 'lobby') game.handle(p[0].id, 'start', 0);
      const sealed = game.sabotage?.kind === 'shutters' ? game.sabotage.room : null;
      assert.ok(game.phase !== 'play' || !blocksWalk(Math.floor(q.x), Math.floor(q.y), sealed), `${q.name} is in a wall at ${q.x}, ${q.y}`);
      const { verdict, over, me, ...rest } = game.viewFor(q);
      assert.ok(me.role === 'saboteur' || !me.mates.length);
      assert.ok(!JSON.stringify(rest).includes('"saboteur"'));
    }
  }
  for (const moment of ['play undefined', 'play power', 'play boiler', 'play shutters', 'discuss undefined', 'vote undefined', 'result undefined']) assert.ok(seen.has(moment), `never got to: ${moment}`);
});

test('bots vote for somebody named in the chat, so one tester can try out removals', () => {
  const { game, p } = lobby(1);
  for (let i = 0; i < 5; i++) game.handle(p[0].id, 'bot', 0);
  game.handle(p[0].id, 'start', 0);
  game.players.forEach((q, i) => (q.role = i === 3 ? 'saboteur' : 'worker'));
  run(game, 6);
  Object.assign(p[0], { x: 30, y: 17.8 });
  game.handle(p[0].id, 'buzz', 0);
  game.handle(p[0].id, 'chat', `I saw ${game.players[3].name.toUpperCase()} do it`);
  for (let i = 0; i < 200 && game.phase !== 'lobby'; i++) run(game, 1);
  assert.deepEqual([game.over?.winner, game.over?.why], ['worker', 'Every saboteur is gone.']);
});
