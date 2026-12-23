import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game } from '../server/game.ts';
import { ROLES, SPECIAL, teamOf } from '../shared/constants.ts';
import { Bot } from './bots.ts';
import { lobby, run } from './helpers.ts';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** Plays one whole round among test players and returns it when it is over. */
function play(n: number, setup: (game: Game) => void) {
  const { game, p } = lobby(n);
  setup(game);
  game.handle(p[0].id, 'start', 0);
  const bots = p.map((q) => new Bot((type, data) => game.handle(q.id, type, data)));
  const running = () => game.phase !== 'lobby';
  for (let i = 0; i < 18_000 && running(); i++) {
    run(game, 0.1);
    if (running()) p.forEach((q, j) => bots[j].tick(game.viewFor(q), game.snapFor(q)));
  }
  assert.ok(!running(), `a round of ${n} on map ${game.settings.map} did not end`);
  return game;
}

test('whole rounds end on every map, and either side can win', () => {
  const wins = { crew: 0, alien: 0 };
  for (let i = 0; i < 60; i++) {
    const { over } = play(4 + (i % 12), (game) => {
      Object.assign(game.settings, { map: i % 5, tasks: 3, killCooldown: 45 });
      for (const role of SPECIAL) game.roles[role] = [1, 60];
    });
    wins[over!.winner]++;
  }
  assert.ok(wins.crew >= 5 && wins.alien >= 5, JSON.stringify(wins));
});

test('Hide and Seek ends on every map, and either side can win', () => {
  const wins = { crew: 0, alien: 0 };
  for (let i = 0; i < 40; i++) wins[play(4 + (i % 12), (game) => Object.assign(game.settings, { map: i % 5, mode: 1 })).over!.winner]++;
  assert.ok(wins.crew >= 3 && wins.alien >= 3, JSON.stringify(wins));
});

test('players sending anything at any time never break a round or learn a role', () => {
  const types = ['move', 'look', 'ready', 'setting', 'role', 'kick', 'start', 'kill', 'report', 'button', 'vent', 'crawl', 'task', 'taskDone', 'sabotage', 'doors', 'repair', 'repaired', 'pad', 'code', 'panel', 'watch', 'ability', 'again', 'vote', 'chat', 'toString'];
  const seen = new Set<string>(), kinds = ['lights', 'reactor', 'oxygen', 'comms'], anyRole = new RegExp(`"(${Object.keys(ROLES).join('|')})"`);
  for (let r = 0; r < 30; r++) {
    const { game, p } = lobby(4 + (r % 12)), rooms = () => game.level.roomIds;
    let seq = 0;
    Object.assign(game.settings, { map: r % 5, mode: r % 6 === 5 ? 1 : 0 });
    for (const role of SPECIAL) game.roles[role] = [2, 70];
    const values = [
      () => null, () => undefined, () => NaN, () => -1, () => pick([0, 1, 2, 3]), () => 1e99, () => '', () => 'skip', () => pick(p).id, () => ({}), () => [], () => [[]], () => true,
      () => [++seq, pick([-100, 0, 100]), pick([-100, 0, 100])], () => [2 ** 40, 0, 0], () => pick(rooms()), () => pick(['lights', 'reactor', 'oxygen', 'comms', 'cameras', 'vitals', 'radar']),
      () => ['tasks', 1e9], () => ['constructor', 1], () => (game.sabotage?.kind === 'oxygen' ? [pick([0, 1]), game.sabotage.code] : [0, '1']),
    ];
    const start = () => {
      for (const q of p) game.handle(q.id, 'ready', true);
      game.handle(p[0].id, 'start', 0);
    };
    start();
    for (let i = 0; i < 6000; i++) {
      const q = pick(p), { level } = game;
      if (i % 9 === 0 && game.phase === 'play' && !q.out && q.vent === null) {
        const { x, y } = pick([...Object.values(level.stations), ...level.vents, pick(p)]);
        if (!level.blocksWalk(Math.floor(x), Math.floor(y))) Object.assign(q, { x, y });
      }
      if (i % 50 === 0 && game.phase === 'play') { // random input alone hardly ever gets as far as a sabotage or a victim
        const alien = p.find((o) => teamOf(o.role) === 'alien' && !o.out && o.vent === null), prey = pick(p);
        if (alien && r % 2) {
          game.handle(alien.id, 'sabotage', kinds[0]);
          if (game.sabotage?.kind === kinds[0]) kinds.push(kinds.shift()!); // each kind gets its turn
        } else if (alien && !prey.out) {
          Object.assign(alien, { x: prey.x, y: prey.y });
          game.handle(alien.id, 'kill', prey.id);
        }
      }
      game.handle(q.id, pick(types), pick(values)());
      if (i % 4 === 0) run(game, pick([0.04, 0.5]));
      seen.add(`${game.phase} ${game.sabotage?.kind}`);
      if (q.out) seen.add(`out as ${q.role}`);
      if (game.phase === 'lobby') start();
      if (game.phase === 'play' && !q.out) {
        const { level } = game, x = Math.floor(q.x), y = Math.floor(q.y);
        assert.ok(level.slope(x, y) || !level.blocksWalk(x, y, level.lock(game.doors?.room)), `${q.name} is in a wall at ${q.x}, ${q.y}`);
      }
      const { verdict, over, me, roles, ...rest } = game.viewFor(q);
      assert.ok(teamOf(me.role) === 'alien' || !me.mates.length);
      assert.ok(!anyRole.test(JSON.stringify(rest)));
      assert.ok(Object.values(game.snapFor(q)).flat().every(Number.isFinite), 'only numbers in a snapshot');
    }
  }
  for (const moment of ['play undefined', 'play lights', 'play reactor', 'play oxygen', 'play comms', 'discuss undefined', 'vote undefined', 'result undefined', 'out as guardian']) assert.ok(seen.has(moment), `never got to: ${moment}`);
});
