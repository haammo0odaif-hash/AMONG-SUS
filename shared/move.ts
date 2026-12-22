import { blocksSight, blocksWalk, type RoomId } from './map.ts';
import { DARK_SIGHT, RADIUS, SPEED, TICK } from './constants.ts';
import type { Role, Sabotage, Settings } from './types.ts';

/** One movement step. Server and client run this same code, so prediction matches exactly. */
export function step(p: { x: number; y: number }, dx: number, dy: number, speed: number, sealed?: RoomId | null) {
  const len = Math.max(1, Math.hypot(dx, dy));
  let x = p.x + (dx / len) * speed * (SPEED / TICK);
  let y = p.y + (dy / len) * speed * (SPEED / TICK);
  // Flat faces first, then corners, so walking along a wall doesn't snag on tile seams.
  for (const corners of [false, true]) {
    for (let ty = Math.floor(y - RADIUS); ty <= Math.floor(y + RADIUS); ty++) {
      for (let tx = Math.floor(x - RADIUS); tx <= Math.floor(x + RADIUS); tx++) {
        if (!blocksWalk(tx, ty, sealed)) continue;
        const ox = x - Math.min(Math.max(x, tx), tx + 1);
        const oy = y - Math.min(Math.max(y, ty), ty + 1);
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

/** Distance from (x, y) along a unit direction to the first wall, or `max`. */
export function ray(x: number, y: number, dx: number, dy: number, max: number, sealed?: RoomId | null): number {
  let tx = Math.floor(x), ty = Math.floor(y);
  const ix = dx ? Math.abs(1 / dx) : Infinity, iy = dy ? Math.abs(1 / dy) : Infinity;
  let nx = dx ? (dx > 0 ? tx + 1 - x : x - tx) * ix : Infinity;
  let ny = dy ? (dy > 0 ? ty + 1 - y : y - ty) * iy : Infinity;
  for (;;) {
    const d = Math.min(nx, ny);
    if (d >= max) return max;
    if (nx < ny) { tx += Math.sign(dx); nx += ix; } else { ty += Math.sign(dy); ny += iy; }
    if (blocksSight(tx, ty, sealed)) return d;
  }
}

/** True when b is in range of a and any part of b's body has a clear line. */
export function canSee(a: { x: number; y: number }, b: { x: number; y: number }, range: number, sealed?: RoomId | null): boolean {
  const vx = b.x - a.x, vy = b.y - a.y, d = Math.hypot(vx, vy);
  if (d > range) return false;
  if (d < 0.01) return true;
  for (const side of [0, 0.3, -0.3]) {
    const x = vx - (vy / d) * side, y = vy + (vx / d) * side, len = Math.hypot(x, y);
    if (ray(a.x, a.y, x / len, y / len, len, sealed) >= len) return true;
  }
  return false;
}

/** How far a living player sees, in tiles. */
export const sightOf = (role: Role, s: Settings, sabotage: Sabotage | null) =>
  role === 'saboteur' ? s.saboteurSight : sabotage?.kind === 'power' ? Math.min(DARK_SIGHT, s.workerSight) : s.workerSight;
