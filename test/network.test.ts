import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@colyseus/sdk';
import { KICKED, MOVED } from '../shared/constants.ts';
import { startServer, Tester, until } from './helpers.ts';

let server: Awaited<ReturnType<typeof startServer>>;
before(async () => { server = await startServer(); });
after(() => server.proc.kill());

const names = ['Ann', 'Bob', 'Cat', 'Dan'];
/** Four players in one room over real sockets. */
async function four() {
  const host = await new Tester().enter(server.url, '', names[0], 0, 0);
  const rest = [];
  for (let i = 1; i < 4; i++) rest.push(await new Tester().enter(server.url, host.view.code, names[i], i, i));
  await until(() => host.view.players.length === 4, 'four players');
  return [host, ...rest];
}

test('players join by code and see each other; seat keys stay private', async () => {
  const all = await four();
  assert.match(all[0].view.code, /^[A-Z]{4}$/);
  for (const t of all) {
    await until(() => t.view.players.length === 4, 'full roster');
    assert.deepEqual(t.view.players.map((p) => p.name), names);
    assert.equal(t.view.host, all[0].view.you);
    for (const other of all) assert.ok(!t.frames.join().includes(other.key));
  }
});

test('joining errors are readable', async () => {
  await assert.rejects(new Tester().enter(server.url, 'ZZZZ', 'Eve'), (e: any) => e.code === 522);
  const host = await new Tester().enter(server.url, '', 'Ann');
  await assert.rejects(new Tester().enter(server.url, host.view.code, 'ann'), (e: any) => e.code === 400 && /taken/.test(e.message));
});

test('nobody gets into a room without its code', async () => {
  await new Tester().enter(server.url, '', 'Ann');
  const eve = { key: 'a-stranger-with-a-key', name: 'Eve' }, client = new Client(server.url);
  for (const how of ['join', 'joinOrCreate'] as const) await assert.rejects(client[how]('night', eve), /invalid method/);
});

test('a kicked player is disconnected with their own close code', async () => {
  const [host, bob] = await four();
  host.room.send('kick', bob.view.you);
  await until(() => bob.closed === KICKED, 'the kick');
  await until(() => host.view.players.length === 3, 'the shorter roster');
});

test('movement is synced, and flooding inputs does not make anyone faster', async () => {
  const [host, bob, cat] = await four();
  host.room.send('start');
  await until(() => bob.view.phase === 'play' && cat.view.phase === 'play', 'the role reveal to end', 7000);
  const from = { ...bob.snap }, began = Date.now();
  for (let i = 1; i <= 200; i++) bob.room.send('move', [i, 0, i % 2 ? 100 : 80]);
  await new Promise((r) => setTimeout(r, 500));
  const moved = Math.hypot(bob.snap.x - from.x, bob.snap.y - from.y);
  assert.ok(moved > 0.5, `moved ${moved}`);
  assert.ok(moved < 4.5 * ((Date.now() - began) / 1000 + 0.5), `too fast: ${moved}`);
  await until(() => cat.snap.p.join().includes([1, Math.round(bob.snap.x * 100), Math.round(bob.snap.y * 100)].join()), 'Cat to see Bob move');
});

test('a dropped player gets the same seat back, even while the old socket still looks open', async () => {
  const [host, bob] = await four();
  const id = bob.view.you;
  bob.room.connection.close();
  await until(() => host.see('Bob')?.connected === false, 'Bob to look away');
  const again = await new Tester(bob.key).enter(server.url, host.view.code, 'Bob');
  assert.equal(again.view.you, id);
  await until(() => host.see('Bob')?.connected, 'Bob to be back');
  const third = await new Tester(bob.key).enter(server.url, host.view.code, 'Bob');
  assert.equal(third.view.you, id);
  await until(() => again.closed === MOVED, 'the older socket to close');
  assert.equal(host.see('Bob')?.connected, true);
});

test('an attempt to reconnect that arrives late does not push out a newer one', async () => {
  const [host, bob] = await four(), newer = new Tester(bob.key), late = new Tester(bob.key);
  newer.at = 2;
  late.at = 1;
  await newer.enter(server.url, host.view.code, 'Bob');
  await assert.rejects(late.enter(server.url, host.view.code, 'Bob'), (e: any) => e.code === 400);
  newer.room.send('look', [8, 8]);
  await until(() => host.see('Bob')?.hat === 8, 'the newer connection to still work');
  assert.deepEqual([newer.closed, host.see('Bob')?.connected], [0, true]);
});

test('garbage messages are ignored', async () => {
  const [host, bob] = await four();
  for (const type of ['move', 'look', 'setting', 'kick', 'bot', 'start', 'wrap', 'job', 'jobDone', 'sabotage', 'fix', 'valve', 'watch', 'tunnel', 'again', 'report', 'buzz', 'vote', 'chat', 'nope', 42]) {
    for (const data of [undefined, null, 1, 'x', [], [1], [1, 2, 3, 4], { a: 1 }, [NaN, 1, 1], [1, 1e9, 0]]) bob.room.send(type as string, data);
  }
  bob.room.send('look', [7, 7]);
  await until(() => host.see('Bob')?.hat === 7, 'Bob to still be playing');
  assert.equal(host.view.players.length, 4);
});
