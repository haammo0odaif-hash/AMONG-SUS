import { type ReactNode, useState } from 'react';
import { ROLES, TASKS } from '../../shared/constants.ts';
import type { Role, TaskType } from '../../shared/types.ts';
import type { IconName } from '../art.ts';
import { go } from '../nav.ts';
import { Astronaut, Button, Icon, Tabs } from '../ui.tsx';
import { ROLE_ICONS } from './Settings.tsx';

const Line = ({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) => (
  <li className="flex items-center gap-4"><Icon name={icon} className="size-12 shrink-0" /><p><b className="text-xl">{title}</b><br />{children}</p></li>);
const LOOK = { color: 6, hat: 0, skin: 0, visor: 0, pet: 0 };

const PAGES = {
  goal: {
    name: 'The goal', icon: 'info',
    body: (
      <>
        <div className="mb-4 flex items-center justify-around gap-6">
          <figure className="flex items-center gap-4"><Astronaut look={LOOK} className="h-40" /><figcaption className="max-w-60"><b className="text-xl text-sky">The crew</b> does its tasks and finds out who the alien is. It wins when every task is done, or when no alien is left.</figcaption></figure>
          <figure className="flex items-center gap-4"><Astronaut look={{ ...LOOK, color: 0 }} alien className="h-40" /><figcaption className="max-w-60"><b className="text-xl text-[#ff8f96]">The alien</b> only pretends to be an astronaut. It wins when it is no longer outnumbered, or when its sabotage isn’t repaired in time.</figcaption></figure>
        </div>
        <ol className="grid list-inside list-decimal gap-2 text-xl">
          <li>Walk around and do your tasks. They light up yellow.</li><li>Found someone? Tap Report. Something strange? Press the emergency button at the table.</li>
          <li>Talk, then vote. Whoever gets the most votes is thrown out of the airlock.</li><li>Out? You are a ghost now: fly through walls, finish your tasks and chat with other ghosts.</li>
        </ol>
      </>),
  },
  controls: {
    name: 'Controls', icon: 'use',
    body: (
      <ul className="grid grid-cols-2 gap-x-6 gap-y-4 text-lg portrait:grid-cols-1">
        <Line icon="seek" title="Walk">Drag anywhere on the bottom left. Keyboard: arrows or WASD</Line><Line icon="use" title="Use">Starts a task, a repair or a screen. Key: E or space</Line>
        <Line icon="report" title="Report">Calls a meeting about a body. Key: R</Line><Line icon="map" title="Map">Shows where you are and where your tasks are. Key: M</Line>
        <Line icon="kill" title="Kill (alien)">Takes out the closest astronaut. Key: Q</Line><Line icon="sabotage" title="Sabotage (alien)">Breaks something or locks doors. Key: F</Line>
        <Line icon="vent" title="Vent (alien, Engineer)">Hides in a vent. Arrows take you to the next one. Key: V</Line><Line icon="shift" title="Ability">Your role’s own button. Key: C</Line>
      </ul>),
  },
  roles: {
    name: 'Roles', icon: 'shift',
    body: (
      <ul className="grid grid-cols-2 gap-x-6 gap-y-3 portrait:grid-cols-1">
        {(Object.keys(ROLES) as Role[]).map((role) => <li key={role} className="flex items-center gap-3"><Icon name={ROLE_ICONS[role]} className="size-11 shrink-0" /><p className="leading-snug"><b className={`text-lg ${ROLES[role].team === 'crew' ? 'text-sky' : 'text-[#ff8f96]'}`}>{ROLES[role].name}</b><br />{ROLES[role].blurb} {ROLES[role].how}</p></li>)}
      </ul>),
  },
  tasks: {
    name: 'Tasks', icon: 'check',
    body: (
      <>
        <p className="mb-4 text-lg">Every finished task fills the bar the whole crew shares. The alien’s tasks are fake and never count. Leaving a task starts it over.</p>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-xl portrait:grid-cols-1">
          {([['wiring', 'join the wires with the same sign'], ['download', 'catch the falling data'], ['upload', 'keep the dish on the signal'], ['fuel', 'fill a can, then pour it into the engine'], ['filters', 'drag the junk out'], ['align', 'steer the beam to the middle'], ['scan', 'stand still. Others can see it!'], ['electrical', 'stop the needles in the green'], ['unlock', 'tap the numbers in order'], ['cables', 'draw one cable through all points']] as [TaskType, string][])
            .map(([type, how]) => <li key={type} className="flex items-center gap-3"><Icon name={type} className="size-11 shrink-0" /><p className="leading-tight"><b>{TASKS[type]}</b><br /><span className="text-lg text-haze">{how}</span></p></li>)}
        </ul>
      </>),
  },
  sabotage: {
    name: 'Sabotage', icon: 'sabotage',
    body: (
      <ul className="grid gap-4 text-lg">
        <Line icon="lights" title="Lights">The crew can barely see until someone flips the switches back.</Line><Line icon="reactor" title="Reactor">Two astronauts must hold both pads at the same time within 45 seconds, or everyone is lost.</Line>
        <Line icon="oxygen" title="Oxygen">Enter the code at both keypads within 45 seconds.</Line><Line icon="comms" title="Communications">Hides tasks, cameras and vitals until the radio is tuned again.</Line>
        <Line icon="doors" title="Doors">Locks one room for 10 seconds.</Line><Line icon="cameras" title="Security">Cameras show a hallway. The room counter shows how many are in each room. Vitals show who is still alive.</Line>
      </ul>),
  },
  hide: {
    name: 'Hide & Seek', icon: 'seek',
    body: (
      <ul className="grid gap-4 text-lg">
        <Line icon="seek" title="One seeker, and everyone knows who">The alien counts with closed eyes while the others hide. Then it hunts against the clock.</Line><Line icon="hide" title="Hiders">Your danger meter beats faster when the seeker is near. Each task you finish takes 3 seconds off the clock.</Line>
        <Line icon="vent" title="Vents">Hiders may hide in a vent for a moment, but only a few times.</Line><Line icon="siren" title="The last 30 seconds">The seeker gets faster, and sees where the hiders are every few seconds.</Line><Line icon="crown" title="Winning">The seeker has to find everyone. If anyone is still hiding when time runs out, the hiders win.</Line>
      </ul>),
  },
} satisfies Record<string, { name: string; icon: IconName; body: ReactNode }>;
type Page = keyof typeof PAGES;

export function HelpPages() {
  const [page, setPage] = useState<Page>('goal');
  return <Tabs tabs={(Object.keys(PAGES) as Page[]).map((id) => ({ id, name: PAGES[id].name, icon: PAGES[id].icon }))} open={page} onOpen={setPage}>{PAGES[page].body}</Tabs>;
}

export function Help() {
  return (
    <main className="screen grid place-items-center">
      <section className="panel animate-pop flex h-[44rem] max-h-full w-[66rem] max-w-full flex-col gap-4 p-6">
        <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">How to Play</h1></header>
        <HelpPages />
      </section>
    </main>
  );
}

export function Credits() {
  return (
    <main className="screen grid place-items-center">
      <section className="panel animate-pop flex max-h-full w-[54rem] max-w-full flex-col gap-4 p-6">
        <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">Credits</h1></header>
        <div className="well scroll grid min-h-0 gap-4 p-6 text-xl">
          <p className="title text-center text-3xl text-sun">Space Suspects</p>
          <p className="text-center">A school project: a multiplayer game that runs in the browser, without accounts.</p>
          <p><b className="text-sky">Characters, maps, icons, sounds and music</b><br />Made for this game, entirely in code. There are no picture or sound files.</p>
          <p><b className="text-sky">Built with</b><br />React, TypeScript, Vite, Phaser 3, Node.js, Express, Socket.IO, Tailwind CSS and qrcode-generator. Hosted on Render.</p>
          <p><b className="text-sky">Fonts</b><br />Lilita One and Fredoka, both under the SIL Open Font License.</p>
          <p className="text-lg text-haze">Inspired by social deduction games such as Werewolf, Mafia and Among Us. This is a fan-made school project. It is not affiliated with or endorsed by Innersloth, and uses none of its artwork, logos or audio.</p>
        </div>
      </section>
    </main>
  );
}
