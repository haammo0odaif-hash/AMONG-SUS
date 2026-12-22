import { WRAP_RANGE } from '../shared/constants.ts';
import { blocksWalk, dist, type RoomId, STATIONS, W } from '../shared/map.ts';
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

  constructor(act: (type: string, data?: unknown) => void) {
    this.act = act;
  }

  tick(v: View, s: Snap) {
    if (v.phase !== 'play' || v.me.out) {
      this.plan = null;
      this.path = [];
      return;
    }
    if (s.t >= this.thinkAt) {
      this.thinkAt = s.t + between(150, 300);
      if (v.me.role === 'saboteur') this.hunt(v, s);
      if (!this.plan) this.nextJob(s);
    }
    this.follow(s);
  }

  /** Walks to a place, stays there a while, then does something. */
  private go(s: Snap, to: Spot, stay = 0, done = () => {}, start = () => {}) {
    const path = route(s, to);
    if (!path) return;
    this.path = path;
    this.plan = { stay, until: 0, start, done };
  }

  private follow(s: Snap) {
    const next = this.path[0], { plan } = this;
    if (next) {
      const d = dist(s, next);
      if (d < 0.3) this.path.shift();
      else this.act('move', [++this.seq, Math.round(((next.x - s.x) / d) * 100), Math.round(((next.y - s.y) / d) * 100)]);
    } else if (plan && !plan.until) {
      plan.until = s.t + plan.stay;
      plan.start();
    } else if (plan && s.t >= plan.until) {
      this.plan = null;
      plan.done();
    }
  }

  private nextJob(s: Snap) {
    this.go(s, pick(Object.values(STATIONS)), between(3000, 8000));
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
    this.nextJob(s);
  }
}
