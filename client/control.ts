import { BUTTON_RANGE, FADED, GHOST, KILL_RANGES, REPORT_RANGE, SHIELD_RANGE, teamOf, TRACK_RANGE, USE_RANGE, VENT_RANGE } from '../shared/constants.ts';
import { dist, type Spot } from '../shared/level.ts';
import { canSee } from '../shared/move.ts';
import type { Panel, View } from '../shared/types.ts';
import { play } from './audio.ts';
import { closePopup, nav, openPopup, type Popup } from './nav.ts';
import { act, type Actor, type Fallen, levelOf, me, net, serverNow } from './net.ts';
import { store } from './store.ts';

/** Where the player is steering, each axis from -1 to 1. The world reads it on every frame, so it is no React state. */
export const stick = { x: 0, y: 0 };

/** What the Use button would open right here. */
export type Use = Extract<Popup, { kind: 'task' | 'repair' }> | { kind: 'button' } | { kind: 'panel'; what: Panel };

/** What this player can reach at this moment. The server checks every action again; this only decides which buttons light up. */
export const reach = store({
  use: null as Use | null,
  body: false, // something to report
  target: '', // whom an alien could take out
  friend: '', // whom a Tracker or a Guardian Angel could use their ability on
  vent: false,
  spot: { x: 0, y: 0 }, // roughly where we are, for maps
});

/** The stations this player should go to: their own tasks, and whatever is broken. */
export function needed(v: View): { tasks: string[]; broken: string[] } {
  const s = v.sabotage;
  return {
    tasks: v.phase !== 'play' || v.hunt?.seeker === v.you ? [] : v.me.tasks.flatMap((task) => task.at.slice(task.step, task.step + 1)),
    broken: !s || v.me.out ? [] : s.kind === 'reactor' ? ['reactorA', 'reactorB'] : s.kind === 'oxygen' ? ['oxygenA', 'oxygenB'].filter((_, i) => !s.ok[i]) : [s.kind],
  };
}

/** Works out what is in reach. The world calls this ten times a second. */
export function feel(v: View, actors: Actor[], bodies: Fallen[]) {
  const level = levelOf(v), locked = level.lock(v.doors?.room), alive = !v.me.out, free = v.phase === 'play' && v.me.vent === null && !v.me.watching;
  const close = (at: Spot | undefined, range: number) => !!at && (alive ? canSee(level, me, at, range, locked) : dist(me, at) <= range);
  const at = (station: string) => close(level.stations[station], USE_RANGE);
  const nearest = (range: number, fits: (a: Actor) => boolean) => {
    const best = actors.filter((a) => !(a.flags & (GHOST | FADED)) && dist(me, a) <= range && fits(a)).sort((a, b) => dist(me, a) - dist(me, b))[0];
    return best ? v.players[best.index].id : '';
  };
  const now = {
    use: free ? usable(v, alive, at) : null,
    body: free && alive && !v.hunt && bodies.some((b) => dist(me, b) <= REPORT_RANGE),
    target: free && alive && teamOf(v.me.role) === 'alien' ? nearest(KILL_RANGES[v.settings.killRange], (a) => !v.me.mates.includes(v.players[a.index].id)) : '',
    friend: free && (alive ? v.me.role === 'tracker' : v.me.role === 'guardian') ? nearest(alive ? TRACK_RANGE : SHIELD_RANGE, () => true) : '',
    vent: v.me.vent !== null || (free && alive && level.vents.some((spot) => close(spot, VENT_RANGE))),
    spot: { x: Math.round(me.x * 2) / 2, y: Math.round(me.y * 2) / 2 },
  };
  if (JSON.stringify(now) !== JSON.stringify(reach.get())) reach.set(now);
}

function usable(v: View, alive: boolean, at: (station: string) => boolean): Use | null {
  const s = v.sabotage, crew = teamOf(v.me.role) === 'crew';
  if (alive && s) {
    if ((s.kind === 'lights' || s.kind === 'comms') && at(s.kind)) return { kind: 'repair', what: s.kind, side: 0 };
    if (s.kind === 'reactor' || s.kind === 'oxygen') {
      const side = [`${s.kind}A`, `${s.kind}B`].findIndex((id, i) => at(id) && !(s.kind === 'oxygen' && s.ok[i]));
      if (side >= 0) return { kind: 'repair', what: s.kind, side };
    }
  }
  if (v.hunt?.seeker !== v.you) {
    const { stations } = levelOf(v), todo = v.me.tasks.map((task, index) => ({ index, id: task.at[task.step] })).filter(({ id }) => id && at(id)).sort((a, b) => dist(me, stations[a.id]) - dist(me, stations[b.id]))[0];
    if (todo) return { kind: 'task', index: todo.index };
  }
  if (!alive) return null;
  const panel = (['cameras', 'vitals', 'radar'] as const).find(at);
  if (panel && !(s?.kind === 'comms' && crew)) return { kind: 'panel', what: panel };
  return !v.hunt && dist(me, levelOf(v).def.table) <= BUTTON_RANGE ? { kind: 'button' } : null;
}

/** Seconds until something is ready again. */
export const wait = (readyAt: number) => Math.max(0, Math.ceil((readyAt - serverNow()) / 1000));

/** Everything a button or a key can do during a round. */
export const ACTIONS = {
  use() {
    const { use } = reach.get();
    if (use?.kind === 'panel') act('panel', use.what);
    else if (use) openPopup(use);
  },
  report: () => { if (reach.get().body) act('report'); },
  kill(v: View) {
    if (reach.get().target && !wait(v.me.killAt)) act('kill', reach.get().target);
  },
  vent: (v: View) => { if (reach.get().vent && !(v.me.vent === null && wait(v.me.ventAt))) act('vent'); },
  sabotage: (v: View) => { if (teamOf(v.me.role) === 'alien' && !v.me.out && !v.hunt) openPopup({ kind: 'sabotage' }); },
  ability(v: View) {
    const { role, abilityAt, abilityUntil, panel } = v.me, running = !!abilityUntil, { friend } = reach.get();
    if (role === 'scientist') act('panel', panel === 'vitals' ? null : 'vitals');
    else if (role === 'detective') {
      if (reach.get().body) act('ability');
      openPopup({ kind: 'notes' });
    }
    else if (running && (role === 'shapeshifter' || role === 'phantom')) act('ability');
    else if (wait(abilityAt)) return;
    else if (role === 'shapeshifter') openPopup({ kind: 'shift' });
    else if (role === 'phantom') act('ability');
    else if (friend) act('ability', friend);
  },
  map: () => openPopup({ kind: 'map' }),
};
export type Action = keyof typeof ACTIONS;

export function press(name: Action) {
  const { view, resuming } = net.get();
  if (!view || resuming || view.phase !== 'play' || nav.get().popup) return;
  ACTIONS[name](view);
}

// ---- Keyboard, for playing on a computer ----
const KEYS: Record<string, Action> = { KeyE: 'use', Space: 'use', KeyR: 'report', KeyQ: 'kill', KeyF: 'sabotage', KeyV: 'vent', KeyC: 'ability', KeyM: 'map' };
const WALK: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const held = new Set<string>();
function steer() {
  const all = [...held].map((code) => WALK[code]), sum = (i: 0 | 1) => Math.sign(all.reduce((n, by) => n + by[i], 0));
  stick.x = sum(0);
  stick.y = sum(1);
}
addEventListener('keydown', (e) => {
  if (!net.get().view || (e.target as Element).closest('input, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (WALK[e.code]) {
    held.add(e.code);
    steer();
  } else if (KEYS[e.code] && !e.repeat) press(KEYS[e.code]);
  else return;
  e.preventDefault(); // Space would also press whichever button was clicked last
});
addEventListener('keyup', (e) => { if (held.delete(e.code)) steer(); });
addEventListener('blur', () => { if (held.size) held.clear(), steer(); });

// ---- Cards close by themselves when what they are about is over ----
let moment = '';
net.watch(() => {
  const { view: v, resuming } = net.get(), { popup } = nav.get();
  const now = `${v?.code}${v?.phase}${v?.me.out}${!!v?.over}${resuming}`;
  if (now !== moment) {
    moment = now;
    closePopup(); // it would cover the next screen, and a task finished while reconnecting would be lost
  } else if (popup?.kind === 'repair' && v?.sabotage?.kind !== popup.what) {
    play('repaired');
    closePopup();
  } else if (popup?.kind === 'player' && !v?.players.some((p) => p.id === popup.id)) closePopup();
});
