import type { RoomId, StationId } from './map.ts';

export type Phase = 'lobby' | 'reveal' | 'play' | 'discuss' | 'vote' | 'result';
export type Role = 'worker' | 'saboteur';
export type Out = 'wrapped' | 'removed' | 'left';
export type JobType = 'heads' | 'paint' | 'wind' | 'marbles' | 'boxes' | 'wires' | 'labels' | 'carry';

export interface Settings {
  saboteurs: number; speed: number; workerSight: number; saboteurSight: number; tapeCooldown: number;
  sabotageCooldown: number; discussion: number; voting: number; jobs: number; reveal: number;
}

/** A job is done once `step` reaches the number of stations in `at`. */
export interface Job { type: JobType; at: StationId[]; step: number }

export type Sabotage =
  | { kind: 'power' }
  | { kind: 'boiler'; endsAt: number; held: boolean[] }
  | { kind: 'shutters'; endsAt: number; room: RoomId };

/** What everyone may know about a player. */
export interface PublicPlayer {
  id: string; name: string; color: number; hat: number; bot: boolean; connected: boolean; out: Out | null;
}

/** Everything slow-changing that one player may know. Built only by Game.viewFor. */
export interface View {
  code: string;
  phase: Phase;
  endsAt: number; // server time this phase ends, 0 when it has no end
  host: string;
  you: string;
  settings: Settings;
  players: PublicPlayer[];
  progress: number; // 0..1
  sabotage: Sabotage | null;
  me: {
    role: Role; mates: string[]; out: Out | null; jobs: Job[]; buzzed: boolean; watching: number | null;
    tapeAt: number; sabotageAt: number; tunnelAt: number; // server times; 0 for workers
  };
  meeting: { caller: string; body: string | null; news: string[]; voted: string[] } | null;
  verdict: { removed: string | null; role: Role | null; counts: [string, number][] } | null;
  chat: ChatLine[];
  over: Over | null; // the last round's ending, until this player taps "Play again"
}

export interface Over { winner: Role; why: string; cast: { name: string; color: number; hat: number; role: Role }[] }

/** Sent every tick while people can walk. `p` and `b` are flat [roster index, x*100, y*100] triples. */
export interface Snap { t: number; ack: number; x: number; y: number; p: number[]; b: number[] }

export interface ChatLine { from: string; text: string; out: boolean }
