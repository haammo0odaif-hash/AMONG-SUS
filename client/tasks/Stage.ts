import { box, circle, GREEN, markup, type Part, STEEL, WHITE } from '../art.ts';
import { play as sound } from '../audio.ts';

export const WIDE = 800, TALL = 440;
const SVG = 'http://www.w3.org/2000/svg';

/** Something on the stage that can move. `stuck` means it is where it belongs. */
export interface Piece { el: SVGGElement; x: number; y: number; kind: string; stuck: boolean; to(x: number, y: number, glide?: boolean, turn?: number): void }
export interface Finger { x: number; y: number }

/** The machine front a mini-game is played on: an SVG of 800 x 440 units that every finger can touch. */
export class Stage {
  el = document.createElementNS(SVG, 'svg');
  open = true;
  private finish: () => void;

  constructor(finish: () => void) {
    this.finish = finish;
    this.el.setAttribute('viewBox', `0 0 ${WIDE} ${TALL}`);
    this.el.setAttribute('class', 'touch block w-full touch-none');
    this.put([[box(4, 4, WIDE - 8, TALL - 8, 26), '#2a3670'], [box(18, 18, WIDE - 36, TALL - 36, 16), '#101a54', null, 3], [circle(18, 18, 5) + circle(WIDE - 18, 18, 5) + circle(18, TALL - 18, 5) + circle(WIDE - 18, TALL - 18, 5), STEEL, null, 1.5]], 0, 0, 'back', 0);
  }

  /** Puts a group of shapes on the stage. */
  put(parts: readonly Part[], x: number, y: number, kind = '', edge = 2.4, line = 3.4): Piece {
    const el = this.el.appendChild(document.createElementNS(SVG, 'g'));
    el.innerHTML = markup(parts, edge, line); // our own drawings only
    el.dataset.kind = kind;
    const p: Piece = {
      el, x, y, kind, stuck: false,
      to(nx, ny, glide = false, turn = 0) {
        p.x = nx;
        p.y = ny;
        el.style.transition = glide ? 'transform .2s ease-out' : '';
        el.style.transform = `translate(${nx}px, ${ny}px)${turn ? ` rotate(${turn}deg)` : ''}`;
      },
    };
    p.to(x, y);
    return p;
  }

  /** A line whose shape changes while playing. */
  path(color: string, width: number) {
    const el = this.el.appendChild(document.createElementNS(SVG, 'path'));
    el.setAttribute('style', `fill:none;stroke:${color};stroke-width:${width};stroke-linecap:round;stroke-linejoin:round;pointer-events:none`);
    return el;
  }

  write(text: string, x: number, y: number, size = 24, parent: Element = this.el, color = WHITE) {
    const el = parent.appendChild(document.createElementNS(SVG, 'text'));
    el.textContent = text;
    for (const [k, v] of Object.entries({ x, y, 'font-size': size, 'font-weight': 600, fill: color, 'text-anchor': 'middle', 'dominant-baseline': 'central' })) el.setAttribute(k, String(v));
    el.style.pointerEvents = 'none';
    return el;
  }

  /** A bar that fills up. Returns the function that sets it, from 0 to 1. */
  meter(x: number, y: number, w: number, h: number, color = GREEN) {
    this.put([[box(0, 0, w, h, Math.min(w, h) / 2.4), '#0a1036']], x, y);
    const el = this.el.appendChild(document.createElementNS(SVG, 'rect')), up = h > w;
    const set = (full: number) => {
      const f = Math.max(0, Math.min(1, full)), size = (up ? h : w) - 10;
      for (const [k, v] of Object.entries({ x: x + 5, y: up ? y + 5 + size * (1 - f) : y + 5, width: up ? w - 10 : size * f, height: up ? size * f : h - 10, rx: Math.min(w, h) / 3.4, fill: color })) el.setAttribute(k, String(v));
    };
    el.style.pointerEvents = 'none';
    set(0);
    return set;
  }

  /** Where a finger is, in stage units. */
  spot(e: PointerEvent): Finger {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(this.el.getScreenCTM()!.inverse());
  }

  /** Follows one finger from the moment it lands on `el` until it lifts. Others are ignored meanwhile. */
  hold(el: SVGElement, on: { down?(at: Finger): boolean | void; move?(at: Finger): void; up?(at: Finger, lost: boolean): void }) {
    let finger: number | null = null;
    el.addEventListener('pointerdown', (e) => {
      if (finger !== null || !this.open || on.down?.(this.spot(e)) === false) return;
      finger = e.pointerId;
      el.setPointerCapture(finger);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === finger && this.open) on.move?.(this.spot(e)); });
    for (const type of ['pointerup', 'pointercancel'] as const) el.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      on.up?.(this.spot(e), type === 'pointercancel');
    });
  }

  tap(p: Piece, press: () => void) {
    p.el.style.cursor = 'pointer';
    p.el.addEventListener('pointerdown', () => { if (this.open && !p.stuck) press(); });
  }

  /** Lets a finger carry a piece. It stays where `fits` says so, otherwise it glides home. */
  drag(p: Piece, fits: (p: Piece) => boolean, moved = () => {}) {
    const home = { x: p.x, y: p.y };
    let dx = 0, dy = 0;
    p.el.style.cursor = 'grab';
    this.hold(p.el, {
      down: (at) => {
        if (p.stuck) return false;
        dx = p.x - at.x;
        dy = p.y - at.y;
        this.el.append(p.el); // on top of everything else
      },
      move: (at) => {
        p.to(at.x + dx, at.y + dy);
        moved();
      },
      up: (_, lost) => {
        p.stuck = !lost && fits(p);
        if (!p.stuck) p.to(home.x, home.y, true);
        sound(p.stuck ? 'snap' : 'wrong');
        moved();
      },
    });
  }

  /** Calls `frame` with the milliseconds since the last one, until the task is closed. */
  loop(frame: (ms: number) => void) {
    let last = performance.now();
    const run = (now: number) => {
      if (!this.open) return;
      frame(Math.min(now - last, 50));
      last = now;
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }

  done() {
    if (!this.open) return;
    this.open = false;
    const stamp = this.put([[box(-190, -52, 380, 104, 30), GREEN]], WIDE / 2, TALL / 2, 'done', 4, 5);
    this.write('Task complete!', 0, 2, 46, stamp.el);
    land(stamp);
    sound('done');
    this.finish();
  }
}

export const mix = <T>(list: readonly T[]) => [...list].map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
export const near = (p: Finger, x: number, y: number, d: number) => Math.hypot(p.x - x, p.y - y) < d;
/** Both start from where the piece already is, so it wiggles or lands in place. */
export const shake = (p: Piece) => {
  sound('wrong');
  p.el.animate([0, 6, -6, 0].map((turn) => ({ transform: `${p.el.style.transform} rotate(${turn}deg)` })), 260);
};
export const land = (p: Piece) => void p.el.animate([{ transform: `${p.el.style.transform} scale(1.6)`, opacity: 0 }, { transform: p.el.style.transform, opacity: 1 }], { duration: 160, easing: 'ease-in' });
/** Changes the color of one shape in a piece: shapes are painted after their outlines. */
export const tint = (p: Piece, color: string, fromEnd = 1) => p.el.firstElementChild!.children[p.el.firstElementChild!.children.length - fromEnd].setAttribute('fill', color);
