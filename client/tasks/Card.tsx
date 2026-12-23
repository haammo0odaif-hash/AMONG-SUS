import { useEffect, useRef } from 'react';
import { TASKS } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { AlarmChip } from '../hud/Alert.tsx';
import { closePopup } from '../nav.ts';
import { act } from '../net.ts';
import { Popup } from '../ui.tsx';
import { GAMES } from './games.ts';
import { comms, lights, oxygen, reactor } from './repairs.ts';
import { Stage } from './Stage.ts';

/** Shows a mini-game. Closing it early starts it over next time. */
function Game({ start, finish, close }: { start: (s: Stage) => void; finish: () => void; close: () => void }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    const stage = new Stage(() => {
      finish();
      timer = window.setTimeout(closePopup, 800);
    });
    place.current!.append(stage.el);
    start(stage);
    return () => {
      const left = stage.open; // still unfinished
      stage.open = false;
      stage.el.remove();
      clearTimeout(timer);
      if (left) close();
    };
  }, []);
  // The stage keeps its shape and fits both the width of the card and the height that is left.
  return <div ref={place} className="mx-auto" style={{ width: 'min(100%, calc((100dvh - 11.5rem) * 800 / 440))' }} />;
}

/** One of this player's own tasks. The server is told when it opens and when it is done, and checks place and time. */
export function TaskCard({ v, index }: { v: View; index: number }) {
  const task = v.me.tasks[index], opened = useRef(task && { type: task.type, stop: task.step });
  useEffect(() => { if (!task) closePopup(); }, [task]); // communications went down
  if (!opened.current) return null;
  const { type, stop } = opened.current, { help, play } = GAMES[type][stop] ?? GAMES[type][0], look = v.players.find((p) => p.id === v.you)!.look;
  return (
    <Popup title={TASKS[type]} icon={type} className="w-[58rem]" extra={<AlarmChip v={v} />} onClose={closePopup}>
      <p className="mb-2 text-center text-xl">{help}</p>
      <Game start={(s) => { act('task', index); play(s, look); }} finish={() => act('taskDone', index)} close={() => act('task', -1)} />
    </Popup>
  );
}

const REPAIRS = {
  lights: { title: 'Fix the lights', help: 'Tap the switches until all lamps are green.' },
  comms: { title: 'Fix communications', help: 'Turn the dial until both waves are the same, then hold it.' },
  reactor: { title: 'Stop the meltdown', help: 'Keep your hand on the pad while somebody holds the other one.' },
  oxygen: { title: 'Restore the oxygen', help: 'Type the code. It has to be entered at both keypads.' },
};

/** Something the alien broke. It closes by itself once it is repaired. */
export function Repair({ v, what, side }: { v: View; what: keyof typeof REPAIRS; side: number }) {
  const { title, help } = REPAIRS[what], code = v.sabotage?.kind === 'oxygen' ? v.sabotage.code : '';
  const start = (s: Stage) => {
    if (what === 'reactor') reactor(s, side);
    else if (what === 'oxygen') oxygen(s, side, code);
    else {
      act('repair', what);
      if (what === 'lights') lights(s);
      else comms(s);
    }
  };
  return (
    <Popup title={title} icon={what} className="w-[58rem]" extra={<AlarmChip v={v} />} onClose={closePopup}>
      <p className="mb-2 text-center text-xl">{help}{v.sabotage?.kind === 'reactor' && <b className="ml-2 text-sun">Held now: {v.sabotage.ok.filter(Boolean).length} of 2</b>}</p>
      <Game start={start} finish={() => { if (what === 'lights' || what === 'comms') act('repaired'); }} close={() => act(what === 'reactor' ? 'pad' : 'repair', what === 'reactor' ? -1 : null)} />
    </Popup>
  );
}
