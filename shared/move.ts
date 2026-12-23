import { FINAL_SPEED, FINAL_TIME, GHOST_SPEED, LIGHTS_OUT_SIGHT, RADIUS, type Settings, SPEED, TICK, teamOf } from './constants.ts';
import type { Level, Spot } from './level.ts';
import type { Hunt, Role, Sabotage } from './types.ts';

/** One movement step. The server and every iPad run this same code, so an iPad's guess of where it will be matches exactly. */
export function step(level: Level, p: Spot, dx: number, dy: number, speed: number, locked = 0) {
  const len = Math.max(1, Math.hypot(dx, dy));
  let x = p.x + (dx / len) * speed * (SPEED / TICK);
  let y = p.y + (dy / len) * speed * (SPEED / TICK);
  // Flat faces first, then corners, so walking along a wall doesn't snag on tile seams.
  for (const corners of [false, true]) {
    for (let ty = Math.floor(y - RADIUS); ty <= Math.floor(y + RADIUS); ty++) {
      for (let tx = Math.floor(x - RADIUS); tx <= Math.floor(x + RADIUS); tx++) {
        if (!level.blocksWalk(tx, ty, locked)) continue;
        // The nearest point of the wall. In a slanted corner that is on its face, which runs diagonally through the tile.
        const cut = level.slope(tx, ty), t = cut ? Math.min(0.5, Math.max(-0.5, ((x - tx - 0.5) * cut.x - (y - ty - 0.5) * cut.y) / 2)) : 0;
        const ox = x - (cut ? tx + 0.5 + t * cut.x : Math.min(Math.max(x, tx), tx + 1));
        const oy = y - (cut ? ty + 0.5 - t * cut.y : Math.min(Math.max(y, ty), ty + 1));
        if ((ox !== 0 && oy !== 0) !== corners) continue;
        const d = Math.hypot(ox, oy);
        if (d === 0 || d >= RADIUS) continue;
        x += (ox / d) * (RADIUS - d);
        y += (oy / d) * (RADIUS - d);
      }
    }
  }
  p.x = x;
  p.y = y;
}

/** Ghosts are a little faster and fly through walls. */
export function fly(level: Level, p: Spot, dx: number, dy: number, speed: number) {
  const len = Math.max(1, Math.hypot(dx, dy)), by = (speed * GHOST_SPEED * SPEED) / TICK / len;
  p.x = Math.min(level.w - 0.5, Math.max(0.5, p.x + dx * by));
  p.y = Math.min(level.h - 0.5, Math.max(0.5, p.y + dy * by));
}

/** Distance from (x, y) along a unit direction to the first wall, or `max`. */
export function ray(level: Level, x: number, y: number, dx: number, dy: number, max: number, locked = 0): number {
  let tx = Math.floor(x), ty = Math.floor(y), d = 0;
  const ix = dx ? Math.abs(1 / dx) : Infinity, iy = dy ? Math.abs(1 / dy) : Infinity;
  let nx = dx ? (dx > 0 ? tx + 1 - x : x - tx) * ix : Infinity;
  let ny = dy ? (dy > 0 ? ty + 1 - y : y - ty) * iy : Infinity;
  for (;;) {
    const out = Math.min(nx, ny), cut = level.slope(tx, ty); // `out` is where the ray leaves this tile
    if (cut) { // how far behind the slanted face the ray starts, and how much further it gets with every tile
      const deep = (x - tx - 0.5) * cut.x + (y - ty - 0.5) * cut.y, by = dx * cut.x + dy * cut.y;
      if (deep + by * d > 1e-9) return Math.min(max, d);
      if (deep + by * out > 1e-9) return Math.min(max, -deep / by);
    }
    if (out >= max) return max;
    if (nx < ny) { tx += Math.sign(dx); nx += ix; } else { ty += Math.sign(dy); ny += iy; }
    d = out;
    if (level.blocksSight(tx, ty, locked) && !level.slope(tx, ty)) return d;
  }
}

/** True when b is in range of a and any part of b's body has a clear line. */
export function canSee(level: Level, a: Spot, b: Spot, range: number, locked = 0): boolean {
  const vx = b.x - a.x, vy = b.y - a.y, d = Math.hypot(vx, vy);
  if (d > range) return false;
  if (d < 0.01) return true;
  for (const side of [0, 0.3, -0.3]) {
    const x = vx - (vy / d) * side, y = vy + (vx / d) * side, len = Math.hypot(x, y);
    if (ray(level, a.x, a.y, x / len, y / len, len, locked) >= len) return true;
  }
  return false;
}

/** How far a living player sees, in tiles. Only the crew is blinded when the lights go out. */
export const sightOf = (role: Role, s: Settings, sabotage: Sabotage | null) =>
  teamOf(role) === 'alien' ? s.alienSight : sabotage?.kind === 'lights' ? Math.min(LIGHTS_OUT_SIGHT, s.crewSight) : s.crewSight;

/** Walking speed. In Hide and Seek the seeker is quicker at the end, and may not move at all while the others hide. */
export function speedOf(id: string, s: Settings, hunt: Hunt | null, now: number) {
  if (hunt?.seeker !== id) return s.speed;
  return now < hunt.startsAt ? 0 : now > hunt.endsAt - FINAL_TIME * 1000 ? s.speed * FINAL_SPEED : s.speed;
}
