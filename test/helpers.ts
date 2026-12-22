import { type ChildProcess, spawn } from 'node:child_process';
import { Client, type Room } from '@colyseus/sdk';
import { Game, type Player } from '../server/game.ts';
import { REVEAL_TIME } from '../shared/constants.ts';
import type { Snap, View } from '../shared/types.ts';

/** Starts the real server in its own process and waits until it answers. */
export async function startServer(): Promise<{ url: string; proc: ChildProcess }> {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ['server/index.ts'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((resolve, reject) => {
    proc.stdout!.on('data', (d) => String(d).includes('is running') && resolve());
    proc.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
  return { url: `http://localhost:${port}`, proc };
}

/** Runs the real server inside this process, so a test can stage a scene through the room's Game. */
export async function hostServer() {
  process.env.PORT = String(20000 + Math.floor(Math.random() * 20000));
  await import('../server/index.ts');
  const { matchMaker } = await import('@colyseus/core');
  const room = (code: string) => matchMaker.getLocalRoomById(code) as unknown as { game: Game; maxMessagesPerSecond: number; tick(dt: number): void };
  return {
    url: `http://localhost:${process.env.PORT}`,
    game: (code: string) => room(code).game,
    /** Lets a room live through a tenth of a second right now, sending everything it normally would. */
    async hurry(code: string) {
      room(code).maxMessagesPerSecond = Infinity; // it counts real seconds
      for (let i = 0; i < 3; i++) room(code).tick(1000 / 30);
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
  room!: Room;
  view!: View;
  snap!: Snap;
  frames: string[] = [];
  closed = 0;
  at = 0; // when this attempt to connect began
  key: string;
  constructor(key = Math.random().toString(36).slice(2).padEnd(16, 'x')) {
    this.key = key;
  }
  async enter(url: string, code: string, name: string, color = 0, hat = 0) {
    const me = { key: this.key, name, color, hat, at: this.at }, client = new Client(url);
    this.room = await (code ? client.joinById(code, me) : client.create('night', me));
    this.room.reconnection.enabled = false;
    this.closed = 0;
    this.room.onMessage('*', (type, data) => {
      this.frames.push(JSON.stringify([type, data]));
      if (type === 'view') this.view = (data as [number, View])[1];
      if (type === 'snap') this.snap = data as Snap;
    });
    this.room.onLeave((c) => (this.closed = c));
    await until(() => this.view, 'the first view');
    return this;
  }
  /** What everyone sees about the player with this name. */
  see(name: string) {
    return this.view.players.find((p) => p.name === name);
  }
}

/** A room with `n` human players, for tests that need no network. */
export function lobby(n: number) {
  const game = new Game('TEST');
  const ids = Array.from({ length: n }, (_, i) => game.join({ key: `key-of-player-${i}-xxx`, name: `P${i}`, color: i, hat: i }));
  return { game, p: ids.map((id) => game.get(id)!) as Player[] };
}

/** Lets game time pass in normal ticks. */
export function run(game: Game, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 30); i++) game.tick(1000 / 30);
}

/** Starts a round with player 0 as the only saboteur (and 1 too, if asked), everyone far apart. */
export function round(n = 4, saboteurs = 1) {
  const { game, p } = lobby(n);
  game.handle(p[0].id, 'start', 0);
  p.forEach((q, i) => (q.role = i < saboteurs ? 'saboteur' : 'worker'));
  run(game, REVEAL_TIME + 0.1);
  p.forEach((q, i) => Object.assign(q, { x: 18 + i * 3, y: i % 2 ? 11 : 28 }));
  const near = (a: Player, b: Player, d = 0.9) => Object.assign(a, { x: b.x + d, y: b.y });
  return { game, p, near };
}
