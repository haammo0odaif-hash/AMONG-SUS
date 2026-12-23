import type { ReactNode } from 'react';
import { teamOf } from '../../shared/constants.ts';
import { kindOf } from '../../shared/level.ts';
import type { View } from '../../shared/types.ts';
import type { IconName } from '../art.ts';
import { type Action, press, reach, wait } from '../control.ts';
import { act, levelOf, secondsTo } from '../net.ts';
import { useStore, useTicking } from '../store.ts';
import { Icon } from '../ui.tsx';

const TONES = { red: 'from-[#ff6a70] to-[#c81f30]', blue: 'from-[#4b84ff] to-[#2450d8]', yellow: 'from-[#ffe05e] to-[#ffb01c] text-ink', green: 'from-[#5be37c] to-[#1a9a41]', purple: 'from-[#a878ff] to-[#6a36c9]' };

/** A round button. It reacts the moment it is touched, so it works while another finger steers (see `data-now` in main.tsx). */
function ActionButton({ name, label, icon, tone, area, on, count = 0, badge, glow = false }: { name: Action; label: string; icon: IconName; tone: keyof typeof TONES; area: string; on: boolean; count?: number; badge?: ReactNode; glow?: boolean }) {
  return (
    <button type="button" data-now data-action={name} disabled={!on || count > 0} style={{ gridArea: area }} onPointerDown={(e) => { e.preventDefault(); press(name); }} onClick={(e) => { if (!e.detail) press(name); }}
      className={`title relative grid size-[6.4rem] place-content-center justify-items-center rounded-full border-4 border-ink bg-linear-to-b text-lg shadow-[inset_0_4px_0_rgba(255,255,255,.35),0_4px_0_#0c1130] active:translate-y-0.5 disabled:brightness-[.62] disabled:saturate-50 ${TONES[tone]} ${glow ? 'ring-4 ring-white/80' : ''}`}>
      <Icon name={icon} className={`size-14 ${count ? 'opacity-35' : ''}`} />
      <span className="-mt-1 leading-none [text-shadow:0_2px_0_rgba(6,10,40,.45)]">{label}</span>
      {count > 0 && <b className="absolute inset-0 grid place-items-center pb-5 text-5xl text-white [text-shadow:0_3px_0_#0c1130]">{count}</b>}
      {badge !== undefined && <b className="absolute -top-1 -right-1 min-w-8 rounded-full border-3 border-ink bg-snow px-1.5 text-center text-base text-ink">{badge}</b>}
    </button>
  );
}

/** Everything the player can do right now, bottom right. Which buttons there are depends on the role. */
export function Buttons({ v }: { v: View }) {
  useTicking(200);
  const r = useStore(reach), { me } = v, alien = teamOf(me.role) === 'alien', alive = !me.out, inVent = me.vent !== null, hunted = !!v.hunt && v.hunt.seeker !== v.you;
  const use = r.use, useIcon: IconName = use?.kind === 'task' ? (kindOf(me.tasks[use.index].at[me.tasks[use.index].step] ?? 'use') as IconName) : use?.kind === 'repair' ? use.what : use?.kind === 'panel' ? use.what : use?.kind === 'button' ? 'button' : 'use';
  const vents = alive && (alien ? v.hunt?.seeker !== v.you : hunted ? me.ventsLeft > 0 || inVent : me.role === 'engineer');
  return (
    <div className="absolute right-(--right) bottom-(--bottom) grid grid-cols-[repeat(3,6.4rem)] gap-3" style={{ gridTemplateAreas: '"vent sabotage report" "ability kill use"' }}>
      {!(v.hunt?.seeker === v.you) && <ActionButton name="use" label="Use" icon={useIcon} tone="blue" area="use" on={!!use} glow={!!use} />}
      {alive && !v.hunt && <ActionButton name="report" label="Report" icon="report" tone="yellow" area="report" on={r.body} glow={r.body} />}
      {alive && alien && <ActionButton name="kill" label={v.hunt ? 'Catch' : 'Kill'} icon={v.hunt ? 'use' : 'kill'} tone="red" area={v.hunt ? 'use' : 'kill'} on={!!r.target} count={wait(me.killAt)} glow={!!r.target && !wait(me.killAt)} />}
      {alive && alien && !v.hunt && <ActionButton name="sabotage" label="Sabotage" icon="sabotage" tone="red" area="sabotage" on />}
      {vents && <ActionButton name="vent" label={inVent ? 'Leave' : 'Vent'} icon="vent" tone="purple" area={alien ? 'vent' : 'kill'} on={r.vent} count={inVent ? 0 : wait(me.ventAt)} badge={me.ventUntil ? `${secondsTo(me.ventUntil)}s` : hunted ? me.ventsLeft : undefined} glow={inVent} />}
      {!v.hunt && <Ability v={v} area={alien ? 'ability' : me.role === 'engineer' ? 'sabotage' : 'kill'} />}
    </div>
  );
}

/** The button of the player's own role. */
function Ability({ v, area }: { v: View; area: string }) {
  const { me } = v, r = useStore(reach), running = me.abilityUntil > 0, left = running ? secondsTo(me.abilityUntil) : 0, count = running ? 0 : wait(me.abilityAt), badge = running ? `${left}s` : undefined;
  const mark = v.players.find((p) => p.id === me.mark)?.name, alive = !me.out;
  const props = { name: 'ability' as const, area, badge, tone: 'green' as const };
  if (me.role === 'guardian') return <ActionButton {...props} label="Protect" icon="shield" on={!!r.friend && !running} count={count} glow={!!r.friend && !count} />;
  if (!alive) return null;
  if (me.role === 'scientist') return <ActionButton {...props} label="Vitals" icon="vitals" on={me.battery > 0 || running} badge={running ? badge : `${Math.ceil(me.battery)}s`} />;
  if (me.role === 'tracker') return <ActionButton {...props} label={running ? mark ?? 'Track' : 'Track'} icon="track" on={!!r.friend && !running} count={count} glow={!!r.friend && !running && !count} />;
  if (me.role === 'detective') return <ActionButton {...props} label={r.body ? 'Inspect' : 'Notes'} icon="inspect" on={r.body || me.notes.length > 0} badge={me.notes.length || undefined} glow={r.body} />;
  if (me.role === 'shapeshifter') return <ActionButton {...props} label={running ? 'Shift back' : 'Shift'} icon="shift" tone="purple" on={me.vent === null} count={count} />;
  if (me.role === 'phantom') return <ActionButton {...props} label={running ? 'Appear' : 'Vanish'} icon="vanish" tone="purple" on={me.vent === null} count={count} />;
  return null;
}

/** While in a vent: an arrow towards each vent it is connected to. */
export function VentArrows({ v }: { v: View }) {
  const level = levelOf(v), here = level.vents[v.me.vent!];
  const others = level.vents.map((spot, i) => ({ ...spot, i, a: Math.atan2(spot.y - here.y, spot.x - here.x) })).map((o) => ({ ...o, way: o.a })).filter((o) => o.net === here.net && o.i !== v.me.vent).sort((a, b) => a.a - b.a);
  // Arrows that would cover each other push each other aside.
  for (let round = 0; round < 40; round++) others.forEach((o, i) => {
    const next = others[(i + 1) % others.length], gap = (next.a - o.a + 4 * Math.PI) % (2 * Math.PI);
    if (o === next || gap > 0.85) return;
    o.a -= (0.86 - gap) / 2;
    next.a += (0.86 - gap) / 2;
  });
  return others.map(({ i, a, way, x, y }) => (
    <button key={i} type="button" aria-label={`Crawl to ${level.def.rooms[level.roomAt({ x, y }) ?? '']?.name ?? 'the next vent'}`} onClick={() => act('crawl', i)} style={{ left: `calc(50% + ${Math.cos(a) * 10}rem)`, top: `calc(50% + ${Math.sin(a) * 9}rem)` }}
      className="absolute grid size-20 -translate-1/2 place-items-center rounded-full border-4 border-ink bg-linear-to-b from-[#a878ff] to-[#6a36c9]">
      <svg viewBox="-28 -28 56 56" className="size-12" style={{ rotate: `${way}rad` }} aria-hidden="true"><path d="M-18-8H2V-20L22 0L2 20V8H-18Z" fill="#fff" stroke="#0c1130" strokeWidth="4" strokeLinejoin="round" /></svg>
    </button>));
}
