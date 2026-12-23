import { useEffect } from 'react';
import type { View } from '../../shared/types.ts';
import { play } from '../audio.ts';
import { latest, secondsTo, serverNow } from '../net.ts';
import { useTicking } from '../store.ts';
import { Astronaut, Icon } from '../ui.tsx';

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Hide and Seek: the clock, how many are left, and for hiders how close the seeker is. */
export function HuntBar({ v }: { v: View }) {
  useTicking(200);
  const hunt = v.hunt!, hiding = serverNow() < hunt.startsAt, left = secondsTo(hiding ? hunt.startsAt : hunt.endsAt), final = !hiding && left <= 30;
  useEffect(() => { if (hiding ? left <= 5 && left > 0 : left <= 10 && left > 0) play('count'); }, [left, hiding]);
  useEffect(() => { if (!hiding && !v.me.out) play('go'); }, [hiding]);
  return (
    <div role="timer" className={`glass flex items-center gap-5 px-6 py-2 ${final ? '!border-stop bg-[#3c0f2c]/90' : ''}`}>
      <div className="text-center leading-none"><small className="text-base text-haze">{hiding ? 'The seeker wakes up in' : final ? 'Final seconds! Seeker is faster' : 'Time left'}</small><b className={`title block text-5xl ${final ? 'text-[#ff8f96]' : 'text-sun'}`}>{clock(left)}</b></div>
      <div className="flex items-center gap-2 border-l-2 border-line/50 pl-5"><Icon name="hide" className="size-11" /><b className="title text-4xl">{hunt.left}</b><span className="text-haze">still<br />hiding</span></div>
    </div>
  );
}

const DANGER = ['Far away', 'Somewhere near', 'Close!', 'Very close!', 'Right here!'], BEAT = [0, 1100, 760, 480, 290];

/** Five bars, and a heart that beats faster the closer the seeker gets. */
export function Danger({ v }: { v: View }) {
  useTicking(200);
  const level = v.me.out || serverNow() < v.hunt!.startsAt ? 0 : latest()?.d ?? 0;
  useEffect(() => {
    if (!level) return;
    const beat = () => play('beat', 0.35 + level * 0.16), timer = setInterval(beat, BEAT[level]);
    beat();
    return () => clearInterval(timer);
  }, [level]);
  return (
    <>
      {level > 1 && <i className="animate-glow fixed inset-0" style={{ boxShadow: `inset 0 0 ${4 + level * 2.5}rem ${level * 0.4}rem rgba(239,62,74,.6)` }} aria-hidden="true" />}
      <div className="glass absolute bottom-(--bottom) left-1/2 flex -translate-x-1/2 items-center gap-3 px-5 py-2" role="meter" aria-label="Danger" aria-valuemin={0} aria-valuemax={4} aria-valuenow={level}>
        <Icon name="seek" className="size-10" />
        <div><p className="text-center text-base leading-tight font-semibold">{DANGER[level]}</p><div className="flex gap-1.5">{[1, 2, 3, 4].map((n) => <i key={n} className="h-3 w-12 rounded-full border-2 border-ink" style={{ background: n <= level ? ['', '#ffc928', '#ff9a2e', '#ff5a3c', '#ef3e4a'][level] : '#2a3672' }} />)}</div></div>
      </div>
    </>
  );
}

/** The seeker counts with closed eyes. The server doesn't send who is where during this time either. */
export function Blindfold({ v }: { v: View }) {
  useTicking(200);
  const left = secondsTo(v.hunt!.startsAt), mine = v.players.find((p) => p.id === v.you)!;
  if (!left) return null;
  return (
    <div className="touch fixed inset-0 grid place-content-center justify-items-center gap-3 bg-linear-to-b from-[#24379c] to-[#121d5a] text-center">
      <Astronaut look={mine.look} alien className="animate-float h-52" /><h2 className="title text-4xl">They are hiding…</h2><b className="title text-8xl text-sun">{left}</b><p className="text-xl text-haze">Then find them all before the time is up. Touch Catch when you are close.</p>
    </div>
  );
}
