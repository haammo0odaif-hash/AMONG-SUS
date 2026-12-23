import { useState } from 'react';
import { ROLES, type RoleSettings, SETTINGS, type Settings as Rules, SPECIAL, type SpecialRole } from '../../shared/constants.ts';
import type { IconName } from '../art.ts';
import { go } from '../nav.ts';
import { save, saved, useStore } from '../store.ts';
import { Button, Slider, Stepper, Steps, Tabs, Toggle } from '../ui.tsx';

export const ROLE_ICONS: Record<keyof typeof ROLES, IconName> = {
  crewmate: 'people', engineer: 'vent', scientist: 'vitals', guardian: 'shield', tracker: 'track', noisemaker: 'megaphone', detective: 'inspect', impostor: 'kill', shapeshifter: 'shift', phantom: 'vanish', viper: 'melt',
};
const TABS = [
  { id: 'game', name: 'Game', icon: 'gear' }, { id: 'crew', name: 'Crew', icon: 'people' }, { id: 'alien', name: 'Impostors', icon: 'kill' }, { id: 'meeting', name: 'Meetings', icon: 'megaphone' },
  { id: 'roles', name: 'Roles', icon: 'shift' }, { id: 'hide', name: 'Hide & Seek', icon: 'seek' }, { id: 'sound', name: 'Sound', icon: 'sound' },
] as const satisfies { id: string; name: string; icon: IconName }[];
type Tab = (typeof TABS)[number]['id'];

export function Volume() {
  const { music, sfx } = useStore(saved);
  return (
    <div className="grid gap-2">
      <Slider label="Music" icon="music" value={music} onChange={(value) => save({ music: value })} />
      <Slider label="Effects" icon="sound" value={sfx} onChange={(value) => save({ sfx: value })} />
    </div>
  );
}

/** All rules of a room. Without `onSetting` and `onRole` they can only be read. */
export function RuleSheet({ settings, roles, onSetting, onRole, first = 'game' }: {
  settings: Rules; roles: RoleSettings; first?: Tab;
  onSetting?: (key: keyof Rules, value: number) => void; onRole?: (role: SpecialRole, max: number, chance: number) => void;
}) {
  const [tab, setTab] = useState<Tab>(first);
  const row = (key: keyof Rules) => {
    const { label, min, max, step, names, unit = '' }: { label: string; min: number; max: number; step: number; names?: string[]; unit?: string } = SETTINGS[key], value = settings[key];
    if (names?.[0] === 'Off') return <Toggle key={key} label={label} on={!!value} onChange={onSetting && ((on) => onSetting(key, Number(on)))} />;
    const change = (by: number) => (onSetting && value + by >= min && value + by <= max ? () => onSetting(key, value + by) : undefined);
    return <Stepper key={key} label={label} text={names?.[value] ?? `${value}${unit}`} lower={change(-step)} raise={change(step)} />;
  };
  return (
    <Tabs tabs={[...TABS]} open={tab} onOpen={setTab}>
      {tab === 'sound' ? <Volume />
        : tab === 'roles' ? (
          <div className="grid gap-1">
            <p className="mb-1 text-haze">How many of each role there can be, and how likely each one is.</p>
            {SPECIAL.map((role) => {
              const [max, chance] = roles[role], set = (m: number, c: number) => (onRole && m >= 0 && m <= 3 && c >= 0 && c <= 100 ? () => onRole(role, m, c) : undefined);
              return (
                <div key={role} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 border-b border-line/30 pb-1">
                  <b className={ROLES[role].team === 'crew' ? 'text-sky' : 'text-[#ff8f96]'}>{ROLES[role].name}</b>
                  <Steps small label={`${ROLES[role].name}, number`} text={`${max}`} lower={set(max - 1, chance)} raise={set(max + 1, chance)} />
                  <Steps small label={`${ROLES[role].name}, chance`} text={`${chance}%`} lower={set(max, chance - 10)} raise={set(max, chance + 10)} />
                </div>);
            })}
          </div>)
          : <div className="grid gap-1">{(Object.keys(SETTINGS) as (keyof Rules)[]).filter((key) => SETTINGS[key].group === tab).map(row)}</div>}
    </Tabs>
  );
}

/** From the main menu: the rules your own rooms start with, and the volume. */
export function Settings() {
  const { settings, roles } = useStore(saved);
  return (
    <main className="screen middle">
      <section className="panel animate-pop flex h-[44rem] max-h-full portrait:h-[62rem] w-[62rem] max-w-full flex-col gap-4 p-6">
        <header className="flex items-center gap-4"><Button tone="dark" icon="back" aria-label="Back" onClick={() => go('menu')} /><h1 className="title grow text-4xl">Settings</h1><p className="text-lg text-haze">Used for the games you create</p></header>
        <RuleSheet settings={settings} roles={roles} onSetting={(key, value) => save({ settings: { ...settings, [key]: value } })} onRole={(role, max, chance) => save({ roles: { ...roles, [role]: [max, chance] } })} />
        <Button tone="green" big className="mx-auto !flex w-64 shrink-0" onClick={() => go('menu')}>Save</Button>
      </section>
    </main>
  );
}
