import { type ButtonHTMLAttributes, type ReactNode, useEffect, useRef } from 'react';
import type { Look } from '../shared/types.ts';
import { astronaut, ICONS, type IconName, markup, type Part, PET_ART, standing } from './art.ts';
import { play } from './audio.ts';

// ---- Pictures. Only drawings from art.ts become markup here, never anything a player typed ----
const drawn = new Map<string, string>();
function Picture({ id, parts, view, className }: { id: string; parts: () => readonly Part[]; view: string; className: string }) {
  let html = drawn.get(id);
  if (!html) drawn.set(id, (html = markup(parts())));
  return <svg viewBox={view} className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
export const Icon = ({ name, className = 'size-9 shrink-0' }: { name: IconName; className?: string }) => <Picture id={name} parts={() => ICONS[name]} view="-28 -28 56 56" className={className} />;
const lookId = (l: Look, alien: boolean) => `${l.color}.${l.hat}.${l.skin}.${l.visor}.${alien}`;
export const Astronaut = ({ look, alien = false, className = 'h-40' }: { look: Look; alien?: boolean; className?: string }) => (
  <Picture id={`whole ${lookId(look, alien)}`} parts={() => standing(look, alien)} view="-48 -140 96 148" className={className} />);
/** Head and shoulders, for lists. */
export const Head = ({ look, alien = false, className = 'size-11 shrink-0' }: { look: Look; alien?: boolean; className?: string }) => (
  <Picture id={`head ${lookId(look, alien)}`} parts={() => astronaut(look, alien)} view="-38 -118 78 78" className={className} />);
export const Pet = ({ pet, className = 'h-16' }: { pet: number; className?: string }) => <Picture id={`pet ${pet}`} parts={() => PET_ART[pet]} view="-32 -54 64 60" className={className} />;
/** One piece of clothing on its own. */
export const Drawing = ({ id, parts, view, className }: { id: string; parts: readonly Part[]; view: string; className: string }) => <Picture id={id} parts={() => parts} view={view} className={className} />;

/** Everything works on an upright iPad too, but sideways shows more. */
export const TurnHint = () => (
  <p className="glass hidden items-center gap-3 px-4 py-1.5 text-base pointer-coarse:portrait:flex">
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="15" width="24" height="14" rx="3" /><path d="M9 10A13 13 0 0 1 26 10M26 4V10H20" /></svg>Turn your iPad sideways to see more.
  </p>);

// ---- Buttons ----
type Tone = 'yellow' | 'blue' | 'green' | 'red' | 'dark';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { tone?: Tone; icon?: IconName; big?: boolean }
export function Button({ tone = 'blue', icon, big, className = '', onClick, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${tone} ${big ? 'btn-big' : ''} ${children ? '' : 'btn-square'} ${className}`} onClick={(e) => { play('click'); onClick?.(e); }} {...rest}>
      {icon && <Icon name={icon} />}{children}
    </button>
  );
}

/** A value between two arrows. They are drawn, because an iPad turns the characters for them into emoji. */
export function Steps({ label, text, lower, raise, small }: { label: string; text: string; lower?: () => void; raise?: () => void; small?: boolean }) {
  const arrow = (name: string, change?: () => void) => (
    <button type="button" aria-label={`${name} ${label}`} disabled={!change} onClick={() => { play('click'); change?.(); }} className={`grid place-items-center text-sun disabled:opacity-25 ${small ? 'h-13 w-12' : 'size-14'}`}>
      <svg viewBox="0 0 24 24" className={`${small ? 'size-6' : 'size-7'} ${name === 'Raise' ? '-scale-x-100' : ''}`} aria-hidden="true"><path d="M18 4V20L5 12Z" fill="currentColor" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /></svg>
    </button>);
  return (
    <div className="flex shrink-0 items-center">
      {arrow('Lower', lower)}
      <output className={`well text-center text-lg leading-tight font-semibold tabular-nums ${small ? 'w-16 py-1.5' : 'min-w-32 px-2 py-2'}`}>{text}</output>
      {arrow('Raise', raise)}
    </div>
  );
}
export const Stepper = (props: Parameters<typeof Steps>[0]) => <div className="flex items-center justify-between gap-2"><span className="text-lg leading-tight">{props.label}</span><Steps {...props} /></div>;

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange?: (on: boolean) => void }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4">
      <span className="text-lg leading-tight">{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={!onChange} className="switch mr-14 shrink-0 disabled:opacity-60" onClick={() => { play('click'); onChange?.(!on); }}><i /></button>
    </div>
  );
}

export function Slider({ label, icon, value, onChange }: { label: string; icon: IconName; value: number; onChange: (value: number) => void }) {
  return (
    <label className="grid grid-cols-[2.5rem_5rem_1fr] items-center gap-3 text-lg">
      <Icon name={icon} />{label}
      <input type="range" className="slider" min="0" max="1" step="0.05" value={value} style={{ '--at': `${value * 100}%` } as object} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={() => play('click')} />
    </label>
  );
}

/** A card over everything else. The rest of the page can't be touched until it is closed. */
export function Popup({ title, icon, extra, onClose, className = '', children }: { title: string; icon?: IconName; extra?: ReactNode; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.focus(); // or the close button would get it, with a ring around it
  }, []);
  return (
    <dialog ref={ref} tabIndex={-1} aria-label={title} className={`popup panel p-5 ${className}`} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header className="mb-3 flex items-center gap-4">
        {icon && <Icon name={icon} className="size-11 shrink-0" />}
        <h2 className="title grow text-3xl">{title}</h2>
        {extra}
        <Button tone="red" icon="cross" aria-label="Close" onClick={onClose} />
      </header>
      {children}
    </dialog>
  );
}

/** Tabs down the left side, and the page of the chosen one. */
export function Tabs<T extends string>({ tabs, open, onOpen, children }: { tabs: { id: T; name: string; icon: IconName }[]; open: T; onOpen: (id: T) => void; children: ReactNode }) {
  return (
    <div className="flex min-h-0 grow gap-5 portrait:flex-col">
      <div role="tablist" aria-orientation="vertical" className="flex w-52 shrink-0 flex-col gap-2 portrait:w-full portrait:flex-row portrait:flex-wrap">
        {tabs.map(({ id, name, icon }) => (
          <button key={id} type="button" role="tab" aria-selected={id === open} className="tab portrait:w-auto" onClick={() => { play('click'); onOpen(id); }}><Icon name={icon} className="size-8 shrink-0" />{name}</button>))}
      </div>
      <div role="tabpanel" className="well scroll min-h-0 min-w-0 grow p-4">{children}</div>
    </div>
  );
}
