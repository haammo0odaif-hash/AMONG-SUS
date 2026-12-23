import { useEffect } from 'react';
import type { View } from '../../shared/types.ts';
import type { IconName } from '../art.ts';
import { play } from '../audio.ts';
import { levelOf, secondsTo } from '../net.ts';
import { useTicking } from '../store.ts';
import { Icon } from '../ui.tsx';

/** The name of the room a station is in. */
export const roomOf = (v: View, station: string) => {
  const level = levelOf(v), id = level.roomAt(level.stations[station]);
  return id ? level.def.rooms[id].name : 'the hallway';
};

/** "Admin and Medbay", or just "Reactor" when both are in the same room. */
const places = (v: View, a: string, b: string) => [...new Set([roomOf(v, a), roomOf(v, b)])].join(' and ');

function describe(v: View): { icon: IconName; title: string; text: string; urgent: boolean } | null {
  const s = v.sabotage;
  if (s?.kind === 'reactor') return { icon: 'reactor', title: `Reactor meltdown: ${secondsTo(s.endsAt)}s`, text: `Hold both pads at the same time in ${places(v, 'reactorA', 'reactorB')}. Held now: ${s.ok.filter(Boolean).length} of 2.`, urgent: true };
  if (s?.kind === 'oxygen') return { icon: 'oxygen', title: `Oxygen is running out: ${secondsTo(s.endsAt)}s`, text: `Enter the code at both keypads in ${places(v, 'oxygenA', 'oxygenB')}. Done: ${s.ok.filter(Boolean).length} of 2.`, urgent: true };
  if (s?.kind === 'lights') return { icon: 'lights', title: 'The lights are out', text: `Flip the switches in ${roomOf(v, 'lights')}.`, urgent: false };
  if (s?.kind === 'comms') return { icon: 'comms', title: 'Communications are down', text: `Tune the radio in ${roomOf(v, 'comms')}.`, urgent: false };
  if (v.noise) return { icon: 'megaphone', title: 'A Noisemaker needs help!', text: 'The red arrow shows where.', urgent: false };
  return null;
}

/** The big warning at the top of the screen, with its siren. */
export function Alert({ v }: { v: View }) {
  useTicking(250);
  const it = describe(v), urgent = !!it?.urgent, on = !!v.sabotage;
  useEffect(() => {
    if (!on) return;
    let timer = 0;
    const siren = () => {
      const s = v.sabotage!, left = 'endsAt' in s ? secondsTo(s.endsAt) : 99;
      play('siren', urgent ? 1 : 0.45);
      timer = window.setTimeout(siren, urgent ? (left > 15 ? 1700 : 850) : 6000);
    };
    siren();
    return () => clearTimeout(timer);
  }, [on, urgent]);
  if (!it) return null;
  return (
    <>
      {urgent && <i className="animate-glow fixed inset-0 shadow-[inset_0_0_9rem_1rem_rgba(239,62,74,.75)]" aria-hidden="true" />}
      <div role="alert" className="glass animate-pop relative flex max-w-[31rem] items-center gap-3 !border-stop bg-[#3c0f2c]/90 px-4 py-2">
        <Icon name={it.icon} className="size-12 shrink-0" />
        <div className="leading-tight"><b className="title text-2xl text-[#ffb3b8]">{it.title}</b><p className="text-base">{it.text}</p></div>
      </div>
    </>
  );
}

/** The same warning in the title bar of a card, because a card covers everything else. */
export function AlarmChip({ v }: { v: View }) {
  useTicking(250);
  const it = describe(v);
  return it && <span role="alert" className="flex items-center gap-2 rounded-xl border-2 border-stop bg-[#3c0f2c] px-3 py-1.5 text-lg font-semibold"><Icon name={it.icon} className="size-7 shrink-0" />{it.title}</span>;
}
