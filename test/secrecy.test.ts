import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ROLES, teamOf } from '../shared/constants.ts';
import type { Role, Snap, View } from '../shared/types.ts';
import { Bot } from './bots.ts';
import { hostServer, Tester, until } from './helpers.ts';

let server: Awaited<ReturnType<typeof hostServer>>;
before(async () => { server = await hostServer(); });
after(() => setImmediate(() => process.exit())); // the server runs inside this process

const VIEW = ['buttonAt', 'chat', 'code', 'doors', 'endsAt', 'host', 'hunt', 'me', 'meeting', 'noise', 'over', 'phase', 'players', 'progress', 'roles', 'sabotage', 'settings', 'verdict', 'you'];
const ME = ['abilityAt', 'abilityUntil', 'battery', 'buttons', 'by', 'doorsAt', 'killAt', 'mark', 'mates', 'notes', 'out', 'panel', 'role', 'sabotageAt', 'tasks', 'vent', 'ventAt', 'ventUntil', 'ventsLeft', 'watching'];
const PLAYER = ['connected', 'id', 'look', 'name', 'out', 'ready'];
const SNAP = ['ack', 'b', 'e', 'p', 't', 'x', 'y'];
const keys = (o: object) => Object.keys(o).sort();
const anyRole = new RegExp(`"(${Object.keys(ROLES).join('|')})"`);

/** Goes through everything one player was sent during a round, and returns how much of it was from before the end. */
function inspect(frames: string[], role: Role, mates: string[]) {
  let checked = 0, last: View | undefined;
  for (const frame of frames) {
    const [type, ...data] = JSON.parse(frame) as [string, ...unknown[]];
    if (type === 'snap') {
      const snap = data[0] as Snap, more = keys(snap).filter((key) => !SNAP.includes(key));
      assert.deepEqual(keys(snap).filter((key) => SNAP.includes(key)), SNAP);
      for (const key of more) { // extras only while the screen or ability that shows them is in use
        if (key === 'c') assert.equal(last?.me.panel, 'radar');
        else if (key === 'v') assert.equal(last?.me.panel, 'vitals');
        else if (key === 'k') assert.ok(role === 'tracker' || last?.hunt?.seeker === last?.you);
        else assert.ok(key === 'd' && last?.hunt && [0, 1, 2, 3, 4].includes(snap.d!), key);
      }
      checked++;
      continue;
    }
    assert.equal(type, 'view');
    const view = data[1] as View, { over, verdict, me, roles, ...rest } = view;
    last = view;
    assert.deepEqual(keys(view), VIEW);
    assert.deepEqual(keys(me), ME);
    for (const p of view.players) assert.deepEqual(keys(p), PLAYER);
    if (over || view.phase === 'lobby') continue; // the round has ended, so everyone may know
    checked++;
    assert.ok(me.role === role || (me.role === 'guardian' && me.out && teamOf(role) === 'crew'), `${role} was told: ${me.role}`);
    assert.deepEqual(me.mates, mates);
    assert.ok(!anyRole.test(JSON.stringify(rest)), `a role in: ${JSON.stringify(rest).slice(0, 2000)}`);
    if (teamOf(role) === 'crew') assert.deepEqual([me.killAt, me.sabotageAt, me.doorsAt], [0, 0, 0]);
    if (verdict) assert.ok(view.phase === 'result' && (verdict.role === null || !!verdict.ejected));
  }
  return checked;
}

test('eight clients play whole rounds over real sockets on every map, and nobody is ever sent a role they should not know', async () => {
  const all = [await new Tester().enter(server.url, '', 'P0')], { code } = all[0].view, seen = new Set<Role>();
  for (let i = 1; i < 8; i++) all.push(await new Tester().enter(server.url, code, `P${i}`, { color: i }));
  const game = server.game(code);
  for (const role of Object.keys(game.roles)) all[0].send('role', [role, 1, 100]);
  for (let r = 0; r < 6; r++) {
    all[0].send('setting', ['map', r % 5]);
    all[0].send('setting', ['mode', r === 5 ? 1 : 0]);
    for (const t of all) t.send('ready', true);
    await until(() => game.players.length === 8 && game.players.every((p) => p.ready), 'everyone to be ready');
    // Each client is steered by a bot that gets nothing but what came over its socket.
    const bots = all.map((t) => new Bot((type, data) => t.send(type, data)));
    for (const t of all) t.frames = [];
    all[0].send('start');
    await until(() => all.every((t) => t.view.phase !== 'lobby'), 'the round to start');
    const roles = game.players.map((p) => p.role), ids = game.players.map((p) => p.id), aliens = roles.map((role) => teamOf(role) === 'alien');
    for (const role of roles) seen.add(role);
    for (let i = 0; game.phase !== 'lobby'; i++) {
      assert.ok(i < 20_000, 'the round never ended');
      await server.hurry(code);
      all.forEach((t, n) => t.snap && t.view.phase !== 'lobby' && bots[n].tick(t.view, t.snap));
      for (const p of game.players) seen.add(p.role);
    }
    await until(() => all.every((t) => t.view.over), 'the ending');
    assert.ok(all.every((t) => !t.closed), 'everyone stayed connected');
    all.forEach((t, n) => {
      const mates = aliens[n] ? ids.filter((_, i) => i !== n && aliens[i]) : [];
      assert.ok(inspect(t.frames, roles[n], mates) > 200, 'at least ten seconds of messages');
      assert.equal(t.view.over!.cast.length, 8);
      t.send('again');
    });
    await until(() => all.every((t) => !t.view.over), 'everyone back in the lobby');
  }
  assert.ok(seen.size >= 9, `roles that were played: ${[...seen]}`);
});
