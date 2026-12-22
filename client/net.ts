import { Client, type Room } from '@colyseus/sdk';
import { KICKED, MOVED, RECONNECT_TIME, TICK } from '../shared/constants.ts';
import type { RoomId } from '../shared/map.ts';
import { step } from '../shared/move.ts';
import type { Snap, View } from '../shared/types.ts';
import { local, session } from './storage.ts';

/** `key` is this player's private ticket: joining again with it returns the same seat. */
interface Seat { code: string; key: string; name: string; color: number; hat: number; lost?: number }

const STEP = 1000 / TICK;
const DELAY = 100; // others are drawn this many ms in the past, which hides late packets
const SEAT = 'night-shift-seat';
const NOT_FOUND = 522, REFUSED = 400;

// iPadOS can kill a Home Screen app while the iPad is locked, and session storage goes with it.
const store = (navigator as { standalone?: boolean }).standalone ? local : session;
const client = new Client();
let room: Room | undefined;
let seat: Seat | null = JSON.parse(store.getItem(SEAT) ?? 'null');
let heard = 0; // when the server last said anything

export const net = {
  view: null as View | null,
  resuming: false,
  message: '', // why the last room ended
  onView: () => {},
};

/** Creates a room, or joins one by code. Fails with a message the player can read. */
export async function enter(code: string, name: string, color: number, hat: number) {
  const key = seat && seat.code === code ? seat.key : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  // A free server sleeps while nobody plays, and answers only after it woke up, about a minute later.
  for (const began = performance.now(), tooLate = began + 75_000; ; ) {
    try {
      return await connect({ code, key, name, color, hat }, 75_000);
    } catch (e) {
      const { code: why, message } = e as { code?: number; message: string }, now = performance.now();
      if (why === NOT_FOUND) throw new Error('No room has that code.');
      if (why === REFUSED || why === 503) throw new Error(message);
      if (now < began + 10_000 || now > tooLate) throw new Error('Could not reach the server. Check your Wi-Fi and try again.');
    }
  }
}

async function connect(to: Seat, ms: number) {
  const { code, key, name, color, hat } = to, me = { key, name, color, hat, at: performance.timeOrigin + performance.now() };
  let late = false;
  const joining = (code ? client.joinById(code, me) : client.create('night', me)).then((r) => {
    if (late) r.leave(false);
    return r;
  });
  // After a network change Safari can leave a new socket "connecting" forever (WebKit bug 308073).
  const timeout = new Promise<never>((_, reject) => setTimeout(() => {
    late = true;
    reject(new Error('hung'));
  }, ms));
  const r = await Promise.race([joining, timeout]);
  r.reconnection.enabled = false; // the SDK gives up after one refusal; resume() below does not
  room = r;
  seat = { code: r.roomId, key, name, color, hat };
  store.setItem(SEAT, JSON.stringify(seat));
  heard = performance.now();
  if (!net.resuming) offset = -Infinity; // after a reconnect the room's clock has simply run on
  snaps = [];
  pending = [];
  r.onMessage('view', ([now, view]: [number, View]) => {
    sync(now);
    net.view = view;
    net.onView();
  });
  r.onMessage('snap', onSnap);
  r.onMessage('pong', () => { heard = performance.now(); });
  r.onLeave((why) => {
    if (r !== room) return;
    room = undefined;
    if (why === KICKED) quit('The host removed you from the room.');
    else if (why === MOVED) quit('This game was opened somewhere else.');
    else resume();
  });
}

/** Gets the same seat back after any kind of connection trouble. */
export async function resume() {
  if (net.resuming || !seat) return;
  net.resuming = true;
  net.onView();
  const old = room;
  room = undefined;
  old?.leave(false);
  seat.lost ??= Date.now();
  store.setItem(SEAT, JSON.stringify(seat));
  for (let hung = 0; ; ) {
    try {
      await connect(seat, 5000);
      net.resuming = false;
      return net.onView();
    } catch (e) {
      const { code, message } = e as { code?: number; message: string };
      if (code === NOT_FOUND) {
        seat = null; // nothing to come back to
        return quit('That room has closed.');
      }
      if (code === REFUSED) return quit(message);
      if (Date.now() - seat.lost > (RECONNECT_TIME + 10) * 1000) return quit('Could not reconnect. Check your Wi-Fi and join again.');
      if (message === 'hung' && ++hung >= 2 && await online()) return location.reload(); // a fresh page can connect when this one can't
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}
/** Asks the server itself: without a connection, a reload would end on Safari's error page. */
const online = () => fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);

export const hasSeat = () => !!store.getItem(SEAT);

export function leaveRoom() {
  room?.leave();
  quit();
}

/** The room this player was in last, so that coming back takes one tap. */
export const lastRoom = () => seat?.code ?? '';

function quit(message = '') {
  room = undefined;
  store.removeItem(SEAT);
  net.view = null;
  net.resuming = false;
  net.message = message;
  net.onView();
}

export const send = (type: string, data: unknown = 0) => room?.send(type, data);

// A locked iPad's socket can look open while it is dead (WebKit bug 247943), so ask instead of trusting it.
setInterval(() => {
  if (!room || document.hidden) return;
  if (performance.now() - heard > 5000) resume();
  else send('ping');
}, 1500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !room) return;
  heard = performance.now() - 3000; // just woke up: 2 seconds to answer
  send('ping');
  setTimeout(() => { if (room && performance.now() - heard > 4900) resume(); }, 2000);
});

// ---- Clock: server time minus ours, following the fastest packets ----
let offset = -Infinity;
function sync(serverTime: number) {
  heard = performance.now();
  const now = serverTime - heard;
  offset = now > offset || offset - now > 1000 ? now : offset + (now - offset) * 0.02;
}
export const serverNow = () => performance.now() + offset;

// ---- Movement: walk at once, then correct towards what the server says ----
export const me = { x: 0, y: 0 };
let from = { x: 0, y: 0 }, to = { x: 0, y: 0 }, error = { x: 0, y: 0 };
let pending: [number, number, number][] = [];
let seq = 0, elapsed = 0;

const apply = (p: { x: number; y: number }, [, dx, dy]: number[]) => step(p, dx / 100, dy / 100, net.view!.settings.speed, sealed());
export const sealed = (): RoomId | null => (net.view?.sabotage?.kind === 'shutters' ? net.view.sabotage.room : null);

/** Runs every frame. Returns true while walking. */
export function walk(dt: number, stick: { x: number; y: number }, free: boolean): boolean {
  const dx = Math.round(stick.x * 100), dy = Math.round(stick.y * 100), walking = free && !!room && (dx !== 0 || dy !== 0);
  elapsed = Math.min(elapsed + dt, STEP * 5);
  while (elapsed >= STEP) {
    elapsed -= STEP;
    from = { ...to };
    if (!walking) continue;
    const input: [number, number, number] = [++seq, dx, dy];
    pending.push(input);
    send('move', input);
    apply(to, input);
  }
  const keep = Math.exp(-dt / 80);
  error.x *= keep;
  error.y *= keep;
  me.x = from.x + ((to.x - from.x) * elapsed) / STEP + error.x;
  me.y = from.y + ((to.y - from.y) * elapsed) / STEP + error.y;
  return walking;
}

let snaps: Snap[] = [];
function onSnap(s: Snap) {
  sync(s.t);
  snaps.push(s);
  if (snaps.length > TICK) snaps.shift();
  if (s.ack > seq) seq = s.ack; // after a page reload the server is ahead of us
  pending = pending.filter(([n]) => n > s.ack);
  const was = to;
  to = { x: s.x, y: s.y };
  for (const input of pending) apply(to, input);
  const dx = was.x - to.x, dy = was.y - to.y;
  if (Math.hypot(dx, dy) > 2) {
    from = { ...to };
    error = { x: 0, y: 0 };
  } else {
    from.x -= dx;
    from.y -= dy;
    error.x += dx;
    error.y += dy;
  }
}

type Spots = Map<number, { x: number; y: number }>;
export interface Seen { players: Spots; bodies: Spots }

const unpack = (flat: number[]) => {
  const out: Spots = new Map();
  for (let i = 0; i < flat.length; i += 3) out.set(flat[i], { x: flat[i + 1] / 100, y: flat[i + 2] / 100 });
  return out;
};

/** Players and wrapped workers this client may see right now, by roster index. */
export function visible(): Seen {
  const t = serverNow() - DELAY;
  let i = snaps.length - 1;
  if (i < 0) return { players: new Map(), bodies: new Map() };
  while (i > 0 && snaps[i - 1].t > t) i--;
  const next = snaps[i], last = snaps[i - 1] ?? next;
  const players = unpack(next.p), before = unpack(last.p);
  const f = next === last ? 1 : Math.min(1, Math.max(0, (t - last.t) / (next.t - last.t)));
  for (const [index, p] of players) {
    const q = before.get(index);
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 2) continue; // just appeared, or jumped through a tunnel
    p.x = q.x + (p.x - q.x) * f;
    p.y = q.y + (p.y - q.y) * f;
  }
  return { players, bodies: unpack(next.b) };
}
