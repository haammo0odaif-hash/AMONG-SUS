/**
 * Four iPads, each in a browser of its own, play a full round, start another and finish it, using nothing but touches.
 * One of them is locked for 10 seconds on the way. The server runs inside this process, so the script can look up
 * where everyone stands, and skip the waiting.
 */
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { route } from '../server/bots.ts';
import type { Game } from '../server/game.ts';
import { MIN_JOB_TIME } from '../shared/constants.ts';
import { dist, STATIONS, VALVES } from '../shared/map.ts';
import { IPADS, openIpad, openLockable } from './browser.ts';
import { hostServer, until } from './helpers.ts';
import { solve, wait } from './minigames.ts';

const fail = async (why: unknown) => {
  console.error('FAILED:', why);
  await Promise.race([wait(10_000), Promise.all(ipads.map(({ name, page }) => page.screenshot({ path: `${tmpdir()}/night-shift-${name}.png` })))]);
  console.error(`What each iPad showed is in ${tmpdir()}/night-shift-*.png`);
  process.exit(1);
};
setTimeout(() => fail('stuck, this normally takes about a minute'), 180_000);
const say = (text: string) => console.log(`${(performance.now() / 1000).toFixed(0).padStart(4)}s  ${text}`);

const server = await hostServer();
const ipads = await Promise.all(['Mabel', 'Gustav', 'Priya', 'Otto'].map(async (name, i) => {
  const machine = await openLockable();
  return { name, ...machine, ...(await openIpad(machine.browser, server.url, [IPADS.mini, IPADS.air11, IPADS.pro13, IPADS.mini][i], { map: false })) };
}));
type Ipad = (typeof ipads)[number];
const [host] = ipads;
let game!: Game;
const me = (ipad: Ipad) => game.players.find((p) => p.name === ipad.name)!;
/** What a player can read there, once it is on their screen. */
const text = async (ipad: Ipad, where: string): Promise<string> => (await ipad.page.waitForSelector(where)).innerText();
const all = (what: (ipad: Ipad) => Promise<unknown>, who: Ipad[] = ipads) => Promise.all(who.map(what));
const press = (ipad: Ipad, name: string) => ipad.page.tap(`.action[aria-label=${name}]:not(:disabled)`);

/** Moves the room's clock ahead, instead of waiting for a cooldown or a phase to end. */
const skip = (seconds: number) => { game.now += seconds * 1000; };

const middle = async (ipad: Ipad, where: string) => {
  const { x, y, width, height } = await (await ipad.page.waitForSelector(where)).boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};

/** Taps things one after another while a thumb rests on the joystick. */
async function secondFinger(ipad: Ipad, ...where: string[]) {
  const send = (type: string, ...touchPoints: { x: number; y: number; id: number }[]) => ipad.touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  const thumb = { ...(await middle(ipad, '.stick')), id: 1 };
  await send('touchStart', thumb);
  for (const one of where) {
    const at = { ...(await middle(ipad, one)), id: 2 };
    await send('touchStart', thumb, at);
    await send('touchEnd', at);
  }
  await send('touchEnd');
}

/** Steers with the joystick until the player is close to a place, or to another player. */
async function walk(ipad: Ipad, to: { x: number; y: number }, close = 0.6) {
  const p = me(ipad), { x, y } = await middle(ipad, '.stick');
  const finger = (type: string, ...touchPoints: { x: number; y: number }[]) => ipad.touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  await finger('touchStart', { x, y });
  while (dist(p, to) > close) {
    const next = route(p, to)!.find((spot) => dist(p, spot) > 0.45) ?? to, a = Math.atan2(next.y - p.y, next.x - p.x);
    await finger('touchMove', { x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 60 });
    await wait(30);
  }
  await finger('touchEnd');
}

/** Walks to a job and plays its mini-game to the end, or picks it from the tablet once the player is out. */
async function work(ipad: Ipad, i: number) {
  const job = me(ipad).jobs[i];
  while (job.step < job.at.length) {
    const { step } = job;
    if (me(ipad).out) await ipad.page.tap('.jobs button');
    else {
      await walk(ipad, STATIONS[job.at[step]]);
      await press(ipad, 'Use');
    }
    await ipad.page.waitForSelector('.stage');
    await wait(MIN_JOB_TIME * 1000 + 100); // the server does not believe anyone can finish faster
    await solve(ipad.page, ipad.touch, job.type, step);
    await until(() => job.step > step, `${ipad.name} to finish ${job.type}`);
    await ipad.page.waitForSelector('.stage', { state: 'detached' });
  }
}

/** Everyone reads their own role off their own screen. */
async function start() {
  await host.page.tap('text=Start the shift');
  const roles = await all((ipad) => text(ipad, '.reveal h2'));
  assert.deepEqual(roles.toSorted(), ['Saboteur', 'Worker', 'Worker', 'Worker']);
  skip(5);
  await until(() => game.phase === 'play', 'the shift to start');
  return { saboteur: ipads[roles.indexOf('Saboteur')], workers: ipads.filter((_, i) => roles[i] === 'Worker') };
}

async function vote(...votes: { who: Ipad[]; what: string }[]) {
  skip(game.settings.discussion);
  await Promise.all(votes.map(({ who, what }) => all(async (ipad) => {
    await ipad.page.tap(what);
    await ipad.page.tap('.meeting footer .big');
  }, who)));
  await until(() => game.phase === 'result', 'the votes to be counted');
}
const NOBODY = '.meeting footer .teal';

async function ending(expected: string) {
  await all(async (ipad) => {
    assert.match(await text(ipad, '.ending h1'), new RegExp(expected));
    assert.equal(await ipad.page.locator('.ending figure').count(), 4);
    await ipad.page.tap('text=Play again');
    assert.equal(await text(ipad, '.ticket strong'), game.code);
  });
}

try {
  // ---- Lobby ----
  await host.page.tap('text=Tap to Play');
  await host.page.fill('.name input', host.name);
  await host.page.tap('text=Create a room');
  const code = await text(host, '.ticket strong');
  game = server.game(code);
  await all(async (ipad) => {
    await ipad.page.goto(`${server.url}/?room=${code}`); // what the QR code opens
    await ipad.page.addStyleTag({ content: '#world { width: 96px; height: 64px; }' });
    await ipad.page.tap('text=Tap to Play');
    await ipad.page.fill('.name input', ipad.name);
    await ipad.page.tap('text=Join room');
    await ipad.page.waitForSelector('.lobby:not([hidden])');
  }, ipads.slice(1));
  await host.page.tap('.lobby >> text=Settings');
  for (const name of ['Raise Move speed', 'Raise Move speed', 'Lower Jobs per worker', 'Lower Jobs per worker']) await host.page.tap(`[aria-label="${name}"]`);
  await host.page.tap('dialog [aria-label=Close]');
  await until(() => game.settings.speed === 1.5 && game.settings.jobs === 3, 'the new settings');
  say('four iPads are in one lobby');

  // ---- Round 1: a wrap, a report, a vote for nobody, a locked iPad, and the whole order finished ----
  {
    const { saboteur, workers: [locked, finder, victim] } = await start();
    skip(game.settings.tapeCooldown);
    await Promise.all([
      ...[locked, finder].map(async (ipad) => { for (const i of [0, 1]) await work(ipad, i); }),
      (async () => {
        await work(victim, 0);
        await walk(saboteur, me(victim), 0.8);
        await press(saboteur, 'Wrap');
        await until(() => me(victim).out === 'wrapped', 'the wrap');
      })(),
    ]);
    await walk(finder, game.bodies[0], 1.5);
    await press(finder, 'Report');
    await until(() => game.phase === 'discuss', 'the meeting');
    await all(async (ipad) => assert.match(await text(ipad, '.called h2'), new RegExp(`${finder.name} found ${victim.name}`)));
    await saboteur.page.tap('text=Not me!');
    await victim.page.fill('.chat input', 'I know who it was');
    await victim.page.tap('text=Send');
    await until(() => game.chat.length === 2, 'both messages');
    await finder.page.waitForSelector('.log >> text=Not me!');
    assert.ok(!(await text(finder, '.log')).includes('I know'), 'the living must not read what players who are out write');
    await vote({ who: [locked, finder, saboteur], what: NOBODY });
    await all(async (ipad) => assert.match(await text(ipad, '.result h2'), /Nobody was removed/));
    skip(6);
    await until(() => game.phase === 'play', 'the shift to go on');
    say('wrapped, reported, discussed and voted');

    const before = { ...me(locked) };
    await locked.page.tap('[aria-label="Open the map"]');
    await Promise.all([
      (async () => {
        locked.lock();
        await wait(10_000);
        assert.equal(me(locked).connected, false);
        locked.unlock();
        await until(() => me(locked)?.connected, 'the locked iPad to come back');
        const { id, role, x, y } = me(locked);
        assert.deepEqual([id, role, x, y], [before.id, before.role, before.x, before.y]);
        await locked.page.waitForSelector('.away', { state: 'hidden' });
        assert.equal(await locked.page.locator('dialog').count(), 0, 'an open popup would have covered the reconnecting screen');
        say('an iPad locked for 10 seconds is back with its role, in its place');
        await work(locked, 2);
      })(),
      work(finder, 2),
      (async () => { for (const i of [1, 2]) await work(victim, i); })(),
    ]);
    await ending('Workers win');
    say('round 1 is over: the workers finished the order');
  }

  // ---- Round 2: an overloaded boiler, the buzzer, and the saboteur voted out ----
  {
    const { saboteur, workers } = await start(), [left, right, third] = workers;
    skip(game.settings.sabotageCooldown);
    await secondFinger(saboteur, '.action[aria-label=Sabotage]:not(:disabled)', '.plans > button:nth-of-type(2)');
    await until(() => game.sabotage?.kind === 'boiler', 'the overload');
    await all(async (ipad) => assert.match(await text(ipad, '.alarm'), /Boiler overload/));
    await Promise.all([left, right].map(async (ipad, i) => {
      await walk(ipad, STATIONS[VALVES[i]]);
      await press(ipad, 'Use');
      await ipad.touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await middle(ipad, '.stage [data-kind=valve]')] });
    }));
    await until(() => !game.sabotage, 'the boiler to cool down');
    await all((ipad) => ipad.touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }), [left, right]);
    say('two iPads held the valves together');
    await walk(third, { x: 30.5, y: 17.5 }); // beside the table, which the buzzer is on
    await press(third, 'Use');
    await third.page.tap('[aria-label="Press the buzzer"]');
    await until(() => game.phase === 'discuss', 'the meeting');
    await vote({ who: workers, what: `.person:has-text("${saboteur.name}")` }, { who: [saboteur], what: NOBODY });
    await all(async (ipad) => assert.match(await text(ipad, '.result .card'), new RegExp(`${saboteur.name} was removed\\s+They were a saboteur`)));
    skip(6);
    await ending('Workers win');
    say('round 2 is over: the saboteur was voted out');
  }

  assert.ok(await host.page.isEnabled('text=Start the shift'));
  for (const { name, errors } of ipads) assert.deepEqual(errors.filter((e) => !e.includes('WebSocket')), [], `errors on ${name}'s iPad`);
  say('everyone is back in the same lobby, ready for round 3');
} catch (e) {
  await fail(e);
}
process.exit(0);
