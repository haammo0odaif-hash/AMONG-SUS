import { PHRASES, REPORT_RANGE, SPEED, TICK, WRAP_RANGE } from '../shared/constants.ts';
import { blocksWalk, dist, ROOM_IDS, type RoomId, STATIONS, TUNNELS, VALVES, W } from '../shared/map.ts';
import type { Snap, View } from '../shared/types.ts';

type Spot = { x: number; y: number };

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Shortest walk between two places, as tile centers. Null when there is no way through. */
export function route(from: Spot, to: Spot, sealed?: RoomId | null): Spot[] | null {
  const tile = (s: Spot) => Math.floor(s.y) * W + Math.floor(s.x);
  const start = tile(from), end = tile(to), came = new Map<number, number>([[start, -1]]), queue = [start];
  const free = (x: number, y: number) => !blocksWalk(x, y, sealed);
  for (const at of queue) {
    if (at === end) break;
    const x = at % W, y = Math.floor(at / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = at + dy * W + dx;
      if (came.has(next) || !free(x + dx, y + dy) || !free(x + dx, y) || !free(x, y + dy)) continue;
      came.set(next, at);
      queue.push(next);
    }
  }
  if (!came.has(end)) return null;
  const path: Spot[] = [];
  for (let at = end; at !== start; at = came.get(at)!) path.unshift({ x: (at % W) + 0.5, y: Math.floor(at / W) + 0.5 });
  return path;
}

/** Plays like a person would: it only gets the view and snapshot that a player in its seat would be sent. */
export class Bot {
  private act: (type: string, data?: unknown) => void;
  private seq = 0;
  private path: Spot[] = [];
  private plan: { stay: number; until: number; start: () => void; done: () => void } | null = null;
  private thinkAt = 0;
  private restUntil = 0;
  private seen = new Map<string, Spot & { t: number }>(); // where it last saw each player
  private suspect = '';
  private sayAt = 0;
  private voteAt = 0;
  private sealed: RoomId | null = null;
  private valve = -1; // the valve it is going for, or holding

  constructor(act: (type: string, data?: unknown) => void) {
    this.act = act;
  }

  /** Called ten times a second. */
  tick(v: View, s: Snap) {
    this.sealed = v.sabotage?.kind === 'shutters' ? v.sabotage.room : null;
    if (v.phase !== 'play') {
      this.plan = null;
      this.path = [];
      this.seen.clear();
      if (!v.me.out) this.meet(v, s);
      return;
    }
    this.sayAt = this.voteAt = 0;
    if (s.t >= this.thinkAt) {
      this.thinkAt = s.t + between(150, 300);
      if (!v.me.out) this.watch(v, s);
      if (!v.me.out && v.me.role === 'worker') this.turnValve(v, s);
      if (!v.me.out && v.me.role === 'saboteur') {
        this.hunt(v, s);
        this.scheme(v, s);
      }
      if (!this.plan && s.t >= this.restUntil) this.nextJob(v, s);
    }
    this.follow(v, s);
  }

  /** Walks to a place, stays there a while, then does something. */
  private go(s: Snap, to: Spot, stay = 0, done = () => {}, start = () => {}) {
    const path = route(s, to, this.sealed);
    if (!path) return;
    this.path = path;
    this.plan = { stay, until: 0, start, done };
  }

  private follow(v: View, s: Snap) {
    while (this.path.length && dist(s, this.path[0]) < 0.3) this.path.shift();
    const next = this.path[0], { plan } = this;
    if (next) {
      const d = dist(s, next), stride = (v.settings.speed * SPEED) / TICK;
      const move = [Math.round(((next.x - s.x) / d) * 100), Math.round(((next.y - s.y) / d) * 100)];
      for (let i = Math.min(3, Math.ceil(d / stride)); i > 0; i--) this.act('move', [++this.seq, ...move]); // steps until the next call
    } else if (plan && !plan.until) {
      plan.until = s.t + plan.stay;
      plan.start();
    } else if (plan && s.t >= plan.until) {
      this.plan = null;
      plan.done();
      this.restUntil = s.t + between(1000, 6000); // looks around before the next thing, like a person
    }
  }

  /** Remembers who is around, and goes to report any wrapped worker in sight. */
  private watch(v: View, s: Snap) {
    for (let i = 0; i < s.p.length; i += 3) this.seen.set(v.players[s.p[i]].id, { x: s.p[i + 1] / 100, y: s.p[i + 2] / 100, t: s.t });
    if (!s.b.length || v.me.role === 'saboteur') return;
    const body = { x: s.b[1] / 100, y: s.b[2] / 100 };
    this.suspect = [...this.seen].find(([, at]) => s.t - at.t < 12_000 && dist(at, body) < 5)?.[0] ?? '';
    if (dist(s, body) <= REPORT_RANGE) this.act('report');
    else this.go(s, body);
  }

  /** Says a line or two, then votes: for its own suspect, for someone named in the chat, now and then for anyone, otherwise nobody. */
  private meet(v: View, s: Snap) {
    this.sayAt ||= s.t + between(2000, 12_000);
    if (s.t > this.sayAt && v.phase === 'discuss') {
      this.sayAt = s.t + between(12_000, 40_000);
      this.act('chat', pick(PHRASES));
    }
    if (v.phase !== 'vote') return;
    this.voteAt ||= s.t + between(1500, 9000);
    if (s.t < this.voteAt || v.meeting!.voted.includes(v.you)) return;
    const others = v.players.filter((p) => !p.out && p.id !== v.you && !v.me.mates.includes(p.id)).map((p) => p.id);
    const named = v.players.find((p) => others.includes(p.id) && v.chat.some(({ text }) => text.toLowerCase().includes(p.name.toLowerCase())))?.id;
    this.act('vote', others.includes(this.suspect) ? this.suspect : named ?? (Math.random() < 0.3 ? pick(others) : 'skip'));
    this.suspect = '';
  }

  /** When the boiler overloads, runs to a valve and holds it, or takes the other one if somebody is already there. */
  private turnValve(v: View, s: Snap) {
    if (v.sabotage?.kind !== 'boiler') {
      if (this.valve >= 0) this.plan = null;
      this.valve = -1;
      return;
    }
    const { held } = v.sabotage, mine = this.valve >= 0 && !!this.plan?.until;
    let want = this.valve >= 0 ? this.valve : v.players.filter((p) => !p.out).findIndex((p) => p.id === v.you) % 2;
    if (!mine && held[want]) want = 1 - want;
    if (want === this.valve && this.plan) return;
    this.valve = want;
    this.go(s, STATIONS[VALVES[want]], 60_000, () => {}, () => this.act('valve', want));
  }

  /** Breaks something now and then. */
  private scheme(v: View, s: Snap) {
    if (v.sabotage || s.t < v.me.sabotageAt || Math.random() > 0.02) return;
    this.act('sabotage', pick([['power'], ['boiler'], ['shutters', pick(ROOM_IDS)]]));
  }

  /** Does an unfinished job, or wanders about when there is none. */
  private nextJob(v: View, s: Snap) {
    if (v.sabotage?.kind === 'power' && v.me.role === 'worker' && !v.me.out) return this.go(s, STATIONS.breaker, 2500, () => this.act('fix'));
    const todo = v.me.jobs.flatMap((job, i) => (job.step < job.at.length ? [i] : [])), time = between(7000, 15_000);
    if (!todo.length) return v.me.out ? undefined : this.go(s, pick(Object.values(STATIONS)), time / 2);
    const i = pick(todo), job = v.me.jobs[i], work = [time, () => this.act('jobDone', i), () => this.act('job', i)] as const;
    if (v.me.out) {
      this.path = [];
      this.plan = { stay: work[0], until: 0, done: work[1], start: work[2] };
    } else this.go(s, STATIONS[job.at[job.step]], ...work);
  }

  /** Follows a worker who is alone, wraps them, and walks away. */
  private hunt(v: View, s: Snap) {
    if (s.t < v.me.tapeAt) return;
    const near: (Spot & { id: string })[] = [];
    for (let i = 0; i < s.p.length; i += 3) {
      const { id } = v.players[s.p[i]];
      if (!v.me.mates.includes(id)) near.push({ id, x: s.p[i + 1] / 100, y: s.p[i + 2] / 100 });
    }
    if (near.length !== 1) return; // nobody here, or a witness
    const [target] = near;
    if (dist(s, target) > WRAP_RANGE) return this.go(s, target);
    this.act('wrap', target.id);
    this.plan = null;
    const hatch = TUNNELS.flat().find((h) => dist(s, h) < 6);
    if (hatch && s.t >= v.me.tunnelAt) this.go(s, hatch, 0, () => this.act('tunnel'));
    else this.nextJob(v, s);
  }
}
