import { GHOST_SPEED, KILL_RANGES, PHRASES, REPORT_RANGE, SPEED, teamOf, TICK, TRACK_RANGE, VENT_RANGE } from '../shared/constants.ts';
import { dist, type Level, type Spot } from '../shared/level.ts';
import { LEVELS } from '../shared/maps/index.ts';
import type { Snap, View } from '../shared/types.ts';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Shortest walk between two places, as tile centers. Null when there is no way through. */
export function route(level: Level, from: Spot, to: Spot, locked = 0): Spot[] | null {
  const { w } = level, tile = (s: Spot) => Math.floor(s.y) * w + Math.floor(s.x);
  const start = tile(from), end = tile(to), came = new Map<number, number>([[start, -1]]), queue = [start];
  const free = (x: number, y: number) => !level.blocksWalk(x, y, locked);
  for (const at of queue) {
    if (at === end) break;
    const x = at % w, y = Math.floor(at / w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const next = at + dy * w + dx;
      if (came.has(next) || !free(x + dx, y + dy) || !free(x + dx, y) || !free(x, y + dy)) continue;
      came.set(next, at);
      queue.push(next);
    }
  }
  if (!came.has(end)) return null;
  const path: Spot[] = [];
  for (let at = end; at !== start; at = came.get(at)!) path.unshift({ x: (at % w) + 0.5, y: Math.floor(at / w) + 0.5 });
  return path;
}

/**
 * A stand-in for a person, for tests only: the game itself has no computer players.
 * It gets nothing but the view and snapshot that a player in its seat is sent.
 */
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
  private level = LEVELS[0];
  private locked = 0;
  private pad = -1; // the reactor pad it is going for, or holding

  constructor(act: (type: string, data?: unknown) => void) {
    this.act = act;
  }

  /** Called ten times a second. */
  tick(v: View, s: Snap) {
    this.level = LEVELS[v.settings.map];
    this.locked = this.level.lock(v.doors?.room);
    this.seq = Math.max(this.seq, s.ack);
    if (v.phase !== 'play') {
      this.plan = null;
      this.path = [];
      this.seen.clear();
      if (!v.me.out) this.meet(v, s);
      return;
    }
    this.sayAt = this.voteAt = 0;
    if (v.me.vent !== null) return this.crawl(v, s);
    if (s.t >= this.thinkAt) {
      this.thinkAt = s.t + between(150, 300);
      const alien = teamOf(v.me.role) === 'alien';
      this.useAbility(v, s);
      if (!v.me.out && !v.hunt) this.watch(v, s);
      if (!v.me.out && !alien) this.repair(v, s);
      if (!v.me.out && alien) {
        this.hunt(v, s);
        this.scheme(v, s);
      }
      if (!this.plan && s.t >= this.restUntil) this.nextTask(v, s);
    }
    this.follow(v, s);
  }

  /** Walks to a place, stays there a while, then does something. */
  private go(s: Snap, to: Spot, stay = 0, done = () => {}, start = () => {}) {
    const path = route(this.level, s, to, this.locked);
    if (!path) return;
    this.path = path;
    this.plan = { stay, until: 0, start, done };
  }

  private follow(v: View, s: Snap) {
    while (this.path.length && dist(s, this.path[0]) < 0.3) this.path.shift();
    const next = this.path[0], { plan } = this;
    if (next) {
      const d = dist(s, next), stride = (v.settings.speed * SPEED * (v.me.out ? GHOST_SPEED : 1)) / TICK;
      const move = [Math.round(((next.x - s.x) / d) * 100), Math.round(((next.y - s.y) / d) * 100)];
      const n = Math.min(3, Math.ceil(d / stride)); // steps until the next call
      this.act('move', [this.seq + 1, ...Array.from({ length: n }, () => move).flat()]);
      this.seq += n;
    } else if (plan && !plan.until) {
      plan.until = s.t + plan.stay;
      plan.start();
    } else if (plan && s.t >= plan.until) {
      this.plan = null;
      plan.done();
      this.restUntil = s.t + between(1000, 6000); // looks around before the next thing, like a person
    }
  }

  private others(v: View, s: Snap) {
    const list: (Spot & { id: string; out: boolean })[] = [];
    for (let i = 0; i < s.p.length; i += 4) list.push({ id: v.players[s.p[i]].id, x: s.p[i + 1] / 100, y: s.p[i + 2] / 100, out: (s.p[i + 3] & 8) > 0 });
    return list;
  }

  /** Remembers who is around, and goes to report any body in sight. */
  private watch(v: View, s: Snap) {
    for (const o of this.others(v, s)) this.seen.set(o.id, { x: o.x, y: o.y, t: s.t });
    if (!s.b.length || teamOf(v.me.role) === 'alien') return;
    const body = { x: s.b[1] / 100, y: s.b[2] / 100 };
    this.suspect = [...this.seen].find(([, at]) => s.t - at.t < 12_000 && dist(at, body) < 5)?.[0] ?? '';
    if (dist(s, body) > REPORT_RANGE) return this.go(s, body);
    if (v.me.role === 'detective') this.act('ability');
    this.act('report');
  }

  /** Says a line or two, then votes: for its own suspect, now and then for anyone, otherwise nobody. */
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
    this.act('vote', others.includes(this.suspect) ? this.suspect : Math.random() < 0.3 && others.length ? pick(others) : 'skip');
    this.suspect = '';
  }

  /** Runs to whatever is broken: the two reactor pads, an oxygen keypad, the lights or the radio. */
  private repair(v: View, s: Snap) {
    const { sabotage: broken } = v, turn = v.players.filter((p) => !p.out).findIndex((p) => p.id === v.you);
    if (broken?.kind !== 'reactor') {
      if (this.pad >= 0) this.plan = null;
      this.pad = -1;
    }
    if (broken?.kind === 'reactor') {
      const mine = this.pad >= 0 && !!this.plan?.until;
      let want = this.pad >= 0 ? this.pad : turn % 2;
      if (!mine && broken.ok[want]) want = 1 - want;
      if (want === this.pad && this.plan) return;
      this.pad = want;
      this.go(s, this.level.stations[['reactorA', 'reactorB'][want]], 60_000, () => {}, () => this.act('pad', want));
    } else if (broken?.kind === 'oxygen' && !this.plan?.until) {
      const i = broken.ok[turn % 2] ? 1 - (turn % 2) : turn % 2;
      this.go(s, this.level.stations[['oxygenA', 'oxygenB'][i]], 1500, () => this.act('code', [i, broken.code]));
    } else if ((broken?.kind === 'lights' || broken?.kind === 'comms') && !this.plan && turn < 3) {
      this.go(s, this.level.stations[broken.kind], 2500, () => this.act('repaired'), () => this.act('repair', broken.kind));
    }
  }

  /** Sabotages something now and then. */
  private scheme(v: View, s: Snap) {
    if (v.hunt || Math.random() > 0.03) return;
    if (!v.sabotage && s.t >= v.me.sabotageAt) this.act('sabotage', pick(['lights', 'reactor', 'oxygen', 'comms']));
    else if (!v.doors && s.t >= v.me.doorsAt) this.act('doors', pick(this.level.roomIds));
  }

  /** Uses whatever its role can do, whenever it can. */
  private useAbility(v: View, s: Snap) {
    const { role, abilityAt, abilityUntil, out } = v.me, around = this.others(v, s).filter((o) => !o.out);
    if (role === 'scientist' && !out) return v.me.panel ? this.act('panel', null) : v.me.battery > 0 && Math.random() < 0.03 ? this.act('panel', 'vitals') : undefined;
    if (role === 'engineer' && !out && s.t >= v.me.ventAt && this.level.vents.some((vent) => dist(s, vent) < VENT_RANGE)) return this.act('vent');
    if (s.t < abilityAt || s.t < abilityUntil || Math.random() > 0.2) return;
    if (role === 'guardian' && out && around.length) {
      const target = pick(around);
      this.path = [target];
      this.act('ability', target.id);
    } else if (out) return;
    else if (role === 'tracker') this.act('ability', around.find((o) => dist(o, s) < TRACK_RANGE)?.id);
    else if (role === 'shapeshifter') this.act('ability', pick(v.players.filter((p) => p.id !== v.you)).id);
    else if (role === 'phantom' && around.length) this.act('ability');
  }

  /** Does an unfinished task, or wanders about when there is none. */
  private nextTask(v: View, s: Snap) {
    const todo = v.me.tasks.flatMap((task, i) => (task.step < task.at.length ? [i] : [])), time = between(7000, 15_000), { stations } = this.level;
    const visit = (at: Spot, ...rest: [number, () => void, () => void]) => {
      if (!v.me.out) return this.go(s, at, ...rest);
      this.path = [at]; // ghosts fly straight there
      this.plan = { stay: rest[0], until: 0, done: rest[1], start: rest[2] };
    };
    if (todo.length && !(v.hunt?.seeker === v.you)) {
      const i = pick(todo), task = v.me.tasks[i];
      return visit(stations[task.at[task.step]], time, () => this.act('taskDone', i), () => this.act('task', i));
    }
    if (v.me.out) return;
    const id = pick(Object.keys(stations));
    visit(stations[id], time / 3, () => this.act('panel', null), () => this.act('panel', id));
  }

  /** Follows somebody who is alone, takes them out, and gets away, through a vent if one is close. */
  private hunt(v: View, s: Snap) {
    const near = this.others(v, s).filter((o) => !v.me.mates.includes(o.id)), [target] = near.sort((a, b) => dist(a, s) - dist(b, s));
    if (s.t < v.me.killAt - 3000 || !target || (near.length > 1 && !v.hunt)) return; // nobody here, or a witness
    if (dist(s, target) > KILL_RANGES[v.settings.killRange]) return this.go(s, target);
    if (s.t < v.me.killAt) return;
    this.act('kill', target.id);
    this.plan = null;
    const vent = v.hunt ? undefined : this.level.vents.find((h) => dist(s, h) < 6);
    if (vent) this.go(s, vent, 0, () => this.act('vent'));
    else this.nextTask(v, s);
  }

  /** Inside a vent: moves on to another one, then climbs out. */
  private crawl(v: View, s: Snap) {
    if (s.t < this.thinkAt) return;
    this.thinkAt = s.t + between(800, 2500);
    const { vents } = this.level, here = vents[v.me.vent!];
    if (Math.random() < 0.5) this.act('crawl', pick(vents.flatMap((vent, i) => (vent.net === here.net ? [i] : []))));
    else this.act('vent');
  }
}
