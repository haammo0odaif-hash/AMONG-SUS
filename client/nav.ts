import { saved, store } from './store.ts';

export type Screen = 'menu' | 'character' | 'join' | 'code' | 'customize' | 'settings' | 'help' | 'credits';
export type Popup =
  | { kind: 'menu' | 'settings' | 'help' | 'customize' | 'invite' | 'map' | 'sabotage' | 'chat' | 'notes' | 'button' | 'shift' | 'leave' }
  | { kind: 'player'; id: string }
  | { kind: 'task'; index: number }
  | { kind: 'repair'; what: 'lights' | 'comms' | 'reactor' | 'oxygen'; side: number };

/** Which menu screen is open, and which card lies over the game. */
export const nav = store({ screen: 'menu' as Screen, popup: null as Popup | null, then: null as (() => void) | null });
export const go = (screen: Screen) => nav.set({ screen, then: null });
export const openPopup = (popup: Popup) => nav.set({ popup });
export const closePopup = () => { if (nav.get().popup) nav.set({ popup: null }); };

/** Does something that needs a nickname. The very first time, the player picks one and a color before it happens. */
export function asSomebody(action: () => void) {
  if (saved.get().name) action();
  else nav.set({ screen: 'character', then: action });
}
