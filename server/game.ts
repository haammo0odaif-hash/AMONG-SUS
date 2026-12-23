import { randomInt } from 'node:crypto';
import {
  BATTERY_PER_TASK, BUTTON_RANGE, CHAT_MAX, COLORS, defaultRoles, defaultSettings, DISSOLVE_TIME, DOOR_COOLDOWN, DOOR_TIME, FADED, FINAL_TIME, FX, GHOST, HIDE_KILL_COOLDOWN,
  HIDER_VENT_STAY, KILL_RANGES, LAG, MAX_PLAYERS, MIN_PLAYERS, MIN_TASK_TIME, NAME_MAX, NOISE_TIME, OXYGEN_TIME, PING_EVERY, REACTOR_TIME, RECONNECT_TIME, REPORT_RANGE, RESULT_TIME,
  REVEAL_TIME, SCAN_TIME, SCANNING, SETTINGS, SHIELDED, SPECIAL, type Settings, type SpecialRole, TASK_BONUS, TASKS, teamOf, TICK, USE_RANGE, VENT_COOLDOWN, VENT_RANGE, VENT_STAY,
  WARDROBE,
} from '../shared/constants.ts';
import { dist, inRect, type Level, type Spot } from '../shared/level.ts';
import { LEVELS, LOBBY } from '../shared/maps/index.ts';
import { canSee, fly, sightOf, speedOf, step } from '../shared/move.ts';
import type { ChatLine, Hunt, Look, Note, Out, Over, Panel, Phase, Role, Sabotage, Snap, Task, TaskType, Team, Verdict, View } from '../shared/types.ts';
import { alienCount, deal, endAbility, equip, shuffle, useAbility } from './roles.ts';

const BURST = 10; // movement steps a player may catch up on after a network hiccup
const CHAT_KEPT = 40; // lines each group of readers can scroll back through

export interface Player {
  id: string; key: string; name: string; look: Look; ready: boolean;
  connected: boolean; awayUntil: number; gone: boolean;
  x: number; y: number; inputs: number[][]; ack: number; budget: number;
  role: Role; out: Out | null;
  by: string | null; // who took this player out, as they looked at that moment
  announced: boolean; // living players have been told that this player is out
  tasks: Task[]; openTask: number; openedAt: number;
  repair: 'lights' | 'comms' | null; // the repair this player has open
  pad: number; // which reactor pad they are holding, or -1
  panel: Panel | null; watching: number; // the security screen they look at, and which hallway the cameras show
  killAt: number; ventAt: number; abilityAt: number; abilityUntil: number;
  mark: string | null; trail: string | null; shape: string | null; // the ability's target: as shown to its user, who the Tracker really follows, who a Shapeshifter looks like
  vent: number | null; ventUntil: number; ventsLeft: number;
  shieldUntil: number; battery: number; notes: Note[];
  buttons: number; vote: string | null; chatAt: number;
  seesOver: boolean; // still looking at the last round's ending
}

/** What every player starts a round with. */
const fresh = () => ({
  ready: false, inputs: [] as number[][], role: 'crewmate' as Role, out: null as Out | null, by: null as string | null, announced: false,
  tasks: [] as Task[], openTask: -1, openedAt: 0, repair: null, pad: -1, panel: null as Panel | null, watching: 0,
  killAt: 0, ventAt: 0, abilityAt: 0, abilityUntil: 0, mark: null, trail: null, shape: null,
  vent: null as number | null, ventUntil: 0, ventsLeft: 0, shieldUntil: 0, battery: 0, notes: [] as Note[],
  buttons: 0, vote: null as string | null, chatAt: 0, seesOver: false,
});

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Player text: no control or direction-changing characters, single spaces, cut to `max` characters. */
const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? [...text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '';

/** What a nickname looks like: differences in case or in invisible characters do not make it another one. */
const plain = (name: string) => name.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').toLowerCase();

/** Turns anything a client sent into a valid look. */
function dress(wanted: unknown): Look {
  const from = (wanted && typeof wanted === 'object' ? wanted : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(WARDROBE).map(([part, n]) => [part, isInt(from[part], 0, n - 1) ? from[part] : 0])) as unknown as Look;
}

interface Body extends Spot { id: string; at: number; until: number; near: string[] }

/** A refusal with a text the player can read. */
export class Refused extends Error {}

/** All the rules of one room. Knows nothing about sockets, so tests can run it as fast as they like. */
export class Game {
  code: string;
  now = 0; // milliseconds since the room opened
  phase: Phase = 'lobby';
  endsAt = 0;
  host = '';
  players: Player[] = [];
  bodies: Body[] = [];
  meeting: { caller: string; body: string | null; news: string[] } | null = null;
  verdict: Verdict | null = null;
  chat: ChatLine[] = [];
  over: Over | null = null;
  hunt: Hunt | null = null;
  settings: Settings = defaultSettings();
  roles = defaultRoles();
  sabotage: Sabotage | null = null;
  doors: { room: string; until: number } | null = null;
  noise: View['noise'] = null;
  sabotageAt = 0; // when the aliens may sabotage again
  doorsAt = 0; // when they may lock doors again
  buttonAt = 0; // when the emergency button works again
  angels = 0; // how many crewmates who are out can still become Guardian Angels
  changed = true; // something happened that players should hear about at once
  private fx: { n: number; kind: number; x: number; y: number; until: number }[] = [];
  private count = 0;

  constructor(code: string) {
    this.code = code;
  }

  get level(): Level {
    return this.phase === 'lobby' ? LOBBY : LEVELS[this.settings.map];
  }
  /** The locked room, in the form the level wants it. */
  private get locked() {
    return this.level.lock(this.doors?.room);
  }
  get(id: string | null) {
    return this.players.find((p) => p.id === id);
  }

  // ---- Coming and going ----

  /** Adds a player, or gives a returning one their seat back. Throws a message the player can read. */
  join(who: { key?: unknown; name?: unknown; look?: unknown }): string {
    if (typeof who.key !== 'string' || who.key.length < 16 || who.key.length > 64) throw new Refused('Please reload the page.');
    this.changed = true;
    const back = this.players.find((p) => p.key === who.key && !p.gone);
    if (back) {
      back.connected = true;
      return back.id;
    }
    if (this.phase !== 'lobby') throw new Refused(this.players.some((p) => p.key === who.key) ? 'You were away too long, so this round went on without you. Join again when it ends.' : 'A round is running. Try again when it ends.');
    if (this.players.length >= MAX_PLAYERS) throw new Refused('This room is full.');
    const name = clean(who.name, NAME_MAX);
    if (!plain(name)) throw new Refused('Pick a nickname first.');
    if (this.players.some((p) => plain(p.name) === plain(name))) throw new Refused('That nickname is taken in this room.');
    const look = dress(who.look), taken = this.players.map((p) => p.look.color);
    if (taken.includes(look.color)) look.color = COLORS.findIndex((_, i) => !taken.includes(i));
    const p: Player = { id: `p${++this.count}`, key: who.key, name, look, connected: true, awayUntil: 0, gone: false, ack: 0, budget: 0, ...LOBBY.seat(this.count % MAX_PLAYERS, MAX_PLAYERS), ...fresh() };
    this.players.push(p);
    this.host ||= p.id;
    return p.id;
  }

  /** The connection dropped: the seat stays reserved for a while. */
  drop(id: string) {
    const p = this.get(id);
    if (!p) return;
    this.changed = true;
    Object.assign(p, { connected: false, pad: -1, panel: null, openTask: -1, awayUntil: this.now + RECONNECT_TIME * 1000 });
  }

  /** The player is gone for good, by choice or after being away too long. */
  leave(id: string) {
    const p = this.get(id);
    if (!p) return;
    this.changed = true;
    Object.assign(p, { connected: false, gone: true, pad: -1, openTask: -1, vent: null });
    if (this.phase === 'lobby') this.players = this.players.filter((q) => q !== p);
    else if (!p.out) Object.assign(p, { out: 'left', announced: true });
    if (this.host === id) {
      const others = this.players.filter((q) => !q.gone);
      this.host = (others.find((q) => q.connected) ?? others[0])?.id ?? '';
    }
    this.checkWin();
  }

  // ---- What players can do ----

  /** Every message a player can send. Anything malformed or not allowed right now is ignored. */
  handle(id: string, type: string, data: unknown) {
    const p = this.get(id);
    if (!p || p.gone) return;
    if (type === 'move') return this.queue(p, data);
    this.changed = true;
    if (type === 'chat') this.say(p, data);
    else if (type === 'again') p.seesOver = false;
    else if (this.phase === 'lobby') this.inLobby(p, type, data);
    else if (this.phase === 'vote' && type === 'vote') {
      if (!p.out && !p.vote && (data === 'skip' || this.players.some((q) => q.id === data && !q.out))) p.vote = data as string;
    } else if (this.phase === 'play') {
      if (type === 'task') this.openTask(p, data);
      else if (type === 'taskDone') this.finishTask(p, data);
      else if (type === 'ability') useAbility(this, p, data);
      else if (!p.out) this.inPlay(p, type, data);
    }
  }

  /** Steps come in small groups, as [number of the first step, dx, dy, dx, dy, ...] with dx and dy from -100 to 100. */
  private queue(p: Player, data: unknown) {
    if (!Array.isArray(data) || data.length < 3 || data.length > 9 || data.length % 2 === 0 || !isInt(data[0], 1, 2 ** 40) || !data.slice(1).every((v) => isInt(v, -100, 100))) return;
    for (let i = 1, seq = data[0]; i < data.length; i += 2, seq++) {
      if (seq > (p.inputs.at(-1)?.[0] ?? p.ack)) p.inputs.push([seq, data[i], data[i + 1]]);
    }
    while (p.inputs.length > TICK) p.ack = p.inputs.shift()![0];
  }

  private inLobby(p: Player, type: string, data: unknown) {
    if (type === 'look') {
      const look = dress(data);
      if (this.players.some((q) => q !== p && q.look.color === look.color)) look.color = p.look.color;
      p.look = look;
    } else if (type === 'ready') p.ready = data === true;
    if (p.id !== this.host) return;
    if (type === 'setting' && Array.isArray(data) && typeof data[0] === 'string' && Object.hasOwn(SETTINGS, data[0]) && Number.isFinite(data[1])) {
      const key = data[0] as keyof Settings, { min, max, step } = SETTINGS[key];
      this.settings[key] = Math.min(max, Math.max(min, min + Math.round((data[1] - min) / step) * step));
    } else if (type === 'role' && Array.isArray(data) && SPECIAL.includes(data[0]) && isInt(data[1], 0, 3) && isInt(data[2], 0, 100)) {
      this.roles[data[0] as SpecialRole] = [data[1], Math.round(data[2] / 10) * 10];
    } else if (type === 'kick' && data !== p.id && typeof data === 'string') this.leave(data);
    else if (type === 'start' && this.players.length >= MIN_PLAYERS && this.players.every((q) => q === p || q.ready)) this.start();
  }

  /** Everything a living player can do while walking around. */
  private inPlay(p: Player, type: string, data: unknown) {
    const alien = teamOf(p.role) === 'alien', { sabotage, hunt } = this;
    if (type === 'vent') return this.useVent(p);
    if (type === 'crawl') { // from one vent to another in the same network
      const { vents } = this.level;
      if (p.vent !== null && isInt(data, 0, vents.length - 1) && vents[data].net === vents[p.vent].net) Object.assign(p, { vent: data, x: vents[data].x, y: vents[data].y });
      return;
    }
    if (p.vent !== null && type !== 'sabotage' && type !== 'doors') return; // nothing else works from inside a vent
    switch (type) {
      case 'kill': return this.kill(p, this.get(data as string));
      case 'report': {
        const body = !hunt && this.bodies.filter((b) => this.sees(p, b, REPORT_RANGE + LAG)).sort((a, b) => dist(p, a) - dist(p, b))[0];
        if (body) this.meet(p, body.id);
        return;
      }
      case 'button':
        if (hunt || sabotage || p.buttons < 1 || this.now < this.buttonAt || dist(p, this.level.def.table) > BUTTON_RANGE + LAG) return;
        p.buttons--;
        return this.meet(p, null);
      case 'sabotage':
        if (!alien || hunt || sabotage || this.now < this.sabotageAt) return;
        if (data === 'lights' || data === 'comms') this.sabotage = { kind: data };
        else if (data === 'reactor') this.sabotage = { kind: data, endsAt: this.after(REACTOR_TIME), ok: [false, false] };
        else if (data === 'oxygen') this.sabotage = { kind: data, endsAt: this.after(OXYGEN_TIME), ok: [false, false], code: String(randomInt(1000, 10_000)) };
        if (data === 'comms') for (const q of this.players) if (teamOf(q.role) === 'crew') this.close(q); // their screens go dark
        return;
      case 'doors':
        if (!alien || hunt || this.doors || this.now < this.doorsAt || typeof data !== 'string' || !this.level.roomIds.includes(data)) return;
        return this.lockDoors(data);
      case 'repair': // opens the light switches or the radio; anything else closes them
        p.repair = (data === 'lights' || data === 'comms') && sabotage?.kind === data && this.near(p, data) ? data : null;
        p.openedAt = this.now;
        if (p.repair) this.halt(p);
        return;
      case 'repaired':
        if (p.repair && p.repair === sabotage?.kind && this.near(p, p.repair) && this.now - p.openedAt >= MIN_TASK_TIME * 1000) this.calm();
        return;
      case 'pad': // holds one of the two reactor pads, or lets go
        p.pad = sabotage?.kind === 'reactor' && isInt(data, 0, 1) && this.near(p, ['reactorA', 'reactorB'][data]) ? data : -1;
        if (p.pad >= 0) this.halt(p);
        return;
      case 'code':
        if (sabotage?.kind !== 'oxygen' || !Array.isArray(data) || !isInt(data[0], 0, 1) || data[1] !== sabotage.code || !this.near(p, ['oxygenA', 'oxygenB'][data[0]])) return;
        sabotage.ok[data[0]] = true;
        if (sabotage.ok.every(Boolean)) this.calm();
        return;
      case 'panel': return this.openPanel(p, data);
      case 'watch':
        if (p.panel === 'cameras' && isInt(data, 0, this.level.def.halls.length - 1)) p.watching = data;
    }
  }

  private kill(p: Player, target?: Player) {
    if (teamOf(p.role) !== 'alien' || !target || target.out || teamOf(target.role) === 'alien' || target.vent !== null) return;
    if (this.now < p.killAt || this.hidden(p) || (this.hunt && this.now < this.hunt.startsAt)) return;
    if (!this.sees(p, target, KILL_RANGES[this.settings.killRange] + LAG)) return;
    p.killAt = this.after(this.hunt ? HIDE_KILL_COOLDOWN : this.settings.killCooldown);
    if (this.now < target.shieldUntil) {
      target.shieldUntil = 0;
      return this.show(FX.shield, target);
    }
    this.show(FX.kill, target);
    // For the Detective: the three players who were closest, by how they looked. Shuffled, so the order says nothing.
    const near = this.players.filter((q) => q !== target && !q.out).sort((a, b) => dist(a, target) - dist(b, target)).slice(0, 3).map((q) => q.shape ?? q.id);
    const { id, x, y, role } = target;
    this.bodies.push({ id, x, y, at: this.now, until: p.role === 'viper' ? this.after(DISSOLVE_TIME) : Infinity, near: shuffle(near) });
    if (role === 'noisemaker') this.noise = { x, y, until: this.after(NOISE_TIME) };
    this.close(target);
    Object.assign(target, { out: 'killed', by: p.shape ?? p.id, announced: !!this.hunt });
    this.promote(target);
    this.checkWin();
  }

  /** The first crewmates who are out become Guardian Angels, if the host allows any. */
  private promote(p: Player) {
    if (this.angels < 1 || teamOf(p.role) !== 'crew') return;
    this.angels--;
    Object.assign(p, { role: 'guardian', abilityAt: this.after(5), abilityUntil: 0, mark: null });
  }

  /** Aliens use vents freely. Engineers may stay for a while, and in Hide and Seek hiders may hide in them a few times. */
  private useVent(p: Player) {
    const seeker = this.hunt?.seeker === p.id, alien = teamOf(p.role) === 'alien';
    if (p.vent !== null) return this.leaveVent(p);
    if (seeker || this.hidden(p) || !(alien || (this.hunt ? p.ventsLeft > 0 : p.role === 'engineer' && this.now >= p.ventAt))) return;
    const { vents } = this.level, i = vents.map((_, n) => n).sort((a, b) => dist(p, vents[a]) - dist(p, vents[b]))[0];
    if (!this.sees(p, vents[i], VENT_RANGE + LAG)) return;
    if (this.hunt) p.ventsLeft--;
    this.show(FX.vent, vents[i]);
    this.close(p);
    Object.assign(p, { vent: i, x: vents[i].x, y: vents[i].y, ventUntil: alien ? 0 : this.after(this.hunt ? HIDER_VENT_STAY : VENT_STAY) });
  }
  private leaveVent(p: Player) {
    Object.assign(p, { vent: null, ventUntil: 0, ventAt: this.after(p.role === 'engineer' ? VENT_COOLDOWN : 0) });
    this.show(FX.vent, p);
  }

  private openPanel(p: Player, data: unknown) {
    if (p.panel === 'vitals' && p.abilityUntil) Object.assign(p, { battery: Math.max(0, p.abilityUntil - this.now) / 1000, abilityUntil: 0 }); // the Scientist keeps what is left
    p.panel = null;
    if (this.sabotage?.kind === 'comms' && teamOf(p.role) === 'crew') return;
    const here = (data === 'cameras' || data === 'vitals' || data === 'radar') && !!this.level.stations[data] && this.near(p, data);
    if (here) p.panel = data as Panel;
    else if (data === 'vitals' && p.role === 'scientist' && p.battery > 0) Object.assign(p, { panel: 'vitals', abilityUntil: this.after(p.battery) });
    if (here) this.halt(p);
  }

  // ---- Tasks ----

  /** Working takes standing at the right place. Ghosts have to fly there too. */
  private canDo(p: Player, task?: Task) {
    const comms = this.sabotage?.kind === 'comms' && teamOf(p.role) === 'crew';
    return !!task && !comms && p.vent === null && task.step < task.at.length && this.near(p, task.at[task.step]);
  }
  private openTask(p: Player, data: unknown) { // by its place in the player's list, or -1 to leave it
    p.openTask = isInt(data, 0, p.tasks.length - 1) && this.canDo(p, p.tasks[data]) ? data : -1;
    p.openedAt = this.now;
    if (p.openTask >= 0) this.halt(p);
  }
  private finishTask(p: Player, data: unknown) {
    const task = p.tasks[p.openTask];
    if (data !== p.openTask || !this.canDo(p, task) || this.now - p.openedAt < (task.type === 'scan' ? SCAN_TIME : MIN_TASK_TIME) * 1000) return;
    task.step++;
    p.openTask = -1;
    if (p.role === 'scientist') p.battery += BATTERY_PER_TASK;
    if (this.hunt && !p.out) this.hunt.endsAt -= TASK_BONUS * 1000;
    this.checkWin();
  }

  /** Steps finished, steps in the whole list, and steps somebody is still here to do. The aliens' tasks are fake and never count. */
  private work() {
    let done = 0, all = 0, open = 0;
    for (const p of this.players) {
      for (const task of teamOf(p.role) === 'crew' ? p.tasks : []) {
        done += task.step;
        all += task.at.length;
        if (!p.gone) open += task.at.length - task.step;
      }
    }
    return { done, all, open };
  }

  /** Different tasks, each at one of its places. Wiring has two stops, and engines are fuelled from a can that is filled elsewhere. */
  private taskList(): Task[] {
    return shuffle(Object.keys(TASKS) as TaskType[]).slice(0, this.settings.tasks).map((type) => {
      const places = shuffle(this.level.places(type));
      const at = type === 'fuel' ? ['fuelA', places.find((id) => id !== 'fuelA')!] : places.slice(0, type === 'wiring' ? 2 : 1);
      return { type, at, step: 0 };
    });
  }

  // ---- Helpers for the rules ----

  /** In range, with a clear line. Ghosts look through walls. */
  sees(p: Player, at: Spot, range: number) {
    return p.out ? dist(p, at) <= range : canSee(this.level, p, at, range, this.locked);
  }
  private near(p: Player, station: string) {
    return this.sees(p, this.level.stations[station], USE_RANGE + LAG);
  }
  /** A Phantom who has vanished. */
  hidden(p: Player) {
    return p.role === 'phantom' && this.now < p.abilityUntil;
  }
  /** Something happened here that everyone in sight should see. */
  show(kind: number, { x, y }: Spot) {
    this.fx.push({ n: ++this.count, kind, x, y, until: this.now + 500 }); // long enough to survive a few lost messages
  }
  after(seconds: number) {
    return this.now + seconds * 1000;
  }
  /** Stops a player where they are: steps still waiting in the queue are skipped. */
  private halt(p: Player) {
    p.ack = p.inputs.at(-1)?.[0] ?? p.ack;
    p.inputs = [];
  }
  /** Ends whatever a player has open or is holding. */
  private close(p: Player) {
    this.openPanel(p, null);
    Object.assign(p, { openTask: -1, repair: null, pad: -1 });
    this.halt(p);
  }

  // ---- Sabotage ----

  /** Locks a room for a while. Anyone standing in a doorway is moved to the nearest free tile. */
  private lockDoors(room: string) {
    this.doors = { room, until: this.after(DOOR_TIME) };
    this.doorsAt = this.after(DOOR_TIME + DOOR_COOLDOWN);
    const { level, locked } = this;
    for (const p of this.players) {
      const x = Math.floor(p.x), y = Math.floor(p.y);
      if (p.out || !level.blocksWalk(x, y, locked)) continue;
      const free: Spot[] = [];
      for (let ty = y - 3; ty <= y + 3; ty++) for (let tx = x - 3; tx <= x + 3; tx++) if (!level.blocksWalk(tx, ty, locked)) free.push({ x: tx + 0.5, y: ty + 0.5 });
      const spot = free.sort((a, b) => dist(p, a) - dist(p, b))[0];
      Object.assign(p, { x: spot.x, y: spot.y });
    }
  }

  /** The sabotage is over, and the aliens have to wait before the next one. */
  private calm() {
    this.sabotage = null;
    this.sabotageAt = this.after(this.settings.sabotageCooldown);
    for (const p of this.players) Object.assign(p, { pad: -1, repair: null });
  }

  /** Watches the pads and the clock of the running sabotage, and everything else that ends by itself. */
  private timers() {
    const s = this.sabotage;
    if (s?.kind === 'reactor') {
      s.ok = [0, 1].map((i) => this.players.some((p) => p.pad === i));
      if (s.ok.every(Boolean)) this.calm();
    }
    if (this.sabotage && 'endsAt' in this.sabotage && this.now >= this.sabotage.endsAt) {
      return this.end('alien', this.sabotage.kind === 'reactor' ? 'The reactor melted down.' : 'The oxygen ran out.');
    }
    if (this.doors && this.now >= this.doors.until) this.doors = null;
    if (this.noise && this.now >= this.noise.until) this.noise = null;
    this.bodies = this.bodies.filter((b) => this.now < b.until);
    this.fx = this.fx.filter((f) => this.now < f.until);
    for (const p of this.players) {
      if (p.ventUntil && this.now >= p.ventUntil) this.leaveVent(p);
      if (!p.abilityUntil || this.now < p.abilityUntil) continue;
      if (p.role === 'scientist') this.openPanel(p, null);
      else endAbility(this, p);
    }
    if (this.hunt && this.phase === 'play' && this.now >= this.hunt.endsAt) this.end('crew', 'Time is up, and somebody is still hiding.');
  }

  // ---- Winning ----

  /** Ends the round if somebody has won. */
  private checkWin() {
    if (this.phase === 'lobby') return;
    const living = this.players.filter((p) => !p.out), aliens = living.filter((p) => teamOf(p.role) === 'alien').length, crew = living.length - aliens;
    if (this.hunt) {
      if (!aliens) this.end('crew', 'The seeker is gone.');
      else if (!crew) this.end('alien', 'Everyone was found.');
      return;
    }
    const { done, all, open } = this.work();
    if (!aliens) this.end('crew', 'There is no alien left on board.');
    else if (aliens >= crew) this.end('alien', 'There are not enough crewmates left to stop them.');
    else if (!open) this.end('crew', done < all ? 'Everyone still here has finished their tasks.' : 'Every task is done.');
  }

  /** Everyone goes back to the lobby, where each player first sees how it ended. */
  private end(winner: Team, why: string) {
    this.over = { winner, why, hide: !!this.hunt, cast: this.players.map(({ id, name, look, role, out }) => ({ id, name, look, role, out })) };
    this.players = this.players.filter((p) => !p.gone);
    this.players.forEach((p, i) => Object.assign(p, fresh(), LOBBY.seat(i, this.players.length), { seesOver: true }));
    this.bodies = [];
    this.chat = [];
    this.fx = [];
    this.meeting = this.verdict = this.sabotage = this.doors = this.noise = this.hunt = null;
    this.enter('lobby', 0);
  }

  // ---- The course of a round ----

  private start() {
    const n = this.players.length, hide = this.settings.mode === 1;
    const { roles, angels } = hide ? { roles: shuffle(this.players.map((_, i): Role => (i ? 'crewmate' : 'impostor'))), angels: 0 } : deal(n, alienCount(n, this.settings.aliens), this.roles);
    this.enter('reveal', REVEAL_TIME); // from here on, `level` is the chosen map
    this.angels = angels;
    this.players.forEach((p, i) => {
      Object.assign(p, fresh(), this.level.seat(i, n), equip(roles[i]), { role: roles[i], tasks: this.taskList(), buttons: hide ? 0 : this.settings.buttons, ventsLeft: hide ? this.settings.hiderVents : 0 });
    });
    this.hunt = hide ? { seeker: this.players[roles.indexOf('impostor')].id, startsAt: 0, endsAt: 0, left: n - 1 } : null;
    this.bodies = [];
    this.chat = [];
    this.fx = [];
    this.sabotage = this.doors = this.noise = null;
  }

  /** Everyone walks around, with full cooldowns. */
  private play() {
    this.meeting = this.verdict = null;
    this.enter('play', 0);
    if (this.hunt) {
      this.hunt.startsAt = this.after(this.settings.hideTime);
      this.hunt.endsAt = this.hunt.startsAt + this.settings.huntTime * 1000;
    }
    this.sabotageAt = this.after(this.settings.sabotageCooldown);
    this.doorsAt = this.after(DOOR_COOLDOWN);
    this.buttonAt = this.after(this.settings.buttonCooldown);
    for (const p of this.players) {
      p.killAt = this.after(this.hunt ? 0 : this.settings.killCooldown);
      p.ventAt = p.role === 'engineer' ? this.after(10) : 0;
      p.abilityAt = this.after(10);
    }
  }

  private meet(caller: Player, body: string | null) {
    const news = this.players.filter((p) => p.out && !p.announced), living = this.players.filter((p) => !p.out);
    for (const p of news) p.announced = true;
    for (const p of this.players) {
      this.close(p);
      endAbility(this, p);
      Object.assign(p, { vote: null, vent: null, ventUntil: 0, shieldUntil: 0 });
    }
    this.sabotage = this.doors = this.noise = null;
    living.forEach((p, i) => Object.assign(p, this.level.seat(i, living.length)));
    this.meeting = { caller: caller.id, body, news: news.map((p) => p.id) };
    this.bodies = [];
    this.fx = [];
    this.chat = this.chat.filter((line) => line.out);
    if (this.settings.discussion) this.enter('discuss', this.settings.discussion);
    else this.enter('vote', this.settings.voting);
  }

  private countVotes() {
    // Someone may have left since: neither their own vote nor votes for them count.
    const votes = this.players.flatMap((p): [string, string][] => (p.vote && !p.out && !this.get(p.vote)?.out ? [[p.id, p.vote]] : []));
    const { ejected, counts } = tally(votes.map(([, vote]) => vote)), out = this.get(ejected), confirm = !!this.settings.confirm;
    if (out) Object.assign(out, { out: 'ejected', announced: true });
    this.verdict = {
      ejected, counts, votes: this.settings.anonymous ? null : votes,
      role: confirm && out ? out.role : null,
      left: confirm ? this.players.filter((p) => !p.out && teamOf(p.role) === 'alien').length : null,
    };
    if (out) this.promote(out);
    this.enter('result', RESULT_TIME);
  }

  /** The current phase ran out of time. */
  private next() {
    if (this.phase === 'discuss') this.enter('vote', this.settings.voting);
    else if (this.phase === 'vote') this.countVotes();
    else {
      this.play();
      this.checkWin(); // only now, so that everyone could see the result of the vote
    }
  }

  private enter(phase: Phase, seconds: number) {
    this.phase = phase;
    this.endsAt = seconds ? this.after(seconds) : 0;
    this.changed = true;
  }

  private say(p: Player, data: unknown) {
    const text = clean(data, CHAT_MAX), out = !!p.out;
    // The living talk only in meetings. Players who are out talk any time, to each other.
    if (!text || this.phase === 'lobby' || this.now < p.chatAt || (!out && this.phase !== 'discuss' && this.phase !== 'vote')) return;
    p.chatAt = this.after(0.8); // the game waits a full second, but messages can arrive closer together
    this.chat.push({ from: p.id, text, out });
    if (this.chat.filter((line) => line.out === out).length > CHAT_KEPT) this.chat.splice(this.chat.findIndex((line) => line.out === out), 1);
  }

  // ---- Time ----

  tick(dt: number) {
    this.now += dt;
    for (const p of [...this.players]) if (!p.connected && !p.gone && this.now >= p.awayUntil) this.leave(p.id);
    const voted = this.phase === 'vote' && this.players.every((p) => p.out || !p.connected || p.vote);
    if (voted || (this.endsAt && this.now >= this.endsAt)) this.next();
    for (const p of this.players) this.walk(p, dt);
    if (this.phase === 'play') this.timers();
  }

  /** Takes the steps a player sent, but never faster than time allows. */
  private walk(p: Player, dt: number) {
    p.budget = Math.min(p.budget + (dt * TICK) / 1000, BURST);
    const free = (this.phase === 'play' || this.phase === 'lobby') && p.vent === null, speed = this.phase === 'lobby' ? 1 : speedOf(p.id, this.settings, this.hunt, this.now);
    while (p.inputs.length && p.budget >= 1) {
      const [seq, dx, dy] = p.inputs.shift()!;
      p.ack = seq;
      p.budget--;
      if (!free) continue;
      if (p.out) fly(this.level, p, dx / 100, dy / 100, speed);
      else step(this.level, p, dx / 100, dy / 100, speed, this.locked);
      if ((dx || dy) && (p.panel || p.pad >= 0 || p.repair)) { // walking away lets go of everything, except the Scientist's own screen
        if (p.panel && !p.abilityUntil) this.openPanel(p, null);
        Object.assign(p, { pad: -1, repair: null });
      }
    }
  }

  // ---- What players get to know. These two are the only ways game data leaves the server. ----

  /** Slow-changing data for one player. */
  viewFor(v: Player): View {
    const alien = teamOf(v.role) === 'alien', { done, all } = this.work(), dark = this.sabotage?.kind === 'comms' && !alien;
    return {
      code: this.code, phase: this.phase, endsAt: this.endsAt, host: this.host, you: v.id, settings: this.settings, roles: this.roles,
      players: this.players.map((p) => ({ id: p.id, name: p.name, look: p.look, ready: p.ready, connected: p.connected, out: p.announced || v.out || p === v ? p.out : null })),
      progress: dark ? -1 : all ? done / all : 0, // does not move when someone leaves: that would tell whether they were crew
      sabotage: this.sabotage, doors: this.doors, noise: this.noise, buttonAt: this.buttonAt,
      hunt: this.hunt && { ...this.hunt, left: this.players.filter((p) => !p.out && p.id !== this.hunt!.seeker).length },
      me: {
        role: v.role, out: v.out, by: v.by, tasks: dark ? [] : v.tasks, buttons: v.buttons, watching: v.panel === 'cameras' ? v.watching : null, panel: v.panel,
        mates: alien ? this.players.filter((p) => p !== v && teamOf(p.role) === 'alien').map((p) => p.id) : [],
        killAt: alien ? v.killAt : 0, sabotageAt: alien ? this.sabotageAt : 0, doorsAt: alien ? this.doorsAt : 0,
        ventAt: v.ventAt, abilityAt: v.abilityAt, abilityUntil: v.abilityUntil, mark: v.mark,
        vent: v.vent, ventUntil: v.ventUntil, ventsLeft: v.ventsLeft, battery: v.battery, notes: v.notes,
      },
      meeting: this.meeting && { ...this.meeting, voted: this.phase === 'vote' ? this.players.filter((p) => p.vote).map((p) => p.id) : [] },
      verdict: this.verdict,
      chat: this.chat.filter((line) => !line.out || v.out),
      over: v.seesOver ? this.over : null,
    };
  }

  /** Positions for one player: only what is in sight or on their security screen, or everything once they are out. */
  snapFor(v: Player): Snap {
    const { level, locked, hunt } = this, playing = this.phase === 'play', all = !playing || !!v.out;
    const hall = v.panel === 'cameras' ? level.def.halls[v.watching].rect : null, range = sightOf(v.role, this.settings, this.sabotage);
    const blind = hunt?.seeker === v.id && this.now < hunt.startsAt; // the seeker counts with closed eyes
    const inSight = (o: Spot) => all || (!blind && (hall ? inRect(o.x, o.y, hall) : canSee(level, v, o, range, locked)));
    const index = (id: string) => this.players.findIndex((p) => p.id === id);
    const spot = (o: Spot) => [Math.round(o.x * 100), Math.round(o.y * 100)];
    const mate = teamOf(v.role) === 'alien';

    const p = this.players.flatMap((o) => {
      if (o === v || (o.out && (!v.out || o.gone))) return [];
      const faded = this.hidden(o) || o.vent !== null;
      if ((faded && !v.out && !(mate && o.vent === null && teamOf(o.role) === 'alien')) || !inSight(o)) return []; // the invisible are not even sent
      const scanning = playing && !!this.settings.visual && !o.out && teamOf(o.role) === 'crew' && o.tasks[o.openTask]?.type === 'scan';
      const flags = (scanning ? SCANNING : 0) | (faded ? FADED : 0) | (v.out && this.now < o.shieldUntil ? SHIELDED : 0) | (o.out ? GHOST : 0);
      return [index(v.out ? o.id : o.shape ?? o.id), ...spot(o), flags]; // a disguise is only seen through by ghosts
    });
    const snap: Snap = {
      t: Math.round(this.now), ack: v.ack, x: v.x, y: v.y, p,
      b: this.bodies.filter(inSight).flatMap((b) => [index(b.id), ...spot(b), b.until < Infinity ? Math.round(((this.now - b.at) / (b.until - b.at)) * 100) : 0]),
      e: this.fx.filter(inSight).flatMap((f) => [f.n, f.kind, ...spot(f)]),
    };
    if (!playing) return snap;
    if (v.panel === 'radar') {
      const there = [...this.players.filter((o) => !o.out && o.vent === null && !this.hidden(o)), ...this.bodies].map((o) => level.roomAt(o));
      snap.c = level.roomIds.map((room) => there.filter((r) => r === room).length);
    }
    if (v.panel === 'vitals') snap.v = this.players.map((o) => (!o.out ? 0 : o.out === 'left' ? 2 : 1));
    if (v.trail && this.sabotage?.kind !== 'comms') {
      const target = this.get(v.trail), at = target?.out ? this.bodies.find((b) => b.id === target.id) : target;
      if (at) snap.k = spot(at);
    }
    if (hunt && !v.out) {
      const hiders = this.players.filter((o) => !o.out && o.id !== hunt.seeker), seeker = this.get(hunt.seeker)!, final = this.now - (hunt.endsAt - FINAL_TIME * 1000);
      if (v === seeker) {
        if (final >= 0 && final % (PING_EVERY * 1000) < 1500) snap.k = hiders.flatMap(spot);
      } else if (this.now >= hunt.startsAt) snap.d = [5, 9, 14, 20].filter((d) => dist(v, seeker) < d).length;
    }
    return snap;
  }
}

/**
 * Who the votes eject: whoever has the most, or nobody on a tie or when "skip" is on top.
 * Counts are ordered by size, then name, so their order never hints at who voted for whom.
 */
export function tally(votes: string[]): { ejected: string | null; counts: [string, number][] } {
  const counts = new Map<string, number>();
  for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), [first, second] = ranked;
  return { ejected: first && first[0] !== 'skip' && first[1] !== second?.[1] ? first[0] : null, counts: ranked };
}
