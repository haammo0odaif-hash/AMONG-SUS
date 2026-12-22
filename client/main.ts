import qrcode from 'qrcode-generator';
import { COLORS, HATS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, SETTINGS } from '../shared/constants.ts';
import type { Settings, View } from '../shared/types.ts';
import { avatar, hatIcon, icon } from './art.ts';
import { closePopup, h, popup, svg, sync } from './dom.ts';
import { hud, letGo } from './hud.ts';
import { FONT, grain } from './mapart.ts';
import { drawChat, drawMeeting, drawResult, meeting, result } from './meeting.ts';
import { enter, hasSeat, leaveRoom, net, resume, send } from './net.ts';

const ui = document.getElementById('ui')!;
document.documentElement.style.setProperty('--grain', `url(${grain().toDataURL()})`);
document.documentElement.style.setProperty('--font', FONT);

// ---- Title ----
const letters = (text: string) => h('span', { className: 'letters', 'aria-hidden': 'true' }, ...[...text].map((c) => h('i', {}, c)));
const title = h('section', { className: 'screen title', onclick: tapToPlay },
  h('h1', { 'aria-label': 'Night Shift Sabotage' }, letters('NIGHT SHIFT'), letters('SABOTAGE')),
  h('button', { className: 'big' }, 'Tap to Play'));
let tapped = false;
function tapToPlay() {
  tapped = true;
  render();
}

// ---- Create or join ----
const LOOK = 'night-shift-look';
const saved = JSON.parse(localStorage.getItem(LOOK) ?? '{}') as { name?: string; color?: number; hat?: number };
const linked = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const nameBox = h('input', { type: 'text', maxLength: NAME_MAX, placeholder: 'Nickname', value: saved.name ?? '', autocomplete: 'off', autocapitalize: 'words', spellcheck: false, dir: 'auto', 'aria-label': 'Nickname' });
const codeBox = h('input', { type: 'text', maxLength: 4, placeholder: 'CODE', value: linked, className: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Room code', oninput: () => { codeBox.value = codeBox.value.toUpperCase().replace(/[^A-Z]/g, ''); } });
const joinError = h('p', { className: 'error', role: 'alert' });
const createButton = h('button', { className: 'big', onclick: () => go('') }, 'Create a room');
const joinButton = h('button', { className: 'big teal', type: 'submit' }, 'Join room');
const joinForm = h('form', { className: 'card half', onsubmit: (e: Event) => { e.preventDefault(); if (codeBox.value.length === 4) go(codeBox.value); else fail('Type the 4 letters shown on the host’s iPad.'); } },
  h('h2', {}, 'Join friends'), codeBox, joinButton);
const join = h('section', { className: 'screen join' },
  h('label', { className: 'card name' }, h('h2', {}, 'Your nickname'), nameBox),
  h('div', { className: 'row' }, h('div', { className: 'card half' }, h('h2', {}, 'New game'), h('p', {}, 'Get a room code to share.'), createButton), joinForm),
  joinError);

const fail = (text: string) => { joinError.textContent = text; };
async function go(code: string) {
  const name = nameBox.value.trim();
  if (!name) {
    fail('Pick a nickname first.');
    return nameBox.focus();
  }
  (document.activeElement as HTMLElement | null)?.blur();
  fail('');
  createButton.disabled = joinButton.disabled = true;
  const busy = code ? joinButton : createButton, label = busy.textContent;
  busy.textContent = 'Connecting…';
  const pick = (n: number, last?: number) => last ?? Math.floor(Math.random() * n);
  try {
    await enter(code, name, pick(COLORS.length, saved.color), pick(HATS.length, saved.hat));
  } catch (e) {
    fail((e as Error).message);
  }
  busy.textContent = label;
  createButton.disabled = joinButton.disabled = false;
}

// ---- Lobby ----
const lobbyTop = h('header', {}), roster = h('div', { className: 'roster' }), looks = h('div', { className: 'card looks' }), lobbyEnd = h('footer', {});
const lobby = h('section', { className: 'screen lobby' }, lobbyTop, roster, looks, lobbyEnd);

function qr(text: string) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return svg(`<path d="${d}"/>`, `-2 -2 ${n + 4} ${n + 4}`, 'qr');
}

function drawLobby(v: View) {
  const me = v.players.find((p) => p.id === v.you)!, host = v.host === v.you, missing = MIN_PLAYERS - v.players.length;
  const hostName = v.players.find((p) => p.id === v.host)?.name ?? '';
  sync(lobbyTop, v.code, () => [
    h('button', { className: 'small', onclick: leaveRoom }, 'Leave'),
    h('div', { className: 'card ticket' }, h('div', {}, h('small', {}, 'Room code'), h('strong', { className: 'code' }, v.code), h('small', {}, 'or scan with the iPad camera')), qr(`${location.origin}/?room=${v.code}`)),
    h('button', { className: 'small', onclick: openSettings }, 'Settings'),
  ]);
  sync(roster, [v.players, v.host, v.you], () => Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const p = v.players[i];
    if (!p) return h('div', { className: 'seat empty' });
    return h('div', { className: `seat card${p.connected ? '' : ' away'}` },
      avatar(p.color, p.hat), h('b', { dir: 'auto' }, p.name),
      p.id === v.host && icon('crown', 'icon crown'), !p.connected && h('small', {}, 'reconnecting…'), p.id === v.you && h('small', {}, 'you'),
      host && p.id !== v.you && h('button', { className: 'round kick', 'aria-label': `Remove ${p.name}`, onclick: () => send('kick', p.id) }, '×'));
  }));
  const taken = (field: 'color' | 'hat') => v.players.filter((p) => p !== me).map((p) => p[field]);
  sync(looks, [me.color, me.hat, taken('color'), taken('hat')], () => [
    h('div', { className: 'swatches', role: 'group', 'aria-label': 'Color' }, ...COLORS.map((c, i) => h('button', {
      className: `swatch${i === me.color ? ' on' : ''}`, 'aria-label': c.name, 'aria-pressed': String(i === me.color), disabled: taken('color').includes(i), onclick: () => wear(i, me.hat),
    }, h('i', { style: `background:${c.hex}` })))),
    h('div', { className: 'swatches', role: 'group', 'aria-label': 'Hat' }, ...HATS.map((name, i) => h('button', {
      className: `swatch${i === me.hat ? ' on' : ''}`, 'aria-label': name, 'aria-pressed': String(i === me.hat), disabled: taken('hat').includes(i), onclick: () => wear(me.color, i),
    }, hatIcon(me.color, i)))),
  ]);
  sync(lobbyEnd, [host, missing, hostName, v.players.length], () => [
    host && h('button', { className: 'small', disabled: v.players.length >= MAX_PLAYERS, onclick: () => send('bot') }, 'Add a bot'),
    host ? h('button', { className: 'big', disabled: missing > 0, onclick: () => send('start') }, missing > 0 ? `Waiting for ${missing} more` : 'Start the shift')
      : h('p', { className: 'note' }, 'Waiting for ', h('b', { dir: 'auto' }, hostName), ' to start the shift'),
  ]);
}

function wear(color: number, hat: number) {
  Object.assign(saved, { color, hat });
  localStorage.setItem(LOOK, JSON.stringify(saved));
  send('look', [color, hat]);
}

// ---- Settings ----
const rows = h('div', { className: 'settings' });
function openSettings() {
  popup('Settings', [rows]);
}
function drawSettings(v: View) {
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

// ---- Role reveal ----
const reveal = h('section', { className: 'screen cover reveal' });
function drawReveal(v: View) {
  const me = v.players.find((p) => p.id === v.you)!, saboteur = v.me.role === 'saboteur';
  const mates = v.players.filter((p) => v.me.mates.includes(p.id));
  sync(reveal, [me, v.me.role, v.me.mates], () => [h('div', { className: 'card' }, // both roles get the same card, so a glance from the side gives nothing away
    h('p', {}, 'Tonight you are a'), h('h2', {}, saboteur ? 'Saboteur' : 'Worker'),
    h('div', { className: 'cast' }, ...[me, ...mates].map((p) => h('figure', {}, avatar(p.color, p.hat), h('figcaption', { dir: 'auto' }, p.name)))),
    h('p', {}, saboteur ? `Wrap workers in tape and break machines. Your jobs are fake: use them to blend in.${mates.length ? ' You work together.' : ''}` : 'Finish the toy order, and find out who is ruining it.'))]);
}

// ---- The end of a round ----
const ending = h('section', { className: 'screen ending' });
function drawEnding(v: View) {
  const { winner, why, cast } = v.over!, mine = cast.find((c) => c.name === v.players.find((p) => p.id === v.you)!.name)?.role;
  sync(ending, v.over, () => [
    h('h1', {}, winner === 'worker' ? 'Workers win!' : 'Saboteurs win!'),
    h('p', { className: 'note' }, h('b', {}, mine === winner ? 'You won. ' : 'You lost. '), why),
    h('div', { className: 'row' }, ...(['saboteur', 'worker'] as const).map((role) => {
      const team = cast.filter((c) => c.role === role);
      return h('div', { className: 'card' }, h('h2', {}, role === 'worker' ? 'Workers' : team.length > 1 ? 'Saboteurs' : 'Saboteur'),
        h('div', { className: 'cast' }, ...team.map((c) => h('figure', {}, avatar(c.color, c.hat), h('figcaption', { dir: 'auto' }, c.name)))));
    })),
    h('button', { className: 'big', onclick: () => send('again') }, 'Play again'),
  ]);
}

// ---- Reconnecting and rotating ----
const away = h('section', { className: 'screen cover away', role: 'status' }, h('div', { className: 'card' }, h('h2', {}, 'Reconnecting…'), h('p', {}, 'Your spot is saved for 30 seconds.')));
const rotate = h('section', { className: 'screen cover rotate' }, h('div', { className: 'card' }, h('h2', {}, 'Turn your iPad sideways')));

ui.append(title, join, lobby, hud, reveal, meeting, result, ending, away, rotate);

// The on-screen keyboard covers the page instead of shrinking it, so the screens are lifted above it.
const area = window.visualViewport!, root = document.documentElement;
function lift() {
  const keyboard = Math.max(0, Math.round(root.clientHeight - area.height));
  root.style.setProperty('--keyboard', `${keyboard}px`);
  root.classList.toggle('typing', keyboard > 120);
  scrollTo(0, 0);
}
area.addEventListener('resize', lift);
area.addEventListener('scroll', lift);

let world: Promise<void> | undefined;
let moment = ''; // popups close when the phase changes, or when this player is out
function render() {
  const v = net.view, playing = !!v && v.phase !== 'lobby';
  title.hidden = !!v || tapped || net.resuming;
  join.hidden = !!v || !tapped || net.resuming;
  lobby.hidden = !v || playing || !!v.over;
  ending.hidden = !v?.over;
  hud.hidden = !playing;
  reveal.hidden = v?.phase !== 'reveal';
  meeting.hidden = v?.phase !== 'discuss' && v?.phase !== 'vote';
  result.hidden = v?.phase !== 'result';
  away.hidden = !net.resuming;
  if (net.message) {
    fail(net.message);
    net.message = '';
  }
  if (!v) return closePopup();
  if (v.phase + v.me.out !== moment) {
    moment = v.phase + v.me.out;
    closePopup();
    letGo();
  }
  world ??= import('./world.ts').then((m) => m.startWorld(document.getElementById('world')!));
  saved.name = v.players.find((p) => p.id === v.you)!.name;
  localStorage.setItem(LOOK, JSON.stringify(saved));
  if (v.over) drawEnding(v);
  else if (!playing) drawLobby(v);
  else if (v.phase === 'reveal') drawReveal(v);
  else if (v.phase === 'result') drawResult(v);
  else if (v.phase !== 'play') drawMeeting(v);
  else drawChat(v);
  drawSettings(v);
}
net.onView = render;
if (hasSeat()) resume();
render();
