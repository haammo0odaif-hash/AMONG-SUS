import { randomInt } from 'node:crypto';
import {
  BATTERY_START, FX, LAG, REPORT_RANGE, type RoleSettings, SHIELD_COOLDOWN, SHIELD_RANGE, SHIELD_TIME, SHIFT_COOLDOWN, SHIFT_TIME, SPECIAL, teamOf, TRACK_COOLDOWN, TRACK_RANGE,
  TRACK_TIME, VANISH_COOLDOWN, VANISH_TIME,
} from '../shared/constants.ts';
import { dist } from '../shared/level.ts';
import type { Role, Team } from '../shared/types.ts';
import type { Game, Player } from './game.ts';

/** A fair shuffle nobody can predict from earlier results. */
export function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How many aliens there are: the host's choice or a fitting number, but always fewer than half, because they win when they are half. */
export const alienCount = (players: number, wanted: number) => Math.min(wanted || (players <= 6 ? 1 : players <= 11 ? 2 : 3), Math.ceil(players / 2) - 1);

/**
 * Gives every player of a round a role. First the aliens are drawn. Then each special role rolls its chance once for every
 * player it may have, and the roles that came up are handed out in random order. Everyone else is a Crewmate or an Impostor.
 * Guardian Angels are only counted here: the first crewmates who are out take those places later.
 */
export function deal(players: number, aliens: number, settings: RoleSettings): { roles: Role[]; angels: number } {
  const rolled = (team: Team) => shuffle(SPECIAL.filter((role) => teamOf(role) === team).flatMap((role) => {
    const [max, chance] = settings[role];
    return Array.from({ length: max }, () => role).filter(() => randomInt(100) < chance);
  }));
  const bad = rolled('alien'), good = rolled('crew'), special = good.filter((role) => role !== 'guardian');
  const order = shuffle(Array.from({ length: players }, (_, i) => i)), roles: Role[] = [];
  order.forEach((player, i) => (roles[player] = i < aliens ? bad[i] ?? 'impostor' : special[i - aliens] ?? 'crewmate'));
  return { roles, angels: good.length - special.length };
}

/** What a role's own ability starts a round with. */
export const equip = (role: Role) => ({ battery: role === 'scientist' ? BATTERY_START : 0 });

/** The ability button. `data` is the player it is used on, if it needs one. Returns silently when it is not allowed right now. */
export function useAbility(game: Game, p: Player, data: unknown) {
  const { now } = game;
  // Pressing again ends a disguise or invisibility early.
  if (now < p.abilityUntil && (p.role === 'shapeshifter' || p.role === 'phantom')) return endAbility(game, p);
  if (now < p.abilityAt || p.vent !== null) return;
  const start = (time: number, cooldown: number) => Object.assign(p, { abilityUntil: now + time * 1000, abilityAt: now + (time + cooldown) * 1000 });

  if (p.role === 'guardian' && p.out) {
    const target = game.players.find((q) => q.id === data && !q.out);
    if (!target || dist(p, target) > SHIELD_RANGE + LAG) return;
    target.shieldUntil = now + SHIELD_TIME * 1000;
    start(SHIELD_TIME, SHIELD_COOLDOWN);
    p.mark = target.id;
  }
  if (p.out) return; // every other ability needs a living player

  if (p.role === 'tracker') {
    // Someone in disguise is followed under the name they show, or the Tracker would learn who they really are.
    const target = game.players.find((q) => q !== p && !q.out && q.vent === null && !game.hidden(q) && (q.shape ?? q.id) === data && game.sees(p, q, TRACK_RANGE + LAG));
    if (!target) return;
    start(TRACK_TIME, TRACK_COOLDOWN);
    Object.assign(p, { mark: target.shape ?? target.id, trail: target.id });
  } else if (p.role === 'shapeshifter') {
    if (data === p.id || !game.players.some((q) => q.id === data)) return;
    start(SHIFT_TIME, SHIFT_COOLDOWN);
    p.mark = p.shape = data as string;
    game.show(FX.shift, p);
  } else if (p.role === 'phantom') {
    start(VANISH_TIME, VANISH_COOLDOWN);
    game.show(FX.vanish, p);
  } else if (p.role === 'detective') {
    const body = game.bodies.filter((b) => game.sees(p, b, REPORT_RANGE + LAG)).sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (body && !p.notes.some((note) => note.victim === body.id)) p.notes.push({ victim: body.id, ago: Math.round((now - body.at) / 1000), near: body.near });
  }
}

/** The ability has run out, was ended early, or a meeting began. */
export function endAbility(game: Game, p: Player) {
  if (!p.abilityUntil) return;
  if (p.role === 'shapeshifter') game.show(FX.shift, p);
  if (p.role === 'phantom') game.show(FX.vanish, p);
  if (p.role === 'shapeshifter' || p.role === 'phantom') p.abilityAt = game.now + (p.role === 'phantom' ? VANISH_COOLDOWN : SHIFT_COOLDOWN) * 1000;
  Object.assign(p, { abilityUntil: 0, mark: null, trail: null, shape: null });
}
