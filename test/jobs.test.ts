import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Player } from '../server/game.ts';
import { MIN_JOB_TIME } from '../shared/constants.ts';
import { JOBS, STATIONS } from '../shared/map.ts';
import type { Job } from '../shared/types.ts';
import { round, run } from './helpers.ts';

const HEADS: Job = { type: 'heads', at: ['heads1'], step: 0 }, CARRY: Job = { type: 'carry', at: ['carryA', 'carryB'], step: 0 };
/** Gives a player a fixed job list, so the tests do not depend on luck. */
const give = (p: Player, ...jobs: Job[]) => (p.jobs = structuredClone(jobs));
const walkTo = (p: Player, station: keyof typeof STATIONS) => Object.assign(p, STATIONS[station]);
/** Opens a job, works for `seconds`, and hands it in. */
function work(game: Game, p: Player, index: number, seconds = 3) {
  game.handle(p.id, 'job', index);
  run(game, seconds);
  game.handle(p.id, 'jobDone', index);
}

test('everyone gets the chosen number of different jobs, saboteurs too', () => {
  for (const setting of [3, 5, 8]) {
    const { game, p } = round(7, 2);
    game.settings.jobs = setting;
    p.forEach((q) => (q.connected = true));
    (game as any).start();
    for (const q of p) {
      assert.equal(new Set(q.jobs.map((j) => j.type)).size, setting);
      for (const j of q.jobs) assert.ok(JOBS[j.type].at.some((at) => at.join() === j.at.join()));
    }
  }
});

test('a job counts only when done at its machine, long enough, and only once', () => {
  const { game, p } = round();
  give(p[1], HEADS, CARRY);
  walkTo(p[1], 'boxes1');
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 0, 'wrong place');
  walkTo(p[1], 'heads1');
  work(game, p[1], 0, MIN_JOB_TIME - 0.1);
  assert.equal(p[1].jobs[0].step, 0, 'faster than anyone can be');
  game.handle(p[1].id, 'job', 0);
  run(game, 3);
  walkTo(p[1], 'boxes1');
  game.handle(p[1].id, 'jobDone', 0);
  assert.equal(p[1].jobs[0].step, 0, 'walked away');
  walkTo(p[1], 'heads1');
  game.handle(p[1].id, 'job', 0);
  game.handle(p[1].id, 'job', -1);
  run(game, 3);
  game.handle(p[1].id, 'jobDone', 0);
  assert.equal(p[1].jobs[0].step, 0, 'left before finishing');
  for (const bad of [-1, 2, 0.5, null, 'heads']) {
    game.handle(p[1].id, 'job', bad);
    run(game, 3);
    game.handle(p[1].id, 'jobDone', bad);
  }
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 1);
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 1, 'already done');
});

test('carrying parts takes two stops in the right order', () => {
  const { game, p } = round();
  give(p[1], CARRY);
  walkTo(p[1], 'carryB');
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 0, 'nothing to unload yet');
  walkTo(p[1], 'carryA');
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 1);
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 1, 'has to be carried over');
  walkTo(p[1], 'carryB');
  work(game, p[1], 0);
  assert.equal(p[1].jobs[0].step, 2);
});

test('the shared bar moves for workers, in or out, but never for fake jobs', () => {
  const { game, p } = round();
  give(p[0], HEADS);
  give(p[1], HEADS, CARRY);
  give(p[2], HEADS);
  give(p[3], HEADS);
  walkTo(p[0], 'heads1');
  work(game, p[0], 0);
  assert.equal(p[0].jobs[0].step, 1, 'the saboteur sees it ticked off');
  assert.equal(game.viewFor(p[2]).progress, 0);
  walkTo(p[1], 'heads1');
  work(game, p[1], 0);
  assert.equal(game.viewFor(p[0]).progress, 1 / 5);
  Object.assign(p[1], { out: 'wrapped' });
  work(game, p[1], 1);
  work(game, p[1], 1);
  assert.equal(game.viewFor(p[2]).progress, 3 / 5, 'finished on the tablet, far from any machine');
});

test('a meeting interrupts jobs', () => {
  const { game, p } = round();
  give(p[1], HEADS);
  walkTo(p[1], 'heads1');
  game.handle(p[1].id, 'job', 0);
  run(game, 3);
  Object.assign(p[2], { x: 30, y: 17.8 });
  game.handle(p[2].id, 'buzz', 0);
  game.handle(p[1].id, 'jobDone', 0);
  assert.equal(p[1].jobs[0].step, 0);
  assert.equal(p[1].openJob, -1);
});

test('nobody is told what jobs the others have', () => {
  const { game, p } = round();
  give(p[1], HEADS);
  for (const q of [p[0], p[2]]) give(q, CARRY);
  assert.ok(!JSON.stringify(game.viewFor(p[2])).includes('heads'));
});
