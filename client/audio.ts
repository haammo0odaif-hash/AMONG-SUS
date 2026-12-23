import { saved } from './store.ts';

/** Every sound and all music is made here from tones and puffs of noise, so there is nothing to download. */
let ctx: AudioContext | undefined, effects: GainNode, music: GainNode, hiss: AudioBuffer;
let loud = 1; // volume of the sound being put together

/** Browsers only start sound from inside a tap, and an iPad stops it again when it is locked. */
export function wakeSound() {
  if (!ctx) {
    ctx = new AudioContext();
    const squeeze = ctx.createDynamicsCompressor(); // many sounds at once must not crackle
    squeeze.connect(ctx.destination);
    effects = ctx.createGain();
    music = ctx.createGain();
    effects.connect(squeeze);
    music.connect(squeeze);
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    hiss.getChannelData(0).forEach((_, i, data) => (data[i] = Math.random() * 2 - 1));
    setVolume();
  }
  if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
}
function setVolume() {
  if (!ctx) return;
  effects.gain.value = saved.get().sfx;
  music.gain.value = saved.get().music * 0.5;
}
saved.watch(setVolume);
document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); });

function fade(source: AudioScheduledSourceNode & AudioNode, at: number, length: number, volume: number, attack: number, out: AudioNode) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0004, at + length);
  gain.connect(out);
  source.start(at);
  source.stop(at + length);
  return gain;
}
function tone(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number, attack = 0.006, out: AudioNode = effects) {
  const osc = ctx!.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(fade(osc, at, length, volume, attack, out));
}
function noise(pitch: number, at: number, length: number, volume: number, sharp = 1, out: AudioNode = effects) {
  const source = ctx!.createBufferSource(), filter = ctx!.createBiquadFilter();
  source.buffer = hiss;
  source.loop = true;
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = sharp;
  source.connect(filter).connect(fade(source, at, length, volume, 0.006, out));
}

// ---- Sound effects ----
/** A note that glides from one pitch to another while it fades. */
const note = (type: OscillatorType, from: number, to: number, after: number, length: number, volume: number) => tone(type, from, to, ctx!.currentTime + after, length, volume * loud);
/** A puff of noise around one pitch: taps, thuds and rattles. */
const puff = (pitch: number, after: number, length: number, volume: number, sharp = 1) => noise(pitch, ctx!.currentTime + after, length, volume * loud, sharp);
const tune = (pitches: number[], gap: number, length: number, volume: number) => pitches.forEach((f, i) => note('triangle', f, f, i * gap, length, volume));

const SOUNDS = {
  click: () => { note('sine', 620, 420, 0, 0.07, 0.3); puff(1800, 0, 0.03, 0.3); },
  step: () => { puff(300 + Math.random() * 90, 0, 0.09, 1.5, 1.4); note('sine', 120, 70, 0, 0.07, 0.25); },
  join: () => tune([523, 784], 0.09, 0.22, 0.25),
  message: () => note('sine', 880, 1175, 0, 0.12, 0.22),
  // Tasks
  tick: () => puff(2600, 0, 0.05, 1.8, 4),
  snap: () => { puff(1700, 0, 0.05, 1.1); note('triangle', 500, 760, 0, 0.16, 0.45); },
  wrong: () => { note('square', 190, 130, 0, 0.22, 0.16); note('triangle', 230, 140, 0, 0.24, 0.6); },
  scan: () => note('sine', 500, 900, 0, 0.5, 0.18),
  pour: () => puff(500 + Math.random() * 500, 0, 0.18, 0.5, 3),
  done: () => tune([523, 659, 784, 1047], 0.08, 0.3, 0.3),
  // Alarms
  siren: () => { for (const [f, at] of [[587, 0], [440, 0.32]]) { note('sawtooth', f, f * 0.97, at, 0.3, 0.09); note('triangle', f / 2, f / 2, at, 0.3, 0.3); } },
  lightsOut: () => { note('sawtooth', 420, 45, 0, 1.1, 0.35); puff(500, 0, 0.14, 1.1); },
  repaired: () => { note('sawtooth', 60, 420, 0, 0.5, 0.1); tune([392, 587, 784], 0.12, 0.3, 0.25); },
  door: () => { puff(700, 0, 0.16, 0.9, 0.7); note('sine', 150, 60, 0.12, 0.25, 0.8); puff(240, 0.14, 0.12, 0.8); },
  noisemaker: () => { for (let i = 0; i < 6; i++) note('square', i % 2 ? 990 : 1320, i % 2 ? 990 : 1320, i * 0.12, 0.1, 0.16); },
  // Abilities
  kill: () => { puff(900, 0, 0.12, 1.4, 0.6); note('sawtooth', 300, 60, 0, 0.45, 0.4); note('sine', 90, 38, 0.05, 0.5, 0.9); },
  vent: () => { puff(1200, 0, 0.1, 0.9, 5); puff(500, 0.09, 0.2, 0.8, 2); note('triangle', 260, 130, 0.05, 0.2, 0.35); },
  shift: () => { for (let i = 0; i < 6; i++) note('sine', 300 + i * 130, 500 + i * 160, i * 0.05, 0.18, 0.2); },
  vanish: () => { note('sine', 1200, 180, 0, 0.7, 0.25); puff(3000, 0, 0.6, 0.25, 0.5); },
  shield: () => { note('sine', 660, 1320, 0, 0.5, 0.28); note('sine', 990, 1980, 0.06, 0.5, 0.16); },
  beat: () => { note('sine', 72, 45, 0, 0.18, 1); note('sine', 66, 40, 0.2, 0.2, 0.7); },
  count: () => note('triangle', 660, 660, 0, 0.12, 0.35),
  go: () => note('triangle', 1320, 1320, 0, 0.4, 0.35),
  // Meetings and results
  reveal: () => { note('sine', 98, 49, 0, 1.4, 0.8); puff(420, 0, 0.9, 0.16, 0.6); note('triangle', 196, 208, 0.3, 1.3, 0.2); note('sine', 784, 830, 0.3, 1.3, 0.08); },
  meeting: () => { for (let i = 0; i < 3; i++) { note('sawtooth', 311, 622, i * 0.3, 0.26, 0.16); note('triangle', 155, 311, i * 0.3, 0.26, 0.5); } puff(700, 0, 0.3, 0.6); },
  vote: () => tune([784, 587], 0.2, 0.5, 0.35),
  ejected: () => { note('sine', 880, 90, 0, 2.2, 0.3); puff(900, 0, 1.6, 0.35, 0.4); },
  nobody: () => tune([330, 262], 0.28, 0.5, 0.35),
  win: () => { tune([523, 523, 523, 698, 880, 1047], 0.13, 0.4, 0.3); tune([262, 262, 262, 349, 440, 523], 0.13, 0.5, 0.25); },
  lose: () => { tune([392, 370, 349, 294], 0.26, 0.6, 0.32); note('sine', 98, 60, 1.04, 0.9, 0.5); },
};
export type Sound = keyof typeof SOUNDS;

/** Plays a sound now, unless the iPad has not allowed it yet. */
export function play(name: Sound, volume = 1) {
  if (!volume || ctx?.state !== 'running') return;
  loud = volume;
  SOUNDS[name]();
}

// ---- Music: short loops of 16 steps per chord, put together while they play ----
const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);
interface Tune { bpm: number; chords: number[][]; step(i: number, chord: number[], at: number, beat: number): void }
const voice = (type: OscillatorType, key: number, at: number, length: number, volume: number, attack = 0.01) => tone(type, hz(key), hz(key), at, length, volume, attack, music);
const pad = (chord: number[], at: number, length: number, volume: number) => chord.forEach((key, i) => {
  voice('triangle', key, at, length, volume, length * 0.35);
  if (i) voice('sine', key + 12.06, at, length, volume * 0.4, length * 0.5); // a little out of tune, which makes it shimmer
});
const TUNES = {
  // Curious and bouncy, for the menus and the lobby
  menu: {
    bpm: 104, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]],
    step(i, chord, at, beat) {
      if (i === 0) pad(chord, at, beat * 4.2, 0.07);
      if ([0, 6, 8, 14].includes(i)) voice('triangle', chord[0] - 12, at, beat * 0.9, 0.34);
      if (i % 2 === 0) voice('square', chord[[0, 2, 1, 3, 2, 1, 3, 2][i / 2]] + 12, at, 0.22, 0.035);
      if ([3, 10, 13].includes(i)) voice('sine', chord[(i * 7) % 4] + 24, at, 0.5, 0.07);
      if (i % 8 === 0) tone('sine', 130, 45, at, 0.16, 0.5, 0.004, music);
      if (i % 4 === 2) noise(7000, at, 0.05, 0.16, 1, music);
    },
  },
  // Quiet and wide, so footsteps can be heard
  game: {
    bpm: 66, chords: [[45, 52, 57, 60], [41, 48, 57, 60], [43, 50, 55, 58], [40, 47, 55, 59]],
    step(i, chord, at, beat) {
      if (i === 0) pad(chord, at, beat * 4.6, 0.11);
      if (i === 0 || i === 10) voice('sine', chord[0] - 12, at, beat * 1.8, 0.3, 0.05);
      if ([4, 7, 11].includes(i) && Math.random() < 0.55) {
        const key = chord[Math.floor(Math.random() * 4)] + 24;
        for (const echo of [0, 1, 2]) voice('sine', key, at + echo * beat * 0.75, 0.9, 0.07 / (echo * 1.6 + 1));
      }
    },
  },
  // A ticking clock for meetings
  meeting: {
    bpm: 96, chords: [[50, 53, 57], [50, 53, 58], [48, 52, 55], [49, 52, 57]],
    step(i, chord, at, beat) {
      if (i === 0) pad(chord, at, beat * 4.2, 0.06);
      if (i % 4 === 0) voice('triangle', chord[0] - 12, at, beat * 0.5, 0.36);
      if (i % 2 === 0) noise(i % 4 ? 5200 : 3800, at, 0.03, 0.3, 6, music);
      if ([6, 14].includes(i)) voice('square', chord[i === 6 ? 1 : 2] + 12, at, 0.16, 0.03);
    },
  },
  // For the hunt, and when the ship is about to blow
  danger: {
    bpm: 138, chords: [[45, 48, 51], [45, 48, 52], [46, 49, 53], [44, 47, 51]],
    step(i, chord, at, beat) {
      if (i % 2 === 0) voice('sawtooth', chord[0] - (i % 8 === 6 ? 0 : 12), at, beat * 0.32, 0.1);
      if (i % 4 === 0) tone('sine', 150, 42, at, 0.18, 0.65, 0.004, music);
      if (i % 4 === 2) noise(6500, at, 0.05, 0.2, 1, music);
      if ([0, 3, 6, 11].includes(i)) voice('square', chord[(i + 1) % 3] + 24, at, 0.14, 0.028);
    },
  },
} satisfies Record<string, Tune>;
let current: keyof typeof TUNES | '' = '', beatNumber = 0, nextAt = 0;

/** Switches the music. Starting the tune that already plays changes nothing. */
export function playMusic(name: keyof typeof TUNES | '') {
  if (name === current) return;
  current = name;
  beatNumber = 0;
  nextAt = 0;
}
setInterval(() => {
  if (!current || ctx?.state !== 'running' || !saved.get().music) return void (nextAt = 0);
  const { bpm, chords, step } = TUNES[current] as Tune, length = 15 / bpm; // a sixteenth note
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.1;
  for (; nextAt < ctx.currentTime + 0.35; nextAt += length, beatNumber++) step(beatNumber % 16, chords[Math.floor(beatNumber / 16) % chords.length], nextAt, length * 4);
}, 100);
