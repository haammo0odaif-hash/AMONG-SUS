import { local } from './storage.ts';

/** Every sound is made here from tones and puffs of noise, so there is nothing to download. */
const MUTED = 'night-shift-muted';
let ctx: AudioContext | undefined, out: GainNode, hiss: AudioBuffer;
let muted = local.getItem(MUTED) === 'yes';
let loud = 1; // volume of the sound being put together

/** Browsers only start sound from inside a tap, and an iPad stops it again when it is locked. */
export function wakeSound() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination); // many sounds at once must not crackle
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    hiss.getChannelData(0).forEach((_, i, data) => (data[i] = Math.random() * 2 - 1));
  }
  if (ctx.state !== 'running') void ctx.resume();
}

function fade(source: AudioScheduledSourceNode & AudioNode, at: number, length: number, volume: number) {
  const gain = ctx!.createGain(), t = ctx!.currentTime + at;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume * loud, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0005, t + length);
  gain.connect(out);
  source.start(t);
  source.stop(t + length);
  return gain;
}

/** A note that glides from one pitch to another while it fades. */
function note(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number) {
  const osc = ctx!.createOscillator(), t = ctx!.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  osc.connect(fade(osc, at, length, volume));
}

/** A puff of noise around one pitch: taps, thuds and rattles. */
function puff(pitch: number, at: number, length: number, volume: number, sharp = 1) {
  const source = ctx!.createBufferSource(), filter = ctx!.createBiquadFilter();
  source.buffer = hiss;
  source.loop = true;
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = sharp;
  source.connect(filter).connect(fade(source, at, length, volume));
}

const tune = (pitches: number[], gap: number, length: number, volume: number) => pitches.forEach((f, i) => note('triangle', f, f, i * gap, length, volume));

const SOUNDS = {
  step: () => puff(340 + Math.random() * 120, 0, 0.1, 1.8, 1.2),
  // Jobs
  tick: () => puff(2600, 0, 0.05, 2, 4),
  snap: () => { puff(1700, 0, 0.05, 1.2); note('triangle', 500, 760, 0, 0.16, 0.5); },
  wrong: () => { note('triangle', 230, 140, 0, 0.24, 0.7); puff(320, 0, 0.08, 0.8); },
  done: () => tune([523, 659, 784, 1047], 0.08, 0.28, 0.3),
  // Alarms
  siren: () => { for (const [f, at] of [[466, 0], [349, 0.3]]) { note('square', f, f, at, 0.28, 0.1); note('triangle', f / 2, f / 2, at, 0.28, 0.3); } },
  powerDown: () => { note('sawtooth', 420, 45, 0, 1.1, 0.4); puff(500, 0, 0.14, 1.2); },
  powerUp: () => { note('sawtooth', 60, 420, 0, 0.5, 0.12); tune([392, 587], 0.12, 0.3, 0.25); },
  shutter: () => { for (let i = 0; i < 9; i++) puff(900 + (i % 2) * 500, i * 0.045, 0.05, 0.4, 3); note('sine', 120, 45, 0.4, 0.3, 0.8); puff(260, 0.4, 0.12, 0.7); },
  // Meetings and results
  reveal: () => { note('sine', 98, 49, 0, 1.2, 0.8); puff(420, 0, 0.9, 0.16, 0.6); note('triangle', 196, 208, 0.3, 1.3, 0.2); },
  bell: () => { for (let i = 0; i < 16; i++) { note('sine', 1175, 1175, i * 0.07, 0.35, 0.2); note('sine', 1870, 1870, i * 0.07, 0.2, 0.12); } },
  vote: () => tune([784, 587], 0.22, 0.6, 0.35),
  removed: () => { note('sine', 880, 170, 0.2, 0.9, 0.35); note('sine', 130, 50, 1.1, 0.3, 0.8); puff(300, 1.1, 0.1, 0.5); },
  nobody: () => tune([330, 262], 0.28, 0.5, 0.35),
  win: () => { tune([523, 523, 523, 698, 880, 1047], 0.13, 0.4, 0.3); tune([262, 262, 262, 349, 440, 523], 0.13, 0.5, 0.25); },
  lose: () => { tune([392, 370, 349, 294], 0.26, 0.6, 0.32); note('sine', 98, 60, 1.04, 0.9, 0.5); },
};

/** Plays a sound now, unless sound is off or the iPad has not allowed it yet. */
export function play(name: keyof typeof SOUNDS, volume = 1) {
  if (muted || !volume || ctx?.state !== 'running') return;
  loud = volume;
  SOUNDS[name]();
}

export const isMuted = () => muted;
export function setMuted(on: boolean) {
  muted = on;
  local.setItem(MUTED, on ? 'yes' : 'no');
  if (out) out.gain.value = on ? 0 : 0.8;
}
