import { useMemo } from 'react';
import { ROLES, teamOf } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { act } from '../net.ts';
import { Astronaut, Button } from '../ui.tsx';

/** Whether this player's side won. */
export const won = (v: View) => { const mine = v.over!.cast.find((c) => c.id === v.you); return !!mine && teamOf(mine.role) === v.over!.winner; };

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ left: `${Math.random() * 100}%`, background: ['#ffc928', '#35c759', '#4cc3ff', '#ef3e4a', '#ff6fbd', '#8b4be8'][i % 6], animationDelay: `${-Math.random() * 5}s`, animationDuration: `${3.4 + Math.random() * 2.6}s` })), []);
  return <div className="absolute inset-0 overflow-hidden" aria-hidden="true">{bits.map((style, i) => <i key={i} className="animate-confetti absolute -top-6 h-5 w-2.5 rounded-xs" style={style} />)}</div>;
}

/** Victory or defeat, with everyone's role. */
export function Ending({ v }: { v: View }) {
  const { winner, why, cast, hide } = v.over!, victory = won(v);
  const teams = [cast.filter((c) => teamOf(c.role) === winner), cast.filter((c) => teamOf(c.role) !== winner)];
  const named = (team: 'crew' | 'alien') => (hide ? (team === 'crew' ? 'Hiders' : 'Seeker') : team === 'crew' ? 'Crewmates' : cast.filter((c) => teamOf(c.role) === 'alien').length > 1 ? 'Impostors' : 'Impostor');
  const line = (list: typeof cast, tall: string) => (
    <ul className="flex flex-wrap items-end justify-center gap-x-2 gap-y-1 [text-shadow:0_1px_4px_#0c1130]">
      {list.map((c) => <li key={c.id} className={`w-28 text-center leading-tight ${c.out ? 'opacity-60' : ''}`}><Astronaut look={c.look} alien={teamOf(c.role) === 'alien'} className={`mx-auto ${tall}`} /><b className="block truncate text-lg" dir="auto">{c.name}</b><span className="text-sm">{hide ? (c.out ? 'found' : teamOf(c.role) === 'alien' ? 'seeker' : 'hid well') : ROLES[c.role].name}</span></li>)}
    </ul>);
  return (
    <main className="screen flex flex-col items-center justify-between gap-2 text-center">
      {victory && <Confetti />}
      <header className="relative">
        <h1 className={`title animate-pop text-7xl [text-shadow:0_5px_0_#0c1130] ${victory ? 'text-sun' : 'text-[#ff8f96]'}`}>{victory ? 'Victory!' : 'Defeat'}</h1>
        <p className="title text-3xl">{named(winner)} {named(winner).endsWith('s') ? 'win' : 'wins'}!</p><p className="text-xl text-haze">{why}</p>
      </header>
      <section className="scroll touch relative flex min-h-0 grow flex-col justify-center gap-5">
        {line(teams[0], cast.length > 9 ? 'h-32' : 'h-44')}
        <div><h2 className="title mb-1 text-2xl [text-shadow:0_2px_4px_#0c1130]">{named(winner === 'crew' ? 'alien' : 'crew')}</h2>{line(teams[1], cast.length > 9 ? 'h-24' : 'h-28')}</div>
      </section>
      <Button tone="yellow" big className="relative w-72" onClick={() => act('again')}>Continue</Button>
    </main>
  );
}
