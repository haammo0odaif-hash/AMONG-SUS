import { BUZZER_RANGE, REPORT_RANGE, USE_RANGE, WRAP_RANGE } from '../shared/constants.ts';
import { dist, JOBS, roomAt, ROOMS, STATIONS } from '../shared/map.ts';
import type { View } from '../shared/types.ts';
import { icon, type IconName } from './art.ts';
import { closePopup, h, popup, sync } from './dom.ts';
import { openJob } from './jobs.ts';
import { openChat, unread } from './meeting.ts';
import { me, net, send, serverNow, type Seen } from './net.ts';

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

// ---- Action buttons ----
/** A round button that shows its own countdown. It reacts on touch down, so it works while another finger steers. */
function action(name: string, picture: IconName, press: () => void) {
  const count = h('span', { className: 'count' });
  const el = h('button', { className: 'action', 'aria-label': name, onpointerdown: () => { if (!el.disabled) press(); } }, icon(picture), h('small', {}, name), count);
  return {
    el,
    /** `readyAt` is the server time the cooldown ends. */
    set(shown: boolean, usable: boolean, readyAt = 0) {
      const wait = Math.max(0, Math.ceil((readyAt - serverNow()) / 1000)), text = wait ? String(wait) : '';
      if (el.hidden === shown) el.hidden = !shown;
      if (el.disabled !== (!usable || wait > 0)) el.disabled = !usable || wait > 0;
      if (count.textContent !== text) count.textContent = text;
    },
  };
}

let target = '';
const use = action('Use', 'use', () => usable(net.view!)?.());
const report = action('Report', 'report', () => send('report'));
const wrap = action('Wrap', 'wrap', () => send('wrap', target));
const actions = h('div', { className: 'actions' }, use.el, report.el, wrap.el);

/** What the Use button would do right here, if anything. */
function usable(v: View): (() => void) | undefined {
  const jobs = v.me.jobs.map((job, i) => ({ job, i, d: job.step < job.at.length ? dist(me, STATIONS[job.at[job.step]]) : Infinity })).sort((a, b) => a.d - b.d);
  if (jobs[0]?.d <= USE_RANGE) return () => openJob(jobs[0].i, jobs[0].job);
  if (dist(me, STATIONS.buzzer) <= BUZZER_RANGE) return openBuzzer;
}

function openBuzzer() {
  const used = net.view!.me.buzzed;
  popup('Staff meeting', [
    h('button', { className: 'buzzer', 'aria-label': 'Press the buzzer', disabled: used, onclick: () => { closePopup(); send('buzz'); } }),
    h('p', {}, used ? 'You already used the buzzer this round.' : 'Press to call everyone to the table. You can do this once per round.'),
  ], undefined, 'buzzer-card');
}

// ---- Top of the screen: how the order is going, and this player's jobs ----
const filled = h('i', {}), percent = h('span', {});
const progress = h('div', { className: 'progress' }, icon('boxes'), h('div', {}, filled), percent);
const jobList = h('div', { className: 'card jobs' });

function drawJobs(v: View) {
  const text = `${Math.floor(v.progress * 100)}%`;
  if (percent.textContent !== text) {
    percent.textContent = text;
    filled.style.width = `${v.progress * 100}%`;
  }
  sync(jobList, [v.me.jobs, v.me.out], () => [
    h('h2', {}, v.me.out && icon('tablet'), v.me.out ? 'Finish your jobs' : 'Your jobs'),
    ...v.me.jobs.map((job, i) => {
      const stops = job.at.length, done = job.step === stops, { x, y } = STATIONS[job.at[Math.min(job.step, stops - 1)]];
      const line = [icon(done ? 'check' : job.type), h('span', {}, JOBS[job.type].name, stops > 1 && ` ${job.step}/${stops}`, h('small', {}, ROOMS[roomAt(x, y)!].name))];
      return v.me.out && !done ? h('button', { onclick: () => openJob(i, job) }, ...line) : h('p', { className: done ? 'done' : '' }, ...line);
    }),
  ]);
}

// ---- Watching others once out ----
export const watching = { id: '' };
const watchBar = h('div', { className: 'watch-bar' });
function watchNext(by: number, living: string[]) {
  watching.id = living[(living.indexOf(watching.id) + by + living.length) % living.length];
}

/** Runs every frame with everyone this player can currently see. */
export function updateHud(v: View, seen: Seen) {
  const playing = v.phase === 'play', alive = playing && !v.me.out, saboteur = alive && v.me.role === 'saboteur';
  zone.hidden = !alive;
  const near = [...seen.players].map(([i, at]) => ({ id: v.players[i].id, d: dist(me, at) }))
    .filter((o) => o.d <= WRAP_RANGE && !v.me.mates.includes(o.id)).sort((a, b) => a.d - b.d);
  target = saboteur && near.length ? near[0].id : '';
  drawJobs(v);
  use.set(alive, alive && !!usable(v));
  report.set(alive, [...seen.bodies.values()].some((at) => dist(me, at) <= REPORT_RANGE));
  wrap.set(saboteur, !!target, v.me.tapeAt);

  const living = [...seen.players.keys()].map((i) => v.players[i].id);
  if (v.me.out && !living.includes(watching.id)) watching.id = living[0] ?? '';
  watchBar.hidden = !playing || !v.me.out;
  sync(watchBar, [watching.id, living, v.me.out, unread(v)], () => [
    h('button', { className: 'round', 'aria-label': 'Watch the previous player', onclick: () => watchNext(-1, living) }, '‹'),
    h('div', { className: 'card' }, h('small', {}, v.me.out === 'removed' ? 'You were removed. Watching' : v.me.out === 'wrapped' ? 'You were wrapped up! Watching' : 'Watching'),
      h('b', { dir: 'auto' }, v.players.find((p) => p.id === watching.id)?.name)),
    h('button', { className: 'round', 'aria-label': 'Watch the next player', onclick: () => watchNext(1, living) }, '›'),
    h('button', { className: 'teal', onclick: openChat }, 'Chat', unread(v) && h('i', { className: 'dot', 'aria-label': 'new messages' })),
  ]);
}

export const hud = h('div', { className: 'hud', hidden: true }, zone, progress, jobList, actions, watchBar);
