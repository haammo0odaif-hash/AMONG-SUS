import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';
import { startServer, Tester, until } from './helpers.ts';

let server: Awaited<ReturnType<typeof startServer>>;
before(async () => { server = await startServer({ CLIENT_URL: 'https://game.example' }); });
after(() => server.proc.kill());

const names = ['Ann', 'Bob', 'Cat', 'Dan'];
/** Four players in one room over real sockets, all ready. */
async function four() {
  const all = [await new Tester().enter(server.url, '', names[0])];
  for (let i = 1; i < 4; i++) all.push(await new Tester().enter(server.url, all[0].view.code, names[i], { color: i }));
  for (const t of all) t.send('ready', true);
  await until(() => all[0].view.players.length === 4 && all[0].view.players.every((p) => p.ready), 'four players who are ready');
  return all;
}

test('players join by code and see each other; seat keys stay private', async () => {
  const all = await four();
  assert.match(all[0].view.code, /^[BCDFGHJKMNP-TV-Z2-9]{6}$/);
  for (const t of all) {
    await until(() => t.view.players.length === 4, 'full roster');
    assert.deepEqual(t.view.players.map((p) => p.name), names);
    assert.equal(t.view.host, all[0].view.you);
    for (const other of all) assert.ok(!t.frames.join().includes(other.key));
  }
});

test('joining errors are readable, and codes work in any case', async () => {
  await assert.rejects(new Tester().enter(server.url, 'ZZZZZZ', 'Eve'), /No room has that code/);
  const host = await new Tester().enter(server.url, '', 'Ann');
  const twin = await new Tester().enter(server.url, host.view.code, 'ann');
  assert.deepEqual(twin.view.players.map((p) => p.name), ['Ann', 'ann 2']);
  await assert.rejects(new Tester().enter(server.url, host.view.code, ' '), /nickname/);
  assert.ok(await new Tester().enter(server.url, host.view.code.toLowerCase(), 'Bob'));
});

test('public lobbies are listed and joined by "Play", private and running ones are not', async () => {
  const eve = new Tester().connect(server.url), list = async () => (await eve.ask('rooms')).rooms.map((r: { code: string }) => r.code);
  const secret = await new Tester().enter(server.url, '', 'Ann'), first = new Tester().connect(server.url), second = new Tester().connect(server.url);
  const { code } = await first.ask('quick', { key: first.key, name: 'Bob' });
  assert.ok(!(await list()).includes(secret.view.code));
  assert.deepEqual(await list(), [code], '"Play" opened a public lobby');
  assert.equal((await second.ask('quick', { key: second.key, name: 'Cat' })).code, code, 'and the next player lands in it');
  await until(() => first.view?.players.length === 2, 'both players');
  first.send('setting', ['open', 0]);
  await until(() => second.view.settings.open === 0, 'the lobby to become private');
  assert.deepEqual(await list(), []);
});

test('a kicked player is told so and disconnected', async () => {
  const [host, bob] = await four();
  bob.send('kick', host.view.you);
  host.send('kick', bob.view.you);
  await until(() => /removed you/.test(bob.closed), 'the kick');
  await until(() => host.view.players.length === 3, 'the shorter roster');
  await until(() => !bob.socket.connected, 'the hang-up');
});

test('movement is synced, and flooding steps does not make anyone faster', async () => {
  const [host, bob, cat] = await four();
  host.send('start');
  await until(() => bob.view.phase === 'play' && cat.view.phase === 'play', 'the role reveal to end', 9000);
  const from = { ...bob.snap }, began = Date.now();
  for (let i = 1; i <= 100; i += 2) bob.send('move', [i, 0, 100, 0, -100]), bob.send('move', [i, 100, 0, 100, 0]);
  await new Promise((r) => setTimeout(r, 500));
  assert.ok(bob.snap.ack > 0);
  assert.ok(Math.hypot(bob.snap.x - from.x, bob.snap.y - from.y) < 4.5 * ((Date.now() - began) / 1000 + 0.5), 'too fast');
  await until(() => cat.snap.p.join().includes([1, Math.round(bob.snap.x * 100), Math.round(bob.snap.y * 100)].join()), 'Cat to see Bob');
});

test('a dropped player gets the same seat back, even while the old socket still looks open', async () => {
  const [host, bob] = await four(), id = bob.view.you;
  bob.socket.io.engine.close();
  await until(() => host.see('Bob')?.connected === false, 'Bob to look away');
  const again = await new Tester(bob.key).enter(server.url, host.view.code, 'Bob');
  assert.equal(again.view.you, id);
  await until(() => host.see('Bob')?.connected, 'Bob to be back');
  const third = await new Tester(bob.key).enter(server.url, host.view.code, 'Bob');
  assert.equal(third.view.you, id);
  await until(() => /somewhere else/.test(again.closed), 'the older socket to close');
  assert.equal(host.see('Bob')?.connected, true);
});

test('an attempt to reconnect that arrives late does not push out a newer one', async () => {
  const [host, bob] = await four(), newer = new Tester(bob.key), late = new Tester(bob.key);
  newer.at = 2;
  late.at = 1;
  await newer.enter(server.url, host.view.code, 'Bob');
  await assert.rejects(late.enter(server.url, host.view.code, 'Bob'), /newer connection/);
  newer.send('look', { color: 8 });
  await until(() => host.see('Bob')?.look.color === 8, 'the newer connection to still work');
  assert.deepEqual([newer.closed, host.see('Bob')?.connected], ['', true]);
});

test('leaving frees the seat at once, and an empty room is gone', async () => {
  const [host, bob, cat, dan] = await four(), { code } = host.view;
  host.socket.emit('leave');
  await until(() => bob.view.players.length === 3, 'Ann to be gone');
  assert.equal(bob.view.host, bob.view.you, 'somebody else hosts');
  for (const t of [bob, cat, dan]) t.socket.emit('leave');
  await assert.rejects(async () => { // closes 20 seconds after the last player left, so nobody can wait inside
    const eve = await new Tester().enter(server.url, code, 'Eve');
    if (eve.view.players.length === 1) throw new Error('empty');
  }, /empty|No room/);
});

test('it works without WebSockets, for networks that block them', async () => {
  const eve = new Tester().connect(server.url, ['polling']);
  const { code } = await eve.ask('create', { key: eve.key, name: 'Eve' });
  await until(() => eve.view?.code === code && eve.snap, 'a view and positions');
});

test('pages of strangers are refused, the real one is not', async () => {
  const knock = (Origin?: string, transports = ['websocket']) => new Promise((resolve) => {
    const socket = io(server.url, { forceNew: true, reconnection: false, transports, extraHeaders: Origin ? { Origin } : {} });
    socket.on('connect', () => (socket.disconnect(), resolve('open'))).on('connect_error', () => resolve('refused'));
  });
  for (const transports of [['websocket'], ['polling']]) {
    assert.equal(await knock('https://evil.example', transports), 'refused');
    assert.equal(await knock('nonsense', transports), 'refused');
    assert.equal(await knock('https://game.example', transports), 'open');
    assert.equal(await knock(server.url, transports), 'open');
    assert.equal(await knock(undefined, transports), 'open');
  }
});

test('garbage and floods are ignored', async () => {
  const [host, bob] = await four();
  const things = [undefined, null, 1, 'x', [], [1], [1, 2, 3, 4], { a: 1 }, [NaN, 1, 1], [1, 1e9, 0]];
  for (const type of ['move', 'look', 'setting', 'role', 'kick', 'start', 'kill', 'task', 'vent', 'again', 'chat', 'nope', '__proto__']) for (const data of things) bob.send(type, data);
  for (const event of ['hi', 'rooms', 'create', 'join', 'quick', 'leave ', 'act']) for (const data of things) bob.socket.emit(event, data);
  assert.match((await bob.ask('create', { key: 'x' })).error, /too fast|reload/);
  for (const wrong of [null, 7, { code: null }, { code: {} }]) assert.ok((await bob.socket.timeout(5000).emitWithAck('join', wrong)).error);
  await new Promise((r) => setTimeout(r, 1000));
  bob.send('look', { color: 7 });
  await until(() => host.see('Bob')?.look.color === 7, 'Bob to still be playing');
  assert.equal(host.view.players.length, 4);
});

test('the health check answers any page', async () => {
  const res = await fetch(`${server.url}/health`);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.equal((await res.json()).ok, true);
});

test('before the server restarts, everyone is told', async () => {
  const other = await startServer(), ann = await new Tester().enter(other.url, '', 'Ann');
  other.proc.kill('SIGTERM');
  await until(() => /restarting/.test(ann.closed), 'the message');
});
