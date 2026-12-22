import { randomInt } from 'node:crypto';
import { type Client, CloseCode, Room, ServerError } from '@colyseus/core';
import { KICKED, MOVED, TICK } from '../shared/constants.ts';
import { Game } from './game.ts';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so a code never spells a word
const MAX_ROOMS = 100;
const codes = new Set<string>();

/** Connects sockets to a Game. No rules live here. */
export class NightShift extends Room {
  autoDispose = false; // seats outlive sockets, so tick() closes the room once nobody is coming back
  maxMessagesPerSecond = 300; // normal play sends about 35, and a stalled connection delivers late ones together
  game!: Game;
  private links = new Map<string, { client: Client; sent: string; at: number }>();
  private empty = 0;

  onCreate() {
    if (codes.size >= MAX_ROOMS) throw new ServerError(503, 'The server is full. Try again later.');
    do this.roomId = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    while (codes.has(this.roomId));
    codes.add(this.roomId);
    this.game = new Game(this.roomId);
    this.onMessage('*', (client, type, data) => {
      if (type === 'ping') client.send('pong');
      else if (this.links.get(client.userData)?.client === client) this.game.handle(client.userData, type, data);
    });
    this.setTimestep((dt) => this.tick(dt), 1000 / TICK);
  }

  onJoin(client: Client, options: unknown) {
    const who = (options ?? {}) as Record<string, unknown>;
    let id: string;
    try {
      id = this.game.join(who);
    } catch (e) {
      throw new ServerError(400, (e as Error).message);
    }
    const old = this.links.get(id), at = Number(who.at) || 0;
    // While an iPad's Wi-Fi wakes up, attempts it has given up on can arrive after the one that worked.
    if (old && at < old.at) throw new ServerError(400, 'A newer connection is open.');
    client.userData = id;
    this.links.set(id, { client, sent: '', at });
    old?.client.leave(MOVED);
  }

  onLeave(client: Client, code: number) {
    if (this.links.get(client.userData)?.client !== client) return; // kicked, or already back on a newer connection
    this.links.delete(client.userData);
    if (code === CloseCode.CONSENTED) this.game.leave(client.userData);
    else this.game.drop(client.userData);
  }

  onDispose() {
    codes.delete(this.roomId);
  }

  /** Without this, an error in one room's timer would stop the whole server. */
  onUncaughtException(error: Error, where: string) {
    if (error.cause instanceof ServerError) return; // a refused join, already explained to the player
    console.error(`Room ${this.roomId} failed in ${where}:`, error.cause); // only the cause: the wrapper holds seat keys
  }

  private tick(dt: number) {
    const { game } = this;
    game.tick(dt);
    for (const [id, link] of this.links) {
      const p = game.get(id);
      if (!p || p.gone) {
        this.links.delete(id);
        link.client.leave(KICKED);
        continue;
      }
      const view = game.viewFor(p), text = JSON.stringify(view);
      if (text !== link.sent) {
        link.sent = text;
        link.client.send('view', [Math.round(game.now), view]);
      }
      if (game.phase !== 'lobby') link.client.send('snap', game.snapFor(p));
    }
    this.empty = game.players.some((p) => !p.bot && !p.gone) ? 0 : this.empty + dt;
    if (this.empty > 20_000) this.disconnect();
  }
}
