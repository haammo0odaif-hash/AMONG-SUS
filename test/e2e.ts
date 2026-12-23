/**
 * Four iPads, each in a browser of its own, meet in one lobby and play two classic rounds and Hide and Seek, using
 * nothing but touches. On the way one of them is locked for 10 seconds, one reloads the page, and one starts without
 * internet. The server runs inside this process, so the script can look up where everyone stands, and skip the waiting.
 */
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import type { Game } from '../server/game.ts';
import { ROLES, teamOf } from '../shared/constants.ts';
import { dist, type Spot } from '../shared/level.ts';
import { route } from './bots.ts';
import { openIpad, openLockable, SCREENS } from './browser.ts';
import { hostServer, until } from './helpers.ts';
import { type Point, solve, wait } from './touch.ts';

const fail = async (why: unknown) => {
  console.error('FAILED:', why);
  await Promise.race([wait(10_000), Promise.all(ipads.map(({ name, page }) => page.screenshot({ path: `${tmpdir()}/space-suspects-${name}.png` })))]);
  console.error(`What each iPad showed is in ${tmpdir()}/space-suspects-*.png`);
  process.exit(1);
};
setTimeout(() => fail('stuck, this normally takes about two minutes'), 240_000);
const say = (text: string) => console.log(`${(performance.now() / 1000).toFixed(0).padStart(4)}s  ${text}`);

const server = await hostServer(1);
const ipads = await Promise.all(['Nova', 'Milo', 'Zoe', 'Rex'].map(async (name, i) => {
  const machine = await openLockable();
  return { name, ...machine, ...(await openIpad(machine.browser, server.url, [SCREENS.ipad, SCREENS.safari, SCREENS.upright, SCREENS.ipad][i], { map: false })) };
}));
type Ipad = (typeof ipads)[number];
const [host] = ipads;
let game!: Game;
const me = (ipad: Ipad) => game.players.find((p) => p.name === ipad.name)!;
const all = (what: (ipad: Ipad) => Promise<unknown>, who: Ipad[] = ipads) => Promise.all(who.map(what));
/** What a player can read there, once it is on their screen. */
const text = async (ipad: Ipad, where: string): Promise<string> => (await ipad.page.waitForSelector(where)).innerText();
/** Waits until these words are on that screen. */
const shows = (ipad: Ipad, words: RegExp) => ipad.page.getByText(words).first().waitFor();
const button = (ipad: Ipad, name: string) => ipad.page.getByRole('button', { name, exact: true }).first();
const tap = (ipad: Ipad, name: string) => button(ipad, name).tap();
/** One of the round buttons, once it lights up. */
const press = (ipad: Ipad, action: string) => ipad.page.tap(`[data-action=${action}]:not(:disabled)`);

/** Moves the room's clock ahead, instead of waiting for a cooldown or a phase to end. */
const skip = (seconds: number) => { game.now += seconds * 1000; };
const phase = (name: string) => until(() => game.phase === name, `the phase "${name}"`, 8000);

const middle = async (ipad: Ipad, where: string): Promise<Point> => {
  const { x, y, width, height } = await (await ipad.page.waitForSelector(where)).boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
};
const STICK = '[data-joystick] > div';

/** Steers with the joystick until the player is close to a place, or to another player. */
async function walk(ipad: Ipad, to: Spot, close = 0.6) {
  const p = me(ipad), { x, y } = await middle(ipad, STICK), end = Date.now() + 40_000;
  await ipad.fingers.press({ x, y });
  while (dist(p, to) > close) {
    if (Date.now() > end || game.phase !== 'play') throw new Error(`${ipad.name} did not get there: at ${p.x}, ${p.y}, wants ${to.x}, ${to.y}, ${game.phase}`);
    const next = (p.out ? null : route(game.level, p, to)?.find((spot) => dist(p, spot) > 0.45)) ?? to, a = Math.atan2(next.y - p.y, next.x - p.x);
    await ipad.fingers.move({ x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 60 });
    await wait(30);
  }
  await ipad.fingers.lift();
}

/** Walks to a task and plays its mini-game to the end, at every one of its stops. Those who are out fly there. */
async function work(ipad: Ipad, i: number) {
  const task = me(ipad).tasks[i];
  while (task.step < task.at.length) {
    const { step } = task;
    await walk(ipad, game.level.stations[task.at[step]]);
    await press(ipad, 'use');
    await ipad.page.waitForSelector('dialog svg[viewBox="0 0 800 440"]');
    await wait(1100); // the server does not believe that anyone can finish faster
    await solve(ipad, task.type, step);
    await until(() => task.step > step, `${ipad.name} to finish ${task.type}, stop ${step + 1}`, 9000);
    await ipad.page.waitForSelector('dialog', { state: 'detached' });
  }
}

/** Everyone taps Ready, the host starts, and each of them reads their own role off their own screen. */
async function start() {
  await all((ipad) => tap(ipad, 'Ready'), ipads.slice(1));
  await tap(host, 'Start Game');
  const roles = await all((ipad) => text(ipad, 'h1')) as string[];
  await phase('reveal');
  skip(6);
  await phase('play');
  return roles;
}
async function classic() {
  const roles = await start(), key = (name: string) => (Object.keys(ROLES) as (keyof typeof ROLES)[]).find((role) => ROLES[role].name === name)!;
  assert.deepEqual(roles.map(key), ipads.map((ipad) => me(ipad).role));
  const alien = ipads[roles.findIndex((name) => teamOf(key(name)) === 'alien')];
  return { alien, crew: ipads.filter((ipad) => ipad !== alien) };
}

async function vote(...votes: { who: Ipad[]; what: string }[]) {
  skip(game.settings.discussion);
  await phase('vote');
  await Promise.all(votes.map(({ who, what }) => all(async (ipad) => {
    await ipad.page.locator(`main button:has-text("${what}")`).first().tap();
    await ipad.page.locator('main footer .btn-yellow:not(:disabled)').tap();
  }, who)));
  await phase('result');
}

async function ending(winners: Ipad[], why: RegExp) {
  await all(async (ipad) => {
    await shows(ipad, winners.includes(ipad) ? /^Victory!$/ : /^Defeat$/);
    await shows(ipad, why);
    assert.equal(await ipad.page.locator('main li').count(), 4, 'everyone and their role');
    await tap(ipad, 'Continue');
    assert.equal(await text(ipad, 'header strong'), game.code);
  });
}

try {
  // ---- The Home Screen app: its files are stored, so it opens without internet and says what is missing ----
  await host.page.waitForFunction(() => navigator.serviceWorker.controller);
  await host.context.setOffline(true);
  await host.page.reload();
  await shows(host, /No connection/);
  await host.context.setOffline(false);
  await shows(host, /Game server online/);
  say('the app opens without internet, and finds the server again');

  // ---- Lobby: the host opens a public room, and the others come in through the list, a link and the code ----
  const [, , linked, typing] = ipads, listed = ipads[1];
  const introduce = async (ipad: Ipad, color: string) => {
    await ipad.page.getByPlaceholder('Your nickname').fill(ipad.name);
    await tap(ipad, color);
    await tap(ipad, 'Confirm');
  };
  await tap(host, 'Create Game');
  await introduce(host, 'Red');
  const code = await text(host, 'header strong');
  game = server.game(code);
  await tap(host, 'Game settings');
  for (const name of ['Raise Lobby', 'Raise Player speed', 'Raise Player speed']) await tap(host, name);
  await host.page.getByRole('tab', { name: 'Crew' }).tap();
  for (let i = 0; i < 3; i++) await tap(host, 'Lower Tasks per player');
  await tap(host, 'Close');
  await until(() => game.settings.open === 1 && game.settings.speed === 1.5 && game.settings.tasks === 2, 'the new settings');
  await Promise.all([
    (async () => {
      await tap(listed, 'Join Game');
      await introduce(listed, 'Blue');
      await listed.page.locator('li', { hasText: `${host.name}’s game` }).getByRole('button', { name: 'Join' }).tap();
    })(),
    (async () => {
      await linked.page.goto(`${server.url}/?room=${code}`); // what the QR code opens
      await tap(linked, 'Join');
      await introduce(linked, 'Red'); // taken, so it becomes another color
    })(),
    (async () => {
      await tap(typing, 'Enter Room Code');
      await introduce(typing, 'Green');
      for (const letter of code) await typing.page.locator('form button', { hasText: new RegExp(`^${letter}$`) }).tap();
      await tap(typing, 'Join');
    })(),
  ]);
  await all((ipad) => ipad.page.waitForSelector('section[aria-label=Players] li:nth-child(4)'));
  assert.equal(new Set(game.players.map((p) => p.look.color)).size, 4);
  say('four iPads are in one lobby: one through the public list, one by link, one by code');

  // ---- Round 1: a kill, a report, a vote for nobody, a locked iPad, and all tasks finished ----
  {
    const { alien, crew: [locked, finder, victim] } = await classic();
    skip(game.settings.killCooldown);
    await Promise.all([locked, finder].map((ipad) => work(ipad, 0)));
    await walk(alien, me(victim), 0.8);
    await press(alien, 'kill');
    await until(() => me(victim).out === 'killed', 'the kill');
    await shows(victim, new RegExp(`${alien.name} got you!`));
    await walk(finder, game.bodies[0], 1.5);
    await press(finder, 'report');
    await phase('discuss');
    await all((ipad) => shows(ipad, new RegExp(`${finder.name} found ${victim.name}`)));
    await alien.page.locator('button', { hasText: 'Not me!' }).tap();
    await victim.page.getByLabel('Message').fill('I know who it was');
    await tap(victim, 'Send');
    await until(() => game.chat.length === 2, 'both messages');
    await finder.page.locator('[role=log]', { hasText: 'Not me!' }).waitFor();
    assert.ok(!(await text(finder, '[role=log]')).includes('I know'), 'the living must not read what ghosts write');
    await vote({ who: [locked, finder, alien], what: 'Skip Vote' });
    skip(5);
    await all((ipad) => shows(ipad, /Nobody was ejected/));
    skip(5);
    await phase('play');
    say('killed, reported, discussed and voted');

    const before = { ...me(locked) };
    await tap(locked, 'Map');
    await Promise.all([
      (async () => {
        locked.lock();
        await wait(10_000);
        assert.equal(me(locked).connected, false);
        locked.unlock();
        await until(() => me(locked)?.connected, 'the locked iPad to come back', 15_000);
        const { id, role, x, y } = me(locked);
        assert.deepEqual([id, role, x, y], [before.id, before.role, before.x, before.y]);
        await locked.page.locator('text=Reconnecting…').waitFor({ state: 'detached' });
        assert.equal(await locked.page.locator('dialog').count(), 0, 'an open card would have covered the reconnecting screen');
        say('an iPad locked for 10 seconds is back with its role, in its place');
        await work(locked, 1);
      })(),
      work(finder, 1),
      (async () => { for (const i of [0, 1]) await work(victim, i); })(),
    ]);
    await ending([locked, finder, victim], /Crewmates win/);
    say('round 1 is over: the crew finished all tasks');
  }

  // ---- Round 2: a reactor meltdown, the emergency button, and the alien voted out ----
  {
    const { alien, crew: [left, right, third] } = await classic();
    skip(game.settings.sabotageCooldown);
    // A second finger works while the thumb stays on the joystick.
    await alien.fingers.press(await middle(alien, STICK), 1);
    await alien.fingers.tap(await middle(alien, '[data-action=sabotage]:not(:disabled)'), 2);
    await alien.fingers.tap(await middle(alien, 'dialog button:has-text("Reactor"):not([aria-label])'), 2);
    await alien.fingers.lift(1);
    await until(() => game.sabotage?.kind === 'reactor', 'the meltdown');
    await all((ipad) => shows(ipad, /Reactor meltdown/));
    await Promise.all([left, right].map(async (ipad, i) => {
      await walk(ipad, game.level.stations[['reactorA', 'reactorB'][i]]);
      await press(ipad, 'use');
      await ipad.page.waitForSelector('dialog svg [data-kind=pad]');
      await wait(300); // the card pops up
      await solve(ipad, 'reactor');
    }));
    await until(() => !game.sabotage, 'the reactor to cool down');
    await all((ipad) => ipad.fingers.lift(), [left, right]);
    say('two iPads held the reactor pads together');
    const { id, role } = me(third);
    await third.page.reload();
    await until(() => me(third).connected, 'the reloaded page to come back', 9000);
    await third.page.waitForSelector(STICK);
    assert.deepEqual([me(third).id, me(third).role], [id, role]);
    say('a page reloaded in the middle of a round got its seat back');
    const { table } = game.level.def;
    skip(game.settings.buttonCooldown);
    await walk(third, { x: table.x - 2.5, y: table.y });
    await press(third, 'use');
    await tap(third, 'Call a meeting');
    await phase('discuss');
    await vote({ who: [left, right, third], what: alien.name }, { who: [alien], what: 'Skip Vote' });
    skip(5);
    await all((ipad) => shows(ipad, new RegExp(`${alien.name} was an alien`)));
    skip(5);
    await ending([left, right, third], /Crewmates win/);
    say('round 2 is over: the alien was thrown out of the airlock');
  }

  // ---- Round 3: Hide and Seek ----
  {
    await tap(host, 'Game settings');
    for (const name of ['Raise Mode', 'Raise Map']) await tap(host, name);
    await tap(host, 'Close');
    const seen = await start(), seeker = ipads[seen.indexOf('You are the seeker')], hiders = ipads.filter((ipad) => ipad !== seeker);
    assert.equal(game.hunt!.seeker, me(seeker).id);
    await shows(seeker, /They are hiding/);
    const vent = game.level.vents.find((spot) => route(game.level, me(hiders[1]), spot))!;
    await Promise.all([work(hiders[0], 0), (async () => {
      await walk(hiders[1], vent);
      await press(hiders[1], 'vent');
      await until(() => me(hiders[1]).vent !== null, 'a hider in a vent');
    })()]);
    skip(game.settings.hideTime);
    await seeker.page.locator('text=They are hiding').waitFor({ state: 'detached' });
    skip(game.settings.killCooldown);
    await walk(seeker, me(hiders[2]), 0.8);
    await press(seeker, 'kill');
    await until(() => me(hiders[2]).out === 'killed', 'the first hider to be found');
    say('Hide and Seek: one did a task, one hid in a vent, one was found');
    skip((game.hunt!.endsAt - game.now) / 1000 - 5);
    await shows(hiders[0], /Final seconds/);
    skip(6);
    await ending(hiders, /Hiders win/);
    say('round 3 is over: two of them were never found');
  }

  // ---- The host leaves, and the next player takes over ----
  await tap(host, 'Leave');
  await host.page.locator('dialog button', { hasText: 'Leave' }).last().tap();
  await host.page.getByRole('navigation', { name: 'Main menu' }).waitFor();
  await until(() => game.players.length === 3, 'the host to be gone');
  await button(ipads.find((ipad) => me(ipad)?.id === game.host)!, 'Start Game').waitFor(); // they joined at the same moment, so any of them can be next
  for (const { name, errors } of ipads) assert.deepEqual(errors.filter((e) => !/WebSocket|ERR_INTERNET|ERR_NETWORK|ERR_CONNECTION|ERR_TIMED_OUT|Failed to fetch/.test(e)), [], `errors on ${name}'s iPad`);
  say('the host left, and the next player runs the lobby');
} catch (e) {
  await fail(e);
}
process.exit(0);
