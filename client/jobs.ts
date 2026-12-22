import { JOBS } from '../shared/map.ts';
import type { Job, JobType } from '../shared/types.ts';
import { BLUE, box, circle, GREEN, ICONS, INK, KRAFT, PAPER, type Part, pieces, RED, shade, SKIN, STEEL, WOOD, YELLOW } from './art.ts';
import { play as sound } from './audio.ts';
import { closePopup, h, popup, svg } from './dom.ts';
import { send } from './net.ts';

const WIDE = 800, TALL = 440;
const TEAL = '#1f9e94', GRAPE = '#7d4bb0';

/** Something on the stage that can move. `stuck` means it is where it belongs. */
interface Piece { el: SVGGElement; x: number; y: number; kind: string; stuck: boolean; to(x: number, y: number, glide?: boolean): void }

/** The paper stage a mini-game is played on. */
class Stage {
  el = svg('', `0 0 ${WIDE} ${TALL}`, 'stage');
  open = true;
  private finish: () => void;

  constructor(finish: () => void) {
    this.finish = finish;
  }

  /** Puts a group of paper shapes on the stage. */
  put(parts: readonly Part[], x: number, y: number, kind = '', scale = 1, edge = 4): Piece {
    const el = this.el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
    el.innerHTML = pieces(parts, edge); // our own drawings only
    el.dataset.kind = kind;
    const p: Piece = {
      el, x, y, kind, stuck: false,
      to(nx, ny, glide = false) {
        p.x = nx;
        p.y = ny;
        el.style.transition = glide ? 'transform .2s ease-out' : '';
        el.style.transform = `translate(${nx}px, ${ny}px) scale(${scale})`;
      },
    };
    p.to(x, y);
    return p;
  }

  write(text: string, x: number, y: number, size = 24, parent: Element = this.el, color = INK) {
    const el = parent.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'text'));
    el.textContent = text;
    for (const [k, v] of Object.entries({ x, y, 'font-size': size, 'font-weight': 900, fill: color, 'text-anchor': 'middle', 'dominant-baseline': 'central' })) el.setAttribute(k, String(v));
    return el;
  }

  /** Where a finger is, in stage units. */
  spot(e: PointerEvent) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(this.el.getScreenCTM()!.inverse());
  }

  /** Lets a finger carry a piece. It stays where `fits` says so, otherwise it glides home. */
  drag(p: Piece, fits: (p: Piece) => boolean, moved = () => {}) {
    const home = { x: p.x, y: p.y };
    let finger: number | null = null, dx = 0, dy = 0;
    p.el.addEventListener('pointerdown', (e) => {
      if (finger !== null || p.stuck) return;
      finger = e.pointerId;
      p.el.setPointerCapture(finger);
      const at = this.spot(e);
      dx = p.x - at.x;
      dy = p.y - at.y;
    });
    p.el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== finger) return;
      const at = this.spot(e);
      p.to(at.x + dx, at.y + dy);
      moved();
    });
    for (const type of ['pointerup', 'pointercancel'] as const) p.el.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      p.stuck = type === 'pointerup' && fits(p);
      if (!p.stuck) p.to(home.x, home.y, true);
      sound(p.stuck ? 'snap' : 'wrong');
      moved();
    });
  }

  /** Calls `frame` with the milliseconds since the last one, until the job is closed. */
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
    const stamp = this.put([['M-150-52Q0-64 150-52Q158 0 150 52Q0 64-150 52Q-158 0-150-52Z', GREEN]], WIDE / 2, TALL / 2, '', 1, 7);
    this.write('Done!', 0, 2, 64, stamp.el, PAPER);
    land(stamp);
    sound('done');
    this.finish();
  }
}

const mix = <T>(list: readonly T[]) => [...list].map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const near = (p: { x: number; y: number }, x: number, y: number, d: number) => Math.hypot(p.x - x, p.y - y) < d;
/** Both start from where the piece already is, so it wiggles or lands in place. */
const shake = (p: Piece) => {
  sound('wrong');
  p.el.animate([0, 8, -8, 0].map((turn) => ({ transform: `${p.el.style.transform} rotate(${turn}deg)` })), 260);
};
const land = (p: Piece) => void p.el.animate([{ transform: `${p.el.style.transform} scale(1.7) rotate(-9deg)`, opacity: 0 }, { transform: p.el.style.transform, opacity: 1 }], { duration: 160, easing: 'ease-in' });

/** Pairs are told apart by a sign as well as a color. */
const SIGNS: Record<string, { d: string; color: string }> = {
  star: { d: 'M0-19L5.500-7L19-5.500L9 4L12 18L0 11L-12 18L-9 4L-19-5.500L-5.500-7Z', color: GRAPE },
  heart: { d: 'M0 17C-26-3-17-20-8-18C-3-17 0-13 0-9C0-13 3-17 8-18C17-20 26-3 0 17Z', color: RED },
  peak: { d: 'M0-18L18 15H-18Z', color: TEAL },
  square: { d: box(-14, -14, 28, 28), color: BLUE },
};
const KINDS = Object.keys(SIGNS);
const WHEEL: Part[] = [[circle(0, 0, 24), INK], [circle(0, 0, 13), YELLOW], [circle(0, 0, 4), INK]];
const GEAR: Part[] = [[Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return circle(Math.cos(a) * 20, Math.sin(a) * 20, 6); }).join('') + circle(0, 0, 19), STEEL], [circle(0, 0, 8), PAPER]];
const SPRING: Part[] = [['M-14-24H14V-17L-6-13L14-9V-2L-6 2L14 6V13L-6 17H14V24H-14V17L6 13L-14 9V2L6-2L-14-6V-13L6-17H-14Z', RED]];

const GAMES: Record<JobType, { help: string[]; play: ((s: Stage) => void)[] }> = {
  heads: {
    help: ['Drag each head to the doll with the same sign.'],
    play: [(s) => {
      const bodies = mix(KINDS).map((kind, i) => {
        const { d, color } = SIGNS[kind], side = shade(color, -0.2);
        return s.put([
          ['M-32-42C-60-34-66-4-56 14C-49 20-40 15-39 6L-24-26Z', side], ['M32-42C60-34 66-4 56 14C49 20 40 15 39 6L24-26Z', side],
          [box(-9, -62, 18, 24), SKIN], ['M-34-46Q0-58 34-46Q48-8 46 52Q0 62-46 52Q-48-8-34-46Z', color], [d, PAPER, [0, 6]],
        ], 115 + i * 190, 350, kind);
      });
      const heads = mix(KINDS).map((kind, i) => s.put([
        [circle(0, 0, 40), SKIN], ['M-43-2C-50-64 50-64 43-2C20-12-20-12-43-2Z', SIGNS[kind].color], [SIGNS[kind].d, PAPER, [0, -26]],
        [circle(-14, 10, 4) + circle(14, 10, 4), INK], ['M-10 22Q0 32 10 22Q0 27-10 22Z', INK],
      ], 115 + i * 190, 90, kind));
      for (const head of heads) s.drag(head, () => {
        const body = bodies.find((b) => b.kind === head.kind)!;
        if (!near(head, body.x, body.y - 88, 80)) return false;
        head.to(body.x, body.y - 88, true);
        return true;
      }, () => { if (heads.every((q) => q.stuck)) s.done(); });
    }],
  },

  paint: {
    help: ['Slide the three paints until the meter is full.'],
    play: [(s) => {
      const color = (v: number[]) => `rgb(${v.map((n) => Math.round(30 + n * 2.1)).join()})`;
      const goal = [0, 0, 0].map(() => 32 + Math.random() * 60), now = [8, 8, 8];
      s.put([['M-26 40L-54 74V26Z', STEEL], ['M26 40L54 74V26Z', STEEL], ['M0-92C38-52 34 20 26 58H-26C-34 20-38-52 0-92Z', color(goal)], [circle(0, -22, 14), PAPER], ['M-12 60H12L0 88Z', YELLOW]], 150, 112, 'goal');
      const pot = s.put([['M-74-38H74L60 62H-60Z', PAPER], ['M-74-38a74 20 0 1 0 148 0a74 20 0 1 0-148 0Z', color(now)]], 150, 330);
      s.write('your mix', 150, 356, 22);
      const meter = s.put([[box(0, -14, 380, 28), shade(KRAFT, -0.35)], [box(0, -14, 380, 28), GREEN]], 350, 398).el.lastElementChild as SVGElement;
      s.write('match', 300, 398, 22);
      const update = () => {
        const off = now.reduce((sum, v, i) => sum + Math.abs(v - goal[i]), 0), full = Math.max(0, Math.min(1, (170 - off) / 146));
        pot.el.lastElementChild!.setAttribute('fill', color(now));
        meter.style.transform = `scaleX(${full})`;
        return full === 1;
      };
      [['Red', RED], ['Green', GREEN], ['Blue', BLUE]].forEach(([name, tint], i) => {
        const y = 66 + i * 112;
        s.put([[box(0, -9, 380, 18), shade(tint, 0.35)]], 350, y);
        s.write(name, 300, y, 22);
        const knob = s.put([[circle(0, 0, 36), tint], [circle(0, 0, 13), PAPER]], 350 + now[i] * 3.8, y, name.toLowerCase());
        const slide = () => {
          now[i] = Math.max(0, Math.min(100, (knob.x - 350) / 3.8));
          knob.to(350 + now[i] * 3.8, y);
          update();
        };
        let finger: number | null = null;
        knob.el.addEventListener('pointerdown', (e) => {
          finger ??= e.pointerId;
          knob.el.setPointerCapture(e.pointerId);
        });
        knob.el.addEventListener('pointermove', (e) => {
          if (e.pointerId !== finger || !s.open) return;
          knob.x = s.spot(e).x;
          slide();
        });
        for (const type of ['pointerup', 'pointercancel'] as const) knob.el.addEventListener(type, (e) => {
          if (e.pointerId !== finger) return;
          finger = null;
          if (update()) s.done();
        });
      });
      update();
    }],
  },

  wind: {
    help: ['Swipe round and round the key, clockwise.'],
    play: [(s) => {
      const cx = WIDE / 2, cy = 236, goal = Math.PI * 10;
      s.put([
        [box(-5, -206, 10, 34), INK], [circle(0, -208, 11), RED], [box(-66, -176, 132, 84), YELLOW], [box(-122, -84, 244, 236), '#ee7d2b'], [box(-168, -60, 40, 130) + box(128, -60, 40, 130), STEEL],
        [box(-90, 152, 60, 40) + box(30, 152, 60, 40), STEEL],
      ], cx, cy);
      s.put([[circle(0, 0, 112), shade('#ee7d2b', -0.25)], [circle(0, 0, 104) + circle(0, 0, 92), PAPER]], cx, cy, '', 1, 0).el.setAttribute('fill-rule', 'evenodd');
      const ring = s.put([['M0-98A98 98 0 0 1 0 98A98 98 0 0 1 0-98', 'none']], cx, cy, '', 1, 0).el.firstElementChild as SVGPathElement, length = ring.getTotalLength();
      ring.style.cssText = `stroke:${GREEN};stroke-width:16;stroke-dasharray:${length};stroke-dashoffset:${length}`;
      const key = s.put([[circle(-44, 0, 34) + circle(44, 0, 34) + box(-40, -13, 80, 26), STEEL], [circle(-44, 0, 15) + circle(44, 0, 15), shade('#ee7d2b', -0.25)], [circle(0, 0, 16), YELLOW]], cx, cy).el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'g'));
      key.append(...[...key.parentElement!.children].filter((c) => c !== key)); // turned as one, inside the piece that is placed
      s.put([['M-12-122L26-98L-12-74Z', YELLOW]], cx, cy, '', 1, 3).el.style.pointerEvents = 'none'; // which way to turn
      let finger: number | null = null, last = 0, turned = 0;
      const angle = (e: PointerEvent) => { const at = s.spot(e); return Math.atan2(at.y - cy, at.x - cx); };
      s.el.addEventListener('pointerdown', (e) => {
        if (finger !== null) return;
        finger = e.pointerId;
        s.el.setPointerCapture(finger);
        last = angle(e);
      });
      s.el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== finger || !s.open) return;
        const a = angle(e), by = Math.atan2(Math.sin(a - last), Math.cos(a - last));
        last = a;
        if (by <= 0) return; // the key only goes one way
        if (Math.floor((turned + by) * 1.3) > Math.floor(turned * 1.3)) sound('tick');
        turned += by;
        key.style.transform = `rotate(${turned}rad)`;
        ring.style.strokeDashoffset = String(length * Math.max(0, 1 - turned / goal));
        if (turned >= goal) s.done();
      });
      for (const type of ['pointerup', 'pointercancel'] as const) s.el.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });
    }],
  },

  marbles: {
    help: ['Drag every marble into the bin with the same pattern.'],
    play: [(s) => {
      const MARBLES: Record<string, Part[]> = {
        stripe: [[circle(0, 0, 34), RED], ['M-33-8Q0-20 33-8V8Q0-4-33 8Z', PAPER]],
        dots: [[circle(0, 0, 34), BLUE], [circle(-13, -10, 6) + circle(12, -12, 6) + circle(0, 6, 6) + circle(-16, 14, 5) + circle(17, 13, 5), PAPER]],
        star: [[circle(0, 0, 34), GREEN], [SIGNS.star.d, PAPER]],
      };
      const bins = mix(Object.keys(MARBLES)).map((kind, i) => ({ kind, x: 140 + i * 260, n: 0 }));
      for (const b of bins) s.put([['M-112-22H112L104 24H-104Z', shade(KRAFT, -0.45)]], b.x, 312);
      const marbles = mix([...bins, ...bins, ...bins].slice(0, 8)).map(({ kind }, i) =>
        s.put(MARBLES[kind], 110 + (i % 4) * 190 + Math.random() * 50 - 25, 60 + Math.floor(i / 4) * 105 + Math.random() * 20 - 10, kind));
      for (const b of bins) {
        const front = s.put([['M-108 0H108L92 92H-92Z', KRAFT]], b.x, 330);
        front.el.style.pointerEvents = 'none';
        s.put(MARBLES[b.kind], b.x, 378, b.kind, 0.8).el.style.pointerEvents = 'none';
      }
      for (const m of marbles) s.drag(m, () => {
        const b = bins.find((q) => q.kind === m.kind)!;
        if (Math.abs(m.x - b.x) > 120 || m.y < 215) return false;
        m.to(b.x - 62 + b.n++ * 62, 306, true);
        return true;
      }, () => { if (marbles.every((q) => q.stuck)) s.done(); });
    }],
  },

  boxes: {
    help: ['Tap to drop each box onto the stack.'],
    play: [(s) => {
      const crate: Part[] = [[box(-64, -32, 128, 64), KRAFT], [box(-10, -32, 20, 64), RED], [box(24, 4, 28, 18), PAPER]];
      s.put([[box(-130, 0, 260, 16) + box(-116, 16, 28, 18) + box(-14, 16, 28, 18) + box(88, 16, 28, 18), WOOD]], WIDE / 2, 398);
      const rope = s.put([[box(-4, -120, 8, 120), INK], ['M-30 0H30V12H-30Z', STEEL]], WIDE / 2, 34);
      let next = s.put(crate, WIDE / 2, 76, 'box'), stacked = 0, under = WIDE / 2, phase = 0, falling = false;
      s.loop((ms) => {
        if (falling) return;
        phase += ms * (0.0013 + stacked * 0.0002);
        next.to(WIDE / 2 - Math.cos(phase) * 270, 76);
        rope.to(next.x, 34);
      });
      s.el.addEventListener('pointerdown', () => {
        if (falling || !s.open) return;
        falling = true;
        const good = Math.abs(next.x - under) < (stacked ? 56 : 90), y = 366 - stacked * 70;
        next.el.style.transition = 'transform .28s cubic-bezier(.5, 0, .9, .6)';
        next.el.style.transform = good ? `translate(${next.x}px, ${y}px)` : `translate(${next.x + (next.x > under ? 90 : -90)}px, ${TALL + 90}px) rotate(${next.x > under ? 80 : -80}deg)`;
        setTimeout(() => {
          sound(good ? 'snap' : 'wrong');
          if (good) {
            under = next.x;
            if (++stacked === 4) return s.done();
          } else next.el.remove();
          next = s.put(crate, next.x, 76, 'box');
          falling = false;
        }, 320);
      });
    }],
  },

  wires: {
    help: ['Drag each wire to the plug with the same sign.'],
    play: [(s) => {
      s.put(ICONS.wires, WIDE / 2, TALL / 2 + 10, '', 6, 3).el.style.opacity = '.5';
      const row = (i: number) => 62 + i * 105, ends = mix(KINDS).map((kind, i) => ({ kind, x: 690, y: row(i) }));
      const plug = (kind: string): Part[] => [[box(-44, -36, 88, 72), SIGNS[kind].color], [SIGNS[kind].d, PAPER]];
      for (const e of ends) s.put(plug(e.kind), e.x + 40, e.y, e.kind);
      const wires = mix(KINDS).map((kind, i) => {
        const y = row(i), line = s.el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
        line.setAttribute('style', `fill:none;stroke:${SIGNS[kind].color};stroke-width:16;stroke-linecap:round;pointer-events:none`);
        s.put(plug(kind), 60, y);
        const end = s.put([[circle(0, 0, 38), SIGNS[kind].color], [SIGNS[kind].d, PAPER]], 170, y, kind);
        const draw = () => line.setAttribute('d', `M100 ${y}C${(100 + end.x) / 2} ${y} ${(100 + end.x) / 2} ${end.y} ${end.x} ${end.y}`);
        draw();
        return { end, draw };
      });
      for (const { end, draw } of wires) s.drag(end, () => {
        const goal = ends.find((e) => e.kind === end.kind)!;
        if (!near(end, goal.x, goal.y, 75)) return false;
        end.to(goal.x - 24, goal.y);
        return true;
      }, () => {
        draw();
        if (wires.every((w) => w.end.stuck)) s.done();
      });
    }],
  },

  labels: {
    help: ['Stamp the labels in order, from 1 to 8.'],
    play: [(s) => {
      let next = 1;
      mix([1, 2, 3, 4, 5, 6, 7, 8]).forEach((n, i) => {
        const card = s.put([['M-78-66H78V66H-78Z', PAPER], [box(-62, 38, 124, 8) + box(-62, 52, 80, 6), shade(KRAFT, 0.3)]], 112 + (i % 4) * 192, 112 + Math.floor(i / 4) * 206, String(n));
        s.write(String(n), 0, -12, 62, card.el);
        card.el.addEventListener('pointerdown', () => {
          if (card.stuck || !s.open) return;
          if (n !== next) return void shake(card);
          card.stuck = true;
          const stamp = s.put([[circle(0, 0, 50), RED], [circle(0, 0, 41), PAPER], ['M-26 0L-17-10L-6 3L18-22L28-13L-5 21Z', RED]], card.x, card.y, '', 1, 0);
          stamp.el.style.pointerEvents = 'none';
          land(stamp);
          sound('snap');
          if (++next > 8) s.done();
        });
      });
    }],
  },

  carry: {
    help: ['Pack the parts: tap the 4 wheels.', 'Drag the wheels onto the truck.'],
    play: [(s) => {
      s.put([[box(0, 0, 520, 404), WOOD], [box(14, 14, 492, 116) + box(14, 144, 492, 116) + box(14, 274, 492, 116), shade(WOOD, -0.35)]], 16, 18);
      const crate = { x: 672, y: 300 };
      s.put([['M-104-60H104V-30H-104Z', shade(KRAFT, -0.45)]], crate.x, crate.y);
      let packed = 0;
      mix([WHEEL, WHEEL, WHEEL, WHEEL, GEAR, GEAR, GEAR, GEAR, SPRING, SPRING, SPRING, SPRING]).forEach((parts, i) => {
        const part = s.put(parts, 92 + (i % 4) * 122, 92 + Math.floor(i / 4) * 130, parts === WHEEL ? 'wheel' : '', 1.7, 3);
        part.el.addEventListener('pointerdown', () => {
          if (part.stuck || !s.open) return;
          if (parts !== WHEEL) return void shake(part);
          part.stuck = true;
          sound('snap');
          part.to(crate.x - 60 + packed * 40, crate.y - 44, true);
          if (++packed === 4) setTimeout(() => s.done(), 250);
        });
      });
      s.put([['M-110-40H110L98 100H-98Z', KRAFT], [box(-36, 4, 72, 44), PAPER]], crate.x, crate.y).el.style.pointerEvents = 'none';
    }, (s) => {
      const axles = [330, 440, 600, 710].map((x) => ({ x, y: 330, free: true }));
      s.put([[box(-250, -170, 330, 190), RED], ['M92-130H190L236-50V20H92Z', BLUE], ['M110-112H180L208-54H110Z', PAPER], [box(-256, 14, 500, 26), STEEL]], 530, 280);
      s.write('TOYS', 445, 200, 64, s.el, PAPER);
      for (const a of axles) s.put([[circle(0, 0, 40), shade(STEEL, -0.4)], [circle(0, 0, 7), PAPER]], a.x, a.y, '', 1, 0);
      s.put([[box(-86, -150, 172, 330), KRAFT], [box(-70, -134, 140, 298), shade(KRAFT, -0.4)]], 120, 220);
      const wheels = [0, 1, 2, 3].map((i) => s.put(WHEEL, 88 + (i % 2) * 64, 120 + i * 68, 'wheel', 1.6, 3));
      for (const w of wheels) s.drag(w, () => {
        const a = axles.find((q) => q.free && near(w, q.x, q.y, 62));
        if (!a) return false;
        a.free = false;
        w.to(a.x, a.y, true);
        return true;
      }, () => { if (wheels.every((q) => q.stuck)) s.done(); });
    }],
  },
};

/** Opens a job's mini-game. Closing it early starts it over next time. */
export function openJob(index: number, job: Job) {
  const { help, play } = GAMES[job.type];
  const stage = openStage(JOBS[job.type].name, help[job.step], () => send('jobDone', index), () => send('job', -1));
  send('job', index);
  play[job.step](stage);
}

/** Shows a stage that is not one of the jobs. `closed` runs however it ends. */
function openStage(title: string, help: string, finish: () => void, closed: () => void) {
  const stage = new Stage(() => {
    finish();
    setTimeout(() => { if (stage.el.isConnected) closePopup(); }, 700);
  });
  popup(title, [h('p', {}, help), stage.el], () => {
    stage.open = false;
    closed();
  }, 'game-card');
  return stage;
}

/** The breaker: flip every switch back up. */
export function openBreaker() {
  const s = openStage('Reset the breaker', 'Flip every switch up.', () => send('fix'), () => {});
  s.put([[box(-350, -170, 700, 340), STEEL], [box(-330, -150, 660, 300), shade(STEEL, -0.35)]], WIDE / 2, TALL / 2);
  const switches = [0, 1, 2, 3, 4].map((i) => {
    const x = 144 + i * 128;
    s.put([[box(-34, -104, 68, 208), PAPER], [box(-8, -84, 16, 168), INK]], x, TALL / 2 + 8, '', 1, 0);
    const lamp = s.put([[circle(0, 0, 13), RED]], x, 88), knob = s.put([[box(-46, -30, 92, 60), YELLOW], [box(-30, -5, 60, 10), INK]], x, 294, 'switch');
    knob.el.addEventListener('pointerdown', () => {
      if (knob.stuck || !s.open) return;
      knob.stuck = true;
      sound('snap');
      knob.to(x, 164, true);
      lamp.el.lastElementChild!.setAttribute('fill', '#8fe07f');
      if (switches.every((k) => k.stuck)) s.done();
    });
    return knob;
  });
}

/** A boiler valve: works only while a finger stays on it. */
export function openValve(index: number) {
  const s = openStage('Hold the valve!', 'Keep your finger on the wheel. Someone has to hold the other valve at the same time.', () => {}, () => send('valve', -1));
  s.put([[box(-400, -24, 800, 48), STEEL], [box(-150, -34, 26, 68) + box(124, -34, 26, 68), shade(STEEL, -0.3)]], WIDE / 2, TALL / 2);
  const wheel = s.put([[circle(0, 0, 150), RED], [circle(0, 0, 112), shade(RED, -0.4)], [box(-140, -17, 280, 34) + box(-17, -140, 34, 280), RED], [circle(0, 0, 36), YELLOW]], WIDE / 2, TALL / 2, 'valve');
  let finger: number | null = null;
  wheel.el.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    finger = e.pointerId;
    wheel.el.setPointerCapture(finger);
    send('valve', index);
    sound('tick');
    wheel.el.style.transition = 'transform .3s';
    wheel.el.style.transform += ' rotate(40deg)';
  });
  for (const type of ['pointerup', 'pointercancel'] as const) wheel.el.addEventListener(type, (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    send('valve', -1);
    wheel.to(wheel.x, wheel.y, true);
  });
}
