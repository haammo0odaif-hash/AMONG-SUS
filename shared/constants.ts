import type { Look, Role, TaskType, Team } from './types.ts';

export const TICK = 30; // server steps and movement steps per second
export const SEND_EVERY = 2; // positions go out every second step, so 15 times a second
export const SPEED = 4.5; // tiles per second at 1x
export const RADIUS = 0.35; // player size in tiles
export const GHOST_SPEED = 1.35;

// How close a player must be, in tiles
export const USE_RANGE = 1.5;
export const VENT_RANGE = 1.3;
export const REPORT_RANGE = 2.5;
export const BUTTON_RANGE = 3.2; // from the middle of the meeting table
export const KILL_RANGES = [1, 1.8, 2.6]; // short, medium, long
export const TRACK_RANGE = 2.5;
export const SHIELD_RANGE = 3;
export const LAG = 0.6; // extra reach the server allows, because players act on what they saw a moment ago

// Seconds
export const REVEAL_TIME = 6;
export const RESULT_TIME = 10; // the votes, then the ejection
export const EJECT_AFTER = 4; // when the ejection starts within the result
export const RECONNECT_TIME = 30;
export const REACTOR_TIME = 45;
export const OXYGEN_TIME = 45;
export const DOOR_TIME = 10;
export const DOOR_COOLDOWN = 25;
export const NOISE_TIME = 8;
export const MIN_TASK_TIME = 1; // nobody finishes a mini-game faster, not even with four fingers
export const SCAN_TIME = 6;

// Abilities, in seconds
export const VENT_STAY = 15, VENT_COOLDOWN = 20; // Engineer
export const BATTERY_START = 8, BATTERY_PER_TASK = 5; // Scientist
export const SHIELD_TIME = 8, SHIELD_COOLDOWN = 35; // Guardian Angel
export const TRACK_TIME = 20, TRACK_COOLDOWN = 20; // Tracker
export const SHIFT_TIME = 20, SHIFT_COOLDOWN = 20; // Shapeshifter
export const VANISH_TIME = 8, VANISH_COOLDOWN = 25; // Phantom
export const DISSOLVE_TIME = 15; // Viper

// Hide and Seek
export const FINAL_TIME = 30; // seconds at the end when the seeker gets faster and sees pings
export const FINAL_SPEED = 1.2;
export const PING_EVERY = 6;
export const TASK_BONUS = 3; // seconds a finished task takes off the clock
export const HIDER_VENT_STAY = 6;
export const HIDE_KILL_COOLDOWN = 3;

export const LIGHTS_OUT_SIGHT = 2;
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 15;
export const NAME_MAX = 12;
export const CHAT_MAX = 120;
/** No vowels, so a code never spells a word, and nothing that looks like something else (0/O, 1/I/L). */
export const CODE_LETTERS = 'BCDFGHJKMNPQRSTVWXZ23456789';
export const CODE_LENGTH = 6;

/** Flags of a player in a snapshot. */
export const SCANNING = 1, FADED = 2, SHIELDED = 4, GHOST = 8;
/** Things that happen in sight and are gone a moment later. */
export const FX = { vent: 1, shift: 2, vanish: 3, shield: 4, kill: 5 } as const;

export const COLORS = [
  { name: 'Red', hex: '#e62e35' }, { name: 'Blue', hex: '#2f62ee' }, { name: 'Green', hex: '#22a34a' }, { name: 'Yellow', hex: '#ffd02b' },
  { name: 'Purple', hex: '#8b3fe0' }, { name: 'Orange', hex: '#ff8a24' }, { name: 'Cyan', hex: '#2fd6ea' }, { name: 'Pink', hex: '#ff69bd' },
  { name: 'White', hex: '#eaf0fa' }, { name: 'Black', hex: '#434b5e' }, { name: 'Lime', hex: '#9be63f' }, { name: 'Brown', hex: '#8d5c33' },
  { name: 'Coral', hex: '#ffa08c' }, { name: 'Maroon', hex: '#94284a' }, { name: 'Gray', hex: '#8f9db4' }, { name: 'Teal', hex: '#148a80' },
];
export const HATS = ['No hat', 'Crown', 'Wizard hat', 'Cap', 'Headphones', 'Flower', 'Party hat', 'Top hat', 'Propeller', 'Chef hat', 'Cowboy hat', 'Bobble hat', 'Bunny ears', 'Halo', 'Boppers', 'Hard hat'];
export const SKINS = ['Classic', 'Captain', 'Mechanic', 'Lab coat', 'Racer', 'Explorer', 'Royal', 'Star'];
export const VISORS = ['Clear', 'Gold mirror', 'Sunglasses', 'Goggles', 'Star shades', 'Night vision', 'Heart eyes', 'Eye patch'];
export const PETS = ['No pet', 'Robo dog', 'Blob', 'Mini UFO', 'Moon rock', 'Space cat', 'Little star'];
/** How many choices each part of a look has. */
export const WARDROBE = { color: COLORS.length, hat: HATS.length, skin: SKINS.length, visor: VISORS.length, pet: PETS.length };
/** Turns anything, such as what a client sent or an old version saved, into a valid look. */
export function dress(wanted: unknown): Look {
  const from = (wanted && typeof wanted === 'object' ? wanted : {}) as Record<string, unknown>;
  const pick = (value: unknown, n: number) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < n ? (value as number) : 0);
  return Object.fromEntries(Object.entries(WARDROBE).map(([part, n]) => [part, pick(from[part], n)])) as unknown as Look;
}

interface Setting { label: string; def: number; min: number; max: number; step: number; unit?: string; names?: string[]; group: 'game' | 'crew' | 'alien' | 'meeting' | 'hide' }

/** Every number the host can change. The server keeps each value inside its range. */
export const SETTINGS = {
  mode: { label: 'Mode', def: 0, min: 0, max: 1, step: 1, names: ['Classic', 'Hide and Seek'], group: 'game' },
  map: { label: 'Map', def: 0, min: 0, max: 4, step: 1, names: ['Spaceship', 'Headquarters', 'Snow Planet', 'Airship', 'Research Facility'], group: 'game' },
  open: { label: 'Lobby', def: 0, min: 0, max: 1, step: 1, names: ['Private', 'Public'], group: 'game' },
  aliens: { label: 'Impostors', def: 0, min: 0, max: 3, step: 1, names: ['Auto', '1', '2', '3'], group: 'game' },
  speed: { label: 'Player speed', def: 1, min: 0.75, max: 1.5, step: 0.25, unit: 'x', group: 'game' },
  tasks: { label: 'Tasks per player', def: 5, min: 2, max: 10, step: 1, group: 'crew' },
  crewSight: { label: 'Crew vision', def: 5, min: 3, max: 8, step: 1, unit: ' tiles', group: 'crew' },
  visual: { label: 'Show visual tasks', def: 1, min: 0, max: 1, step: 1, names: ['Off', 'On'], group: 'crew' },
  alienSight: { label: 'Impostor vision', def: 7, min: 4, max: 10, step: 1, unit: ' tiles', group: 'alien' },
  killCooldown: { label: 'Kill cooldown', def: 30, min: 10, max: 60, step: 5, unit: 's', group: 'alien' },
  killRange: { label: 'Kill distance', def: 1, min: 0, max: 2, step: 1, names: ['Short', 'Medium', 'Long'], group: 'alien' },
  sabotageCooldown: { label: 'Sabotage cooldown', def: 30, min: 10, max: 60, step: 5, unit: 's', group: 'alien' },
  buttons: { label: 'Emergency meetings', def: 1, min: 0, max: 5, step: 1, group: 'meeting' },
  buttonCooldown: { label: 'Emergency cooldown', def: 15, min: 0, max: 60, step: 5, unit: 's', group: 'meeting' },
  discussion: { label: 'Discussion time', def: 30, min: 0, max: 120, step: 15, unit: 's', group: 'meeting' },
  voting: { label: 'Voting time', def: 60, min: 15, max: 180, step: 15, unit: 's', group: 'meeting' },
  anonymous: { label: 'Anonymous votes', def: 0, min: 0, max: 1, step: 1, names: ['Off', 'On'], group: 'meeting' },
  confirm: { label: 'Show role when ejected', def: 1, min: 0, max: 1, step: 1, names: ['Off', 'On'], group: 'meeting' },
  hideTime: { label: 'Time to hide', def: 15, min: 5, max: 30, step: 5, unit: 's', group: 'hide' },
  huntTime: { label: 'Time to seek', def: 180, min: 90, max: 300, step: 30, unit: 's', group: 'hide' },
  hiderVents: { label: 'Vents per hider', def: 2, min: 0, max: 5, step: 1, group: 'hide' },
} satisfies Record<string, Setting>;
export type Settings = Record<keyof typeof SETTINGS, number>;

/** How many aliens there are: the host's choice or a fitting number, but always fewer than half, because they win when they are half. */
export const alienCount = (players: number, wanted: number) => Math.min(wanted || (players <= 6 ? 1 : players <= 11 ? 2 : 3), Math.ceil(players / 2) - 1);

export const teamOf = (role: Role): Team => ROLES[role].team;
/** Every role: what the player reads about it. */
export const ROLES: Record<Role, { name: string; team: Team; blurb: string; how: string }> = {
  crewmate: { name: 'Crewmate', team: 'crew', blurb: 'Finish your tasks and find the alien.', how: 'No special ability, but every task and every vote counts.' },
  engineer: { name: 'Engineer', team: 'crew', blurb: 'You can crawl through the vents.', how: 'Tap Vent next to a vent. You can stay inside for 15 seconds.' },
  scientist: { name: 'Scientist', team: 'crew', blurb: 'You can check everyone’s vitals from anywhere.', how: 'Vitals run on a battery. Finishing tasks recharges it.' },
  guardian: { name: 'Guardian Angel', team: 'crew', blurb: 'You are out, but you can protect the living.', how: 'Fly close to someone and tap Protect. The shield lasts 8 seconds.' },
  tracker: { name: 'Tracker', team: 'crew', blurb: 'You can follow someone on your map.', how: 'Tap Track next to a player. They show on your map for 20 seconds.' },
  noisemaker: { name: 'Noisemaker', team: 'crew', blurb: 'If they get you, everyone will hear it.', how: 'Nothing to press. An alarm shows everyone where it happened.' },
  detective: { name: 'Detective', team: 'crew', blurb: 'You can read clues from a body.', how: 'Tap Inspect at a body before you report it: how long ago, and who was near.' },
  impostor: { name: 'Impostor', team: 'alien', blurb: 'You are the alien. Fit in, and take them out.', how: 'Kill, sabotage and use the vents. Your tasks are fake.' },
  shapeshifter: { name: 'Shapeshifter', team: 'alien', blurb: 'You can look like somebody else.', how: 'Tap Shift and pick a player. You look like them for 20 seconds.' },
  phantom: { name: 'Phantom', team: 'alien', blurb: 'You can turn invisible.', how: 'Tap Vanish. Nobody sees you for 8 seconds, but you can’t kill until you are back.' },
  viper: { name: 'Viper', team: 'alien', blurb: 'Your victims dissolve.', how: 'Nothing to press. The body is gone after 15 seconds.' },
};
export type SpecialRole = Exclude<Role, 'crewmate' | 'impostor'>;
export const SPECIAL = (Object.keys(ROLES) as Role[]).filter((r): r is SpecialRole => r !== 'crewmate' && r !== 'impostor');
/** For each special role: how many there can be (0 to 3), and how likely each one is (0 to 100%). */
export type RoleSettings = Record<SpecialRole, [max: number, chance: number]>;
export const defaultRoles = () => Object.fromEntries(SPECIAL.map((role) => [role, [1, teamOf(role) === 'crew' ? 50 : 30]])) as RoleSettings;
export const defaultSettings = () => Object.fromEntries(Object.entries(SETTINGS).map(([key, s]) => [key, s.def])) as Settings;

export const TASKS: Record<TaskType, string> = {
  wiring: 'Fix wiring', download: 'Download data', upload: 'Upload data', fuel: 'Fuel engines', filters: 'Clean filters', align: 'Align engines',
  scan: 'Body scan', electrical: 'Repair electrical', unlock: 'Unlock system', cables: 'Connect cables',
};

export const PHRASES = ['Where was it?', 'I was doing tasks', 'I saw someone run', 'Skip this one', 'Trust me!', 'Who was near?', 'Not me!', 'Very suspicious'];
