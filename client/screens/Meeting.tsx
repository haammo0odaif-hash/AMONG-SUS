import { useState } from 'react';
import type { View } from '../../shared/types.ts';
import { play } from '../audio.ts';
import { Chat } from '../hud/Chat.tsx';
import { clock } from '../hud/Hunt.tsx';
import { openPopup } from '../nav.ts';
import { act, secondsTo } from '../net.ts';
import { useTicking } from '../store.ts';
import { Button, Head, Icon } from '../ui.tsx';

const FATE = { killed: 'Dead', ejected: 'Ejected', left: 'Left' };

/** Everyone talks, then everyone votes once, in secret. */
export function Meeting({ v }: { v: View }) {
  const [choice, setChoice] = useState(''), { caller, body, news, voted } = v.meeting!, voting = v.phase === 'vote', canVote = voting && !v.me.out && !voted.includes(v.you);
  const name = (id: string | null) => v.players.find((p) => p.id === id)?.name ?? '', waiting = v.players.filter((p) => !p.out && p.connected && !voted.includes(p.id)).length;
  const pick = (id: string) => () => {
    play('click');
    setChoice(id === choice ? '' : id);
  };
  return (
    <main className="screen flex flex-col gap-3" style={{ paddingBottom: 'max(var(--bottom), calc(var(--keyboard, 0px) + .5rem))' }}>
      <header className="flex items-center gap-4">
        <div className="glass flex min-w-0 grow items-center gap-4 px-4 py-1.5 leading-tight">
          <Icon name={body ? 'megaphone' : 'button'} className="size-14 shrink-0" />
          <div className="min-w-0">
            <h1 className="title text-4xl in-[.typing]:text-2xl">Who is the alien?</h1>
            <p className="text-lg text-haze"><b dir="auto" className="text-snow">{name(caller)}</b> {body ? <>found <b dir="auto" className="text-snow">{name(body)}</b>.</> : 'pressed the emergency button.'} {news.length ? <>Taken out since the last meeting: <b className="text-[#ff9aa1]" dir="auto">{news.map(name).join(', ')}</b>.</> : 'Nobody has been taken out since the last meeting.'}</p>
          </div>
        </div>
        <Timer v={v} />
        <Button icon="gear" aria-label="Menu" onClick={() => openPopup({ kind: 'menu' })} />
      </header>
      <div className="grid min-h-0 grow grid-cols-[1fr_23rem] gap-3 portrait:grid-cols-1 portrait:grid-rows-[1fr_24rem]">
        <section className="panel flex min-h-0 flex-col gap-3 p-3.5">
          <div role="group" aria-label="Players" className="scroll touch grid min-h-0 grow auto-rows-[minmax(4.75rem,8rem)] grid-cols-3 content-center-safe gap-2.5">
            {v.players.map((p) => {
              const mark = p.id === v.you ? 'you' : !p.connected && !p.out ? 'reconnecting…' : v.me.mates.includes(p.id) ? 'alien, like you' : p.id === caller ? 'called this' : '';
              return (
                <button key={p.id} type="button" disabled={!canVote || !!p.out} aria-pressed={choice === p.id} onClick={pick(p.id)}
                  className={`tile relative !flex min-w-0 items-center gap-2.5 px-2.5 text-left ${p.out ? '!opacity-45' : '!opacity-100'}`}>
                  <Head look={p.look} className="size-14 shrink-0" />
                  <span className="min-w-0 leading-tight"><b className="block truncate text-xl" dir="auto">{p.name}</b><span className={`text-base ${v.me.mates.includes(p.id) ? 'text-[#ff9aa1]' : 'text-haze'}`}>{p.out ? FATE[p.out] : mark}</span></span>
                  {p.id === caller && <Icon name="megaphone" className="absolute right-1 bottom-0.5 size-7" />}
                  {p.out && <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true"><path d="M4 8L96 92M96 8L4 92" stroke="#ef3e4a" strokeWidth="4" vectorEffect="non-scaling-stroke" /></svg>}
                  {voted.includes(p.id) && <span className="absolute -top-1 right-1 rounded-md border-2 border-ink bg-go px-1.5 text-sm font-semibold">voted</span>}
                </button>);
            })}
          </div>
          <footer className="flex min-h-16 items-center justify-center gap-3">
            {v.me.out ? <p className="text-center text-lg text-haze">You are a ghost: only other ghosts can read your messages.</p>
              : !voting ? <p className="text-center text-xl">Talk it over first. Where was everyone?</p>
                : !canVote ? <p className="text-center text-xl">Your vote is in. Waiting for {waiting} more.</p>
                  : <><Button tone={choice === 'skip' ? 'blue' : 'dark'} aria-pressed={choice === 'skip'} onClick={pick('skip')}>Skip Vote</Button><Button tone="yellow" className="min-w-72" disabled={!choice} onClick={() => act('vote', choice)}>{!choice ? 'Pick somebody' : choice === 'skip' ? 'Vote for nobody' : <span>Vote for <bdi>{name(choice)}</bdi></span>}</Button></>}
          </footer>
        </section>
        <Chat v={v} />
      </div>
    </main>
  );
}

function Timer({ v }: { v: View }) {
  useTicking(200);
  const left = secondsTo(v.endsAt);
  return <p role="timer" className={`panel !rounded-2xl px-5 py-1.5 text-center leading-none ${left <= 10 ? '!border-stop' : ''}`}><span className="text-base text-haze">{v.phase === 'vote' ? 'Voting ends in' : 'Voting starts in'}</span><b className={`title block text-4xl ${left <= 10 ? 'text-[#ff8f96]' : 'text-sun'}`}>{clock(left)}</b></p>;
}
