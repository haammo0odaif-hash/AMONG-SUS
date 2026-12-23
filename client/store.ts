import { useEffect, useState, useSyncExternalStore } from 'react';
import { defaultRoles, defaultSettings, dress, type RoleSettings, type Settings, WARDROBE } from '../shared/constants.ts';
import type { Look } from '../shared/types.ts';

/** A value that screens can watch: whatever they show comes from one of these. */
export function store<T extends object>(value: T) {
  const watchers = new Set<() => void>();
  return {
    get: () => value,
    set(change: Partial<T>) {
      value = { ...value, ...change };
      for (const tell of watchers) tell();
    },
    watch(tell: () => void) {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
  };
}
export type Store<T extends object> = ReturnType<typeof store<T>>;
export const useStore = <T extends object>(s: Store<T>) => useSyncExternalStore(s.watch, s.get);

/** Draws a component again every `ms` milliseconds, for clocks and countdowns. */
export function useTicking(ms: number) {
  const [, again] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => again((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
}

// ---- What the browser remembers. There are no accounts: this never leaves the device, except your name and look when you join ----
const memory = new Map<string, string>();
const forgetful = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
};
/** With "Block All Cookies" on, Safari refuses all storage. The game still works then, but forgets everything on a reload. */
const open = (kind: 'localStorage' | 'sessionStorage') => {
  try {
    return window[kind];
  } catch {
    return forgetful;
  }
};
export const local = open('localStorage'), session = open('sessionStorage');

interface Saved { name: string; look: Look; music: number; sfx: number; settings: Settings; roles: RoleSettings }
const SAVED = 'space-suspects';
function read(): Partial<Saved> {
  try {
    return JSON.parse(local.getItem(SAVED) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
const old = read(), roll = (n: number) => Math.floor(Math.random() * n);

/** The player's name, look, volume, and the rules they like to host with. */
export const saved = store<Saved>({
  name: typeof old.name === 'string' ? old.name : '',
  look: old.look ? dress(old.look) : { color: roll(WARDROBE.color), hat: roll(WARDROBE.hat), skin: roll(WARDROBE.skin), visor: 0, pet: roll(WARDROBE.pet) },
  music: old.music ?? 0.5, sfx: old.sfx ?? 0.8,
  settings: { ...defaultSettings(), ...old.settings }, roles: { ...defaultRoles(), ...old.roles },
});
export function save(change: Partial<Saved>) {
  saved.set(change);
  local.setItem(SAVED, JSON.stringify(saved.get()));
}
