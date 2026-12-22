import { randomInt } from 'node:crypto';
import { COLORS, HATS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, RECONNECT_TIME, SETTINGS, TICK } from '../shared/constants.ts';
import { seat } from '../shared/map.ts';
import { canSee, sightOf, step } from '../shared/move.ts';
import type { Phase, Settings, Snap, View } from '../shared/types.ts';

const BURST = 10; // movement steps a player may catch up on after a network hiccup

export interface Player {
  id: string; key: string; name: string; color: number; hat: number; bot: boolean;
  connected: boolean; awayUntil: number; gone: boolean;
  x: number; y: number; inputs: number[][]; ack: number; budget: number;
}

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Player text: no control or direction-changing characters, single spaces, cut to `max` characters. */
const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? [...text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '';

/** All the rules of one room. Knows nothing about sockets, so tests can run it as fast as they like. */
export class Game {
  code: string;
  now = 0; // milliseconds since the room opened
  phase: Phase = 'lobby';
  endsAt = 0;
  host = '';
  players: Player[] = [];
  settings = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.def])) as unknown as Settings;
  private count = 0;

  constructor(code: string) {
    this.code = code;
  }

  get(id: string) {
    return this.players.find((p) => p.id === id);
  }

  /** Adds a player, or gives a returning one their seat back. Throws a message the player can read. */
  join(who: { key?: unknown; name?: unknown; color?: unknown; hat?: unknown }): string {
    if (typeof who.key !== 'string' || who.key.length < 16 || who.key.length > 64) throw new Error('Please reload the page.');
    const back = this.players.find((p) => p.key === who.key && !p.gone);
    if (back) {
      back.connected = true;
      return back.id;
    }
    if (this.phase !== 'lobby') throw new Error('A round is running. Try again when it ends.');
    if (this.players.length >= MAX_PLAYERS) throw new Error('This room is full.');
    const name = clean(who.name, NAME_MAX);
    if (!name) throw new Error('Pick a nickname first.');
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new Error('That nickname is taken in this room.');
    return this.add(who.key, name, who.color, who.hat, false).id;
  }

  private add(key: string, name: string, color: unknown, hat: unknown, bot: boolean) {
    const free = (field: 'color' | 'hat', wanted: unknown, n: number) => {
      const taken = this.players.map((p) => p[field]);
      return isInt(wanted, 0, n - 1) && !taken.includes(wanted) ? wanted : Array.from({ length: n }, (_, i) => i).find((i) => !taken.includes(i))!;
    };
    const p: Player = {
      id: `p${++this.count}`, key, name, bot,
      color: free('color', color, COLORS.length), hat: free('hat', hat, HATS.length),
      connected: true, awayUntil: 0, gone: false,
      x: 0, y: 0, inputs: [], ack: 0, budget: 0,
    };
    this.players.push(p);
    if (!this.host && !bot) this.host = p.id;
    return p;
  }

  /** The connection dropped: the seat stays reserved for a while. */
  drop(id: string) {
    const p = this.get(id);
    if (!p) return;
    p.connected = false;
    p.awayUntil = this.now + RECONNECT_TIME * 1000;
  }

  /** The player is gone for good, by choice or after being away too long. */
  leave(id: string) {
    const p = this.get(id);
    if (!p) return;
    p.connected = false;
    p.gone = true;
    if (this.phase === 'lobby') this.players = this.players.filter((q) => q !== p);
    if (this.host === id) {
      const humans = this.players.filter((q) => !q.bot && !q.gone);
      this.host = (humans.find((q) => q.connected) ?? humans[0])?.id ?? '';
    }
  }

  /** Every message a player can send. Anything malformed or not allowed right now is ignored. */
  handle(id: string, type: string | number, data: unknown) {
    const p = this.get(id);
    if (!p || p.gone) return;
    const lobby = this.phase === 'lobby', host = lobby && id === this.host;
    switch (type) {
      case 'move': {
        if (!Array.isArray(data) || data.length !== 3 || !isInt(data[0], 1, 2 ** 40) || !isInt(data[1], -100, 100) || !isInt(data[2], -100, 100)) return;
        if (data[0] <= (p.inputs.at(-1)?.[0] ?? p.ack)) return;
        p.inputs.push(data);
        if (p.inputs.length > TICK) p.ack = p.inputs.shift()![0];
        return;
      }
      case 'look': {
        if (!lobby || !Array.isArray(data)) return;
        const [color, hat] = data;
        const others = this.players.filter((q) => q !== p);
        if (isInt(color, 0, COLORS.length - 1) && !others.some((q) => q.color === color)) p.color = color;
        if (isInt(hat, 0, HATS.length - 1) && !others.some((q) => q.hat === hat)) p.hat = hat;
        return;
      }
      case 'setting': {
        if (!host || !Array.isArray(data) || typeof data[0] !== 'string' || !Object.hasOwn(SETTINGS, data[0]) || !Number.isFinite(data[1])) return;
        const key = data[0] as keyof Settings, { min, max, step } = SETTINGS[key];
        this.settings[key] = Math.min(max, Math.max(min, min + Math.round((data[1] - min) / step) * step));
        return;
      }
      case 'kick':
        if (host && data !== id && typeof data === 'string') this.leave(data);
        return;
      case 'start':
        if (host && this.players.length >= MIN_PLAYERS) this.start();
        return;
    }
  }

  private start() {
    this.players.forEach((p, i) => Object.assign(p, seat(i, this.players.length), { inputs: [] }));
    this.phase = 'play';
  }

  tick(dt: number) {
    this.now += dt;
    for (const p of [...this.players]) if (!p.connected && !p.gone && this.now >= p.awayUntil) this.leave(p.id);
    for (const p of this.players) this.walk(p, dt);
  }

  private walk(p: Player, dt: number) {
    p.budget = Math.min(p.budget + (dt * TICK) / 1000, BURST);
    while (p.inputs.length && p.budget >= 1) {
      const [seq, dx, dy] = p.inputs.shift()!;
      p.ack = seq;
      p.budget--;
      if (this.phase === 'play') step(p, dx / 100, dy / 100, this.settings.speed);
    }
  }

  /** Slow-changing data for one player. This and snapFor are the only ways game data leaves the server. */
  viewFor(v: Player): View {
    return {
      code: this.code, phase: this.phase, endsAt: this.endsAt, host: this.host, you: v.id, settings: this.settings,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, color: p.color, hat: p.hat, bot: p.bot, connected: p.connected, out: null,
      })),
    } as View;
  }

  /** Positions for one player, sent every tick. */
  snapFor(v: Player): Snap {
    const p: number[] = [], range = sightOf('worker', this.settings, null);
    this.players.forEach((o, i) => {
      if (o !== v && !o.gone && (this.phase !== 'play' || canSee(v, o, range))) p.push(i, Math.round(o.x * 100), Math.round(o.y * 100));
    });
    return { t: Math.round(this.now), ack: v.ack, x: v.x, y: v.y, p, b: [] };
  }
}

/** A fair shuffle nobody can predict from earlier results. */
export function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
