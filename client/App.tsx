import type { View } from '../shared/types.ts';
import { Hud } from './hud/Hud.tsx';
import { Popups } from './hud/Popups.tsx';
import { go, nav } from './nav.ts';
import { cancelEntering, net } from './net.ts';
import { Backdrop } from './screens/Backdrop.tsx';
import { Character } from './screens/Character.tsx';
import { Wardrobe } from './screens/Customize.tsx';
import { Ending } from './screens/Ending.tsx';
import { Credits, Help } from './screens/Help.tsx';
import { Code, Join } from './screens/Join.tsx';
import { Lobby } from './screens/Lobby.tsx';
import { Meeting } from './screens/Meeting.tsx';
import { Menu } from './screens/Menu.tsx';
import { Result } from './screens/Result.tsx';
import { Reveal } from './screens/Reveal.tsx';
import { Settings } from './screens/Settings.tsx';
import { useStore } from './store.ts';
import { Button } from './ui.tsx';

const Customize = () => (
  <main className="screen middle">
    <section className="panel animate-pop flex h-[44rem] max-h-full portrait:h-[62rem] w-[64rem] max-w-full flex-col gap-4 p-6">
      <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">Customize Your Character</h1></header>
      <Wardrobe rename onDone={() => go('menu')} />
    </section>
  </main>);
const SCREENS = { menu: Menu, character: Character, join: Join, code: Code, customize: Customize, settings: Settings, help: Help, credits: Credits };

/** Shown while a room is being entered, and while a lost connection is being repaired. */
function Waiting() {
  const { resuming, server } = useStore(net);
  return (
    <div className="screen middle touch z-20 bg-night/70">
      <div role="status" className="panel grid max-w-xl justify-items-center gap-4 p-8 text-center text-xl">
        <i className="size-16 animate-spin rounded-full border-8 border-line border-t-sun" />
        <h2 className="title text-4xl">{resuming ? 'Reconnecting…' : server === 'offline' ? 'No connection' : server === 'asleep' ? 'Waking up the server…' : 'Connecting…'}</h2>
        <p>{resuming ? 'Your seat is saved for 30 seconds.' : server === 'offline' ? 'Check your Wi-Fi. This goes on by itself once you are connected.' : server === 'asleep' ? 'It falls asleep when nobody plays. This takes about a minute, but only for the first player.' : 'Just a moment.'}</p>
        {!resuming && <Button tone="red" onClick={cancelEntering}>Cancel</Button>}
      </div>
    </div>
  );
}

/** What a room looks like right now. In the lobby and while walking around, the world shows behind it. */
function Room({ v }: { v: View }) {
  const covered = !!v.over || (v.phase !== 'lobby' && v.phase !== 'play');
  const Screen = v.over ? Ending : { lobby: Lobby, reveal: Reveal, play: Hud, discuss: Meeting, vote: Meeting, result: Result }[v.phase];
  return <>{covered && <Backdrop />}<Screen v={v} /></>;
}

export function App() {
  const { view, joining, resuming } = useStore(net), { screen } = useStore(nav), Page = SCREENS[screen];
  return (
    <>
      {view ? <Room v={view} /> : <><Backdrop /><Page /></>}
      {view && !resuming && <Popups v={view} />}
      {(joining || resuming) && <Waiting />}
    </>
  );
}
