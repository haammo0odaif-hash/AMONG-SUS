import { box, circle, DARK, GREEN, INK, RED, SKY, STEEL, YELLOW } from '../art.ts';
import { play as sound } from '../audio.ts';
import { act } from '../net.ts';
import { mix, shake, type Stage, tint } from './Stage.ts';

/** Lights: turn every switch on. Some already are, and tapping one of those turns it off. */
export function lights(s: Stage) {
  s.put([[box(40, 60, 720, 320, 20), STEEL], [box(62, 82, 676, 276, 12), '#26305e', null, 3]], 0, 0).el.style.pointerEvents = 'none';
  const on = mix([true, true, false, false, false]);
  on.forEach((up, i) => {
    const x = 134 + i * 133, lamp = s.put([[circle(0, 0, 19), up ? GREEN : RED], [circle(-6, -6, 5), 'rgba(255,255,255,.7)', null, 0]], x, 118);
    s.put([[box(-14, -70, 28, 140, 12), '#0a1036']], x, 246).el.style.pointerEvents = 'none';
    const knob = s.put([[box(-46, -30, 92, 60, 14), YELLOW], [box(-28, -4, 56, 8, 3), INK, null, 0]], x, up ? 200 : 292, 'switch');
    knob.el.dataset.on = String(up);
    s.tap(knob, () => {
      on[i] = !on[i];
      knob.el.dataset.on = String(on[i]);
      knob.to(x, on[i] ? 200 : 292, true);
      tint(lamp, on[i] ? GREEN : RED, 2);
      sound('snap');
      if (on.every(Boolean)) s.done();
    });
  });
}

/** Reactor: works only while a finger rests on the pad, and only if somebody else holds the other one. */
export function reactor(s: Stage, side: number) {
  const hand = 'M-34 58Q-62 10-54-6Q-44-14-34 4V-54Q-26-66-18-54V-14V-70Q-9-82 0-70V-14V-64Q9-76 18-64V-8V-44Q27-55 36-44V16Q36 44 20 58Z';
  s.put([[box(210, 34, 380, 372, 40), DARK], [box(236, 60, 328, 320, 28), '#0a1036', null, 3]], 0, 0).el.style.pointerEvents = 'none';
  const pad = s.put([[box(-140, -138, 280, 276, 24), '#5a1430'], [hand, RED, null, 4]], 400, 220, 'pad'), beam = s.put([[box(-132, -5, 264, 10, 5), '#8fdcff', null, 0]], 400, 220);
  beam.el.style.cssText += ';pointer-events:none;opacity:0';
  let held = false, time = 0;
  s.hold(pad.el, {
    down: () => {
      held = true;
      act('pad', side);
      sound('scan');
      tint(pad, SKY);
      tint(pad, '#123c70', 2);
      beam.el.style.opacity = '1';
    },
    up: () => {
      held = false;
      act('pad', -1);
      tint(pad, RED);
      tint(pad, '#5a1430', 2);
      beam.el.style.opacity = '0';
    },
  });
  s.loop((ms) => {
    if (!held) return;
    time += ms / 500;
    beam.to(400, 220 + Math.sin(time) * 118);
  });
}

/** Oxygen: type the code from the note. The server checks it, for each of the two keypads. */
export function oxygen(s: Stage, side: number, code: string) {
  s.put([['M-104-86H104V62L70 92H-104Z', '#ffe59a'], ['M70 92V62H104Z', '#d8b24a', null, 2.5]], 180, 150, '', 2, 3).el.style.pointerEvents = 'none';
  s.write('Today’s code', 180, 106, 24, s.el, INK);
  s.write(code, 180, 164, 58, s.el, INK);
  const shown = s.put([[box(-120, -40, 240, 80, 14), '#0a1036']], 180, 326), text = s.write('', 0, 3, 50, shown.el, '#7dffb0');
  let typed = '';
  '123456789⌫0✓'.split('').forEach((c, i) => {
    const key = s.put([[box(-62, -40, 124, 80, 14), c === '✓' ? GREEN : c === '⌫' ? RED : '#3f63dd']], 430 + (i % 3) * 138, 74 + Math.floor(i / 3) * 97, c);
    s.write(c, 0, 3, 40, key.el);
    s.tap(key, () => {
      sound('tick');
      if (c === '⌫') typed = typed.slice(0, -1);
      else if (c !== '✓') typed = (typed + c).slice(0, 4);
      else if (typed === code) {
        act('code', [side, code]);
        return s.done();
      } else {
        typed = '';
        shake(shown);
      }
      text.textContent = typed;
    });
  });
}

/** Communications: turn the dial until both waves are one, and keep it there for a moment. */
export function comms(s: Stage) {
  s.put([[box(40, 40, 470, 360, 18), '#08281f', null, 3]], 0, 0).el.style.pointerEvents = 'none';
  const goal = s.path('rgba(255,255,255,.55)', 6), mine = s.path('#59ff9a', 8);
  goal.style.strokeDasharray = '14 14';
  const dial = s.put([[circle(0, 0, 104), DARK], [circle(0, 0, 80), STEEL], [circle(0, 0, 56), '#c9d3ea', null, 3], [box(-7, -92, 14, 44, 6), RED, null, 3]], 646, 176, 'dial');
  const lamp = s.put([[circle(0, 0, 20), RED], [circle(-6, -7, 5), 'rgba(255,255,255,.7)', null, 0]], 646, 336), text = s.write('No signal', 646, 382, 26);
  const want = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 80);
  let turn = 0, from = 0, good = 0, time = 0;
  dial.el.dataset.want = String(Math.round(want));
  const angle = (at: { x: number; y: number }) => (Math.atan2(at.y - 176, at.x - 646) * 180) / Math.PI;
  s.hold(dial.el, {
    down: (at) => { from = angle(at); },
    move: (at) => {
      const now = angle(at), by = ((((now - from + 180) % 360) + 360) % 360) - 180;
      from = now;
      turn = Math.max(-170, Math.min(170, turn + by));
      dial.to(646, 176, false, turn || 0.01);
    },
  });
  const wave = (off: number, noise: number) => `M${Array.from({ length: 58 }, (_, i) => `${52 + i * 8} ${(220 + Math.sin(i / 4.6 + off + time) * (76 + off * 14) + (Math.random() - 0.5) * noise).toFixed(1)}`).join('L')}`;
  s.loop((ms) => {
    time += ms / 420;
    const off = (turn - want) / 34, near = Math.abs(turn - want) < 12;
    goal.setAttribute('d', wave(0, 0));
    mine.setAttribute('d', wave(off, Math.min(18, Math.abs(off) * 6)));
    good = near ? good + ms : 0;
    tint(lamp, near ? GREEN : RED, 2);
    text.textContent = near ? 'Hold it…' : 'No signal';
    if (good > 1100) s.done();
  });
}
