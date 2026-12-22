import type { Settings } from './types.ts';

export const TICK = 30; // server ticks and movement steps per second
export const SPEED = 4.5; // tiles per second at 1x
export const RADIUS = 0.35; // player size in tiles

export const USE_RANGE = 1.5;
export const WRAP_RANGE = 1;
export const REPORT_RANGE = 2;
export const BUZZER_RANGE = 2.8; // from the middle of the meeting table
export const LAG = 0.5; // extra reach the server allows, because players act on what they saw a moment ago

export const DARK_SIGHT = 2; // worker sight during a power cut
export const TUNNEL_COOLDOWN = 20;
export const BOILER_TIME = 45;
export const SHUTTER_TIME = 10;
export const REVEAL_TIME = 5;
export const RESULT_TIME = 6;
export const RECONNECT_TIME = 30;
export const MIN_JOB_TIME = 1; // seconds; even with four fingers at once a mini-game takes longer

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const NAME_MAX = 12;
export const CHAT_MAX = 120;

/** WebSocket close codes the client shows a message for instead of reconnecting. */
export const KICKED = 4100, MOVED = 4101;

export const COLORS = [
  { name: 'Brick', hex: '#d3412f' },
  { name: 'Sky', hex: '#3d8fd6' },
  { name: 'Leaf', hex: '#4c9a3f' },
  { name: 'Mustard', hex: '#efb52e' },
  { name: 'Grape', hex: '#7d4bb0' },
  { name: 'Bubblegum', hex: '#f083ad' },
  { name: 'Orange', hex: '#ee7d2b' },
  { name: 'Teal', hex: '#1f9e94' },
  { name: 'Cocoa', hex: '#80512f' },
  { name: 'Snow', hex: '#f4efe6' },
  { name: 'Charcoal', hex: '#3f4350' },
  { name: 'Lime', hex: '#a9cf3a' },
];

export const HATS = [
  'Hard hat', 'Chef hat', 'Top hat', 'Party hat', 'Propeller cap', 'Cowboy hat',
  'Paper crown', 'Bobble hat', 'Box hat', 'Flowerpot', 'Gift bow', 'Bunny ears',
];

/** Every host setting: label, default, range and step. `saboteurs: 0` means automatic. */
export const SETTINGS: Record<keyof Settings, { label: string; def: number; min: number; max: number; step: number; unit: string }> = {
  saboteurs: { label: 'Saboteurs', def: 0, min: 0, max: 2, step: 1, unit: '' },
  speed: { label: 'Move speed', def: 1, min: 0.75, max: 1.5, step: 0.25, unit: 'x' },
  workerSight: { label: 'Worker sight', def: 5, min: 3, max: 8, step: 1, unit: ' tiles' },
  saboteurSight: { label: 'Saboteur sight', def: 7, min: 4, max: 10, step: 1, unit: ' tiles' },
  tapeCooldown: { label: 'Tape cooldown', def: 30, min: 15, max: 60, step: 5, unit: 's' },
  sabotageCooldown: { label: 'Sabotage cooldown', def: 60, min: 30, max: 90, step: 10, unit: 's' },
  discussion: { label: 'Discussion', def: 60, min: 15, max: 120, step: 15, unit: 's' },
  voting: { label: 'Voting', def: 30, min: 15, max: 90, step: 15, unit: 's' },
  jobs: { label: 'Jobs per worker', def: 5, min: 3, max: 8, step: 1, unit: '' },
  reveal: { label: 'Reveal role on removal', def: 1, min: 0, max: 1, step: 1, unit: '' },
};

export const PHRASES = ['Where was it?', 'I was doing jobs', 'I saw someone run', 'Skip this one', 'Trust me!', 'Who was near?', 'Not me!', 'Very suspicious'];
