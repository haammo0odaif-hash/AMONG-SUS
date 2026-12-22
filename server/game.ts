import { randomInt } from 'node:crypto';
import {
  BOILER_TIME, BUZZER_RANGE, CHAT_MAX, COLORS, HATS, LAG, MAX_PLAYERS, MIN_JOB_TIME, MIN_PLAYERS, NAME_MAX, RECONNECT_TIME, REPORT_RANGE, RESULT_TIME, REVEAL_TIME, SETTINGS,
  SHUTTER_TIME, TICK, TUNNEL_COOLDOWN, USE_RANGE, WRAP_RANGE,
} from '../shared/constants.ts';
import { blocksWalk, dist, HALLS, inRect, JOBS, ROOM_IDS, type RoomId, seat, type StationId, STATIONS, TUNNELS, VALVES } from '../shared/map.ts';
import { canSee, sightOf, step } from '../shared/move.ts';
import type { ChatLine, Job, JobType, Out, Over, Phase, Role, Sabotage, Settings, Snap, View } from '../shared/types.ts';
import { Bot } from './bots.ts';

const BURST = 10; // movement steps a player may catch up on after a network hiccup
const CHAT_KEPT = 40; // lines each group of readers can scroll back through
const BOT_NAMES = ['Bolt', 'Widget', 'Sprocket', 'Pickle', 'Noodle', 'Biscuit', 'Gizmo', 'Pepper', 'Tinker', 'Waffle', 'Button', 'Crumpet'];

export interface Player {
  id: string; key: string; name: string; color: number; hat: number; bot: boolean;
  connected: boolean; awayUntil: number; gone: boolean;
  x: number; y: number; inputs: number[][]; ack: number; budget: number;
  role: Role; out: Out | null;
  announced: boolean; // living players have been told this player is out
  jobs: Job[]; openJob: number; openedAt: number;
  tapeAt: number; tunnelAt: number; buzzed: boolean; vote: string | null; chatAt: number;
  watching: number | null; // the corridor on this player's security screen
  valve: number; // which boiler valve they are holding, or -1
  seesOver: boolean; // still looking at the last round's ending
}

/** What every player starts a round with. */
const fresh = () => ({
  inputs: [] as number[][], role: 'worker' as Role, out: null as Out | null, announced: false,
  jobs: [] as Job[], openJob: -1, openedAt: 0, tapeAt: 0, tunnelAt: 0, buzzed: false, vote: null as string | null, chatAt: 0,
  watching: null as number | null, valve: -1, seesOver: false,
});

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Player text: no control or direction-changing characters, single spaces, cut to `max` characters. */
const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? [...text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '';

/** What a nickname looks like: differences in case or in invisible characters do not make it another one. */
const look = (name: string) => name.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').toLowerCase();

/** All the rules of one room. Knows nothing about sockets, so tests can run it as fast as they like. */
export class Game {
  code: string;
  now = 0; // milliseconds since the room opened
  phase: Phase = 'lobby';
  endsAt = 0;
  host = '';
  players: Player[] = [];
  bodies: { id: string; x: number; y: number }[] = [];
  meeting: { caller: string; body: string | null; news: string[] } | null = null;
  verdict: ReturnType<typeof tally> | null = null;
  chat: ChatLine[] = [];
  over: Over | null = null;
  sabotage: Sabotage | null = null;
  sabotageAt = 0; // when the saboteurs may break something again
  settings = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.def])) as unknown as Settings;
  private bots = new Map<string, Bot>();
  private count = 0;
  private ticks = 0;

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
    if (this.phase !== 'lobby') throw new Error(this.players.some((p) => p.key === who.key) ? 'You were away too long, so this round went on without you. Join again when it ends.' : 'A round is running. Try again when it ends.');
    if (this.players.length >= MAX_PLAYERS) throw new Error('This room is full.');
    const name = clean(who.name, NAME_MAX);
    if (!look(name)) throw new Error('Pick a nickname first.');
    if (this.players.some((p) => look(p.name) === look(name))) throw new Error('That nickname is taken in this room.');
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
    p.valve = -1;
    p.awayUntil = this.now + RECONNECT_TIME * 1000;
  }

  /** The player is gone for good, by choice or after being away too long. */
  leave(id: string) {
    const p = this.get(id);
    if (!p) return;
    p.connected = false;
    p.gone = true;
    p.valve = -1;
    this.bots.delete(id);
    if (this.phase === 'lobby') this.players = this.players.filter((q) => q !== p);
    else if (!p.out) Object.assign(p, { out: 'left', announced: true });
    if (this.host === id) {
      const humans = this.players.filter((q) => !q.bot && !q.gone);
      this.host = (humans.find((q) => q.connected) ?? humans[0])?.id ?? '';
    }
    this.checkWin();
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
        if (host && this.players.length < MAX_PLAYERS) this.add('', BOT_NAMES.find((n) => !this.players.some((q) => look(q.name) === look(n)))!, randomInt(COLORS.length), randomInt(HATS.length), true);
        return;
      case 'start':
        if (host && this.players.length >= MIN_PLAYERS) this.start();
        return;
      case 'wrap': {
        const target = this.players.find((q) => q.id === data);
        if (!active || p.role !== 'saboteur' || this.now < p.tapeAt || !target || target.out || target.role === 'saboteur') return;
        if (dist(p, target) > WRAP_RANGE + LAG || !canSee(p, target, WRAP_RANGE + LAG, this.sealed)) return;
        Object.assign(target, { out: 'wrapped', watching: null, valve: -1 });
        this.bodies.push({ id: target.id, x: target.x, y: target.y });
        p.tapeAt = this.after(this.settings.tapeCooldown);
        this.checkWin();
        return;
      }
      case 'job': // opens a job by its place in the player's list, or -1 to leave it
        p.openJob = isInt(data, 0, p.jobs.length - 1) && this.canDo(p, p.jobs[data]) ? data : -1;
        p.openedAt = this.now;
        if (p.openJob >= 0) this.halt(p);
        return;
      case 'jobDone': {
        const job = p.jobs[p.openJob];
        if (!job || data !== p.openJob || !this.canDo(p, job) || this.now - p.openedAt < MIN_JOB_TIME * 1000) return;
        job.step++;
        p.openJob = -1;
        this.checkWin();
        return;
      }
      case 'sabotage': {
        if (!active || p.role !== 'saboteur' || this.sabotage || this.now < this.sabotageAt || !Array.isArray(data)) return;
        const [kind, room] = data;
        if (kind === 'power') this.sabotage = { kind };
        else if (kind === 'boiler') this.sabotage = { kind, endsAt: this.after(BOILER_TIME), held: [false, false] };
        else if (kind === 'shutters' && ROOM_IDS.includes(room)) this.shut(room);
        return;
      }
      case 'fix':
        if (active && this.sabotage?.kind === 'power' && dist(p, STATIONS.breaker) <= USE_RANGE + LAG) this.calm();
        return;
      case 'valve': // holds one of the two valves, or lets go with -1
        p.valve = active && this.sabotage?.kind === 'boiler' && isInt(data, 0, 1) && dist(p, STATIONS[VALVES[data]]) <= USE_RANGE + LAG ? data : -1;
        if (p.valve >= 0) this.halt(p);
        return;
      case 'watch': // turns the security screen to a corridor, or off with null
        p.watching = active && isInt(data, 0, HALLS.length - 1) && dist(p, STATIONS.console) <= USE_RANGE + LAG ? data : null;
        if (p.watching !== null) this.halt(p);
        return;
      case 'tunnel': {
        if (!active || p.role !== 'saboteur' || this.now < p.tunnelAt) return;
        const [from, to] = [...TUNNELS, ...TUNNELS.map(([a, b]) => [b, a])].sort((a, b) => dist(p, a[0]) - dist(p, b[0]))[0];
        if (dist(p, from) > USE_RANGE + LAG) return;
        this.halt(p);
        Object.assign(p, { x: to.x, y: to.y, tunnelAt: this.after(TUNNEL_COOLDOWN) });
        return;
      }
      case 'again':
        p.seesOver = false;
        return;
      case 'report': {
        const body = active && this.bodies.find((b) => dist(p, b) <= REPORT_RANGE + LAG && canSee(p, b, REPORT_RANGE + LAG, this.sealed));
        if (body) this.meet(p, body.id);
        return;
      }
      case 'buzz':
        if (!active || p.buzzed || this.sabotage || dist(p, STATIONS.buzzer) > BUZZER_RANGE + LAG) return;
        p.buzzed = true;
        this.meet(p, null);
        return;
      case 'vote':
        if (this.phase === 'vote' && !p.out && !p.vote && (data === 'skip' || this.players.some((q) => q.id === data && !q.out))) p.vote = data as string;
        return;
      case 'chat': {
        const text = clean(data, CHAT_MAX), out = !!p.out;
        // The living talk only in meetings; players who are out talk any time, to each other.
        if (!text || lobby || this.now < p.chatAt || (!out && this.phase !== 'discuss' && this.phase !== 'vote')) return;
        p.chatAt = this.after(0.8); // iPads wait a full second, but messages can arrive closer together
        this.chat.push({ from: p.id, text, out });
        if (this.chat.filter((line) => line.out === out).length > CHAT_KEPT) this.chat.splice(this.chat.findIndex((line) => line.out === out), 1);
        return;
      }
    }
  }

  /** The room behind jammed shutters, if any. */
  private get sealed(): RoomId | null {
    return this.sabotage?.kind === 'shutters' ? this.sabotage.room : null;
  }

  /** Stops a player where they are: steps still waiting in the queue are skipped. */
  private halt(p: Player) {
    p.ack = p.inputs.at(-1)?.[0] ?? p.ack;
    p.inputs = [];
  }

  /** Drops the shutters of a room. Anyone standing in a doorway is moved to the nearest free tile. */
  private shut(room: RoomId) {
    this.sabotage = { kind: 'shutters', endsAt: this.after(SHUTTER_TIME), room };
    for (const p of this.players) {
      const x = Math.floor(p.x), y = Math.floor(p.y);
      if (!blocksWalk(x, y, room)) continue;
      const free: { x: number; y: number }[] = [];
      for (let ty = y - 2; ty <= y + 2; ty++) for (let tx = x - 2; tx <= x + 2; tx++) if (!blocksWalk(tx, ty, room)) free.push({ x: tx + 0.5, y: ty + 0.5 });
      const { x: nx, y: ny } = free.sort((a, b) => dist(p, a) - dist(p, b))[0];
      Object.assign(p, { x: nx, y: ny });
    }
  }

  /** The sabotage is over, and the saboteurs have to wait before the next one. */
  private calm() {
    this.sabotage = null;
    this.sabotageAt = this.after(this.settings.sabotageCooldown);
    for (const p of this.players) p.valve = -1;
  }

  /** Watches the valves and the clock of the running sabotage. */
  private trouble() {
    const s = this.sabotage;
    if (!s || s.kind === 'power') return;
    if (s.kind === 'boiler') {
      s.held = VALVES.map((_, i) => this.players.some((p) => p.valve === i));
      if (s.held.every(Boolean)) return this.calm();
    }
    if (this.now < s.endsAt) return;
    if (s.kind === 'boiler') this.end('saboteur', 'The boiler blew up.');
    else this.calm();
  }

  /** Working takes standing at the right machine; players who are out use a tablet instead. */
  private canDo(p: Player, job: Job) {
    return this.phase === 'play' && job.step < job.at.length && (!!p.out || dist(p, STATIONS[job.at[job.step]]) <= USE_RANGE + LAG);
  }

  /** Steps finished, steps in the whole order, and steps somebody is still here to do. Saboteurs' jobs are fake and never count. */
  private work() {
    let done = 0, all = 0, open = 0;
    for (const p of this.players) {
      for (const job of p.role === 'worker' ? p.jobs : []) {
        done += job.step;
        all += job.at.length;
        if (!p.gone) open += job.at.length - job.step;
      }
    }
    return { done, all, open };
  }

  /** Ends the round if somebody has won. */
  private checkWin() {
    if (this.phase === 'lobby') return;
    const living = this.players.filter((p) => !p.out), saboteurs = living.filter((p) => p.role === 'saboteur').length, { done, all, open } = this.work();
    if (!saboteurs) this.end('worker', 'Every saboteur is gone.');
    else if (saboteurs >= living.length - saboteurs) this.end('saboteur', 'There are not enough workers left to stop them.');
    else if (!open) this.end('worker', done < all ? 'Everyone still here has finished their jobs.' : 'The whole toy order is finished.');
  }

  /** Everyone goes back to the lobby, where each player first sees how it ended. */
  private end(winner: Role, why: string) {
    this.over = { winner, why, cast: this.players.map(({ name, color, hat, role }) => ({ name, color, hat, role })) };
    this.players = this.players.filter((p) => !p.gone);
    for (const p of this.players) Object.assign(p, fresh(), { seesOver: true });
    this.bodies = [];
    this.chat = [];
    this.meeting = this.verdict = this.sabotage = null;
    this.enter('lobby', 0);
  }

  private meet(caller: Player, body: string | null) {
    const news = this.players.filter((p) => p.out && !p.announced), living = this.players.filter((p) => !p.out);
    for (const p of news) p.announced = true;
    for (const p of this.players) {
      Object.assign(p, { vote: null, openJob: -1, watching: null, valve: -1 });
      this.halt(p);
    }
    this.sabotage = null;
    living.forEach((p, i) => Object.assign(p, seat(i, living.length)));
    this.meeting = { caller: caller.id, body, news: news.map((p) => p.id) };
    this.bodies = [];
    this.chat = this.chat.filter((line) => line.out);
    this.enter('discuss', this.settings.discussion);
  }

  private countVotes() {
    // Someone may have left since: neither their own vote nor votes for them count.
    this.verdict = tally(this.players.flatMap((p) => (p.vote && !p.out && !this.get(p.vote)?.out ? [p.vote] : [])));
    const removed = this.get(this.verdict.removed ?? '');
    if (removed) Object.assign(removed, { out: 'removed', announced: true });
    this.enter('result', RESULT_TIME);
  }

  /** The current phase ran out of time. */
  private next() {
    if (this.phase === 'discuss') this.enter('vote', this.settings.voting);
    else if (this.phase === 'vote') this.countVotes();
    else {
      this.play();
      this.checkWin(); // only now, so that everyone could see the result of the vote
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
    shuffle(this.players).forEach((p, i) => Object.assign(p, fresh(), { role: i < saboteurs ? 'saboteur' : 'worker', jobs: this.jobList() }));
    this.players.forEach((p, i) => Object.assign(p, seat(i, n)));
    this.bodies = [];
    this.chat = [];
    this.enter('reveal', REVEAL_TIME);
  }

  /** Different jobs, each at one of its places. */
  private jobList(): Job[] {
    const types = shuffle(Object.keys(JOBS) as JobType[]).slice(0, this.settings.jobs);
    return types.map((type) => ({ type, at: JOBS[type].at[randomInt(JOBS[type].at.length)] as StationId[], step: 0 }));
  }

  /** Everyone walks again, with full cooldowns. */
  private play() {
    this.meeting = this.verdict = null;
    this.enter('play', 0);
    this.sabotageAt = this.after(this.settings.sabotageCooldown);
    for (const p of this.players) if (p.role === 'saboteur') Object.assign(p, { tapeAt: this.after(this.settings.tapeCooldown), tunnelAt: this.after(TUNNEL_COOLDOWN) });
  }

  tick(dt: number) {
    this.now += dt;
    for (const p of [...this.players]) if (!p.connected && !p.gone && this.now >= p.awayUntil) this.leave(p.id);
    const voted = this.phase === 'vote' && this.players.every((p) => p.out || !p.connected || p.vote);
    if (voted || (this.endsAt && this.now >= this.endsAt)) this.next();
    if (this.phase !== 'lobby' && ++this.ticks % 3 === 0) for (const p of this.players) this.bots.get(p.id)?.tick(this.viewFor(p), this.snapFor(p));
    for (const p of this.players) this.walk(p, dt);
    this.trouble();
  }

  private walk(p: Player, dt: number) {
    p.budget = Math.min(p.budget + (dt * TICK) / 1000, BURST);
    while (p.inputs.length && p.budget >= 1) {
      const [seq, dx, dy] = p.inputs.shift()!;
      p.ack = seq;
      p.budget--;
      if (this.phase !== 'play' || p.out) continue;
      step(p, dx / 100, dy / 100, this.settings.speed, this.sealed);
      if (dx || dy) Object.assign(p, { watching: null, valve: -1 }); // walking away lets go of everything
    }
  }

  /** Slow-changing data for one player. This and snapFor are the only ways game data leaves the server. */
  viewFor(v: Player): View {
    const saboteur = v.role === 'saboteur', { done, all } = this.work();
    return {
      code: this.code, phase: this.phase, endsAt: this.endsAt, host: this.host, you: v.id, settings: this.settings,
      players: this.players.map((p) => ({
        id: p.id, name: p.name, color: p.color, hat: p.hat, bot: p.bot, connected: p.connected,
        out: p.announced || v.out || p === v ? p.out : null,
      })),
      progress: all ? done / all : 0, // does not move when someone leaves: that would tell whether they were a worker
      sabotage: this.sabotage,
      me: {
        role: v.role, out: v.out, jobs: v.jobs,
        mates: saboteur ? this.players.filter((p) => p !== v && p.role === 'saboteur').map((p) => p.id) : [],
        buzzed: v.buzzed, watching: v.watching,
        tapeAt: v.tapeAt, tunnelAt: v.tunnelAt, sabotageAt: saboteur ? this.sabotageAt : 0,
      },
      meeting: this.meeting && { ...this.meeting, voted: this.phase === 'vote' ? this.players.filter((p) => p.vote).map((p) => p.id) : [] },
      verdict: this.verdict && { ...this.verdict, role: this.settings.reveal ? this.get(this.verdict.removed ?? '')?.role ?? null : null },
      chat: this.chat.filter((line) => !line.out || v.out),
      over: v.seesOver ? this.over : null,
    };
  }

  /** Positions for one player, sent every tick: only what is in sight or on their security screen, or everything once they are out. */
  snapFor(v: Player): Snap {
    const all = this.phase !== 'play' || !!v.out, range = sightOf(v.role, this.settings, this.sabotage), hall = v.watching === null ? null : HALLS[v.watching].rect;
    const pack = (list: { x: number; y: number; i: number }[]) =>
      list.filter((o) => all || (hall ? inRect(o.x, o.y, hall) : canSee(v, o, range, this.sealed))).flatMap((o) => [o.i, Math.round(o.x * 100), Math.round(o.y * 100)]);
    return {
      t: Math.round(this.now), ack: v.ack, x: v.x, y: v.y,
      p: pack(this.players.flatMap((o, i) => (o === v || o.out ? [] : [{ x: o.x, y: o.y, i }]))),
      b: pack(this.bodies.map(({ id, x, y }) => ({ x, y, i: this.players.findIndex((p) => p.id === id) }))),
    };
  }
}

/**
 * Who the votes remove: whoever has the most, or nobody on a tie or when "skip" is on top.
 * Counts are ordered by size, then name, so their order never hints at who voted for whom.
 */
export function tally(votes: string[]): { removed: string | null; counts: [string, number][] } {
  const counts = new Map<string, number>();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), [first, second] = ranked;
  return { removed: first && first[0] !== 'skip' && first[1] !== second?.[1] ? first[0] : null, counts: ranked };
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
