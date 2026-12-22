import { randomInt } from 'node:crypto';
import { COLORS, HATS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, RECONNECT_TIME, REVEAL_TIME, SETTINGS, TICK, WRAP_RANGE } from '../shared/constants.ts';
import { dist, seat } from '../shared/map.ts';
import { canSee, sightOf, step } from '../shared/move.ts';
import type { Out, Phase, Role, Settings, Snap, View } from '../shared/types.ts';
import { Bot } from './bots.ts';

const BURST = 10; // movement steps a player may catch up on after a network hiccup
const LAG = 0.5; // extra reach in tiles, because players act on what they saw a moment ago
const BOT_NAMES = ['Bolt', 'Widget', 'Sprocket', 'Pickle', 'Noodle', 'Biscuit', 'Gizmo', 'Pepper', 'Tinker', 'Waffle', 'Button', 'Crumpet'];

export interface Player {
  id: string; key: string; name: string; color: number; hat: number; bot: boolean;
  connected: boolean; awayUntil: number; gone: boolean;
  x: number; y: number; inputs: number[][]; ack: number; budget: number;
  role: Role; out: Out | null;
  announced: boolean; // living players have been told this player is out
  tapeAt: number;
}

/** What every player starts a round with. */
const fresh = () => ({ inputs: [] as number[][], role: 'worker' as Role, out: null as Out | null, announced: false, tapeAt: 0 });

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
  bodies: { id: string; x: number; y: number }[] = [];
  settings = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.def])) as unknown as Settings;
  private bots = new Map<string, Bot>();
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
      x: 0, y: 0, ack: 0, budget: 0, ...fresh(),
    };
    this.players.push(p);
    if (bot) this.bots.set(p.id, new Bot((type, data) => this.handle(p.id, type, data)));
    else if (!this.host) this.host = p.id;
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
    this.bots.delete(id);
    if (this.phase === 'lobby') this.players = this.players.filter((q) => q !== p);
    else if (!p.out) Object.assign(p, { out: 'left', announced: true });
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
    const active = this.phase === 'play' && !p.out;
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
      case 'bot':
        if (host && this.players.length < MAX_PLAYERS) this.add('', BOT_NAMES.find((n) => !this.players.some((q) => q.name === n))!, randomInt(COLORS.length), randomInt(HATS.length), true);
        return;
      case 'start':
        if (host && this.players.length >= MIN_PLAYERS) this.start();
        return;
      case 'wrap': {
        const target = this.players.find((q) => q.id === data);
        if (!active || p.role !== 'saboteur' || this.now < p.tapeAt || !target || target.out || target.role === 'saboteur') return;
        if (dist(p, target) > WRAP_RANGE + LAG || !canSee(p, target, WRAP_RANGE + LAG)) return;
        target.out = 'wrapped';
        this.bodies.push({ id: target.id, x: target.x, y: target.y });
        p.tapeAt = this.after(this.settings.tapeCooldown);
        return;
      }
    }
  }

  private after(seconds: number) {
    return this.now + seconds * 1000;
  }

  private enter(phase: Phase, seconds: number) {
    this.phase = phase;
    this.endsAt = seconds ? this.after(seconds) : 0;
  }

  private start() {
    const n = this.players.length;
    // Saboteurs win when they equal the workers, so they must start as a clear minority.
    const saboteurs = Math.min(this.settings.saboteurs || (n <= 6 ? 1 : 2), Math.ceil(n / 2) - 1);
    shuffle(this.players).forEach((p, i) => Object.assign(p, fresh(), { role: i < saboteurs ? 'saboteur' : 'worker' }));
    this.players.forEach((p, i) => Object.assign(p, seat(i, n)));
    this.bodies = [];
    this.enter('reveal', REVEAL_TIME);
  }

  /** Everyone walks again, with full cooldowns. */
  private play() {
    this.enter('play', 0);
    for (const p of this.players) p.tapeAt = p.role === 'saboteur' ? this.after(this.settings.tapeCooldown) : 0;
  }

  tick(dt: number) {
    this.now += dt;
    for (const p of [...this.players]) if (!p.connected && !p.gone && this.now >= p.awayUntil) this.leave(p.id);
    if (this.endsAt && this.now >= this.endsAt) this.play();
    if (this.phase !== 'lobby') for (const p of this.players) this.bots.get(p.id)?.tick(this.viewFor(p), this.snapFor(p));
    for (const p of this.players) this.walk(p, dt);
  }

  private walk(p: Player, dt: number) {
    p.budget = Math.min(p.budget + (dt * TICK) / 1000, BURST);
    while (p.inputs.length && p.budget >= 1) {
      const [seq, dx, dy] = p.inputs.shift()!;
      p.ack = seq;
      p.budget--;
      if (this.phase === 'play' && !p.out) step(p, dx / 100, dy / 100, this.settings.speed);
    }
  }

  /** Slow-changing data for one player. This and snapFor are the only ways game data leaves the server. */
  viewFor(v: Player): View {
    const saboteur = v.role === 'saboteur';
    return {
      code: this.code, phase: this.phase, endsAt: this.endsAt, host: this.host, you: v.id, settings: this.settings,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, color: p.color, hat: p.hat, bot: p.bot, connected: p.connected,
        out: p.announced || v.out || p === v ? p.out : null,
      })),
      me: {
        role: v.role, out: v.out,
        mates: saboteur ? this.players.filter((p) => p !== v && p.role === 'saboteur').map((p) => p.id) : [],
        tapeAt: v.tapeAt,
      },
    } as View;
  }

  /** Positions for one player, sent every tick: only what is in sight, or everything once they are out. */
  snapFor(v: Player): Snap {
    const all = this.phase !== 'play' || !!v.out, range = sightOf(v.role, this.settings, null);
    const pack = (list: { x: number; y: number; i: number }[]) =>
      list.filter((o) => all || canSee(v, o, range)).flatMap((o) => [o.i, Math.round(o.x * 100), Math.round(o.y * 100)]);
    return {
      t: Math.round(this.now), ack: v.ack, x: v.x, y: v.y,
      p: pack(this.players.flatMap((o, i) => (o === v || o.out ? [] : [{ x: o.x, y: o.y, i }]))),
      b: pack(this.bodies.map(({ id, x, y }) => ({ x, y, i: this.players.findIndex((p) => p.id === id) }))),
    };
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
