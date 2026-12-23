import { useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, SETTINGS } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { Joystick } from '../hud/Joystick.tsx';
import { openPopup } from '../nav.ts';
import { act } from '../net.ts';
import { Button, Head, Icon, TurnHint } from '../ui.tsx';

/** The launch bay: everyone walks around until the host starts. The world is drawn into the free space, `#bay`. */
export function Lobby({ v }: { v: View }) {
  const [copied, setCopied] = useState(false), mine = v.players.find((p) => p.id === v.you)!, host = v.host === v.you, missing = MIN_PLAYERS - v.players.length;
  const unready = v.players.filter((p) => p.id !== v.host && !p.ready), full = v.players.length > 9, hostName = v.players.find((p) => p.id === v.host)?.name;
  const copy = () => navigator.clipboard?.writeText(v.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  const note = missing > 0 ? `Waiting for ${missing} more player${missing > 1 ? 's' : ''}…` : unready.length ? (host ? `Waiting for ${unready.length} to get ready…` : mine.ready ? 'Waiting for the others…' : 'Tap Ready when you are set!') : host ? 'Everyone is ready!' : `Waiting for ${hostName} to start…`;
  return (
    <main className="screen flex flex-col gap-2.5">
      <header className="flex items-center gap-3 portrait:flex-wrap">
        <Button tone="red" icon="back" onClick={() => openPopup({ kind: 'leave' })}>Leave</Button>
        <div className="panel flex items-center gap-4 !rounded-2xl py-1 pr-1.5 pl-5">
          <span className="text-base leading-tight text-haze">Room<br />code</span><strong className="title text-4xl tracking-[.14em] text-sun select-text" aria-label={`Room code ${[...v.code].join(' ')}`}>{v.code}</strong>
          <Button tone="dark" icon={copied ? 'check' : 'copy'} aria-label="Copy the code" className="!min-h-12 !w-12 !min-w-12" onClick={copy} />
        </div>
        <Button icon="people" onClick={() => openPopup({ kind: 'invite' })}>Invite</Button>
        <span className="grow" />
        <button type="button" className="glass flex min-h-16 items-center gap-3 px-4 text-left leading-tight" onClick={() => openPopup({ kind: 'settings' })} aria-label="Game settings">
          <span><b className="block text-lg">{SETTINGS.map.names[v.settings.map]}</b><span className="text-haze">{SETTINGS.mode.names[v.settings.mode]}, {SETTINGS.open.names[v.settings.open].toLowerCase()}</span></span><Icon name="gear" className="size-10" />
        </button>
        <TurnHint />
      </header>
      <div className="flex min-h-0 grow gap-3 portrait:flex-col">
        <section aria-label="Players" className={`panel flex max-h-[calc(100%-13rem)] shrink-0 flex-col self-start !rounded-2xl p-2.5 portrait:max-h-none portrait:w-full ${full ? 'w-[27rem]' : 'w-68'}`}>
          <h2 className="mb-1.5 flex items-center justify-between px-1.5"><span className="title text-xl">Players</span><b className="text-lg">{v.players.length}/{MAX_PLAYERS}</b></h2>
          <ul className={`scroll grid min-h-0 gap-1.5 portrait:grid-cols-3 ${full ? 'grid-cols-2' : ''}`}>
            {v.players.map((p) => {
              const mine = p.id === v.you, state = !p.connected ? 'reconnecting…' : p.id === v.host ? 'host' : p.ready ? 'ready' : 'not ready';
              const row = (<><Head look={p.look} className="size-10 shrink-0" /><span className="min-w-0 grow text-left leading-tight"><b className="block truncate" dir="auto">{p.name}</b><span className={`text-sm ${p.ready || p.id === v.host ? 'text-[#7ff09a]' : 'text-haze'}`}>{state}{mine && ' · you'}</span></span><Icon name={p.id === v.host ? 'crown' : p.ready ? 'check' : 'no'} className={`size-7 shrink-0 ${p.id === v.host || p.ready ? '' : 'opacity-25'}`} /></>);
              const look = `flex w-full items-center gap-2 rounded-xl border-2 px-1.5 py-0.5 ${mine ? 'border-sun/70 bg-[#2b3f9c]' : 'border-transparent bg-[#101a54]'} ${p.connected ? '' : 'opacity-50'}`;
              return <li key={p.id}>{host && !mine ? <button type="button" className={look} onClick={() => openPopup({ kind: 'player', id: p.id })}>{row}</button> : <div className={look}>{row}</div>}</li>;
            })}
          </ul>
        </section>
        <div id="bay" className="mb-24 grow portrait:mb-52" />
      </div>
      <Joystick className="bottom-0 left-0 h-60 w-1/2" />
      <footer className="absolute right-(--right) bottom-(--bottom) flex items-center gap-3 portrait:flex-col-reverse portrait:items-end">
        <p role="status" className="glass px-4 py-2 text-lg font-semibold">{note}</p>
        <Button icon="shirt" className="!min-h-20" onClick={() => openPopup({ kind: 'customize' })}>Customize</Button>
        {host ? <Button tone="green" big disabled={missing > 0 || unready.length > 0} onClick={() => act('start')}>Start Game</Button>
          : <Button tone={mine.ready ? 'dark' : 'green'} big aria-pressed={mine.ready} icon={mine.ready ? 'check' : undefined} onClick={() => act('ready', !mine.ready)}>{mine.ready ? 'Ready!' : 'Ready'}</Button>}
      </footer>
    </main>
  );
}
