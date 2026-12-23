import { type FormEvent, useEffect, useRef, useState } from 'react';
import { CHAT_MAX, PHRASES } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { act } from '../net.ts';
import { store, useStore } from '../store.ts';
import { Button, Head } from '../ui.tsx';

/** The newest line this player has looked at. */
const read = store({ line: '' });
const newest = (v: View) => (v.chat.length ? JSON.stringify(v.chat.at(-1)) + v.chat.length : '');
export const useUnread = (v: View) => newest(v) !== useStore(read).line && v.chat.length > 0;

/** Text chat with ready-made phrases: in meetings, and for ghosts at any time. */
export function Chat({ v, locked = false }: { v: View; locked?: boolean }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), log = useRef<HTMLUListElement>(null), latest = newest(v);
  useEffect(() => {
    read.set({ line: latest });
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [latest]);
  const say = (line: string) => {
    if (!line.trim() || busy || locked) return false;
    act('chat', line);
    setBusy(true); // the server takes about one message a second
    setTimeout(() => setBusy(false), 1000);
    return true;
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (say(text)) setText('');
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <ul ref={log} role="log" aria-label="Chat" className="well scroll touch flex min-h-0 grow flex-col gap-2 p-3">
        {!v.chat.length && <li className="m-auto text-center text-lg text-haze">{v.me.out ? 'Only ghosts can read this.' : 'Who was where? Say something!'}</li>}
        {v.chat.map((line, i) => {
          const p = v.players.find((q) => q.id === line.from), mine = line.from === v.you;
          return p && (
            <li key={i} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <Head look={p.look} className="size-10 shrink-0" />
              <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-lg leading-snug break-words ${line.out ? 'bg-[#4a5486]' : mine ? 'bg-[#2f6bff]' : 'bg-[#26377f]'}`}><b className="block text-sm text-haze" dir="auto">{p.name}{line.out && ' (ghost)'}</b><span dir="auto">{line.text}</span></div>
            </li>);
        })}
      </ul>
      <div className="flex flex-wrap gap-1.5 in-[.typing]:hidden">{PHRASES.map((phrase) => <button key={phrase} type="button" disabled={busy || locked} className="tile min-h-11 grow px-2.5 text-base disabled:opacity-50" onClick={() => say(phrase)}>{phrase}</button>)}</div>
      <form className="flex gap-2" onSubmit={submit}>
        <input className="field !min-h-14 min-w-0 grow !text-lg" type="text" value={text} maxLength={CHAT_MAX} placeholder="Message" aria-label="Message" autoComplete="off" enterKeyHint="send" dir="auto" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" className="!min-h-14 !px-5" disabled={busy || locked || !text.trim()}>Send</Button>
      </form>
    </div>
  );
}
