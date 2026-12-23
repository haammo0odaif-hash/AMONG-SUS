import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISSOLVE_TIME, FADED, FX, GHOST, KILL_RANGES, NOISE_TIME, RECONNECT_TIME, SHIELDED, SHIFT_TIME, SPECIAL, teamOf, VANISH_TIME, VENT_STAY } from '../shared/constants.ts';
import type { Role, Snap } from '../shared/types.ts';
import { alienCount, deal } from '../server/roles.ts';
import { lobby, round, run } from './helpers.ts';

const none = Object.fromEntries(SPECIAL.map((role) => [role, [0, 0]])) as Record<(typeof SPECIAL)[number], [number, number]>;
/** Roster indexes and flags of the players in a snapshot. */
const people = (s: Snap) => Array.from({ length: s.p.length / 4 }, (_, i) => [s.p[i * 4], s.p[i * 4 + 3]]);

test('aliens: 1 for 4-6 players, 2 for 7-11, 3 for 12-15, and never enough to win at once', () => {
  for (let n = 4; n <= 15; n++) for (const wanted of [0, 1, 2, 3]) {
    const count = alienCount(n, wanted), dealt = deal(n, count, none).roles.filter((role) => role === 'impostor').length;
    assert.equal(dealt, count);
    assert.ok(count >= 1 && count < n - count);
    if (!wanted) assert.equal(count, n <= 6 ? 1 : n <= 11 ? 2 : 3);
  }
});

test('everyone becomes the alien equally often', () => {
  const times = [0, 0, 0, 0];
  for (let i = 0; i < 4000; i++) times[deal(4, 1, none).roles.indexOf('impostor')]++;
  for (const t of times) assert.ok(t > 850 && t < 1150, String(times));
});

test('special roles follow the host: how many at most, how likely, and always on the right side', () => {
  const seen = new Map<Role, number>();
  for (let i = 0; i < 600; i++) {
    const { roles, angels } = deal(15, 3, { ...none, engineer: [2, 100], scientist: [1, 50], viper: [1, 100], phantom: [3, 0], guardian: [2, 100] });
    assert.equal(roles.length, 15);
    assert.equal(roles.filter((role) => teamOf(role) === 'alien').length, 3);
    assert.equal(roles.filter((role) => role === 'engineer').length, 2);
    assert.equal(roles.filter((role) => role === 'viper').length, 1);
    assert.equal(angels, 2);
    for (const role of roles) seen.set(role, (seen.get(role) ?? 0) + 1);
  }
  assert.ok(!seen.has('phantom') && !seen.has('guardian'), 'an angel starts as somebody else');
  assert.ok(seen.get('scientist')! > 230 && seen.get('scientist')! < 370, String(seen.get('scientist')));
  const crowded = deal(4, 1, Object.fromEntries(SPECIAL.map((role) => [role, [3, 100]])) as typeof none).roles;
  assert.equal(crowded.filter((role) => teamOf(role) === 'alien').length, 1);
});

test('a kill needs an alien, the cooldown, the distance and a clear line', () => {
  const { game, p, near, act } = round();
  near(p[0], p[1]);
  act(p[0], 'kill', p[1].id);
  assert.equal(p[1].out, null, 'it starts on cooldown');
  run(game, game.settings.killCooldown);
  near(p[2], p[1]);
  act(p[2], 'kill', p[1].id);
  assert.equal(p[1].out, null, 'crewmates cannot kill');
  near(p[2], p[4], 0.9);
  Object.assign(p[1], { x: 36.5, y: 17.5 }); // Admin, right behind the wall of the Central Hall
  Object.assign(p[0], { x: 33.5, y: 20.5 });
  act(p[0], 'kill', p[1].id);
  Object.assign(p[1], { x: 40, y: 18.5 });
  near(p[0], p[1], -KILL_RANGES[1] - 1);
  act(p[0], 'kill', p[1].id);
  for (const bad of ['nope', 7, null, {}, p[0].id]) act(p[0], 'kill', bad);
  assert.equal(p[1].out, null, 'too far away');
  near(p[0], p[1], -1.7);
  act(p[0], 'kill', p[1].id);
  assert.deepEqual([p[1].out, p[1].by], ['killed', p[0].id]);
  near(p[0], p[3]);
  act(p[0], 'kill', p[3].id);
  assert.equal(p[3].out, null, 'cooldown again');
});

test('aliens cannot kill each other, and know each other', () => {
  const { game, p, kill } = round(7, ['impostor', 'viper']);
  kill(p[0], p[1]);
  assert.equal(p[1].out, null);
  assert.deepEqual(game.viewFor(p[0]).me.mates, [p[1].id]);
  assert.deepEqual(game.viewFor(p[2]).me.mates, []);
  for (const q of p) assert.ok(!JSON.stringify([game.viewFor(q), game.snapFor(q)]).includes('key-of'), 'the seat key is never sent');
});

test('a killed player becomes a ghost: flies through walls, sees all, and only ghosts know', () => {
  const { game, p, kill, act } = round(6);
  kill(p[0], p[1]);
  const { x, y } = p[1];
  assert.equal(game.viewFor(p[1]).me.out, 'killed');
  assert.equal(game.viewFor(p[2]).players[1].out, null, 'others find out at the next meeting');
  assert.equal(people(game.snapFor(p[1])).length, 5, 'ghosts see everyone');
  assert.deepEqual(game.snapFor(p[0]).b, [1, Math.round(x * 100), Math.round(y * 100), 0], 'the alien stands next to it');
  assert.deepEqual(game.snapFor(p[2]).b, [], 'behind walls it stays hidden');
  act(p[1], 'move', [1, 0, -100, 0, -100, 0, -100]);
  for (let i = 0; i < 40; i++) act(p[1], 'move', [4 + i, 0, -100]), run(game, 0.04);
  assert.ok(p[1].y < 4, 'through the wall of Medbay');
  Object.assign(p[2], { x: p[1].x + 1, y: p[1].y });
  assert.ok(!people(game.snapFor(p[2])).some(([i]) => i === 1), 'the living never get a ghost’s position');
  kill(p[0], p[3]);
  assert.deepEqual(people(game.snapFor(p[1])).find(([i]) => i === 3), [3, GHOST]);
  for (const type of ['kill', 'report', 'button', 'vent', 'sabotage', 'doors']) act(p[1], type, p[2].id);
  assert.deepEqual([game.phase, game.sabotage, p[1].vent], ['play', null, null]);
});

test('Engineer: may use vents for a while, then has to wait. Other crewmates may not', () => {
  const { game, p, act } = round(5, ['impostor', 'engineer']), vent = game.level.vents[0];
  run(game, 10);
  for (const q of [p[1], p[2]]) Object.assign(q, { x: vent.x, y: vent.y + 1 }), act(q, 'vent');
  assert.deepEqual([p[1].vent, p[2].vent], [0, null]);
  assert.deepEqual(people(game.snapFor(p[2])), [], 'nobody sees who is inside a vent');
  assert.equal(game.snapFor(p[2]).e[1], FX.vent, 'but the lid was seen moving');
  p[0].killAt = 0;
  Object.assign(p[0], { x: vent.x + 0.5, y: vent.y + 1 });
  act(p[0], 'kill', p[1].id);
  assert.equal(p[1].out, null, 'safe inside');
  act(p[1], 'crawl', 4); // another network
  assert.equal(p[1].vent, 0);
  act(p[1], 'crawl', 2);
  assert.deepEqual([p[1].vent, p[1].x], [2, game.level.vents[2].x]);
  act(p[1], 'move', [1, 100, 0]);
  run(game, 1);
  assert.equal(p[1].x, game.level.vents[2].x, 'nobody walks inside a vent');
  run(game, VENT_STAY);
  assert.equal(p[1].vent, null, 'time is up');
  act(p[1], 'vent');
  assert.equal(p[1].vent, null, 'not again so soon');
});

test('aliens use vents as long as they like', () => {
  const { game, p, act } = round(), vent = game.level.vents[5];
  Object.assign(p[0], { x: vent.x, y: vent.y });
  act(p[0], 'vent');
  run(game, 60);
  assert.equal(p[0].vent, 5);
  act(p[0], 'vent');
  assert.equal(p[0].vent, null);
  Object.assign(p[0], { x: 20.5, y: 18.5 });
  act(p[0], 'vent');
  assert.equal(p[0].vent, null, 'no vent in reach');
});

test('Scientist: vitals from anywhere, on a battery that tasks recharge', () => {
  const { game, p, act, kill, go } = round(6, ['impostor', 'scientist']);
  kill(p[0], p[2]);
  act(p[3], 'panel', 'vitals');
  assert.equal(p[3].panel, null, 'nobody else can');
  act(p[1], 'panel', 'vitals');
  assert.deepEqual(game.snapFor(p[1]).v, [0, 0, 1, 0, 0, 0]);
  run(game, 3);
  act(p[1], 'panel', null);
  assert.ok(Math.abs(p[1].battery - 5) < 0.1, String(p[1].battery));
  assert.equal(game.snapFor(p[1]).v, undefined);
  act(p[1], 'panel', 'vitals');
  run(game, 6);
  assert.deepEqual([p[1].panel, p[1].battery], [null, 0], 'empty');
  act(p[1], 'panel', 'vitals');
  assert.equal(p[1].panel, null);
  p[1].tasks = [{ type: 'align', at: ['align1'], step: 0 }];
  go(p[1], 'align1');
  act(p[1], 'task', 0);
  run(game, 2);
  act(p[1], 'taskDone', 0);
  assert.equal(p[1].battery, 5);
});

test('Guardian Angel: the first crewmate who is out can shield somebody', () => {
  const { game, p, act, kill, near } = round(7);
  game.angels = 1;
  kill(p[0], p[1]);
  kill(p[0], p[2]);
  assert.deepEqual([p[1].role, p[2].role], ['guardian', 'crewmate'], 'only one place');
  run(game, 6);
  act(p[1], 'ability', p[3].id);
  assert.equal(p[3].shieldUntil, 0, 'too far away');
  near(p[1], p[3]);
  act(p[1], 'ability', p[3].id);
  assert.ok(p[3].shieldUntil > game.now);
  assert.deepEqual(people(game.snapFor(p[2])).find(([i]) => i === 3), [3, SHIELDED]);
  near(p[4], p[3], 1.5);
  assert.deepEqual(people(game.snapFor(p[4])), [[3, 0]], 'the living are not told');
  kill(p[0], p[3]);
  assert.equal(p[3].out, null, 'saved');
  assert.ok(p[0].killAt > game.now, 'and the alien has to wait again');
  assert.ok(game.snapFor(p[4]).e.includes(FX.shield));
  kill(p[0], p[3]);
  assert.equal(p[3].out, 'killed', 'a shield holds once');
});

test('Tracker: follows somebody on the map for a while', () => {
  const { game, p, act, near } = round(5, ['impostor', 'tracker']);
  run(game, 10);
  act(p[1], 'ability', p[2].id);
  assert.equal(p[1].mark, null, 'too far away');
  near(p[1], p[2]);
  act(p[1], 'ability', p[2].id);
  Object.assign(p[2], { x: 7.5, y: 16.5 });
  assert.deepEqual([game.viewFor(p[1]).me.mark, game.snapFor(p[1]).k], [p[2].id, [750, 1650]]);
  run(game, 21);
  assert.deepEqual([p[1].mark, game.snapFor(p[1]).k], [null, undefined]);
});

test('Tracker: a disguised alien is tracked under the name they show', () => {
  const { game, p, act, near } = round(5, ['shapeshifter', 'tracker']);
  run(game, 10);
  act(p[0], 'ability', p[3].id);
  near(p[1], p[0]);
  act(p[1], 'ability', p[0].id);
  assert.equal(p[1].mark, null, 'the tracker cannot know that this is player 0');
  act(p[1], 'ability', p[3].id);
  assert.equal(p[1].mark, p[3].id);
  assert.deepEqual(game.snapFor(p[1]).k, [Math.round(p[0].x * 100), Math.round(p[0].y * 100)]);
});

test('Noisemaker: everyone hears where it happened', () => {
  const { game, p, kill } = round(5, ['impostor', 'crewmate', 'noisemaker']);
  kill(p[0], p[1]);
  assert.equal(game.viewFor(p[3]).noise, null);
  kill(p[0], p[2]);
  assert.deepEqual([game.viewFor(p[3]).noise!.x, game.viewFor(p[3]).noise!.y], [p[2].x, p[2].y]);
  run(game, NOISE_TIME + 0.1);
  assert.equal(game.viewFor(p[3]).noise, null);
});

test('Detective: reads from a body how long ago it was, and which three players were closest', () => {
  const { game, p, act, kill, near } = round(7, ['impostor', 'detective']);
  run(game, 10);
  near(p[3], p[2], -1);
  Object.assign(p[4], { x: p[2].x - 3, y: p[2].y });
  kill(p[0], p[2]);
  run(game, 12);
  act(p[1], 'ability');
  assert.deepEqual(p[1].notes, [], 'no body here');
  near(p[1], p[2]);
  act(p[1], 'ability');
  act(p[1], 'ability');
  const { notes } = game.viewFor(p[1]).me;
  assert.equal(notes.length, 1);
  assert.deepEqual([notes[0].victim, notes[0].ago], [p[2].id, 12]);
  assert.deepEqual([...notes[0].near].sort(), [p[0].id, p[3].id, p[4].id]);
  assert.deepEqual(game.viewFor(p[5]).me.notes, []);
});

test('Shapeshifter: looks like somebody else to the living, and leaves false tracks', () => {
  const { game, p, act, kill, near } = round(6, ['shapeshifter']);
  run(game, 10);
  act(p[0], 'ability', p[0].id);
  act(p[0], 'ability', 'nobody');
  assert.equal(p[0].shape, null);
  act(p[0], 'ability', p[1].id);
  near(p[2], p[0]);
  assert.deepEqual(people(game.snapFor(p[2])), [[1, 0]], 'player 0 shows up as player 1');
  assert.equal(game.viewFor(p[0]).me.mark, p[1].id);
  assert.ok(!JSON.stringify(game.viewFor(p[2])).includes('mark":"p'));
  kill(p[0], p[3]);
  assert.equal(p[3].by, p[1].id, 'the victim blames the wrong player too');
  assert.ok(game.bodies[0].near.includes(p[1].id) && !game.bodies[0].near.includes(p[0].id));
  assert.ok(people(game.snapFor(p[3])).some(([i]) => i === 0), 'ghosts see through it');
  run(game, SHIFT_TIME + 0.1);
  assert.equal(p[0].shape, null);
  near(p[2], p[0]);
  assert.deepEqual(people(game.snapFor(p[2])), [[0, 0]]);
});

test('Phantom: nobody is sent an invisible player, who cannot kill or use vents until they are back', () => {
  const { game, p, act, kill, near } = round(7, ['phantom', 'impostor']);
  run(game, 10);
  near(p[2], p[0]);
  act(p[0], 'ability');
  assert.deepEqual(people(game.snapFor(p[2])), []);
  assert.equal(game.snapFor(p[2]).e[1], FX.vanish);
  near(p[1], p[0], 1.2);
  assert.ok(people(game.snapFor(p[1])).some(([i, flags]) => i === 0 && flags === FADED), 'the other alien sees a shimmer');
  p[0].killAt = 0;
  act(p[0], 'kill', p[2].id);
  assert.equal(p[2].out, null);
  Object.assign(p[0], game.level.vents[0], { net: undefined });
  act(p[0], 'vent');
  assert.equal(p[0].vent, null);
  run(game, VANISH_TIME + 0.1);
  kill(p[0], p[2]);
  assert.equal(p[2].out, 'killed');
});

test('Viper: the body dissolves, but the next meeting still tells who is missing', () => {
  const { game, p, act, kill, near } = round(6, ['viper']);
  kill(p[0], p[1]);
  near(p[2], p[1], -1);
  run(game, DISSOLVE_TIME / 2);
  assert.ok(Math.abs(game.snapFor(p[2]).b[3] - 50) < 3);
  run(game, DISSOLVE_TIME / 2 + 0.1);
  assert.deepEqual(game.bodies, []);
  act(p[2], 'report');
  assert.equal(game.phase, 'play', 'nothing left to report');
  run(game, game.settings.buttonCooldown);
  Object.assign(p[2], { x: 32, y: 5 });
  act(p[2], 'button');
  assert.deepEqual(game.viewFor(p[3]).meeting?.news, [p[1].id]);
});

test('a crewmate is sent exactly the same data whoever the alien is', () => {
  const seen = [0, 2, 3].map((alien) => {
    const { game, p, act } = round(4);
    p.forEach((q, i) => Object.assign(q, { role: i === alien ? 'phantom' : 'crewmate', tasks: [{ type: 'align', at: ['align1'], step: 0 }] }));
    const sent: string[] = [], others = p.filter((q) => q !== p[1]), victim = others.find((q) => q !== p[alien])!, vent = game.level.vents[6]; // out of player 1's sight
    for (const q of p) q.killAt = game.after(30);
    for (let i = 0; i < 80; i++) {
      if (i === 5) for (const q of others) Object.assign(q, { x: vent.x, y: vent.y });
      if (i === 15) act(p[alien], 'ability');
      if (i === 40) {
        act(p[alien], 'kill', victim.id);
        act(p[alien], 'vent');
        act(p[alien], 'crawl', 5);
        assert.deepEqual([victim.out, p[alien].vent], ['killed', 5]);
      }
      if (i === 60) act(p[alien], 'doors', 'engine'); // both also work from inside a vent
      if (i === 70) act(p[alien], 'sabotage', 'reactor');
      run(game, 1);
      if (i > 5) sent.push(JSON.stringify([game.viewFor(p[1]), game.snapFor(p[1])]));
    }
    assert.ok(game.sabotage && sent.join().includes('"room":"engine"'));
    return sent.join();
  });
  assert.ok(seen[1] === seen[0] && seen[2] === seen[0]);
  assert.ok(!/phantom"[^:]/.test(seen[0]));
});

test('reconnecting within 30 seconds keeps the role; later the player is out', () => {
  const { game, p } = round();
  game.drop(p[0].id);
  run(game, RECONNECT_TIME - 1);
  assert.equal(game.join({ key: p[0].key }), p[0].id);
  assert.equal(game.viewFor(p[0]).me.role, 'impostor');
  assert.equal(p[0].out, null);
  game.drop(p[1].id);
  run(game, RECONNECT_TIME + 1);
  assert.equal(p[1].out, 'left');
  assert.throws(() => game.join({ key: p[1].key }), /away too long/);
});

test('a real start deals roles, tasks and seats to everyone', () => {
  const { game, p } = lobby(9);
  game.handle(p[0].id, 'start', 0);
  assert.equal(p.filter((q) => teamOf(q.role) === 'alien').length, 2);
  for (const q of p) assert.ok(q.tasks.length === 5 && !game.level.blocksWalk(Math.floor(q.x), Math.floor(q.y)));
});
