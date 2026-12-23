import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Player } from '../server/game.ts';
import { FINAL_TIME, HIDE_KILL_COOLDOWN, HIDER_VENT_STAY, REVEAL_TIME, TASK_BONUS } from '../shared/constants.ts';
import { apart, lobby, run } from './helpers.ts';

/** A round of Hide and Seek. Player `seeker` seeks, and has just been let loose. */
function hunt(n = 5) {
  const { game, p } = lobby(n), act = (q: Player, type: string, data: unknown = 0) => game.handle(q.id, type, data);
  act(p[0], 'setting', ['mode', 1]);
  act(p[0], 'start');
  run(game, REVEAL_TIME + 0.1);
  const seeker = game.get(game.hunt!.seeker)!, hiders = p.filter((q) => q !== seeker);
  apart([seeker, ...hiders]);
  return { game, p, act, seeker, hiders, loose: () => run(game, game.settings.hideTime + 0.1) };
}
const next = (a: Player, b: Player) => Object.assign(a, { x: b.x + 0.9, y: b.y });
const ending = (game: Game) => [game.phase, game.over?.winner, game.over?.hide];

test('everyone knows the seeker, who can neither walk nor see nor strike while the others hide', () => {
  const { game, p, act, seeker, hiders, loose } = hunt();
  for (const q of p) assert.equal(game.viewFor(q).hunt!.seeker, seeker.id);
  assert.equal(p.filter((q) => q.role === 'impostor').length, 1);
  next(seeker, hiders[0]);
  const { x } = seeker;
  act(seeker, 'move', [1, -100, 0, -100, 0]);
  act(seeker, 'kill', hiders[0].id);
  run(game, 1);
  assert.deepEqual([seeker.x, hiders[0].out, game.snapFor(seeker).p], [x, null, []]);
  assert.equal(game.snapFor(hiders[0]).d, undefined);
  loose();
  assert.equal(game.snapFor(seeker).p.length, 4);
  act(seeker, 'kill', hiders[0].id);
  assert.equal(hiders[0].out, 'killed');
  assert.equal(game.viewFor(hiders[1]).players.find((q) => q.id === hiders[0].id)!.out, 'killed', 'everyone is told at once');
  assert.equal(game.viewFor(hiders[1]).hunt!.left, 3);
  next(seeker, hiders[1]);
  act(seeker, 'kill', hiders[1].id);
  assert.equal(hiders[1].out, null, 'a short cooldown');
  run(game, HIDE_KILL_COOLDOWN + 0.1);
  act(seeker, 'kill', hiders[1].id);
  assert.equal(hiders[1].out, 'killed');
});

test('there are no meetings and no sabotage', () => {
  const { game, act, seeker, hiders, loose } = hunt();
  loose();
  next(seeker, hiders[0]);
  act(seeker, 'kill', hiders[0].id);
  next(hiders[1], hiders[0]);
  run(game, 60);
  Object.assign(hiders[2], { x: 32, y: 5 });
  act(hiders[1], 'report');
  act(hiders[2], 'button');
  for (const kind of ['lights', 'reactor']) act(seeker, 'sabotage', kind);
  act(seeker, 'doors', 'admin');
  act(hiders[2], 'chat', 'here!');
  assert.deepEqual([game.phase, game.sabotage, game.doors, game.chat], ['play', null, null, []]);
});

test('the seeker wins by finding everyone, the hiders by lasting until the end', () => {
  const found = hunt(4);
  found.loose();
  for (const q of found.hiders) {
    run(found.game, HIDE_KILL_COOLDOWN + 0.1);
    next(found.seeker, q);
    found.act(found.seeker, 'kill', q.id);
  }
  assert.deepEqual(ending(found.game), ['lobby', 'alien', true]);
  const hidden = hunt(4);
  hidden.loose();
  run(hidden.game, hidden.game.settings.huntTime - 1);
  assert.equal(hidden.game.phase, 'play');
  run(hidden.game, 1);
  assert.deepEqual(ending(hidden.game), ['lobby', 'crew', true]);
  const gone = hunt(4);
  gone.game.leave(gone.seeker.id);
  assert.deepEqual(ending(gone.game), ['lobby', 'crew', true]);
});

test('finished tasks shorten the clock', () => {
  const { game, act, hiders, loose } = hunt(), before = game.hunt!.endsAt;
  loose();
  hiders[0].tasks = [{ type: 'align', at: ['align1'], step: 0 }];
  Object.assign(hiders[0], game.level.stations.align1);
  act(hiders[0], 'task', 0);
  run(game, 2);
  act(hiders[0], 'taskDone', 0);
  assert.equal(before - game.hunt!.endsAt, TASK_BONUS * 1000);
});

test('hiders may use vents a few times, for a moment. The seeker may not', () => {
  const { game, act, seeker, hiders, loose } = hunt(), vent = game.level.vents[3], [q] = hiders;
  game.settings.hiderVents = 1;
  q.ventsLeft = 1;
  loose();
  for (const o of [q, seeker]) Object.assign(o, { x: vent.x, y: vent.y }), act(o, 'vent');
  assert.deepEqual([q.vent, seeker.vent], [3, null]);
  act(seeker, 'kill', q.id);
  assert.equal(q.out, null);
  run(game, HIDER_VENT_STAY + 0.1);
  assert.equal(q.vent, null);
  act(q, 'vent');
  assert.equal(q.vent, null, 'used up');
});

test('hiders feel how close the seeker is, in rough steps', () => {
  const { game, seeker, hiders, loose } = hunt(), danger = (x: number) => {
    Object.assign(seeker, { x: hiders[0].x + x, y: hiders[0].y });
    return game.snapFor(hiders[0]).d;
  };
  loose();
  assert.deepEqual([30, 18, 12, 8, 4].map(danger), [0, 1, 2, 3, 4]);
  assert.equal(game.snapFor(seeker).d, undefined);
});

test('at the end the seeker is faster, and sees now and then where everyone hides', () => {
  const { game, act, seeker, loose } = hunt();
  loose();
  const steps = (first: number) => {
    Object.assign(seeker, { x: 31.5, y: 15 });
    act(seeker, 'move', [first, 0, 100, 0, 100, 0, 100]);
    run(game, 0.2);
    return seeker.y - 15;
  };
  const slow = steps(1);
  assert.equal(game.snapFor(seeker).k, undefined);
  game.hunt!.endsAt = game.now + FINAL_TIME * 1000;
  run(game, 0.2);
  assert.ok(Math.abs(steps(4) / slow - 1.2) < 0.01);
  assert.equal(game.snapFor(seeker).k?.length, 8, 'four hiders');
  run(game, 3);
  assert.equal(game.snapFor(seeker).k, undefined);
});
