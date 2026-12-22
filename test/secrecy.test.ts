import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Bot } from '../server/bots.ts';
import type { Role, Snap, View } from '../shared/types.ts';
import { hostServer, Tester, until } from './helpers.ts';

let server: Awaited<ReturnType<typeof hostServer>>;
before(async () => { server = await hostServer(); });
after(() => setImmediate(() => process.exit())); // the server runs inside this process

const VIEW = ['chat', 'code', 'endsAt', 'host', 'me', 'meeting', 'over', 'phase', 'players', 'progress', 'sabotage', 'settings', 'verdict', 'you'];
const ME = ['buzzed', 'jobs', 'mates', 'out', 'role', 'sabotageAt', 'tapeAt', 'tunnelAt', 'watching'];
const PLAYER = ['bot', 'color', 'connected', 'hat', 'id', 'name', 'out'];
const keys = (o: object) => Object.keys(o).sort();

/** Goes through everything one player was sent during a round, and returns how much of it was from before the end. */
function inspect(frames: string[], role: Role, mates: string[]) {
  let checked = 0;
  for (const frame of frames) {
    const [type, data] = JSON.parse(frame) as [string, any];
    if (type === 'snap') {
      assert.deepEqual(keys(data as Snap), ['ack', 'b', 'p', 't', 'x', 'y']);
      checked++;
      continue;
    }
    if (type === 'pong') continue;
    assert.equal(type, 'view');
    const view = (data as [number, View])[1], { over, verdict, me, ...rest } = view;
    assert.deepEqual(keys(view), VIEW);
    assert.deepEqual(keys(me), ME);
    for (const p of view.players) assert.deepEqual(keys(p), PLAYER);
    if (over || view.phase === 'lobby') continue; // the round has ended, so everyone may know
    checked++;
    assert.equal(me.role, role);
    assert.deepEqual(me.mates, mates);
    assert.ok(!/"(saboteur|worker)"/.test(JSON.stringify(rest)), `a role in: ${JSON.stringify(rest)}`);
    if (role === 'worker') assert.deepEqual([me.tapeAt, me.sabotageAt, me.tunnelAt], [0, 0, 0]);
    if (verdict) assert.ok(view.phase === 'result' && (verdict.role === null || !!verdict.removed));
  }
  return checked;
}

test('seven clients play whole rounds over real sockets, and nobody is ever sent a role they should not know', async () => {
  const all = [await new Tester().enter(server.url, '', 'P0', 0, 0)], code = all[0].view.code;
  for (let i = 1; i < 7; i++) all.push(await new Tester().enter(server.url, code, `P${i}`, i, i));
  const game = server.game(code);
  await until(() => all.every((t) => t.view.players.length === 7), 'everyone in the lobby');
  for (let r = 0; r < 3; r++) {
    // Each client is steered by a bot that gets nothing but what came over its socket.
    const bots = all.map((t) => new Bot((type, data) => t.room.send(type, data)));
    for (const t of all) t.frames = [];
    all[0].room.send('start');
    await until(() => all.every((t) => t.view.phase !== 'lobby'), 'the round to start');
    const roles = game.players.map((p) => p.role), ids = game.players.map((p) => p.id);
    for (let i = 0; game.phase !== 'lobby'; i++) {
      assert.ok(i < 20_000, 'the round never ended');
      await server.hurry(code);
      all.forEach((t, n) => t.snap && t.view.phase !== 'lobby' && bots[n].tick(t.view, t.snap));
    }
    await until(() => all.every((t) => t.view.over), 'the ending');
    assert.ok(all.every((t) => !t.closed), 'everyone stayed connected');
    all.forEach((t, n) => {
      const mates = roles[n] === 'saboteur' ? ids.filter((_, i) => i !== n && roles[i] === 'saboteur') : [];
      assert.ok(inspect(t.frames, roles[n], mates) > 300, 'at least ten seconds of messages');
      assert.deepEqual(t.view.over!.cast.map((c) => c.role), roles);
      t.room.send('again');
    });
    await until(() => all.every((t) => !t.view.over), 'everyone back in the lobby');
  }
});
