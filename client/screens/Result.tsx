import { useEffect } from 'react';
import { EJECT_AFTER, RESULT_TIME, ROLES, teamOf } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { play } from '../audio.ts';
import { serverNow } from '../net.ts';
import { useTicking } from '../store.ts';
import { Astronaut, Head } from '../ui.tsx';

/** First the votes, then whoever got the most floats off into space. */
export function Result({ v }: { v: View }) {
  useTicking(200);
  const { ejected, counts, votes } = v.verdict!, out = v.players.find((p) => p.id === ejected), late = v.endsAt - serverNow() < (RESULT_TIME - EJECT_AFTER) * 1000;
  useEffect(() => { if (late) play(out ? 'ejected' : 'nobody'); }, [late]);
  if (late) return <Ejection v={v} />;
  const rows = [...counts].sort((a, b) => Number(a[0] === 'skip') - Number(b[0] === 'skip'));
  return (
    <main className="screen grid place-items-center">
      <section className="panel animate-pop w-[50rem] max-w-full p-7">
        <h1 className="title mb-4 text-center text-4xl">The votes</h1>
        <ul className="scroll grid max-h-[32rem] gap-2.5">
          {!rows.length && <li className="py-8 text-center text-2xl">Nobody voted.</li>}
          {rows.map(([id, n]) => {
            const p = v.players.find((q) => q.id === id), from = votes?.filter(([, to]) => to === id).map(([who]) => v.players.find((q) => q.id === who)!);
            return (
              <li key={id} className={`well flex items-center gap-4 px-4 py-1.5 text-xl ${id === ejected ? '!border-stop' : ''}`}>
                {p ? <Head look={p.look} className="size-13 shrink-0" /> : <span className="title grid size-13 place-items-center rounded-full bg-[#33407c]">–</span>}
                <b className="w-44 shrink-0 truncate" dir="auto">{p?.name ?? 'Skipped'}</b>
                <span className="flex grow flex-wrap gap-0.5">{from ? from.map((q, i) => <span key={q.id} title={q.name} className="animate-rise" style={{ animationDelay: `${i * 0.18}s` }}><Head look={q.look} className="size-10" /></span>) : Array.from({ length: n }, (_, i) => <i key={i} className="animate-rise size-8 rounded-full border-3 border-ink bg-haze" style={{ animationDelay: `${i * 0.18}s` }} />)}</span>
                <b className="title text-3xl text-sun">{n}</b>
              </li>);
          })}
        </ul>
        {!votes && <p className="mt-3 text-center text-haze">Votes are anonymous.</p>}
      </section>
    </main>
  );
}

/** The airlock opens. */
function Ejection({ v }: { v: View }) {
  const { ejected, role, left, counts } = v.verdict!, out = v.players.find((p) => p.id === ejected), alien = role && teamOf(role) === 'alien';
  const title = out ? <><span dir="auto">{out.name}</span> was {role ? (alien ? 'an alien.' : 'not an alien.') : 'ejected.'}</> : 'Nobody was ejected.';
  return (
    <main className="screen grid place-content-center justify-items-center overflow-hidden text-center">
      {out && <div className="animate-eject absolute top-[30%] left-0"><div className="animate-tumble"><Astronaut look={out.look} alien={!!alien} className="h-60" /></div></div>}
      <div className="animate-late mt-72 grid justify-items-center gap-2 [text-shadow:0_2px_4px_#0c1130]">
        <h1 className={`title text-6xl [text-shadow:0_4px_0_#0c1130] ${!out ? 'text-snow' : alien ? 'text-[#7dff9a]' : 'text-[#ff9aa1]'}`}>{title}</h1>
        <p className="text-3xl">{out ? role && role !== 'crewmate' && role !== 'impostor' && `They were ${/^[AEIOU]/.test(ROLES[role].name) ? 'an' : 'a'} ${ROLES[role].name}. ` : !counts.length ? 'Nobody voted.' : counts[0][0] === 'skip' ? 'Most players skipped.' : 'The vote was a tie.'}</p>
        {left !== null && left > 0 && <p className="text-2xl">{left === 1 ? '1 alien is' : `${left} aliens are`} still among us.</p>}
      </div>
    </main>
  );
}
