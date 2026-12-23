import { useEffect, useState } from 'react';
import { ROLES, TASKS, teamOf } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { openPopup } from '../nav.ts';
import { net } from '../net.ts';
import { useStore } from '../store.ts';
import { Astronaut, Button } from '../ui.tsx';
import { Alert, roomOf } from './Alert.tsx';
import { Buttons, VentArrows } from './Buttons.tsx';
import { useUnread } from './Chat.tsx';
import { Blindfold, Danger, HuntBar } from './Hunt.tsx';
import { Joystick } from './Joystick.tsx';
import { CameraScreen, PanelCard } from './Security.tsx';

/** Everything on the screen while walking around. */
export function Hud({ v }: { v: View }) {
  const { me, hunt } = v, seeker = hunt?.seeker === v.you;
  if (me.watching !== null) return <CameraScreen v={v} />;
  return (
    <div className="absolute inset-0">
      {me.vent === null && <Joystick className="bottom-0 left-0 h-3/5 w-1/2" />}
      {hunt && !seeker && <Danger v={v} />}
      <div className="absolute top-(--top) left-(--left) w-76">{seeker ? null : <TaskList v={v} />}</div>
      <div className="absolute inset-x-0 top-(--top) flex flex-col items-center gap-2 portrait:top-[calc(var(--top)+5rem)] portrait:right-(--right) portrait:left-[21rem] portrait:items-end">
        {hunt ? <HuntBar v={v} /> : <Alert v={v} />}
        {me.out && <p className="glass px-4 py-1 text-lg">You are a ghost. Fly anywhere{teamOf(me.role) === 'crew' ? ' and finish your tasks' : ''}.</p>}
      </div>
      <Corner v={v} />
      <Buttons v={v} />
      {me.vent !== null && <VentArrows v={v} />}
      {(me.panel === 'vitals' || me.panel === 'radar') && <PanelCard v={v} />}
      {seeker && <Blindfold v={v} />}
      <KillScene v={v} />
    </div>
  );
}

/** The bar the whole crew fills together, and this player's own list. */
function TaskList({ v }: { v: View }) {
  const [open, setOpen] = useState(true), fake = teamOf(v.me.role) === 'alien', dark = v.progress < 0, percent = Math.floor(Math.max(0, v.progress) * 100);
  return (
    <>
      {!v.hunt && (
        <div className="relative h-9 overflow-hidden rounded-xl border-3 border-ink bg-[#25336f]" role="progressbar" aria-label="Total tasks completed" aria-valuenow={percent}>
          <i className="absolute inset-y-0 left-0 bg-linear-to-b from-[#5be37c] to-[#1fa848] transition-[width] duration-700" style={{ width: `${percent}%` }} />
          <b className="relative grid h-full place-items-center text-base tracking-wide [text-shadow:0_1px_3px_#0c1130]">{dark ? 'NO SIGNAL' : 'TOTAL TASKS COMPLETED'}</b>
        </div>)}
      <button type="button" aria-expanded={open} aria-label="My tasks" onClick={() => setOpen(!open)} className="glass mt-2 block w-full px-3 py-2 text-left text-[1.06rem] leading-snug">
        <span className={`flex items-center gap-2 font-semibold ${fake ? 'text-[#ff9aa1]' : 'text-sky'}`}>{v.hunt ? 'Hider' : ROLES[v.me.role].name}<span className="grow text-right text-sm text-haze">{open ? 'hide' : 'tasks'}</span></span>
        {open && (dark ? <p className="text-[#ff9aa1]">Your task list needs communications.</p> : (
          <ul>
            {fake && <li className="text-[#ff9aa1]">Fake tasks. Look busy:</li>}
            {v.me.tasks.map((task, i) => {
              const stops = task.at.length, done = task.step === stops;
              return <li key={i} className={done ? 'text-[#6fe88c]' : task.step ? 'text-sun' : ''}>{roomOf(v, task.at[Math.min(task.step, stops - 1)])}: {TASKS[task.type]}{stops > 1 && ` (${task.step}/${stops})`}{done && ' ✓'}</li>;
            })}
          </ul>))}
      </button>
    </>
  );
}

/** Signal, chat for ghosts, map and menu. */
function Corner({ v }: { v: View }) {
  const { ping } = useStore(net), unread = useUnread(v), bars = ping < 90 ? 3 : ping < 200 ? 2 : 1;
  return (
    <div className="absolute top-(--top) right-(--right) flex items-center gap-2.5">
      <span role="img" aria-label={`Connection: ${ping} milliseconds`} className="flex h-6 items-end gap-0.75">{[1, 2, 3].map((n) => <i key={n} className="w-1.75 rounded-sm border border-ink" style={{ height: `${n * 33}%`, background: n <= bars ? ['', '#ef3e4a', '#ffc928', '#35c759'][bars] : '#33407c' }} />)}</span>
      {v.me.out && <Button icon="chat" aria-label="Ghost chat" className="relative" onClick={() => openPopup({ kind: 'chat' })}>{unread && <i className="absolute -top-1 -right-1 size-5 rounded-full border-3 border-ink bg-stop" aria-label="new messages" />}</Button>}
      <Button icon="map" aria-label="Map" onClick={() => openPopup({ kind: 'map' })} />
      <Button icon="gear" aria-label="Menu" onClick={() => openPopup({ kind: 'menu' })} />
    </div>
  );
}

let alive = false; // so the scene plays once, and not again after a meeting or a reload
/** What the victim sees: the alien shows its real face for a moment. */
function KillScene({ v }: { v: View }) {
  const [open, setOpen] = useState(false), killer = v.players.find((p) => p.id === v.me.by), mine = v.players.find((p) => p.id === v.you)!;
  useEffect(() => {
    const news = alive;
    alive = !v.me.out;
    if (!news || v.me.out !== 'killed') return;
    setOpen(true);
    const timer = setTimeout(() => setOpen(false), 3400);
    return () => clearTimeout(timer);
  }, [v.me.out]);
  if (!open || !killer) return null;
  return (
    <button type="button" className="fixed inset-0 grid place-content-center overflow-hidden bg-[#2a0716]/92" onClick={() => setOpen(false)}>
      <span className="flex items-end justify-center">
        <span className="animate-victim"><Astronaut look={mine.look} className="h-60" /></span>
        <span className="animate-lunge -ml-6"><Astronaut look={killer.look} alien className="h-96 -scale-x-100" /></span>
      </span>
      <span className="title mt-6 text-center text-5xl text-[#ff9aa1]"><span dir="auto">{killer.name}</span> got you!</span>
    </button>
  );
}
