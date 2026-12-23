import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIN_TASK_TIME, SCAN_TIME, SCANNING, TASKS } from '../shared/constants.ts';
import { LEVELS } from '../shared/maps/index.ts';
import type { Task } from '../shared/types.ts';
import { lobby, round, run } from './helpers.ts';

const one = (at: string[], type: Task['type'] = 'align'): Task[] => [{ type, at, step: 0 }];

test('everyone gets the chosen number of different tasks at real places, aliens too', () => {
  for (let map = 0; map < LEVELS.length; map++) for (const wanted of [2, 5, 10]) {
    const { game, p } = lobby(6);
    game.handle(p[0].id, 'setting', ['map', map]);
    game.handle(p[0].id, 'setting', ['tasks', wanted]);
    game.handle(p[0].id, 'start', 0);
    for (const q of p) {
      assert.equal(new Set(q.tasks.map((t) => t.type)).size, wanted);
      for (const { type, at } of q.tasks) {
        assert.ok(TASKS[type] && at.every((id) => LEVELS[map].stations[id]));
        assert.equal(at.length, type === 'wiring' || type === 'fuel' ? 2 : 1);
        assert.equal(new Set(at).size, at.length);
        if (type === 'fuel') assert.ok(at[0] === 'fuelA' && at[1].startsWith('fuelB'));
      }
    }
  }
});

test('a task counts only when done at its place, long enough, and only once', () => {
  const { game, p, go, act } = round();
  p[1].tasks = one(['align1']);
  act(p[1], 'task', 0);
  assert.equal(p[1].openTask, -1, 'too far away');
  go(p[1], 'align1');
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].tasks[0].step, 0, 'never opened');
  act(p[1], 'task', 0);
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].tasks[0].step, 0, 'too fast to be true');
  run(game, MIN_TASK_TIME + 0.1);
  for (const bad of [1, -1, null, '0', NaN]) act(p[1], 'taskDone', bad);
  assert.equal(p[1].tasks[0].step, 0);
  act(p[1], 'taskDone', 0);
  act(p[1], 'taskDone', 0);
  act(p[1], 'task', 0);
  assert.deepEqual([p[1].tasks[0].step, p[1].openTask], [1, -1]);
});

test('walking away before a task is finished does not count', () => {
  const { game, p, go, act } = round();
  p[1].tasks = one(['align1']);
  go(p[1], 'align1');
  act(p[1], 'task', 0);
  run(game, 3);
  go(p[1], 'cameras');
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].tasks[0].step, 0);
});

test('fuelling takes two stops in the right order', () => {
  const { game, p, go, act } = round(), work = (at: string) => {
    go(p[1], at);
    act(p[1], 'task', 0);
    run(game, 2);
    act(p[1], 'taskDone', 0);
  };
  p[1].tasks = one(['fuelA', 'fuelB2'], 'fuel');
  work('fuelB2');
  assert.equal(p[1].tasks[0].step, 0, 'the can is still empty');
  work('fuelA');
  work('fuelB2');
  assert.equal(p[1].tasks[0].step, 2);
});

test('a scan takes its full time, and others can see it unless visual tasks are off', () => {
  const { game, p, go, act, near } = round(), flags = () => game.snapFor(p[2]).p[3];
  for (const q of [p[0], p[1]]) q.tasks = one(['scan1'], 'scan');
  Object.assign(p[0], { x: 40, y: 18.5 });
  go(p[1], 'scan1');
  near(p[2], p[1], -2);
  act(p[1], 'task', 0);
  assert.equal(flags(), SCANNING);
  run(game, SCAN_TIME - 1);
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].tasks[0].step, 0);
  game.settings.visual = 0;
  assert.equal(flags(), 0);
  game.settings.visual = 1;
  run(game, 1.1);
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].tasks[0].step, 1);
  Object.assign(p[1], { x: 36, y: 8 });
  go(p[0], 'scan1');
  act(p[0], 'task', 0);
  assert.equal(p[0].openTask, 0);
  assert.equal(flags(), 0, 'an alien can only pretend');
});

test('the shared bar moves for the crew, in or out, but never for fake tasks', () => {
  const { game, p, go, act, kill } = round(5), progress = () => game.viewFor(p[2]).progress;
  for (const q of p) q.tasks = one(['align1']);
  const work = (who: number) => {
    go(p[who], 'align1');
    act(p[who], 'task', 0);
    run(game, 2);
    act(p[who], 'taskDone', 0);
  };
  work(0);
  assert.equal(p[0].tasks[0].step, 1, 'it looks done to the alien');
  assert.equal(progress(), 0);
  work(1);
  assert.equal(progress(), 1 / 4);
  Object.assign(p[2], { x: 7.5, y: 16.5 });
  kill(p[0], p[3]);
  act(p[3], 'task', 0);
  assert.equal(p[3].openTask, -1, 'ghosts have to fly there as well');
  work(3);
  assert.equal(progress(), 2 / 4);
});

test('a meeting and being taken out both interrupt a task', () => {
  const { game, p, go, act, kill } = round(6);
  for (const q of p) q.tasks = one(['align1']);
  go(p[1], 'align1');
  act(p[1], 'task', 0);
  kill(p[0], p[1]);
  assert.equal(p[1].openTask, -1);
  go(p[2], 'align1');
  act(p[2], 'task', 0);
  act(p[2], 'report');
  assert.deepEqual([game.phase, p[2].openTask], ['discuss', -1]);
  act(p[2], 'taskDone', 0);
  assert.equal(p[2].tasks[0].step, 0);
});

test('nobody is told what tasks the others have', () => {
  const { game, p } = round();
  p[1].tasks = one(['cables2'], 'cables');
  for (const q of p) if (q !== p[1]) q.tasks = one(['align1']);
  assert.ok(!JSON.stringify(game.viewFor(p[2])).includes('cables2'));
});
