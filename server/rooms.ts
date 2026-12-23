import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { CODE_LENGTH, CODE_LETTERS, MAX_PLAYERS, SEND_EVERY, TICK } from '../shared/constants.ts';
import type { LobbyInfo } from '../shared/types.ts';
import { Game, Refused } from './game.ts';

const MAX_ROOMS = 60, MAX_ROOMS_PER_ADDRESS = 20; // a whole school often shares one address
const EMPTY_TIME = 20_000; // a room nobody is coming back to closes after this many milliseconds
const VIEW_EVERY = 6; // steps between two looks at slow-changing data when nothing happened

/** Connects sockets to a Game. No rules live here. */
class Room {
  game: Game;
  address: string; // who opened it
  private links = new Map<string, { socket: Socket; sent: string; at: number }>();
  private empty = 0;
  private ticks = 0;

  constructor(code: string, address: string) {
    this.game = new Game(code);
    this.address = address;
  }

  /** Seats a player at this socket. A returning player's older connection is closed. */
  sit(socket: Socket, who: Record<string, unknown>): string {
    const id = this.game.join(who), old = this.links.get(id), at = Number(who.at) || 0;
    // While an iPad's Wi-Fi wakes up, attempts it has given up on can arrive after the one that worked.
    if (old && at < old.at) throw new Refused('A newer connection is open.');
    this.links.set(id, { socket, sent: '', at });
    if (old && old.socket !== socket) dismiss(old.socket, 'This game was opened somewhere else.');
    return id;
  }
  /** Only the newest connection of a seat may act for it. */
  owns(socket: Socket, id: string) {
    return this.links.get(id)?.socket === socket;
  }
  stand(socket: Socket, id: string, forGood: boolean) {
    if (!this.owns(socket, id)) return;
    this.links.delete(id);
    if (forGood) this.game.leave(id);
    else this.game.drop(id);
  }

  tick(dt: number) {
    const { game } = this;
    game.tick(dt);
    this.ticks++;
    const look = game.changed || this.ticks % VIEW_EVERY === 0, send = this.ticks % SEND_EVERY === 0;
    game.changed = false;
    for (const [id, link] of this.links) {
      const p = game.get(id);
      if (!p || p.gone) {
        this.links.delete(id);
        dismiss(link.socket, 'The host removed you from the room.');
        continue;
      }
      if (look) {
        const view = game.viewFor(p), text = JSON.stringify(view);
        if (text !== link.sent) link.socket.emit('view', Math.round(game.now), view);
        link.sent = text;
      }
      if (send) link.socket.volatile.emit('snap', game.snapFor(p)); // old positions are worthless, so a slow connection skips them
    }
    this.empty = game.players.some((p) => !p.gone) ? 0 : this.empty + dt;
    if (this.empty > EMPTY_TIME) this.close();
  }

  close(message = 'This room has closed.') {
    rooms.delete(this.game.code);
    for (const { socket } of this.links.values()) dismiss(socket, message);
    this.links.clear();
  }

  info(): LobbyInfo {
    const { code, players, settings } = this.game;
    return { code, host: this.game.get(this.game.host)?.name ?? '', players: players.length, map: settings.map, hide: settings.mode === 1 };
  }
  get open() {
    return !!this.game.settings.open && this.game.phase === 'lobby' && this.game.players.length > 0 && this.game.players.length < MAX_PLAYERS;
  }
}

export const rooms = new Map<string, Room>();

/** Tells a client why it has to go, then hangs up. */
function dismiss(socket: Socket, message: string) {
  socket.emit('closed', message);
  socket.disconnect(true);
}

function openRoom(socket: Socket) {
  // shortcut: this header can be faked, which only lets someone open more of the 60 rooms; use Render's own client address if that is ever abused
  const address = String(socket.handshake.headers['x-forwarded-for'] ?? socket.handshake.address).split(',')[0];
  if (rooms.size >= MAX_ROOMS) throw new Refused('The server is full. Try again later.');
  if ([...rooms.values()].filter((room) => room.address === address).length >= MAX_ROOMS_PER_ADDRESS) throw new Refused('There are too many open rooms on your network. Join one of them.');
  let code: string;
  do code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
  while (rooms.has(code));
  const room = new Room(code, address);
  rooms.set(code, room);
  return room;
}

/** Lets `rate` messages through per second, with room for a burst after a network hiccup. */
function limiter(rate: number, burst: number) {
  let tokens = burst, last = performance.now();
  return (cost = 1) => {
    const now = performance.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * rate);
    last = now;
    if (tokens < cost) return false;
    tokens -= cost;
    return true;
  };
}

/** Everything a client can ask for. Each question gets an answer: { code } or { error }. */
function welcome(socket: Socket) {
  let room: Room | undefined, id = '';
  const allow = limiter(40, 200);
  const ask = (event: string, cost: number, answer: (data: Record<string, unknown>) => object) =>
    socket.on(event, (data: unknown, reply: unknown) => {
      if (typeof reply !== 'function') return;
      if (!allow(cost)) return void reply({ error: 'That was too fast. Wait a moment and try again.' });
      try {
        reply(answer(data && typeof data === 'object' ? (data as Record<string, unknown>) : {}));
      } catch (e) {
        if (!(e instanceof Refused)) console.error(`"${event}" failed:`, e);
        reply({ error: e instanceof Refused ? e.message : 'Something went wrong. Please try again.' });
      }
    });
  const enter = (next: Room, who: Record<string, unknown>) => {
    try {
      const seat = next.sit(socket, who);
      if (room !== next || id !== seat) room?.stand(socket, id, true); // one socket, one seat
      room = next;
      id = seat;
    } catch (e) {
      if (!next.game.players.length) next.close(); // nobody ever got into this new room
      throw e;
    }
    return { code: next.game.code };
  };

  ask('hi', 1, () => ({}));
  ask('rooms', 5, () => ({ rooms: [...rooms.values()].filter((r) => r.open).map((r) => r.info()).sort((a, b) => b.players - a.players).slice(0, 30) }));
  ask('create', 25, (who) => enter(openRoom(socket), who));
  ask('join', 10, (who) => {
    const next = rooms.get(String(who.code).toUpperCase());
    return next ? enter(next, who) : { error: 'No room has that code.', gone: true };
  });
  ask('quick', 25, (who) => { // the fullest public lobby, or a new one
    const next = [...rooms.values()].filter((r) => r.open).sort((a, b) => b.game.players.length - a.game.players.length)[0] ?? openRoom(socket);
    if (!next.game.players.length) next.game.settings.open = 1;
    return enter(next, who);
  });
  socket.on('act', (type: unknown, data: unknown) => {
    if (typeof type === 'string' && allow() && room?.owns(socket, id)) guard(room, () => room!.game.handle(id, type, data));
  });
  socket.on('leave', () => room?.stand(socket, id, true));
  socket.on('disconnect', () => room?.stand(socket, id, false));
}

/** A bug in one room must not take the other rooms down with it. */
function guard(room: Room, work: () => void) {
  try {
    work();
  } catch (e) {
    console.error(`Room ${room.game.code} failed:`, e);
    room.close('Something went wrong in this room. Please open a new one.');
  }
}

/** Starts serving rooms, all moved forward by one clock. Returns a function that ends every room with a message. */
export function serveRooms(io: Server) {
  io.on('connection', welcome);
  let last = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(now - last, 250);
    last = now;
    for (const room of rooms.values()) guard(room, () => room.tick(dt));
  }, 1000 / TICK);
  return (message: string) => rooms.forEach((room) => room.close(message));
}
