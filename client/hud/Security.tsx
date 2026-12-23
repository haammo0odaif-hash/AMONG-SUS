import type { View } from '../../shared/types.ts';
import { play } from '../audio.ts';
import { act, latest, levelOf, secondsTo } from '../net.ts';
import { useTicking } from '../store.ts';
import { Button, Head, Icon } from '../ui.tsx';
import { middle, Plan } from './Plan.tsx';
import { Alert } from './Alert.tsx';

/** The frame around the picture of a security camera. The world behind it shows the hallway. */
export function CameraScreen({ v }: { v: View }) {
  const { halls } = levelOf(v).def, at = v.me.watching!;
  const watch = (i: number) => { play('click'); act('watch', (i + halls.length) % halls.length); };
  return (
    <div className="screen flex flex-col justify-between">
      <header className="flex items-start justify-between gap-4">
        <p className="glass flex items-center gap-3 px-4 py-2 text-xl"><i className="animate-glow size-4 rounded-full bg-stop" /><b>Camera {at + 1}:</b> {halls[at].name}</p>
        <Alert v={v} />
        <Button tone="red" icon="cross" aria-label="Leave the cameras" onClick={() => act('panel', null)} />
      </header>
      <footer className="flex items-center justify-center gap-3">
        <Button icon="back" aria-label="Previous camera" onClick={() => watch(at - 1)} />
        <div className="glass flex gap-2 p-2">{halls.map((hall, i) => <button key={hall.name} type="button" aria-label={hall.name} aria-pressed={i === at} className="tile size-14 text-xl font-semibold" onClick={() => watch(i)}>{i + 1}</button>)}</div>
        <Button icon="back" className="[&_svg]:-scale-x-100" aria-label="Next camera" onClick={() => watch(at + 1)} />
      </footer>
    </div>
  );
}

const STATE = ['Alive', 'Dead', 'Left'] as const;

/** Vitals and the room counter lie over the game as a small card: walking away closes them. */
export function PanelCard({ v }: { v: View }) {
  useTicking(400);
  const vitals = v.me.panel === 'vitals', level = levelOf(v), { v: states = [], c: counts = [] } = latest() ?? {};
  return (
    <section className="panel touch animate-pop absolute top-1/2 left-1/2 w-[38rem] max-w-[calc(100vw-2rem)] -translate-1/2 p-4" aria-label={vitals ? 'Vitals' : 'Room counter'}>
      <header className="mb-2 flex items-center gap-3">
        <Icon name={vitals ? 'vitals' : 'radar'} className="size-10" /><h2 className="title grow text-2xl">{vitals ? 'Vitals' : 'Room counter'}</h2>
        {v.me.abilityUntil > 0 && <span className="text-xl font-semibold text-sun">Battery: {secondsTo(v.me.abilityUntil)}s</span>}
        <Button tone="red" icon="cross" aria-label="Close" onClick={() => act('panel', null)} />
      </header>
      {vitals ? (
        <ul className="grid grid-cols-3 gap-2">
          {v.players.map((p, i) => {
            const state = states[i] ?? 0;
            return <li key={p.id} className={`well flex items-center gap-2 px-2 py-1 ${state ? '!border-stop opacity-70' : '!border-go'}`}><Head look={p.look} className="size-10 shrink-0" /><p className="min-w-0 leading-tight"><b className="block truncate" dir="auto">{p.name}</b><span className={state === 1 ? 'text-[#ff8f96]' : state ? 'text-haze' : 'text-[#7ff09a]'}>{STATE[state]}</span></p></li>;
          })}
        </ul>
      ) : (
        <Plan level={level} names={false} className="w-full">
          {level.roomIds.map((id, i) => {
            const { x, y } = middle(level.def.rooms[id].rects[0]), n = counts[i] ?? 0;
            return <g key={id} textAnchor="middle" dominantBaseline="central" fontWeight="600"><text x={x} y={y - 1.4} fontSize="1.5" fill="#c8d5ff">{level.def.rooms[id].name}</text><text x={x} y={y + 1.2} fontSize="3.4" fill={n ? '#ffc928' : '#7f92d8'}>{n}</text></g>;
          })}
        </Plan>)}
      {vitals ? <p className="mt-2 text-center text-haze">Dead means the body has not been found yet, or somebody was thrown out.</p> : <p className="text-center text-haze">Bodies are counted too. Nobody sees who it is.</p>}
    </section>
  );
}
