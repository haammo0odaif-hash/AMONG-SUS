import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { wakeSound } from './audio.ts';
import './hear.ts';
import { go } from './nav.ts';
import { comeBack, net } from './net.ts';

// ---- Making a web page behave like a game on an iPad ----

// Browsers drop some taps: a second finger's while the first one steers, and any tap right after a fast swipe.
// So a finger that lifts from the button it landed on counts as a click. The round action buttons (`data-now`) already reacted on the way down.
document.addEventListener('touchend', (e) => {
  for (const t of Array.from(e.changedTouches)) {
    const button = (t.target as Element).closest<HTMLButtonElement>('button');
    if (!button || 'now' in button.dataset || button !== document.elementFromPoint(t.clientX, t.clientY)?.closest('button')) continue;
    e.preventDefault(); // the browser must not add a click of its own
    button.click();
  }
}, { passive: false });
// Safari zooms on a pinch even where CSS forbids it, and a long press opens menus.
for (const type of ['gesturestart', 'contextmenu']) document.addEventListener(type, (e) => e.preventDefault());
// A swipe that starts at the edge of the screen would leave the page, and the joystick is close to it.
document.addEventListener('touchstart', (e) => {
  const { clientX: x } = e.changedTouches[0];
  if (Math.min(x, innerWidth - x) < 30 && !(e.target as Element).closest('button, input')) e.preventDefault();
}, { passive: false });

/** Keeps the screen on, where the iPad allows it. The system drops this whenever the page is hidden. */
const stayAwake = () => navigator.wakeLock?.request('screen').catch(() => {}); // refused on low battery, which is fine
document.addEventListener('visibilitychange', () => { if (!document.hidden) void stayAwake(); });
document.addEventListener('click', stayAwake, { once: true });
// The first tap starts the sound. Later ones wake it up again after a lock or a phone call.
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wakeSound, true);

// An on-screen keyboard covers the page instead of shrinking it, so cards are lifted above it.
const area = window.visualViewport;
const lift = () => {
  const root = document.documentElement, keyboard = Math.max(0, Math.round(root.clientHeight - (area?.height ?? 0)));
  root.style.setProperty('--keyboard', `${keyboard}px`);
  root.classList.toggle('typing', keyboard > 120);
  scrollTo(0, 0);
};
area?.addEventListener('resize', lift);
area?.addEventListener('scroll', lift);

if (new URLSearchParams(location.search).get('room')) go('code'); // someone followed an invitation
createRoot(document.getElementById('ui')!).render(<App />);
void comeBack();

// The world is most of the download. It loads behind the menu, and starts with the first room.
const world = import('./world.ts');
if (import.meta.env.PROD) world.then(() => navigator.serviceWorker?.register('/sw.js')).catch(() => {}); // afterwards, so nothing is loaded twice
let started = false;
net.watch(() => {
  if (started || !net.get().view) return;
  started = true;
  world.then((m) => m.startWorld(document.getElementById('world')!), () => location.reload()); // an update removed the old file; the seat survives a reload
});
