import qrcode from 'qrcode-generator';
import { COLORS, HATS, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '../shared/constants.ts';
import type { View } from '../shared/types.ts';
import { avatar, hatIcon, icon } from './art.ts';
import { play, wakeSound } from './audio.ts';
import { closePopup, h, svg, sync } from './dom.ts';
import { hud, letGo } from './hud.ts';
import { FONT, grain } from './mapart.ts';
import { drawChat, drawMeeting, drawResult, meeting, result } from './meeting.ts';
import { drawSettings, muteButton, openSettings } from './menu.ts';
import { enter, hasSeat, lastRoom, leaveRoom, net, resume, send } from './net.ts';
import { local } from './storage.ts';
import { scene, title } from './title.ts';

const ui = document.getElementById('ui')!;
document.documentElement.style.setProperty('--grain', `url(${grain().toDataURL()})`);
document.documentElement.style.setProperty('--font', FONT);

// ---- Title ----
let tapped = false;
title.addEventListener('click', tapToPlay);
function tapToPlay() {
  tapped = true;
  void stayAwake();
  render();
}
// The first tap starts the sound. Later ones wake it up again after a lock or a phone call.
for (const type of ['pointerup', 'touchend', 'click']) document.addEventListener(type, wakeSound, true);

/** Keeps the screen on, where the iPad allows it. The system drops this whenever the page is hidden. */
async function stayAwake() {
  await navigator.wakeLock?.request('screen').catch(() => {}); // refused on low battery, which is fine
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && (tapped || net.view)) void stayAwake(); });

// Safari zooms on a pinch even where CSS forbids it, and a long press opens menus.
for (const type of ['gesturestart', 'contextmenu']) document.addEventListener(type, (e) => e.preventDefault());
// A swipe that starts at the edge of the screen would leave the page, and the joystick is close to it.
document.addEventListener('touchstart', (e) => {
  const { clientX: x } = e.changedTouches[0];
  if (Math.min(x, innerWidth - x) < 30 && !(e.target as Element).closest('button, input')) e.preventDefault();
}, { passive: false });

// ---- Create or join ----
const LOOK = 'night-shift-look';
const saved = JSON.parse(local.getItem(LOOK) ?? '{}') as { name?: string; color?: number; hat?: number };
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
  const slow = setTimeout(() => fail('No answer yet. A server that was asleep needs about a minute to wake up.'), 5000);
  let problem = '';
  try {
    await enter(code, name, pick(COLORS.length, saved.color), pick(HATS.length, saved.hat));
  } catch (e) {
    problem = (e as Error).message;
  }
  clearTimeout(slow);
  fail(problem);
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
    h('div', {}, muteButton(), h('button', { className: 'small', onclick: openSettings }, 'Settings')),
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
  local.setItem(LOOK, JSON.stringify(saved));
  send('look', [color, hat]);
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
const won = (v: View) => v.over!.cast.find((c) => c.name === v.players.find((p) => p.id === v.you)!.name)?.role === v.over!.winner;
const ending = h('section', { className: 'screen ending' });
function drawEnding(v: View) {
  const { winner, why, cast } = v.over!;
  sync(ending, v.over, () => [
    h('h1', {}, winner === 'worker' ? 'Workers win!' : 'Saboteurs win!'),
    h('p', { className: 'note' }, h('b', {}, won(v) ? 'You won. ' : 'You lost. '), why),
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
const rotate = h('section', { className: 'screen cover rotate' }, h('div', { className: 'card' }, icon('turn'), h('h2', {}, 'Turn your iPad sideways')));

ui.append(scene, title, join, lobby, hud, reveal, meeting, result, ending, away, rotate);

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

/** Plays what just happened. Everyone hears the same, whatever their role: players sit side by side. */
function hear(v: View, before: View | null) {
  if (!before) return;
  if (v.over && !before.over) return play(won(v) ? 'win' : 'lose');
  if (v.phase !== before.phase) {
    if (v.phase === 'reveal') play('reveal');
    if (v.phase === 'discuss') play('bell');
    if (v.phase === 'vote') play('vote');
    if (v.phase === 'result') play(v.verdict!.removed ? 'removed' : 'nobody');
    return;
  }
  const now = v.sabotage?.kind, was = before.sabotage?.kind;
  if (now === was) return;
  if (now === 'shutters' || was === 'shutters') play('shutter');
  else if (now === 'power') play('powerDown');
  else if (was) play('powerUp');
}

let heard: View | null = null;
const world = import('./world.ts'); // loads behind the title
let drawn = false;
let moment = ''; // popups close when the phase changes, or when this player is out
function render() {
  const v = net.view, playing = !!v && v.phase !== 'lobby';
  title.hidden = !!v || tapped || net.resuming;
  join.hidden = !!v || !tapped || net.resuming;
  scene.hidden = !!v;
  lobby.hidden = !v || playing || !!v.over;
  ending.hidden = !v?.over;
  hud.hidden = !playing;
  reveal.hidden = v?.phase !== 'reveal';
  meeting.hidden = v?.phase !== 'discuss' && v?.phase !== 'vote';
  result.hidden = v?.phase !== 'result';
  away.hidden = !net.resuming;
  if (net.message) {
    fail(net.message);
    codeBox.value = lastRoom();
    net.message = '';
  }
  if (v) hear(v, heard);
  heard = v;
  if (!v || net.resuming) closePopup(); // it would cover the "Reconnecting" screen, and a job finished now would be lost
  if (!v) return;
  if (v.phase + v.me.out !== moment) {
    moment = v.phase + v.me.out;
    closePopup();
    letGo();
  }
  if (!drawn) {
    drawn = true;
    void world.then((m) => m.startWorld(document.getElementById('world')!), () => location.reload()); // an update removed the old file; the seat survives a reload
  }
  saved.name = v.players.find((p) => p.id === v.you)!.name;
  local.setItem(LOOK, JSON.stringify(saved));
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
