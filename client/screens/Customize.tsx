import { useState } from 'react';
import { COLORS, HATS, PETS, SKINS, VISORS } from '../../shared/constants.ts';
import type { Look } from '../../shared/types.ts';
import { HAT_ART, type IconName, suit, VISOR_ART } from '../art.ts';
import { save, saved } from '../store.ts';
import { Astronaut, Button, Drawing, Icon, Pet, Tabs } from '../ui.tsx';
import { NameField } from './Character.tsx';

/** One piece of clothing, for the buttons that choose it. */
export function Clothing({ part, index, color, className }: { part: keyof Look; index: number; color: number; className: string }) {
  const id = `${part} ${index}`;
  if (part === 'color') return <Astronaut look={{ color: index, hat: 0, skin: 0, visor: 0, pet: 0 }} className={className} />;
  if (!index && part !== 'skin') return <Icon name="no" className={`${className} opacity-60`} />;
  if (part === 'hat') return <Drawing id={id} parts={HAT_ART[index]} view="-44 -58 88 80" className={className} />;
  if (part === 'visor') return <Drawing id={id} parts={VISOR_ART[index]} view="-24 -22 48 44" className={className} />;
  if (part === 'skin') return <Drawing id={`${id} ${color}`} parts={suit(index, COLORS[color].hex, true)} view="-26 -54 52 44" className={className} />;
  return <Pet pet={index} className={className} />;
}

const PARTS: { id: keyof Look; name: string; icon: IconName; options: string[] }[] = [
  { id: 'color', name: 'Colors', icon: 'drop', options: COLORS.map((c) => c.name) },
  { id: 'hat', name: 'Hats', icon: 'crown', options: HATS },
  { id: 'skin', name: 'Skins', icon: 'shirt', options: SKINS },
  { id: 'visor', name: 'Visors', icon: 'seek', options: VISORS },
  { id: 'pet', name: 'Pets', icon: 'paw', options: PETS },
];

/** `taken` are colors other players in the room wear. `name` can only be changed outside a room. */
export function Wardrobe({ taken = [], rename = false, onDone }: { taken?: number[]; rename?: boolean; onDone: (look: Look) => void }) {
  const [look, setLook] = useState<Look>(saved.get().look), [name, setName] = useState(saved.get().name), [part, setPart] = useState<keyof Look>('color');
  const { options } = PARTS.find((p) => p.id === part)!;
  const equip = () => {
    save({ look, name: name.trim() || saved.get().name });
    onDone(look);
  };
  return (
    <div className="flex min-h-0 grow gap-5 portrait:flex-col">
      <div className="flex w-72 shrink-0 flex-col items-center justify-center portrait:w-full">
        <div className="flex items-end">{look.pet > 0 && <Pet pet={look.pet} className="-mr-5 h-20" />}<Astronaut look={look} className="h-72 portrait:h-52" /></div>
        <svg viewBox="0 0 260 70" className="-mt-7 w-64" aria-hidden="true"><path d="M8 26v16a122 24 0 0 0 244 0v-16Z" fill="#1b2768" stroke="#0c1130" strokeWidth="5" /><ellipse cx="130" cy="26" rx="122" ry="22" fill="#3a56c8" stroke="#0c1130" strokeWidth="5" /><ellipse cx="130" cy="26" rx="88" ry="13" fill="none" stroke="#8fb2ff" strokeWidth="4" /></svg>
      </div>
      <div className="flex min-h-0 grow flex-col gap-4">
        {rename && <NameField name={name} onChange={setName} />}
        <Tabs tabs={PARTS} open={part} onOpen={setPart}>
          <div role="group" aria-label={part} className="grid grid-cols-4 gap-3">
            {options.map((option, i) => (
              <button key={option} type="button" aria-label={option} title={option} aria-pressed={look[part] === i} disabled={part === 'color' && taken.includes(i)} className="tile h-24" onClick={() => setLook({ ...look, [part]: i })}>
                <Clothing part={part} index={i} color={look.color} className="h-19" />
              </button>))}
          </div>
        </Tabs>
        <Button tone="yellow" big className="mx-auto !flex w-72 shrink-0" onClick={equip}>Equip</Button>
      </div>
    </div>
  );
}
