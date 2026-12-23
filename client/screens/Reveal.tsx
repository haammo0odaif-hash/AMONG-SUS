import { alienCount, ROLES, SETTINGS, teamOf } from '../../shared/constants.ts';
import type { View } from '../../shared/types.ts';
import { secondsTo } from '../net.ts';
import { useTicking } from '../store.ts';
import { Astronaut, Icon } from '../ui.tsx';
import { ROLE_ICONS } from './Settings.tsx';

/** What the player is this round. Players sit side by side, so it looks the same for every role: a glance from the side gives nothing away. */
export function Reveal({ v }: { v: View }) {
  useTicking(250);
  const mine = v.players.find((p) => p.id === v.you)!, { role, mates } = v.me, { name, blurb, how } = ROLES[role], seeker = v.players.find((p) => p.id === v.hunt?.seeker);
  const partners = v.players.filter((p) => mates.includes(p.id)).map((p) => p.name), aliens = alienCount(v.players.length, v.settings.aliens);
  return (
    <main className="screen grid place-items-center">
      <section className="panel animate-pop grid w-[52rem] max-w-full justify-items-center gap-3 p-8 text-center">
        <p className="text-2xl text-haze">{v.hunt ? 'Hide and Seek' : `Welcome aboard the ${SETTINGS.map.names[v.settings.map]}`}</p>
        {v.hunt ? (
          <>
            <h1 className="title text-6xl text-sun">{seeker?.id === v.you ? 'You are the seeker' : 'Hide!'}</h1>
            <div className="flex items-end gap-6"><Astronaut look={seeker!.look} alien className="animate-float h-64" />{seeker?.id !== v.you && <Astronaut look={mine.look} className="h-44" />}</div>
            <p className="max-w-xl text-2xl">{seeker?.id === v.you ? 'They get a head start. Then find everyone before the time is up.' : <><b dir="auto">{seeker?.name}</b> is the seeker. Hide, and do tasks to make the clock run faster.</>}</p>
          </>
        ) : (
          <>
            <h1 className="title flex items-center gap-4 text-6xl text-sun"><Icon name={ROLE_ICONS[role]} className="size-16" />{name}</h1>
            <Astronaut look={mine.look} className="animate-float h-60" />
            <p className="max-w-2xl text-2xl">{blurb}</p><p className="max-w-2xl text-xl text-haze">{how}</p>
            <p className="text-xl font-semibold" dir="auto">{partners.length ? `You work together with ${partners.join(' and ')}.` : teamOf(role) === 'alien' ? 'You are the only alien on board.' : aliens === 1 ? 'There is one alien on board.' : `There are ${aliens} aliens on board.`}</p>
          </>)}
        <p className="glass mt-1 px-5 py-1.5 text-xl">Starts in {secondsTo(v.endsAt)}</p>
      </section>
    </main>
  );
}
