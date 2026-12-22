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
