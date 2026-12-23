import { type ChildProcess, spawn } from 'node:child_process';
import { io, type Socket } from 'socket.io-client';
import { Game, type Player } from '../server/game.ts';
import { equip } from '../server/roles.ts';
import { REVEAL_TIME } from '../shared/constants.ts';
import type { Look, Role, Snap, View } from '../shared/types.ts';

const freePort = () => String(20000 + Math.floor(Math.random() * 20000));

/** Starts the real server in its own process and waits until it answers. */
export async function startServer(env: Record<string, string> = {}): Promise<{ url: string; proc: ChildProcess }> {
  const port = freePort(), proc = spawn(process.execPath, ['server/index.ts'], { env: { ...process.env, PORT: port, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((resolve, reject) => {
    proc.stdout!.on('data', (d) => String(d).includes('is running') && resolve());
    proc.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
  return { url: `http://localhost:${port}`, proc };
}

/** Runs the real server inside this process, so a test can stage a scene through the room's Game. Its clock runs fast, unless `speed` says otherwise. */
export async function hostServer(speed = 50) {
  process.env.PORT = freePort();
  const real = performance.now.bind(performance);
  performance.now = () => real() * speed; // rate limits count these seconds
  await import('../server/index.ts');
  const { rooms } = await import('../server/rooms.ts');
  return {
    url: `http://localhost:${process.env.PORT}`,
    game: (code: string) => rooms.get(code)!.game,
    /** Lets a room live through a tenth of a second right now, sending everything it normally would. */
    async hurry(code: string) {
      for (let i = 0; i < 3; i++) rooms.get(code)?.tick(1000 / 30);
      await new Promise((r) => setImmediate(r));
    },
  };
}

export const until = async (check: () => unknown, what: string, ms = 5000) => {
  for (const end = Date.now() + ms; !check(); await new Promise((r) => setTimeout(r, 10))) {
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${what}`);
  }
};

/** A bare client over a real socket that remembers everything it was sent. */
export class Tester {
  socket!: Socket;
  view!: View;
  snap!: Snap;
  frames: string[] = [];
  closed = ''; // why the server hung up
  at = 0; // when this attempt to connect began
  key: string;
  constructor(key = Math.random().toString(36).slice(2).padEnd(16, 'x')) {
    this.key = key;
  }
  connect(url: string, transports = ['websocket']) {
    this.socket = io(url, { forceNew: true, reconnection: false, transports });
    this.closed = '';
    this.socket.onAny((type: string, ...data: unknown[]) => {
      this.frames.push(JSON.stringify([type, ...data]));
      if (type === 'view') this.view = data[1] as View;
      if (type === 'snap') this.snap = data[0] as Snap;
      if (type === 'closed') this.closed = data[0] as string;
    });
    return this;
  }
  ask(event: string, data: object = {}) {
    return this.socket.timeout(5000).emitWithAck(event, data);
  }
  /** Joins the room with this code, or opens one. */
  async enter(url: string, code: string, name: string, look: Partial<Look> = {}) {
    this.connect(url);
    const { error } = await this.ask(code ? 'join' : 'create', { code, key: this.key, name, look, at: this.at });
    if (error) throw new Error(error);
    await until(() => this.view, 'the first view');
    return this;
  }
  send(type: string, data: unknown = 0) {
    this.socket.emit('act', type, data);
  }
  /** What everyone sees about the player with this name. */
  see(name: string) {
    return this.view.players.find((p) => p.name === name);
  }
}

/** A room with `n` players who are ready, for tests that need no network. */
export function lobby(n: number) {
  const game = new Game('TESTER');
  const ids = Array.from({ length: n }, (_, i) => game.join({ key: `key-of-player-${i}-xxx`, name: `P${i}`, look: { color: i } }));
  for (const id of ids) game.handle(id, 'ready', true);
  return { game, p: ids.map((id) => game.get(id)!) as Player[] };
}

/** Lets game time pass in normal ticks. */
export function run(game: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 30); i++) game.tick(1000 / 30);
}

/** Places on the Spaceship, each in another room or hallway, with free floor to the right. */
const APART = [[10.5, 8.5], [36.5, 8.5], [50.5, 8.5], [7.5, 16.5], [17.5, 21.5], [38.5, 19.5], [55.5, 19.5], [12.5, 34.5], [26.5, 33.5], [48.5, 34.5], [12.5, 22.5], [31.5, 23.5], [52.5, 24.5], [20.5, 6.5], [43.5, 26.5]];
export const apart = (p: Player[]) => p.forEach((q, i) => Object.assign(q, { x: APART[i][0], y: APART[i][1] }));

/** Starts a round on the Spaceship with these roles (the first is an Impostor, everyone else a Crewmate), all far apart. */
export function round(n = 5, roles: Role[] = ['impostor']) {
  const { game, p } = lobby(n);
  game.handle(p[0].id, 'start', 0);
  p.forEach((q, i) => Object.assign(q, { role: roles[i] ?? 'crewmate' }, equip(roles[i] ?? 'crewmate')));
  game.angels = 0;
  run(game, REVEAL_TIME + 0.1);
  apart(p);
  const near = (a: Player, b: { x: number; y: number }, d = 0.9) => Object.assign(a, { x: b.x + d, y: b.y });
  /** Moves someone to a station, vent or other place by name. */
  const go = (a: Player, station: string) => Object.assign(a, game.level.stations[station]);
  const act = (a: Player, type: string, data: unknown = 0) => game.handle(a.id, type, data);
  /** The alien takes someone out, whatever the cooldown says. */
  const kill = (by: Player, target: Player) => {
    by.killAt = 0;
    near(by, target);
    act(by, 'kill', target.id);
  };
  return { game, p, near, go, act, kill };
}
