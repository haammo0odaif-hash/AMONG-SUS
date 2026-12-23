import type { Look, TaskType } from '../../shared/types.ts';
import { BLUE, box, circle, DARK, GOLD, GREEN, INK, ORANGE, oval, type Part, PINK, PURPLE, RED, shade, SKY, SLIME, standing, star, STEEL, WHITE, YELLOW } from '../art.ts';
import { play as sound } from '../audio.ts';
import { type Finger, land, mix, near, type Piece, shake, type Stage, tint } from './Stage.ts';

/** Pairs are told apart by a sign as well as a color. */
const SIGNS: Record<string, { d: string; color: string }> = {
  star: { d: star(0, 1, 19), color: PURPLE },
  heart: { d: 'M0 17C-26-3-17-20-8-18C-3-17 0-13 0-9C0-13 3-17 8-18C17-20 26-3 0 17Z', color: RED },
  peak: { d: 'M0-18L18 15H-18Z', color: YELLOW },
  square: { d: box(-14, -14, 28, 28), color: BLUE },
};
const KINDS = Object.keys(SIGNS);
const SCREW: Part[] = [[circle(0, 0, 9), STEEL, null, 2], ['M-5-5L5 5', 'none', null, 2.5]];
const chip = (color: string): Part[] => [['M-22-30H-14V-24M-4-30H4V-24M14-30H22V-24M-22 30H-14V24M-4 30H4V24M14 30H22V24', 'none', null, 4], [box(-28, -24, 56, 48, 8), color], ['M-13-6H13M-13 6H5', 'none', null, 4]];

/** One entry for every stop of a task: what to do, and the game itself. */
export const GAMES: Record<TaskType, { help: string; play: (s: Stage, who: Look) => void }[]> = {
  wiring: Array.from({ length: 2 }, () => ({
    help: 'Drag each wire to the plug with the same sign.',
    play(s: Stage) {
      s.put([[box(130, 36, 540, 368, 12), '#1b2768', null, 2]], 0, 0, '', 0);
      for (const y of [58, 382]) for (const x of [152, 648]) s.put(SCREW, x, y);
      const row = (i: number) => 74 + i * 97, ends = mix(KINDS).map((kind, i) => ({ kind, x: 676, y: row(i) }));
      const plug = (kind: string): Part[] => [[box(-54, -34, 108, 68, 10), DARK], [box(-44, -25, 88, 50, 6), SIGNS[kind].color, null, 2.5], [SIGNS[kind].d, WHITE, null, 2.5]];
      for (const e of ends) s.put(plug(e.kind), e.x + 50, e.y, `plug ${e.kind}`);
      const wires = mix(KINDS).map((kind, i) => {
        const y = row(i), outline = s.path(INK, 28), line = s.path(SIGNS[kind].color, 19), shine = s.path('rgba(255,255,255,.35)', 4);
        s.put(plug(kind), 74, y);
        const end = s.put([[circle(0, 0, 36), SIGNS[kind].color], [circle(0, 0, 27), shade(SIGNS[kind].color, -0.25), null, 0], [SIGNS[kind].d, WHITE, null, 2.5]], 178, y, kind);
        const draw = () => { for (const p of [outline, line, shine]) p.setAttribute('d', `M112 ${y}C${(112 + end.x) / 2} ${y} ${(112 + end.x) / 2} ${end.y} ${end.x} ${end.y}`); };
        draw();
        return { end, draw };
      });
      for (const { end, draw } of wires) s.drag(end, () => {
        const goal = ends.find((e) => e.kind === end.kind)!;
        if (!near(end, goal.x, goal.y, 80)) return false;
        end.to(goal.x - 20, goal.y);
        return true;
      }, () => {
        draw();
        if (wires.every((w) => w.end.stuck)) s.done();
      });
    },
  })),

  download: [{
    help: 'Move the tray to catch the falling data. Catch 8 pieces.',
    play(s) {
      const sky = s.put([[box(34, 34, 620, 372, 12), '#0a1036', null, 2]], 0, 0, '', 0);
      const satellite = s.put([[box(-40, -4, 80, 8), STEEL], [box(-92, -16, 56, 32, 4) + box(36, -16, 56, 32, 4), SKY], ['M-64-16V16M64-16V16', 'none', null, 3], [box(-30, -20, 60, 40, 8), WHITE], ['M-12 20L0 40L12 20Z', STEEL], [circle(0, 0, 8), RED, null, 2]], 344, 76);
      const tray = s.put([['M-74-14H74L60 18H-60Z', STEEL], [box(-54, -6, 108, 8, 3), SKY, null, 0]], 344, 372, 'tray');
      const count = s.write('0 / 8', 720, 92, 34), fill = s.meter(696, 130, 48, 260, SKY), bits: (Piece & { speed: number })[] = [];
      let caught = 0, next = 0, turn = 0;
      s.hold(s.el as SVGElement, { down: (at) => tray.to(Math.max(110, Math.min(578, at.x)), 372), move: (at) => tray.to(Math.max(110, Math.min(578, at.x)), 372) });
      s.loop((ms) => {
        turn += ms / 900;
        satellite.to(344 + Math.sin(turn) * 200, 76);
        if ((next -= ms) < 0) {
          next = 560;
          const bit = s.put(chip([SKY, GREEN, GOLD, PINK][Math.floor(Math.random() * 4)]), satellite.x, 120, 'bit');
          bit.el.style.pointerEvents = 'none';
          bits.push(Object.assign(bit, { speed: 0.19 + Math.random() * 0.06 }));
        }
        for (const bit of [...bits]) {
          bit.to(bit.x, bit.y + bit.speed * ms);
          const hit = bit.y > 338 && bit.y < 384 && Math.abs(bit.x - tray.x) < 88;
          if (!hit && bit.y < 420) continue;
          bits.splice(bits.indexOf(bit), 1);
          bit.el.remove();
          if (!hit) continue;
          sound('snap');
          fill(++caught / 8);
          count.textContent = `${caught} / 8`;
          if (caught === 8) return s.done();
        }
      });
      sky.el.style.pointerEvents = 'none';
    },
  }],

  upload: [{
    help: 'Keep the ring on the satellite until everything is sent.',
    play(s) {
      s.put([[box(34, 34, 620, 372, 12), '#0a1036', null, 2], [Array.from({ length: 40 }, (_, i) => circle(50 + ((i * 137) % 590), 50 + ((i * 89) % 340), 1 + (i % 3))).join(''), WHITE, null, 0]], 0, 0, '', 0).el.style.pointerEvents = 'none';
      s.put([['M-54 40H54L34 0H-34Z', STEEL], [box(-4, -54, 8, 44), STEEL], ['M-58-34A62 62 0 0 0 58-34Q0 0-58-34Z', WHITE], [circle(0, -58, 9), RED]], 344, 366).el.style.pointerEvents = 'none';
      const target = s.put([[box(-30, -3, 60, 6), STEEL], [box(-62, -13, 38, 26, 4) + box(24, -13, 38, 26, 4), SKY], [box(-20, -16, 40, 32, 7), WHITE], [circle(0, 0, 7), GREEN, null, 2]], 344, 130, 'target'), beam = s.path('rgba(90,255,150,.35)', 10);
      const ring = s.put([[circle(0, 0, 58), 'rgba(255,255,255,.05)', null, 0], [circle(0, 0, 62) + circle(0, 0, 50) + box(-4, -80, 8, 18) + box(-4, 62, 8, 18) + box(-80, -4, 18, 8) + box(62, -4, 18, 8), GREEN, null, 3]], 180, 200, 'ring');
      const text = s.write('0%', 720, 92, 34), fill = s.meter(696, 130, 48, 260, GREEN);
      target.el.style.pointerEvents = 'none';
      let sent = 0, time = Math.random() * 9, ticked = 0;
      s.hold(s.el as SVGElement, { down: (at) => ring.to(at.x, at.y), move: (at) => ring.to(Math.max(60, Math.min(628, at.x)), Math.max(60, Math.min(380, at.y))) });
      s.loop((ms) => {
        time += ms / 1000;
        target.to(344 + Math.sin(time * 0.9) * 210, 168 + Math.sin(time * 1.63) * 78);
        const on = near(ring, target.x, target.y, 60);
        beam.setAttribute('d', on ? `M344 312L${target.x} ${target.y}` : '');
        tint(ring, on ? GREEN : RED);
        if (on) sent += ms / 5000;
        if (on && (ticked += ms) > 320) ticked = 0, sound('tick');
        fill(sent);
        text.textContent = `${Math.min(100, Math.floor(sent * 100))}%`;
        if (sent >= 1) s.done();
      });
    },
  }],

  fuel: [{
    help: 'Hold the button to fill the can. Let go in the green part.',
    play(s) {
      const can: Part[] = [['M-34-150H34V-118H-34Z', DARK], ['M58-122L128-168L140-150L78-96Z', shade(ORANGE, -0.25)], [box(-100, -122, 200, 252, 26), ORANGE], [box(-62, -92, 124, 196, 12), '#0a1036', null, 3]];
      s.put([[box(-14, -44, 28, 84, 6), DARK]], 270, 66).el.style.pointerEvents = 'none';
      s.put(can, 270, 262, 'can').el.style.pointerEvents = 'none';
      const level = s.el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
      s.put([[box(0, 0, 124, 34, 4), 'rgba(80,255,130,.35)', null, 0], ['M0 0H124M0 34H124', 'none', null, 4]], 208, 192).el.style.pointerEvents = 'none';
      const button = s.put([[circle(0, 0, 84), DARK], [circle(0, 0, 66), RED], [oval(-14, -26, 30, 16), 'rgba(255,255,255,.35)', null, 0]], 590, 216, 'pump');
      s.write('HOLD', 590, 216, 34);
      let full = 0, pumping = false, poured = 0;
      const show = () => { for (const [k, v] of Object.entries({ x: 211, width: 118, y: 363 - full * 188, height: full * 188, fill: full > 0.92 ? RED : '#ffb02e', rx: 6 })) level.setAttribute(k, String(v)); };
      show();
      s.hold(button.el, {
        down: () => { pumping = true; button.el.style.filter = 'brightness(.8)'; },
        up: () => {
          pumping = false;
          button.el.style.filter = '';
          if (full >= 0.74 && full <= 0.92) return s.done();
          if (full > 0.92) { // too much: spill it and start again
            full = 0;
            show();
            shake(button);
          }
        },
      });
      s.loop((ms) => {
        if (!pumping) return;
        full = Math.min(1, full + ms / 3300);
        if ((poured += ms) > 260) poured = 0, sound('pour', 0.7);
        show();
      });
    },
  }, {
    help: 'Drag the can over the funnel and hold it there until the engine is full.',
    play(s) {
      s.put([[box(330, 168, 330, 214, 34), '#f2a51f'], [box(352, 200, 286, 26, 8) + box(352, 320, 286, 26, 8), STEEL], [circle(495, 274, 52), DARK], [circle(495, 274, 34), '#ff6a2e', null, 3], [circle(495, 274, 17), GOLD, null, 0], ['M432 104H556L520 168H468Z', STEEL]], 0, 0).el.style.pointerEvents = 'none';
      const fill = s.meter(704, 96, 44, 290, ORANGE), stream = s.path('#ffb02e', 14);
      const can = s.put([[box(-14, -64, 34, 18, 4), DARK], ['M40-30L92-52L100-36L50-6Z', shade(ORANGE, -0.25)], [box(-50, -46, 100, 104, 14), ORANGE], [box(-30, -22, 60, 56, 8), WHITE, null, 2.5], ['M0-16C10 0 14 8 10 18C6 28-8 28-11 18C-13 9-9 0 0-16Z', ORANGE, null, 0]], 140, 250, 'can');
      let full = 0, held = false, poured = 0, grip = { x: 0, y: 0 };
      s.hold(can.el, {
        down: (at) => { held = true; grip = { x: can.x - at.x, y: can.y - at.y }; },
        move: (at) => can.to(at.x + grip.x, at.y + grip.y, false, near({ x: at.x + grip.x, y: at.y + grip.y }, 408, 66, 120) ? 34 : 0),
        up: () => { held = false; can.to(140, 250, true); },
      });
      s.loop((ms) => {
        const pouring = held && near(can, 408, 66, 95);
        stream.setAttribute('d', pouring ? `M${can.x + 86} ${can.y + 4}Q494 76 494 124` : '');
        if (!pouring) return;
        full += ms / 3600;
        if ((poured += ms) > 260) poured = 0, sound('pour', 0.7);
        fill(full);
        if (full >= 1) {
          stream.setAttribute('d', '');
          s.done();
        }
      });
    },
  }],

  filters: [{
    help: 'Drag all the junk into the bin.',
    play(s) {
      s.put([[box(40, 40, 510, 360, 22), STEEL], [box(62, 62, 466, 316, 12), '#0f2b3a', null, 3], [Array.from({ length: 11 }, (_, i) => box(80 + i * 41, 70, 11, 300, 4)).join(''), '#33566b', null, 2]], 0, 0).el.style.pointerEvents = 'none';
      s.put([['M584 150H768L748 396H604Z', DARK], ['M632 184L642 372M676 184V372M720 184L710 372', 'none', null, 5], [box(574, 126, 204, 34, 10), '#59689c']], 0, 0).el.style.pointerEvents = 'none';
      s.write('JUNK', 676, 144, 24);
      const JUNK: Part[][] = [
        [['M-34 6Q-40-22-12-26T34-10Q42 14 14 24T-34 6Z', SLIME], [circle(-10, -6, 5) + circle(12, 4, 7), shade(SLIME, -0.25), null, 0]],
        [['M-30 0L-12-26L20-22L34 4L12 26L-18 22Z', '#8c93ad'], ['M-30 0L-8-4L-12-26L-8-4L12 26', 'none', null, 2]],
        [['M0-30Q34-20 26 6T-4 30Q-34 18-26-8Z', '#4fae52'], ['M0-28Q-6 2-4 28', 'none', null, 3]],
        [[circle(0, 0, 28), RED], [circle(0, 0, 11), INK, null, 0]],
        [['M-34-10L-8-8L-4-30L8-8L34-14L16 6L26 28L2 14L-22 28L-14 6Z', GOLD]],
      ];
      const junk = mix([...JUNK, ...JUNK.slice(0, 2)]).map((parts, i) => s.put(parts, 120 + (i % 4) * 118 + Math.random() * 30 - 15, 120 + Math.floor(i / 4) * 170 + Math.random() * 60 - 20, 'junk'));
      for (const p of junk) s.drag(p, () => {
        if (p.x < 578 || p.y < 60) return false;
        p.to(676, 320, true);
        p.el.style.opacity = '0';
        p.el.style.pointerEvents = 'none';
        p.el.style.transition += ', opacity .25s';
        return true;
      }, () => { if (junk.every((q) => q.stuck)) s.done(); });
    },
  }],

  align: [{
    help: 'Slide both controls until the beam hits the middle.',
    play(s) {
      const cx = 250, cy = 216;
      s.put([[box(cx - 176, cy - 176, 352, 352, 24), '#0a1036', null, 3], [`M${cx - 176} ${cy}H${cx + 176}M${cx} ${cy - 176}V${cy + 176}`, 'none', null, 0], [circle(cx, cy, 130) + circle(cx, cy, 122), '#2f4bb0', null, 0], [circle(cx, cy, 80) + circle(cx, cy, 73), '#3f63dd', null, 0], [circle(cx, cy, 30), GREEN, null, 3]], 0, 0, '', 0).el.style.pointerEvents = 'none';
      const beam = s.put([[circle(0, 0, 25), 'rgba(255,120,60,.45)', null, 0], [circle(0, 0, 15), ORANGE], [circle(0, 0, 6), WHITE, null, 0]], cx, cy, 'beam');
      beam.el.style.pointerEvents = 'none';
      const off = [0, 0].map(() => (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 75)), knobs: Piece[] = [];
      const show = () => beam.to(cx + off[0], cy + off[1]);
      const good = () => Math.hypot(off[0], off[1]) < 20;
      s.put([[box(490, 330, 280, 26, 12), DARK]], 0, 0).el.style.pointerEvents = 'none';
      s.put([[box(617, 46, 26, 250, 12), DARK]], 0, 0).el.style.pointerEvents = 'none';
      for (const i of [0, 1]) {
        const place = () => (i ? knobs[1].to(630, 171 + off[1] * 0.68) : knobs[0].to(630 + off[0] * 0.76, 343));
        knobs[i] = s.put([[circle(0, 0, 36), i ? PURPLE : BLUE], [i ? 'M-10-6L0-17L10-6M-10 6L0 17L10 6' : 'M-6-10L-17 0L-6 10M6-10L17 0L6 10', 'none', null, 5]], 0, 0, i ? 'up' : 'side');
        place();
        s.hold(knobs[i].el, {
          move: (at) => {
            off[i] = Math.max(-150, Math.min(150, i ? (at.y - 171) / 0.68 : (at.x - 630) / 0.76));
            place();
            show();
          },
          up: () => { if (good()) s.done(); else sound('tick'); },
        });
      }
      show();
    },
  }],

  scan: [{
    help: 'Stand still. Everyone nearby can see the scan ring.',
    play(s, who) {
      s.put([[box(60, 40, 300, 360, 18), '#0b2a3c', null, 3], [oval(210, 366, 104, 22), '#1fa8c9'], [oval(210, 362, 78, 14), '#9ff0ff', null, 0]], 0, 0);
      s.put(standing(who).map(([d, fill, at, line]): Part => [d, fill, at, line]), 210, 356).el.style.cssText += ';transform: translate(210px, 356px) scale(2.05)';
      const ring = s.put([[oval(0, 0, 112, 26), 'rgba(80,255,150,.18)', null, 0], [oval(0, 0, 112, 26) + oval(0, 0, 104, 21), '#59ff9a', null, 0]], 210, 200);
      const text = s.write('Scanning…', 580, 78, 38), fill = s.meter(420, 330, 320, 44, '#59ff9a');
      const lines = ['Heartbeat: normal', 'Breathing: normal', 'Space snacks eaten: 3', 'Alien parts found: none…'].map((line, i) => { const el = s.write(line, 580, 140 + i * 44, 26, s.el, '#bfeaff'); el.style.opacity = '0'; return el; });
      let time = 0;
      s.loop((ms) => {
        const before = time;
        time += ms / 6300; // the server wants 6 seconds
        ring.to(210, 214 - Math.sin(time * 26) * 138);
        fill(time);
        lines.forEach((el, i) => { if (before < 0.2 * (i + 1) && time >= 0.2 * (i + 1)) el.style.opacity = '1', sound('scan'); });
        if (time < 1) return;
        text.textContent = 'All clear';
        s.done();
      });
    },
  }],

  electrical: [{
    help: 'Tap each gauge when its needle is in the green.',
    play(s) {
      const gauges = [0, 1, 2].map((i) => {
        const x = 152 + i * 248, y = 214, mid = -70 + Math.random() * 140, arc = (from: number, to: number, r: number) => { const p = (a: number) => `${(Math.sin((a * Math.PI) / 180) * r).toFixed(1)} ${(-Math.cos((a * Math.PI) / 180) * r).toFixed(1)}`; return `M${p(from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`; };
        const face = s.put([[box(-112, -150, 224, 322, 24), DARK], [circle(0, 0, 100), WHITE], [box(-70, 118, 140, 40, 12), RED, null, 3]], x, y, 'gauge');
        const zone = s.path('#c9d3ea', 26), green = s.path(GREEN, 26);
        zone.setAttribute('d', arc(-110, 110, 72));
        green.setAttribute('d', arc(mid - 24, mid + 24, 72));
        for (const p of [zone, green]) p.setAttribute('transform', `translate(${x} ${y})`), p.style.strokeLinecap = 'butt';
        const needle = s.put([['M-6 12L0-86L6 12Z', RED], [circle(0, 0, 13), INK, null, 0]], x, y, 'needle');
        needle.el.style.pointerEvents = 'none';
        needle.el.dataset.want = String(Math.round(mid));
        const label = s.write('TAP', x, y + 138, 26);
        return { face, needle, label, mid, a: 0, phase: Math.random() * 6, speed: 1.7 + i * 0.35 };
      });
      for (const g of gauges) s.tap(g.face, () => {
        if (Math.abs(g.a - g.mid) > 27) return shake(g.face);
        g.face.stuck = true;
        tint(g.face, GREEN);
        g.label.textContent = 'OK';
        sound('snap');
        if (gauges.every((q) => q.face.stuck)) s.done();
      });
      s.loop((ms) => {
        for (const g of gauges) {
          if (g.face.stuck) continue;
          g.phase += (ms / 1000) * g.speed;
          g.a = Math.sin(g.phase) * 108;
          g.needle.to(g.needle.x, g.needle.y, false, g.a || 0.01);
        }
      });
    },
  }],

  unlock: [{
    help: 'Tap the numbers in order, from 1 to 10.',
    play(s) {
      let next = 1;
      mix([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).forEach((n, i) => {
        const key = s.put([[box(-62, -62, 124, 124, 20), '#3f63dd'], [box(-50, -52, 100, 12, 6), 'rgba(255,255,255,.3)', null, 0]], 118 + (i % 5) * 141, 134 + Math.floor(i / 5) * 172, String(n));
        s.write(String(n), 0, 8, 62, key.el);
        s.tap(key, () => {
          if (n !== next) return shake(key);
          key.stuck = true;
          const lamp = s.put([[box(-62, -62, 124, 124, 20), GREEN], ['M-30 2L-10 24L32-24', 'none', null, 14]], key.x, key.y);
          lamp.el.style.pointerEvents = 'none';
          land(lamp);
          sound('snap');
          if (++next > 10) s.done();
        });
      });
    },
  }],

  cables: [{
    help: 'Put your finger on 1 and draw one cable through all points in order.',
    play(s) {
      // Points zigzag across the board, so the cable never has to cross one it already passed.
      const points = Array.from({ length: 7 }, (_, i) => ({ x: 92 + i * 103, y: (i % 2 ? 320 : 116) + Math.random() * 60 - 30 })), outline = s.path(INK, 26), cable = s.path(SKY, 16);
      const nodes = points.map(({ x, y }, i) => {
        const node = s.put([[circle(0, 0, 35), DARK], [circle(0, 0, 25), '#56639a', null, 3]], x, y, `node${i + 1}`);
        s.write(String(i + 1), 0, 1, 30, node.el);
        return node;
      });
      let reached = 0;
      const draw = (at?: Finger) => {
        const d = reached ? `M${points.slice(0, reached).map((p) => `${p.x} ${p.y}`).join('L')}${at ? `L${at.x} ${at.y}` : ''}` : '';
        for (const p of [outline, cable]) p.setAttribute('d', d);
      };
      const touch = (at: Finger) => {
        while (reached < 7 && near(at, points[reached].x, points[reached].y, 46)) {
          tint(nodes[reached], GREEN);
          sound(reached ? 'snap' : 'tick');
          reached++;
        }
        draw(at);
        if (reached === 7) {
          draw();
          s.done();
        }
      };
      s.hold(s.el as SVGElement, {
        down: (at) => { if (!near(at, points[Math.max(0, reached - 1)].x, points[Math.max(0, reached - 1)].y, 60)) return false; touch(at); }, // goes on from the last point it reached
        move: touch,
        up: () => draw(),
      });
    },
  }],
};
