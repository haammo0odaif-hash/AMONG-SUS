import { FINAL_TIME } from '../shared/constants.ts';
import type { View } from '../shared/types.ts';
import { play, playMusic } from './audio.ts';
import { net, serverNow } from './net.ts';
import { won } from './screens/Ending.tsx';

/** Plays what just happened. Everyone hears the same, whatever their role: players sit side by side. */
function hear(v: View, before: View) {
  if (v.over && !before.over) return play(won(v) ? 'win' : 'lose');
  if (v.phase !== before.phase) {
    if (v.phase === 'reveal') play('reveal');
    if (v.phase === 'discuss' || (v.phase === 'vote' && before.phase === 'play')) play('meeting');
    if (v.phase === 'vote' && before.phase === 'discuss') play('vote');
    return;
  }
  if (v.phase === 'lobby' && v.players.length > before.players.length) play('join');
  if ((v.meeting?.voted.length ?? 0) > (before.meeting?.voted.length ?? 0)) play('tick');
  if (v.chat.length > before.chat.length && v.chat.at(-1)?.from !== v.you) play('message');
  if (v.noise && !before.noise) play('noisemaker');
  if (!!v.doors !== !!before.doors) play('door');
  if (v.sabotage?.kind === 'lights' && !before.sabotage) play('lightsOut');
  if (!v.sabotage && before.sabotage && v.phase === 'play') play('repaired');
}

let before: View | null = null;
net.watch(() => {
  const { view: v } = net.get();
  if (v === before) return;
  if (v && before) hear(v, before);
  before = v;
});

/** Picks the music that fits. Checked twice a second, because the last seconds of Hide and Seek begin without a message. */
setInterval(() => {
  const { view: v } = net.get();
  if (!v || v.phase === 'lobby') return playMusic(v?.over ? '' : 'menu');
  if (v.phase === 'discuss' || v.phase === 'vote') return playMusic('meeting');
  if (v.phase !== 'play') return playMusic('');
  const urgent = v.sabotage?.kind === 'reactor' || v.sabotage?.kind === 'oxygen' || (v.hunt && serverNow() > v.hunt.endsAt - FINAL_TIME * 1000);
  playMusic(urgent ? 'danger' : 'game');
}, 500);
