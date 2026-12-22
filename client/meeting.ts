import { CHAT_MAX, PHRASES } from '../shared/constants.ts';
import type { Out, View } from '../shared/types.ts';
import { avatar, hatIcon, icon } from './art.ts';
import { h, popup, sync } from './dom.ts';
import { menuButton, muteButton } from './menu.ts';
import { net, send, serverNow } from './net.ts';

const STAMP: Record<Out, string> = { wrapped: 'Wrapped', removed: 'Removed', left: 'Left' };
const nameOf = (v: View, id: string) => h('b', { dir: 'auto' }, v.players.find((p) => p.id === id)?.name ?? '');

// ---- Chat: one box, shown in meetings, or on its own to players who are out ----
const log = h('div', { className: 'log', role: 'log' });
const box = h('input', { type: 'text', maxLength: CHAT_MAX, placeholder: 'Message', autocomplete: 'off', enterKeyHint: 'send', dir: 'auto', 'aria-label': 'Message' });
const phrases = h('div', { className: 'phrases' }, ...PHRASES.map((text) => h('button', { onclick: () => say(text) }, text)));
const chat = h('div', { className: 'chat' }, log, phrases,
  h('form', { onsubmit: (e: Event) => { e.preventDefault(); if (say(box.value)) box.value = ''; } }, box, h('button', { type: 'submit' }, 'Send')));

function say(text: string) {
  if (!text.trim() || chat.classList.contains('wait')) return false;
  send('chat', text);
  chat.classList.add('wait'); // the server takes about one message a second
  setTimeout(() => chat.classList.remove('wait'), 1000);
  return true;
}

let read = ''; // the newest line this player has looked at
export const unread = (v: View) => JSON.stringify(v.chat.at(-1) ?? '') !== read && v.chat.length > 0;

export function drawChat(v: View) {
  if (!chat.isConnected) return;
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  read = JSON.stringify(v.chat.at(-1) ?? '');
  sync(log, [v.chat, v.phase, v.me.out], () => (v.chat.length ? v.chat.map(({ from, text, out }) => {
    const p = v.players.find((q) => q.id === from)!;
    return h('p', { className: `${from === v.you ? 'mine' : ''}${out ? ' ghost' : ''}` },
      hatIcon(p.color, p.hat), h('b', { dir: 'auto' }, p.name), out && h('small', {}, 'out'), h('span', { dir: 'auto' }, text));
  }) : [h('p', { className: 'quiet' }, v.me.out ? 'Only players who are out can read this chat.' : 'Nobody has said anything yet.')]));
  if (atEnd) log.scrollTop = log.scrollHeight;
}

export function openChat() {
  popup('Players who are out', [chat], undefined, 'chat-card');
  drawChat(net.view!);
  log.scrollTop = log.scrollHeight;
}

// ---- The meeting ----
const head = h('div', { className: 'called' }), clock = h('strong', { className: 'clock', role: 'timer' });
const people = h('div', { className: 'people' }), foot = h('footer', {}), side = h('div', { className: 'card' });
export const meeting = h('section', { className: 'screen meeting', hidden: true },
  h('header', {}, head, muteButton(), menuButton(), h('div', { className: 'card time' }, clock)), h('div', { className: 'row' }, h('div', { className: 'left' }, people, foot), side));
let choice = '';

export function drawMeeting(v: View) {
  const { caller, body, news, voted } = v.meeting!, voting = v.phase === 'vote', canVote = voting && !v.me.out && !voted.includes(v.you);
  if (!voting) choice = '';
  if (chat.parentElement !== side) side.append(chat);
  drawChat(v);
  const from = v.players.find((p) => p.id === caller)!;
  sync(head, [caller, body, news], () => [
    avatar(from.color, from.hat),
    h('div', {},
      h('h2', {}, nameOf(v, caller), ...(body ? [' found ', nameOf(v, body), ' wrapped in tape!'] : [' pressed the buzzer!'])),
      h('p', {}, ...(news.length ? ['Out since the last meeting: ', ...news.flatMap((id, i) => [i ? ', ' : '', nameOf(v, id)])] : ['Nobody has been wrapped since the last meeting.']))),
  ]);
  sync(people, [v.players, voted, choice, canVote, news, v.me.mates], () => v.players.map((p) => h('button', {
    className: `person${p.id === choice ? ' on' : ''}${p.out ? ' out' : ''}`, disabled: !canVote || !!p.out, 'aria-pressed': String(p.id === choice), onclick: () => choose(p.id),
  },
  avatar(p.color, p.hat),
  h('div', {}, h('b', { dir: 'auto' }, p.name), h('small', {}, p.out ? '' : p.id === v.you ? 'you' : !p.connected ? 'reconnecting…' : v.me.mates.includes(p.id) ? '◆ saboteur' : '')),
  p.out && h('span', { className: `stamp${news.includes(p.id) ? ' new' : ''}` }, STAMP[p.out]),
  voted.includes(p.id) && icon('check', 'icon voted'))));
  const waiting = v.players.filter((p) => !p.out && !voted.includes(p.id)).length;
  sync(foot, [v.phase, canVote, choice, v.me.out, waiting], () => {
    if (v.me.out) return [h('p', { className: 'note' }, 'You are out. Only other players who are out can read what you write.')];
    if (!voting) return [h('p', { className: 'note' }, 'Talk it over. Where was everyone?')];
    if (!canVote) return [h('p', { className: 'note' }, `Vote sent. Waiting for ${waiting} more.`)];
    return [
      h('button', { className: `teal${choice === 'skip' ? ' on' : ''}`, 'aria-pressed': String(choice === 'skip'), onclick: () => choose('skip') }, 'Skip'),
      h('button', { className: 'big', disabled: !choice, onclick: () => send('vote', choice) }, ...(!choice ? ['Who should go?'] : choice === 'skip' ? ['Vote for nobody'] : ['Vote for ', nameOf(v, choice)])),
    ];
  });
}

function choose(id: string) {
  choice = id;
  drawMeeting(net.view!);
}

setInterval(() => {
  const v = net.view;
  if (!v || meeting.hidden) return;
  const left = Math.max(0, Math.ceil((v.endsAt - serverNow()) / 1000));
  clock.textContent = `${v.phase === 'vote' ? 'Vote' : 'Talk'} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  clock.classList.toggle('late', left <= 10);
}, 200);

// ---- The result of the vote ----
export const result = h('section', { className: 'screen cover result', hidden: true });

export function drawResult(v: View) {
  const { removed, role, counts } = v.verdict!, who = v.players.find((p) => p.id === removed);
  sync(result, v.verdict, () => [h('div', { className: 'card' },
    who && h('div', { className: 'way-out' }, avatar(who.color, who.hat)),
    h('h2', {}, ...(who ? [nameOf(v, who.id), ' was removed'] : ['Nobody was removed'])),
    h('p', {}, who ? role && (role === 'saboteur' ? 'They were a saboteur!' : 'They were an honest worker.')
      : !counts.length ? 'Nobody voted.' : counts[0][0] === 'skip' ? 'Most people skipped.' : 'The vote was a tie.'),
    h('div', { className: 'counts' }, ...counts.map(([id, n]) => {
      const p = v.players.find((q) => q.id === id);
      return h('span', {}, p && hatIcon(p.color, p.hat), p ? nameOf(v, id) : h('b', {}, 'Skip'), ` ${n}`);
    })))]);
}
