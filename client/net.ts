import { io, type Socket } from 'socket.io-client';
import { defaultRoles, defaultSettings, RECONNECT_TIME, SEND_EVERY, TICK } from '../shared/constants.ts';
import type { Spot } from '../shared/level.ts';
import { LEVELS, LOBBY } from '../shared/maps/index.ts';
import { fly, speedOf, step } from '../shared/move.ts';
import type { LobbyInfo, Look, Snap, View } from '../shared/types.ts';
import { local, saved, session, store } from './store.ts';

/** Where the game server is. On Render it has an address of its own; on a single computer it serves this page too. */
const SERVER: string = import.meta.env.VITE_SERVER_URL || location.origin;
const STEP = 1000 / TICK;
const DELAY = 140; // others are drawn this many ms in the past, which hides late packets

export const net = store({
  view: null as View | null,
  resuming: false, // the connection dropped, and we are getting our seat back
  joining: false,
  message: '', // why the last room ended, or could not be entered
  server: 'checking' as 'checking' | 'asleep' | 'offline' | 'online',
  ping: 0, // milliseconds to the server and back
});

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** Asks the server itself whether it is there. */
const answers = (ms: number) => fetch(`${SERVER}/health`, { cache: 'no-store', signal: AbortSignal.timeout(ms) }).then((r) => r.ok, () => false);

/** Whether anything can be reached at all. Browsers call every Wi-Fi "online", so ask for a small file of this page, which never sleeps. */
const connected = async () => navigator.onLine && fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(() => true, () => false);

let knocking: Promise<void> | null = null;
/** Resolves once the server answers. A free server sleeps while nobody plays, and needs about a minute to wake up. */
export function wake() {
  const explain = async () => {
    const server = (await connected()) ? 'asleep' : 'offline';
    if (knocking) net.set({ server }); // it may have answered in the meantime
  };
  return (knocking ??= (async () => {
    for (;;) {
      const slow = setTimeout(explain, 3000), awake = await answers(90_000);
      clearTimeout(slow);
      if (awake) break;
      await explain();
      await pause(2000);
    }
    net.set({ server: 'online' });
    knocking = null;
  })());
}

// ---- Rooms ----

/** `key` is this tab's private ticket: joining again with it returns the same seat. */
interface Seat { code: string; name: string; look: Look; lost?: number }
const SEAT = 'space-suspects-seat', KEY = 'space-suspects-key';
// iPadOS can kill a Home Screen app while the iPad is locked, and session storage goes with it.
const keep = (navigator as { standalone?: boolean }).standalone ? local : session;
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

let socket: Socket | undefined;
let key = keep.getItem(KEY) ?? newKey();
let seat: Seat | null = JSON.parse(keep.getItem(SEAT) ?? 'null');
let last = seat?.code ?? ''; // the room this player was in most recently
let transports = ['websocket', 'polling'];
let attempt = 0; // the newest wish to enter a room; older ones give up
let heard = 0; // when the server last said anything

/** "Duplicate tab" copies the ticket too. Only one tab can hold its lock, so a copy gets a ticket of its own and becomes another player. */
const claimed = new Promise<void>((done) => {
  if (!navigator.locks) return done();
  const hold = () => (done(), new Promise<never>(() => {}));
  navigator.locks.request(key, { signal: AbortSignal.timeout(1500) }, hold).catch(() => {
    seat = null;
    key = newKey();
    void navigator.locks.request(key, hold);
  });
});

/** The server said no, with a reason the player can read. */
class Refused extends Error { gone = false }

/** Opens a connection. After a failure the other way of connecting goes first, because some networks silently swallow WebSockets. */
function open(ms: number) {
  return new Promise<Socket>((resolve, reject) => {
    const s = io(SERVER, { forceNew: true, reconnection: false, transports, tryAllTransports: true, timeout: ms });
    const fail = () => {
      clearTimeout(late);
      s.disconnect();
      transports = [...transports].reverse();
      reject(new Error('hung'));
    };
    const late = setTimeout(fail, ms); // after a network change Safari can leave a new socket "connecting" forever (WebKit bug 308073)
    s.once('connect_error', fail).once('connect', () => {
      clearTimeout(late);
      s.off('connect_error', fail);
      resolve(s);
    });
  });
}

async function connect(how: 'create' | 'join' | 'quick', wanted: Seat, ms: number) {
  const at = performance.timeOrigin + performance.now(), s = await open(ms);
  listen(s);
  const answer = await s.timeout(ms).emitWithAck(how, { ...wanted, key, at }).catch(() => null);
  if (!answer || answer.error) {
    if (socket === s) socket = undefined;
    s.disconnect();
    if (!answer) throw new Error('hung');
    throw Object.assign(new Refused(answer.error), { gone: !!answer.gone });
  }
  last = answer.code;
  seat = { code: answer.code, name: wanted.name, look: wanted.look };
  keep.setItem(SEAT, JSON.stringify(seat));
  keep.setItem(KEY, key);
}

function listen(s: Socket) {
  socket = s;
  heard = performance.now();
  if (!net.get().resuming) offset = -Infinity; // after a reconnect the room's clock has simply run on
  snaps = [];
  pending = [];
  batch = [];
  s.on('view', (now: number, view: View) => {
    if (s !== socket) return;
    sync(now);
    net.set({ view, joining: false, resuming: false });
  });
  s.on('snap', (snap: Snap) => { if (s === socket) onSnap(snap); });
  s.on('closed', (why: string) => { if (s === socket) quit(why); });
  s.on('disconnect', () => { if (s === socket) void resume(); });
}

/** Creates a room, joins one by its code, or takes any public lobby. Keeps trying while the server wakes up, until it works or the player cancels. */
export async function enter(how: 'create' | 'join' | 'quick', code = '') {
  const mine = ++attempt, { name, look } = saved.get();
  net.set({ joining: true, message: '' });
  let problem = 'Could not reach the server. Check your Wi-Fi and try again.';
  await claimed;
  for (let tries = 0; tries < 5; tries++) {
    await wake();
    if (mine !== attempt) return;
    try {
      await connect(how, { code, name, look }, 8000);
      if (mine !== attempt) return leaveRoom();
      if (how === 'create') bringRules();
      return;
    } catch (e) {
      if (mine !== attempt) return;
      if (e instanceof Refused) {
        problem = e.message;
        break;
      }
    }
  }
  net.set({ joining: false, message: problem });
}
export function cancelEntering() {
  attempt++;
  if (socket) leaveRoom();
  net.set({ joining: false });
}

/** A new room starts with the rules this player chose last time. */
function bringRules() {
  const { settings, roles } = saved.get(), usual = defaultSettings(), usualRoles = defaultRoles();
  for (const [name, value] of Object.entries(settings)) if (value !== usual[name as keyof typeof usual]) act('setting', [name, value]);
  for (const [role, [max, chance]] of Object.entries(roles)) if (`${[max, chance]}` !== `${usualRoles[role as keyof typeof usualRoles]}`) act('role', [role, max, chance]);
}

let lounge: Socket | undefined;
/** The public lobbies, for the "Join Game" screen. */
export async function listRooms(): Promise<LobbyInfo[]> {
  await wake();
  if (!lounge?.connected) lounge = await open(8000);
  return (await lounge.timeout(5000).emitWithAck('rooms', {})).rooms ?? [];
}
export function leaveLounge() {
  lounge?.disconnect();
  lounge = undefined;
}

/** Gets the same seat back after any kind of connection trouble. */
async function resume() {
  if (net.get().resuming || !seat) return;
  net.set({ resuming: true });
  const old = socket;
  socket = undefined;
  old?.disconnect();
  seat.lost ??= Date.now();
  keep.setItem(SEAT, JSON.stringify(seat));
  for (let hung = 0; seat; ) {
    try {
      return await connect('join', seat, 5000);
    } catch (e) {
      if (!seat) return; // the player gave up
      if (e instanceof Refused) {
        if (e.gone) last = ''; // nothing to come back to
        return quit(e.gone ? 'That room has closed.' : e.message);
      }
      if (Date.now() - seat.lost! > (RECONNECT_TIME + 10) * 1000) return quit('Could not reconnect. Check your Wi-Fi and join again.');
      if (++hung % 3 === 0 && await answers(3000)) return location.reload(); // the server is there, so a fresh page can connect where this one can't
      await pause(1000);
    }
  }
}

/** Runs when the page opens: goes back to the seat this tab had, for example after a reload. */
export async function comeBack() {
  void wake();
  await claimed;
  await resume();
}

export function leaveRoom() {
  const s = socket;
  s?.emit('leave');
  quit();
  setTimeout(() => s?.disconnect(), 300); // lets the goodbye out first
}

/** The room this player was in last, so that coming back takes one tap. */
export const lastRoom = () => last;

function quit(message = '') {
  const s = socket;
  socket = undefined;
  seat = null;
  if (message) s?.disconnect();
  keep.removeItem(SEAT);
  net.set({ view: null, resuming: false, joining: false, message });
}

/** Tells the server what this player wants to do. The server decides whether it happens. */
export const act = (type: string, data: unknown = 0) => void socket?.emit('act', type, data);

// ---- Is the connection still alive? ----
function hi() {
  const asked = performance.now();
  socket?.emit('hi', {}, () => {
    heard = performance.now();
    const ping = Math.round(net.get().ping * 0.6 + (heard - asked) * 0.4);
    if (Math.abs(ping - net.get().ping) > 4) net.set({ ping });
  });
}
// A locked iPad's socket can look open while it is dead (WebKit bug 247943), so ask instead of trusting it.
setInterval(() => {
  if (!socket || document.hidden) return;
  if (performance.now() - heard > 5000) void resume();
  else hi();
}, 1500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!socket) return void (net.get().view || wake());
  heard = performance.now() - 3000; // just woke up: 2 seconds to answer
  hi();
  setTimeout(() => { if (socket && performance.now() - heard > 4900) void resume(); }, 2000);
});
for (const type of ['online', 'offline']) addEventListener(type, () => { if (!navigator.onLine) net.set({ server: 'offline' }); else void wake(); });

// ---- Clock: server time minus ours, following the fastest packets ----
let offset = -Infinity;
function sync(serverTime: number) {
  heard = performance.now();
  const now = serverTime - heard;
  offset = now > offset || offset - now > 1000 ? now : offset + (now - offset) * 0.02;
}
export const serverNow = () => performance.now() + offset;
/** Whole seconds until a moment on the server's clock, never below 0. */
export const secondsTo = (time: number) => Math.max(0, Math.ceil((time - serverNow()) / 1000));

// ---- Movement: walk at once, then correct towards what the server says ----
export const me = { x: 0, y: 0 };
let from = { x: 0, y: 0 }, to = { x: 0, y: 0 }, error = { x: 0, y: 0 };
let pending: [number, number, number][] = []; // steps the server has not confirmed yet
let batch: number[] = []; // steps not sent yet: [number of the first one, dx, dy, dx, dy, ...]
let seq = 0, elapsed = 0;

export const levelOf = (v: View) => (v.phase === 'lobby' ? LOBBY : LEVELS[v.settings.map]);

/** The same step the server will take, so both end up in the same place. */
function apply(p: Spot, [, dx, dy]: number[]) {
  const v = net.get().view!, level = levelOf(v), speed = v.phase === 'lobby' ? 1 : speedOf(v.you, v.settings, v.hunt, serverNow());
  if (v.me.out) fly(level, p, dx / 100, dy / 100, speed);
  else step(level, p, dx / 100, dy / 100, speed, level.lock(v.doors?.room));
}

function flush() {
  if (batch.length) act('move', batch);
  batch = [];
}

/** Runs every frame. Returns true while walking. */
export function walk(dt: number, stick: Spot, free: boolean): boolean {
  const dx = Math.round(stick.x * 100), dy = Math.round(stick.y * 100), walking = free && !!socket && (dx !== 0 || dy !== 0);
  elapsed = Math.min(elapsed + dt, STEP * 5);
  while (elapsed >= STEP) {
    elapsed -= STEP;
    from = { ...to };
    if (!walking) {
      flush();
      continue;
    }
    const input: [number, number, number] = [++seq, dx, dy];
    pending.push(input);
    if (!batch.length) batch.push(seq);
    batch.push(dx, dy);
    if (batch.length > SEND_EVERY * 2) flush();
    apply(to, input);
  }
  const fade = Math.exp(-dt / 80);
  error.x *= fade;
  error.y *= fade;
  me.x = from.x + ((to.x - from.x) * elapsed) / STEP + error.x;
  me.y = from.y + ((to.y - from.y) * elapsed) / STEP + error.y;
  return walking;
}

/** A player as drawn on this screen. Two can have the same `index` while a Shapeshifter is around, so `id` tells them apart. */
export interface Actor extends Spot { id: string; index: number; flags: number }
export interface Fallen extends Spot { index: number; melted: number } // melted: percent of a Viper's victim that is gone
let snaps: (Snap & { actors: Actor[] })[] = [];
let lastFx = 0;
/** Things that just happened in sight: [kind, x, y]. The world empties this list as it shows them. */
export const happened: [kind: number, x: number, y: number][] = [];
export const latest = () => snaps.at(-1);

function onSnap(s: Snap) {
  sync(s.t);
  snaps.push({ ...s, actors: track(s.p, snaps.at(-1)?.actors ?? []) });
  if (snaps.length > TICK) snaps.shift();
  for (let i = 0; i < s.e.length; i += 4) {
    if (s.e[i] <= lastFx) continue;
    lastFx = s.e[i];
    happened.push([s.e[i + 1], s.e[i + 2] / 100, s.e[i + 3] / 100]);
    if (happened.length > 20) happened.shift(); // nothing is drawn while the page is hidden
  }
  if (s.ack > seq) seq = s.ack; // after a page reload the server is ahead of us
  pending = pending.filter(([n]) => n > s.ack);
  if (!net.get().view) return;
  const was = to;
  to = { x: s.x, y: s.y };
  for (const input of pending) apply(to, input);
  const dx = was.x - to.x, dy = was.y - to.y;
  if (Math.hypot(dx, dy) > 2) { // moved by the server: a meeting, a vent, a new round
    from = { ...to };
    error = { x: 0, y: 0 };
  } else {
    from.x -= dx;
    from.y -= dy;
    error.x += dx;
    error.y += dy;
  }
}

/** Gives everyone in a snapshot the id they had in the one before. Of two that look the same, the nearest keeps its id. */
function track(flat: number[], before: Actor[]): Actor[] {
  const out: Actor[] = [], free = [...before];
  for (let i = 0; i < flat.length; i += 4) {
    const index = flat[i], x = flat[i + 1] / 100, y = flat[i + 2] / 100;
    const near = free.filter((a) => a.index === index).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (near) free.splice(free.indexOf(near), 1);
    out.push({ id: near?.id ?? '', index, x, y, flags: flat[i + 3] });
  }
  for (const a of out) if (!a.id) a.id = out.some((b) => b.id === `${a.index}`) ? `${a.index}b` : `${a.index}`;
  return out;
}

/** Everyone this player may see right now, moved smoothly between two snapshots. */
export function visible(): { actors: Actor[]; bodies: Fallen[] } {
  const t = serverNow() - DELAY;
  let i = snaps.length - 1;
  if (i < 0) return { actors: [], bodies: [] };
  while (i > 0 && snaps[i - 1].t > t) i--;
  const next = snaps[i], last = snaps[i - 1] ?? next, f = next === last ? 1 : Math.min(1, Math.max(0, (t - last.t) / (next.t - last.t)));
  const actors = next.actors.map((a) => {
    const b = last.actors.find((q) => q.id === a.id);
    if (!b || Math.hypot(a.x - b.x, a.y - b.y) > 2) return a; // just appeared, or jumped
    return { ...a, x: b.x + (a.x - b.x) * f, y: b.y + (a.y - b.y) * f };
  });
  const bodies: Fallen[] = [];
  for (let n = 0; n < next.b.length; n += 4) bodies.push({ index: next.b[n], x: next.b[n + 1] / 100, y: next.b[n + 2] / 100, melted: next.b[n + 3] });
  return { actors, bodies };
}
