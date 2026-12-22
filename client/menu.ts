import { SETTINGS } from '../shared/constants.ts';
import type { Settings, View } from '../shared/types.ts';
import { icon } from './art.ts';
import { isMuted, setMuted } from './audio.ts';
import { closePopup, h, popup, sync } from './dom.ts';
import { leaveRoom, send } from './net.ts';

// ---- Settings ----
const rows = h('div', { className: 'settings' });
export function openSettings() {
  popup('Settings', [rows]);
}
export function drawSettings(v: View) {
  const host = v.host === v.you && v.phase === 'lobby';
  sync(rows, [v.settings, host], () => [
    !host && h('p', { className: 'note' }, 'Only the host can change these, in the lobby.'),
    ...(Object.keys(SETTINGS) as (keyof Settings)[]).map((key) => {
      const s = SETTINGS[key], value = v.settings[key];
      const text = key === 'reveal' ? (value ? 'On' : 'Off') : key === 'saboteurs' && !value ? 'Auto' : `${value}${s.unit}`;
      const change = (by: number, sign: string, name: string) => h('button', { className: 'round', 'aria-label': `${name} ${s.label}`, disabled: !host || value + by < s.min || value + by > s.max, onclick: () => send('setting', [key, value + by]) }, sign);
      return h('div', { className: 'setting' }, h('span', {}, s.label), change(-s.step, '−', 'Lower'), h('output', {}, text), change(s.step, '+', 'Raise'));
    }),
  ]);
}

// ---- Mute and menu buttons, used by several screens ----
const speakers: HTMLButtonElement[] = [];
function drawSpeaker(el: HTMLButtonElement) {
  el.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off');
  el.replaceChildren(icon(isMuted() ? 'muted' : 'sound'));
}
export function muteButton() {
  const el = h('button', { className: 'round', onclick: () => {
    setMuted(!isMuted());
    speakers.forEach(drawSpeaker);
  } });
  speakers.push(el);
  drawSpeaker(el);
  return el;
}

export const menuButton = () => h('button', { className: 'round', 'aria-label': 'Menu', onclick: openMenu }, icon('menu'));

function openMenu() {
  popup('Menu', [h('div', { className: 'menu' },
    h('button', { className: 'big', onclick: closePopup }, 'Back to work'),
    h('button', { className: 'big teal', onclick: openSettings }, 'Settings'),
    h('button', { className: 'big red', onclick: () => popup('Leave the game?', [
      h('p', {}, 'You can’t come back until this round is over.'),
      h('div', { className: 'menu' }, h('button', { className: 'big', onclick: closePopup }, 'Stay'), h('button', { className: 'big red', onclick: leaveRoom }, 'Leave')),
    ]) }, 'Leave the game'))]);
}
