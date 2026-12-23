import type { RoleSettings, Settings } from './constants.ts';

/** What a room is doing right now. "play" is walking around; "discuss", "vote" and "result" are the parts of a meeting. */
export type Phase = 'lobby' | 'reveal' | 'play' | 'discuss' | 'vote' | 'result';
export type Team = 'crew' | 'alien';
export type Role =
  | 'crewmate' | 'engineer' | 'scientist' | 'guardian' | 'tracker' | 'noisemaker' | 'detective'
  | 'impostor' | 'shapeshifter' | 'phantom' | 'viper';
export type Out = 'killed' | 'ejected' | 'left';
export type TaskType = 'wiring' | 'download' | 'upload' | 'fuel' | 'filters' | 'align' | 'scan' | 'electrical' | 'unlock' | 'cables';

/** What a player wears. Each number is a place in the lists in constants.ts. */
export interface Look { color: number; hat: number; skin: number; visor: number; pet: number }

/** `at` lists the stations to visit in order. A task is done once `step` reaches the end of that list. */
export interface Task { type: TaskType; at: string[]; step: number }

export type Sabotage =
  | { kind: 'lights' }
  | { kind: 'comms' }
  | { kind: 'reactor'; endsAt: number; ok: boolean[] } // ok: which of the two pads is held right now
  | { kind: 'oxygen'; endsAt: number; ok: boolean[]; code: string }; // ok: at which of the two keypads the code was entered

/** What everyone may know about a player. */
export interface PublicPlayer { id: string; name: string; look: Look; ready: boolean; connected: boolean; out: Out | null }

/** One page of the Detective's notebook. */
export interface Note { victim: string; ago: number; near: string[] }

/** Slow-changing data for one player. Built only by Game.viewFor. All times are server times in milliseconds. */
export interface View {
  code: string;
  phase: Phase;
  endsAt: number; // when this phase ends, 0 if it has no end
  host: string;
  you: string;
  settings: Settings;
  roles: RoleSettings;
  players: PublicPlayer[];
  progress: number; // the shared task bar, 0..1, or -1 while communications are down
  sabotage: Sabotage | null;
  doors: { room: string; until: number } | null; // the room whose doors are locked
  noise: { x: number; y: number; until: number } | null; // a Noisemaker's alarm
  buttonAt: number; // when the emergency button works again
  hunt: Hunt | null; // Hide and Seek only
  me: {
    role: Role; mates: string[]; out: Out | null; by: string | null; // by: who took you out, as they looked
    tasks: Task[]; buttons: number; watching: number | null; panel: Panel | null;
    killAt: number; sabotageAt: number; doorsAt: number; ventAt: number; abilityAt: number; // when each is ready again
    abilityUntil: number; // the running ability ends then
    mark: string | null; // who the running ability is about
    vent: number | null; ventUntil: number; ventsLeft: number;
    battery: number; notes: Note[];
  };
  meeting: { caller: string; body: string | null; news: string[]; voted: string[] } | null;
  verdict: Verdict | null;
  chat: ChatLine[];
  over: Over | null; // how the last round ended, until this player goes on
}

export type Panel = 'cameras' | 'vitals' | 'radar';

/** Hide and Seek: who seeks, when the seeker is let loose, when time is up, and how many are still hiding. */
export interface Hunt { seeker: string; startsAt: number; endsAt: number; left: number }

export interface Verdict {
  ejected: string | null;
  role: Role | null; // only if the host lets roles be shown
  left: number | null; // aliens still among the players, same condition
  counts: [string, number][];
  votes: [string, string][] | null; // who voted for whom, unless votes are anonymous
}

export interface Over { winner: Team; why: string; hide: boolean; cast: { id: string; name: string; look: Look; role: Role; out: Out | null }[] }

/**
 * Fast-changing data for one player, sent 15 times a second. Lists are flat to keep them small:
 * p = players in sight [roster index, x*100, y*100, flags], b = bodies [roster index, x*100, y*100, % dissolved],
 * e = things that just happened in sight [number, kind, x*100, y*100].
 */
export interface Snap {
  t: number; ack: number; x: number; y: number;
  p: number[]; b: number[]; e: number[];
  c?: number[]; // room counter: people in each room
  v?: number[]; // vitals: 0 alive, 1 dead, 2 away, for each player
  k?: number[]; // the Tracker's target, or pings of hiders for the seeker [x*100, y*100, ...]
  d?: number; // how close the seeker is, 0 (far) to 4 (run!)
}

export interface ChatLine { from: string; text: string; out: boolean }

/** A public lobby in the "Join Game" list. */
export interface LobbyInfo { code: string; host: string; players: number; map: number; hide: boolean }
