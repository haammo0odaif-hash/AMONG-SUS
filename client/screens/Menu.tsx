import { Astronaut, Button, Icon, Pet, TurnHint } from '../ui.tsx';
import { asSomebody, go } from '../nav.ts';
import { enter, net } from '../net.ts';
import { saved, useStore } from '../store.ts';
import { Logo } from './Backdrop.tsx';

const STATUS = {
  checking: ['bg-haze', 'Looking for the game server…'],
  asleep: ['bg-sun', 'Waking up the game server. This takes about a minute.'],
  offline: ['bg-stop', 'No connection. Check your Wi-Fi.'],
  online: ['bg-go', 'Game server online'],
} as const;

/** Tells whether the game server can be reached. */
export function ServerStatus() {
  const [color, text] = STATUS[useStore(net).server];
  return <p role="status" className="glass flex items-center gap-2 px-4 py-1.5 text-base"><i className={`size-3 shrink-0 rounded-full ${color}`} />{text}</p>;
}

export function Menu() {
  const { name, look } = useStore(saved), { message } = useStore(net);
  return (
    <main className="screen flex items-center justify-between gap-8 portrait:flex-col portrait:justify-center">
      <section className="flex h-full min-w-0 grow flex-col items-center justify-between portrait:h-auto portrait:grow-0">
        <Logo className="w-[31rem] max-w-full" />
        <button type="button" aria-label="Customize your character" className="relative flex items-end" onClick={() => go('customize')}>
          {/* The shadow gives it away: somebody here is not an astronaut. */}
          <span className="absolute bottom-3 left-2 origin-bottom-left translate-x-[30%] -skew-x-[52deg] scale-y-50 opacity-35 brightness-0" aria-hidden="true"><Astronaut look={look} alien className="h-[21rem]" /></span>
          {look.pet > 0 && <Pet pet={look.pet} className="relative -mr-6 mb-1 h-32" />}
          <Astronaut look={look} className="relative h-[23rem] portrait:h-72" />
        </button>
        <div className="flex flex-col items-center gap-2">
          <p className="title text-2xl">Find • Complete • Survive</p>
          <ServerStatus />
          <TurnHint />
        </div>
      </section>
      <nav aria-label="Main menu" className="flex w-[26rem] shrink-0 flex-col gap-3.5">
        {message && <p role="alert" className="rounded-2xl border-2 border-stop bg-[#4a1030]/90 px-4 py-2 text-center text-lg">{message}</p>}
        {name && <p className="glass flex items-center justify-center gap-2 px-4 py-1 text-lg">Playing as <b dir="auto">{name}</b></p>}
        <Button tone="yellow" big icon="play" onClick={() => asSomebody(() => enter('quick'))}>Play</Button>
        <div className="grid grid-cols-2 gap-3.5">
          <Button onClick={() => asSomebody(() => enter('create'))}>Create Game</Button>
          <Button onClick={() => asSomebody(() => go('join'))}>Join Game</Button>
        </div>
        <Button icon="lock" onClick={() => asSomebody(() => go('code'))}>Enter Room Code</Button>
        <Button icon="shirt" onClick={() => go('customize')}>Customize</Button>
        <Button icon="gear" onClick={() => go('settings')}>Settings</Button>
        <div className="grid grid-cols-2 gap-3.5">
          <Button className="px-2" onClick={() => go('help')}><Icon name="book" className="size-8" />How to Play</Button>
          <Button onClick={() => go('credits')}><Icon name="info" className="size-8" />Credits</Button>
        </div>
      </nav>
    </main>
  );
}
