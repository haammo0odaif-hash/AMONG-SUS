import { type FormEvent, useState } from 'react';
import { COLORS, HATS, NAME_MAX } from '../../shared/constants.ts';
import type { Look } from '../../shared/types.ts';
import { Astronaut, Button } from '../ui.tsx';
import { go, nav } from '../nav.ts';
import { save, saved } from '../store.ts';
import { Clothing } from './Customize.tsx';

export function NameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  return (
    <label className="flex items-center gap-4 text-xl">Nickname
      <input className="field" type="text" value={name} maxLength={NAME_MAX} placeholder="Your nickname" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" dir="auto" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Nickname, color and a hat: all it takes to start playing. No account. */
export function Character() {
  const [name, setName] = useState(saved.get().name), [look, setLook] = useState<Look>(saved.get().look), [missing, setMissing] = useState(false);
  const confirm = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setMissing(true);
    save({ name: name.trim(), look });
    const { then } = nav.get();
    go('menu');
    then?.();
  };
  return (
    <main className="screen grid place-items-center">
      <form className="panel animate-pop w-[52rem] max-w-full p-6" onSubmit={confirm}>
        <header className="mb-4 flex items-center"><h1 className="title grow text-center text-4xl">Choose Your Character</h1><Button tone="red" icon="cross" aria-label="Close" onClick={() => go('menu')} /></header>
        <NameField name={name} onChange={(value) => { setName(value); setMissing(false); }} />
        <p role="alert" className="h-6 text-center text-stop">{missing && 'Pick a nickname first.'}</p>
        <div role="group" aria-label="Color" className="grid grid-cols-8 gap-2.5 portrait:grid-cols-6">
          {COLORS.map((c, color) => <button key={c.name} type="button" aria-label={c.name} aria-pressed={look.color === color} className="tile h-24" onClick={() => setLook({ ...look, color })}><Astronaut look={{ ...look, color, hat: 0 }} className="h-20" /></button>)}
        </div>
        <div role="group" aria-label="Hat" className="mt-3 grid grid-cols-8 gap-2.5 portrait:grid-cols-6">
          {HATS.slice(0, 8).map((hat, i) => <button key={hat} type="button" aria-label={hat} aria-pressed={look.hat === i} className="tile h-20" onClick={() => setLook({ ...look, hat: i })}><Clothing part="hat" index={i} color={look.color} className="h-14" /></button>)}
        </div>
        <Button tone="yellow" big type="submit" className="mx-auto mt-5 !flex w-72">Confirm</Button>
      </form>
    </main>
  );
}
