import { h } from './dom.ts';

/** Where the player is steering, each axis from -1 to 1. */
export const stick = { x: 0, y: 0 };

const REACH = 56; // how far the knob travels, in CSS pixels
const knob = h('div', { className: 'knob' });
const base = h('div', { className: 'stick' }, knob);
const zone = h('div', { className: 'stick-zone' }, base);
let finger: number | null = null, origin = { x: 0, y: 0 };

zone.addEventListener('pointerdown', (e) => {
  if (finger !== null) return;
  finger = e.pointerId;
  zone.setPointerCapture(finger);
  const box = zone.getBoundingClientRect();
  origin = { x: Math.max(e.clientX, box.left + 80), y: Math.min(e.clientY, box.bottom - 80) };
  base.style.left = `${origin.x - box.left}px`;
  base.style.top = `${origin.y - box.top}px`;
  base.classList.add('held');
  steer(e);
});
zone.addEventListener('pointermove', (e) => { if (e.pointerId === finger) steer(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  zone.addEventListener(type, (e) => { if (e.pointerId === finger) letGo(); });
}

function steer(e: PointerEvent) {
  const dx = e.clientX - origin.x, dy = e.clientY - origin.y, d = Math.hypot(dx, dy), pull = Math.min(1, d / REACH);
  const k = d ? pull / d : 0;
  stick.x = pull < 0.15 ? 0 : dx * k;
  stick.y = pull < 0.15 ? 0 : dy * k;
  knob.style.transform = `translate(${dx * k * REACH}px, ${dy * k * REACH}px)`;
}

export function letGo() {
  finger = null;
  stick.x = stick.y = 0;
  knob.style.transform = '';
  base.style.left = base.style.top = '';
  base.classList.remove('held');
}

export const hud = h('div', { className: 'hud', hidden: true }, zone);
