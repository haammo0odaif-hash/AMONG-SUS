import { type FormEvent, useEffect, useRef, useState } from 'react';
import { CODE_LENGTH, CODE_LETTERS, MAX_PLAYERS, SETTINGS } from '../../shared/constants.ts';
import type { LobbyInfo } from '../../shared/types.ts';
import { play } from '../audio.ts';
import { asSomebody, go } from '../nav.ts';
import { enter, lastRoom, leaveLounge, listRooms, net } from '../net.ts';
import { useStore } from '../store.ts';
import { Button, Icon } from '../ui.tsx';
import { ServerStatus } from './Menu.tsx';

/** What went wrong with the last try to get into a room. */
const Problem = () => <p role="alert" className="min-h-7 text-center text-lg text-[#ff8f96]">{useStore(net).message}</p>;

/** The public lobbies that can be joined right now. */
export function Join() {
  const [rooms, setRooms] = useState<LobbyInfo[] | null>(null);
  useEffect(() => {
    let open = true;
    const look = () => listRooms().then((list) => { if (open) setRooms(list); }, () => {});
    void look();
    const timer = setInterval(look, 3000);
    return () => {
      open = false;
      clearInterval(timer);
      leaveLounge();
    };
  }, []);
  return (
    <main className="screen grid place-items-center">
      <section className="panel animate-pop flex h-[40rem] max-h-full w-[56rem] max-w-full flex-col gap-3 p-6">
        <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">Join Game</h1><ServerStatus /></header>
        <Problem />
        <ul className="well scroll flex min-h-0 grow flex-col gap-2 p-3" aria-label="Public lobbies">
          {rooms?.map((room) => (
            <li key={room.code} className="flex items-center gap-4 rounded-xl bg-navy px-4 py-2">
              <Icon name={room.hide ? 'seek' : 'people'} className="size-11 shrink-0" />
              <div className="min-w-0 grow"><b className="block truncate text-xl" dir="auto">{room.host}’s game</b><span className="text-haze">{SETTINGS.mode.names[Number(room.hide)]} on {SETTINGS.map.names[room.map]}</span></div>
              <span className="text-xl font-semibold tabular-nums">{room.players}/{MAX_PLAYERS}</span>
              <Button tone="green" onClick={() => enter('join', room.code)}>Join</Button>
            </li>))}
          {!rooms?.length && <li className="m-auto max-w-md text-center text-xl text-haze">{rooms ? 'No public lobby is open right now. Create one, or type the code of a private one.' : 'Looking for lobbies…'}</li>}
        </ul>
        <div className="grid grid-cols-2 gap-4"><Button icon="lock" onClick={() => go('code')}>Enter Room Code</Button><Button tone="yellow" icon="people" onClick={() => enter('create')}>Create Game</Button></div>
      </section>
    </main>
  );
}

/** Typing the code on our own keys, so the iPad's keyboard doesn't cover half of the screen. Real keyboards and pasting work too. */
export function Code() {
  const linked = new URLSearchParams(location.search).get('room') ?? '', clean = (text: string) => [...text.toUpperCase()].filter((c) => CODE_LETTERS.includes(c)).join('').slice(0, CODE_LENGTH);
  const [code, setCode] = useState(() => clean(linked || lastRoom())), box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const join = (e?: FormEvent) => {
    e?.preventDefault();
    if (code.length === CODE_LENGTH) asSomebody(() => enter('join', code)); // somebody who followed an invitation may have no nickname yet
  };
  const type = (c: string) => {
    play('tick');
    setCode((old) => (c ? clean(old + c) : old.slice(0, -1)));
  };
  return (
    <main className="screen grid place-items-center">
      <form className="panel animate-pop w-[46rem] max-w-full p-6" onSubmit={join}>
        <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">Enter Room Code</h1></header>
        <label className="relative mt-4 block">
          <span className="sr-only">Room code</span>
          <input ref={box} value={code} inputMode="none" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="code-help" onChange={(e) => setCode(clean(e.target.value))} className="absolute inset-0 size-full opacity-0" />
          <span className="flex justify-center gap-3" aria-hidden="true">
            {Array.from({ length: CODE_LENGTH }, (_, i) => <span key={i} className={`well title grid h-20 w-18 place-items-center text-5xl text-sun ${i === code.length ? '!border-sky' : ''}`}>{code[i] ?? ''}</span>)}
          </span>
        </label>
        <Problem />
        <p id="code-help" className="mb-3 text-center text-haze">The host sees the code at the top of their lobby.</p>
        <div className="grid grid-cols-7 gap-2.5">
          {[...CODE_LETTERS].map((c) => <button key={c} type="button" className="tile title h-15 text-3xl" onClick={() => type(c)}>{c}</button>)}
          <button type="button" aria-label="Delete the last letter" className="tile h-15" disabled={!code} onClick={() => type('')}><Icon name="back" /></button>
        </div>
        <Button tone="green" big type="submit" className="mx-auto mt-5 !flex w-72" disabled={code.length < CODE_LENGTH}>Join</Button>
      </form>
    </main>
  );
}
