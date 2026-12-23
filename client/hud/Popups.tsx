import qrcode from 'qrcode-generator';
import { type ReactNode, useMemo, useState } from 'react';
import { COLORS, ROLES } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import type { IconName } from '../art.ts';
import { play } from '../audio.ts';
import { wait } from '../control.ts';
import { closePopup, nav, openPopup } from '../nav.ts';
import { act, leaveRoom, levelOf } from '../net.ts';
import { Wardrobe } from '../screens/Customize.tsx';
import { HelpPages } from '../screens/Help.tsx';
import { RuleSheet, Volume } from '../screens/Settings.tsx';
import { save, saved, useStore, useTicking } from '../store.ts';
import { Repair, TaskCard } from '../tasks/Card.tsx';
import { Astronaut, Button, Head, Icon, Popup } from '../ui.tsx';
import { AlarmChip } from './Alert.tsx';
import { Chat } from './Chat.tsx';
import { ButtonSign, DoorSign, middle, MyMap, Plan, TaskSign, VentSign } from './Plan.tsx';

/** The card that lies over the game, if one is open. */
export function Popups({ v }: { v: View }) {
  const { popup } = useStore(nav), host = v.host === v.you;
  if (!popup) return null;
  const card = (title: string, icon: IconName, className: string, body: ReactNode) => <Popup key={popup.kind} title={title} icon={icon} className={className} extra={<AlarmChip v={v} />} onClose={closePopup}>{body}</Popup>;
  switch (popup.kind) {
    case 'menu': return card('Menu', 'gear', 'w-[34rem]', (
      <div className="grid gap-3">
        <Volume />
        <div className="grid grid-cols-2 gap-3"><Button icon="book" onClick={() => openPopup({ kind: 'help' })}>How to Play</Button><Button icon="info" onClick={() => openPopup({ kind: 'settings' })}>Game Rules</Button></div>
        <Button tone="red" icon="back" onClick={() => openPopup({ kind: 'leave' })}>Leave Game</Button>
      </div>));
    case 'leave': return card('Leave the game?', 'back', 'w-[34rem]', (
      <>
        <p className="mb-5 text-xl">{v.phase === 'lobby' ? 'You can come back with the room code.' : 'The round goes on without you, and you can’t come back into it.'}</p>
        <div className="grid grid-cols-2 gap-3"><Button onClick={closePopup}>Stay</Button><Button tone="red" onClick={() => { closePopup(); leaveRoom(); }}>Leave</Button></div>
      </>));
    case 'settings': return card(host && v.phase === 'lobby' ? 'Game Settings' : 'Game Rules', 'gear', 'w-[62rem] h-[42rem] portrait:h-[62rem] flex-col [&[open]]:flex', <Rules v={v} />);
    case 'help': return card('How to Play', 'book', 'w-[66rem] h-[42rem] portrait:h-[62rem] flex-col [&[open]]:flex', <HelpPages />);
    case 'customize': return card('Customize', 'shirt', 'w-[64rem] h-[43rem] portrait:h-[62rem] flex-col [&[open]]:flex', <Wardrobe taken={v.players.filter((p) => p.id !== v.you).map((p) => p.look.color)} onDone={(look) => { act('look', look); closePopup(); }} />);
    case 'invite': return card('Invite friends', 'people', 'w-[34rem]', <Invite code={v.code} />);
    case 'player': {
      const p = v.players.find((q) => q.id === popup.id);
      return p && card(p.name, 'people', 'w-[30rem]', (
        <div className="grid justify-items-center gap-4"><Astronaut look={p.look} className="h-44" /><p className="text-lg text-haze">Removed players can join again with the code.</p><Button tone="red" icon="cross" onClick={() => { act('kick', p.id); closePopup(); }}>Remove from lobby</Button></div>));
    }
    case 'map': return card(levelOf(v).def.name, 'map', 'w-[64rem]', (
      <>
        <MyMap v={v} className="max-h-[calc(100dvh-13rem)] w-full" />
        <Legend you={COLORS[v.players.find((p) => p.id === v.you)!.look.color].hex} />
      </>));
    case 'sabotage': return card('Sabotage', 'sabotage', 'w-[64rem]', <SabotageMap v={v} />);
    case 'chat': return card('Ghost chat', 'chat', 'w-[40rem] h-[40rem] flex-col [&[open]]:flex', <Chat v={v} />);
    case 'notes': return card('Detective’s notes', 'inspect', 'w-[42rem]', <Notes v={v} />);
    case 'button': return card('Emergency meeting', 'button', 'w-[34rem]', <EmergencyButton v={v} />);
    case 'shift': return card('Look like…', 'shift', 'w-[46rem]', (
      <div className="grid grid-cols-5 gap-3 portrait:grid-cols-4">{v.players.filter((p) => p.id !== v.you).map((p) => <button key={p.id} type="button" className="tile min-w-0 p-2" onClick={() => { act('ability', p.id); closePopup(); }}><Astronaut look={p.look} className="h-24" /><b className="w-full truncate text-center" dir="auto">{p.name}</b></button>)}</div>));
    case 'task': return <TaskCard key={popup.index} v={v} index={popup.index} />;
    case 'repair': return <Repair key={popup.what + popup.side} v={v} what={popup.what} side={popup.side} />;
  }
}

const Key = ({ name, children }: { name: string; children: ReactNode }) => <li className="flex items-center gap-1.5"><svg viewBox="-1.5 -1.5 3 3" className="size-7" aria-hidden="true">{children}</svg>{name}</li>;
/** What the signs on the map mean. */
const Legend = ({ you }: { you: string }) => (
  <ul className="mt-2 flex flex-wrap justify-center gap-x-5 text-lg">
    <Key name="Your task"><TaskSign x={0} y={0} mine /></Key><Key name="Task"><TaskSign x={0} y={0} /></Key><Key name="Vent"><VentSign x={0} y={0} /></Key><Key name="Door"><DoorSign rect={[-1.5, -0.5, 0.5, -0.5]} /></Key>
    <Key name="Emergency button"><ButtonSign x={0} y={0} /></Key><Key name="Needs repair"><circle r="1.2" fill="#ef3e4a" stroke="#0c1130" strokeWidth=".3" /></Key><Key name="You"><circle r="1.1" fill={you} stroke="#fff" strokeWidth=".4" /></Key>
  </ul>
);

/** The room's rules. The host may change them in the lobby, and their game remembers them for next time. */
function Rules({ v }: { v: View }) {
  if (v.host !== v.you || v.phase !== 'lobby') return <RuleSheet settings={v.settings} roles={v.roles} />;
  return (
    <RuleSheet settings={v.settings} roles={v.roles}
      onSetting={(key, value) => { act('setting', [key, value]); save({ settings: { ...v.settings, [key]: value } }); }}
      onRole={(role, max, chance) => { act('role', [role, max, chance]); save({ roles: { ...saved.get().roles, [role]: [max, chance] } }); }} />
  );
}

export const inviteLink = (code: string) => `${location.origin}${location.pathname}?room=${code}`;
function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false), link = inviteLink(code);
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { d, n };
  }, [link]);
  const copy = () => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); // Safari can refuse; the link can still be read and typed
  return (
    <div className="grid justify-items-center gap-3">
      <svg viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} className="w-72 rounded-xl bg-white" role="img" aria-label="QR code with the invitation link"><path d={path.d} fill="#0c1130" /></svg>
      <p className="text-center text-lg">Scan it with the iPad’s camera, or open the website and enter <b className="title text-3xl tracking-widest text-sun">{code}</b></p>
      <p className="well w-full truncate px-3 py-2 text-center text-base text-haze select-text">{link}</p>
      <Button icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</Button>
    </div>
  );
}

/** Four things to break, and every room's doors, laid out like the map. */
function SabotageMap({ v }: { v: View }) {
  useTicking(250);
  const level = levelOf(v), left = v.sabotage ? 0 : wait(v.me.sabotageAt), doorsLeft = v.doors ? 0 : wait(v.me.doorsAt), locked = !!v.doors || doorsLeft > 0;
  const kinds: { kind: 'lights' | 'reactor' | 'oxygen' | 'comms'; name: string }[] = [{ kind: 'lights', name: 'Lights' }, { kind: 'reactor', name: 'Reactor' }, { kind: 'oxygen', name: 'Oxygen' }, { kind: 'comms', name: 'Comms' }];
  const start = (type: string, what: string) => () => {
    play('click');
    act(type, what);
    closePopup();
  };
  return (
    <>
      <div className="grid grid-cols-4 gap-3">
        {kinds.map(({ kind, name }) => <Button key={kind} tone="red" icon={kind} disabled={!!v.sabotage || left > 0} onClick={start('sabotage', kind)}>{left ? `${left}s` : name}</Button>)}
      </div>
      <p className="my-2 text-center text-lg text-haze">{v.sabotage ? 'Something is already broken.' : left ? 'Wait a moment before the next sabotage.' : 'Break something above'}{locked ? ` · Doors ready in ${v.doors ? 'a while' : `${doorsLeft}s`}` : ' · or tap a room to lock its doors'}</p>
      <div className="relative mx-auto" style={{ width: `min(100%, calc((100dvh - 17rem) * ${(level.w + 2) / (level.h + 2)}))` }}>
        <Plan level={level} names={false} className="w-full" />
        {level.roomIds.map((id) => <DoorButton key={id} v={v} id={id} disabled={locked} onPress={start('doors', id)} />)}
      </div>
    </>
  );
}
/** Placed over its room by percentages, so it stays put at every size. */
function DoorButton({ v, id, disabled, onPress }: { v: View; id: string; disabled: boolean; onPress: () => void }) {
  const level = levelOf(v), room = level.def.rooms[id], { x, y } = middle(room.rects[0]), at = (value: number, size: number) => `${((value + 1) / (size + 2)) * 100}%`;
  return (
    <button type="button" disabled={disabled} aria-label={`Lock the doors of ${room.name}`} onClick={onPress} style={{ left: at(x, level.w), top: at(y, level.h) }} className="absolute grid min-h-14 min-w-22 -translate-1/2 justify-items-center rounded-xl border-3 border-ink bg-linear-to-b from-[#ff6a70] to-[#c81f30] px-2 py-0.5 text-base leading-tight font-semibold disabled:grayscale">
      <Icon name={v.doors?.room === id ? 'lock' : 'doors'} className="size-7" />{room.name}
    </button>
  );
}

function EmergencyButton({ v }: { v: View }) {
  useTicking(250);
  const { me, sabotage } = v, left = wait(v.buttonAt), ready = me.buttons > 0 && !sabotage && !left;
  return (
    <div className="grid justify-items-center gap-4 text-center text-xl">
      <button type="button" aria-label="Call a meeting" disabled={!ready} onClick={() => { closePopup(); act('button'); }} className="grid size-56 place-items-center rounded-full border-8 border-[#ffc928] bg-[#3a4468] shadow-[0_0_0_5px_#0c1130] disabled:grayscale">
        <span className="title grid size-40 place-items-center rounded-full border-5 border-ink bg-linear-to-b from-[#ff7078] to-[#c81f30] text-3xl shadow-[inset_0_8px_0_rgba(255,255,255,.35),0_10px_0_#7e1020] transition active:translate-y-2">{left ? `${left}s` : 'PRESS'}</span>
      </button>
      <p>{sabotage ? 'It doesn’t work during a sabotage.' : !me.buttons ? 'You have no emergency meetings left.' : left ? 'It works again in a moment.' : `Calls everyone to the table. You can do this ${me.buttons === 1 ? 'once' : `${me.buttons} times`} more.`}</p>
    </div>
  );
}

function Notes({ v }: { v: View }) {
  const who = (id: string) => v.players.find((p) => p.id === id), Name = ({ id }: { id: string }) => { const p = who(id); return p ? <span className="inline-flex items-center gap-1 align-middle"><Head look={p.look} className="size-9" /><b dir="auto">{p.name}</b></span> : null; };
  if (!v.me.notes.length) return <p className="text-xl">{ROLES.detective.how}</p>;
  return (
    <ul className="grid gap-3 text-xl">
      {v.me.notes.map((note) => <li key={note.victim} className="well p-3"><Name id={note.victim} /> was taken out <b className="text-sun">{note.ago} seconds</b> before you looked.<br />Closest to it, in no order: {note.near.map((id) => <span key={id} className="mr-3 inline-block"><Name id={id} /></span>)}</li>)}
    </ul>
  );
}
