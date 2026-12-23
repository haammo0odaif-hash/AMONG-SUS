import { type PointerEvent, useEffect, useRef } from 'react';
import { stick } from '../control.ts';

const REACH = 3.5; // how far the knob travels, in rem

/** The virtual joystick. It appears where the thumb lands. It writes straight into `stick`, so React has nothing to redraw. */
export function Joystick({ className = '' }: { className?: string }) {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), finger = useRef<number | null>(null), origin = useRef({ x: 0, y: 0 });

  const letGo = () => {
    finger.current = null;
    stick.x = stick.y = 0;
    if (knob.current) knob.current.style.transform = '';
    if (base.current) base.current.style.cssText = '';
  };
  useEffect(() => letGo, []); // a card or a meeting can take the joystick away while it is held

  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  const steer = (e: PointerEvent) => {
    const reach = REACH * rem(), dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y, d = Math.hypot(dx, dy), pull = Math.min(1, d / reach), k = d ? pull / d : 0;
    stick.x = pull < 0.15 ? 0 : dx * k; // a resting thumb is never perfectly still
    stick.y = pull < 0.15 ? 0 : dy * k;
    knob.current!.style.transform = `translate(${dx * k * reach}px, ${dy * k * reach}px)`;
  };
  const down = (e: PointerEvent) => {
    if (finger.current !== null) return;
    finger.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const zone = e.currentTarget.getBoundingClientRect(), edge = 5 * rem();
    origin.current = { x: Math.max(e.clientX, zone.left + edge), y: Math.min(e.clientY, zone.bottom - edge) };
    base.current!.style.cssText = `left:${origin.current.x - zone.left}px;top:${origin.current.y - zone.top}px;bottom:auto;transform:translate(-50%,-50%);opacity:1`;
    steer(e);
  };
  const up = (e: PointerEvent) => { if (e.pointerId === finger.current) letGo(); };
  return (
    <div className={`touch absolute ${className}`} aria-hidden="true" data-joystick onPointerDown={down} onPointerMove={(e) => { if (e.pointerId === finger.current) steer(e); }} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div ref={base} className="pointer-events-none absolute bottom-[calc(var(--bottom)+1.5rem)] left-[calc(var(--left)+1.5rem)] grid size-40 place-items-center rounded-full border-4 border-white/45 bg-night/45 opacity-70">
        <i ref={knob} className="size-18 rounded-full border-3 border-ink bg-snow/85 shadow-lg" />
      </div>
    </div>
  );
}
