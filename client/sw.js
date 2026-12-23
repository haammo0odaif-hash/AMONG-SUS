// The service worker: it stores the game's files, so the game opens at once and even without internet.
// Messages between players never pass through here, because playing together always needs a connection.
const FILES = [/* the build writes this version's files here, see vite.config.ts */];
const STORE = `space-suspects ${FILES.find((file) => /index-.*\.js$/.test(file))}`; // another name for every version

addEventListener('install', (e) => e.waitUntil(caches.open(STORE).then((store) => store.addAll(['/', ...FILES])).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name !== STORE).map((name) => caches.delete(name)))).then(() => clients.claim())));

addEventListener('fetch', (e) => {
  const { origin, pathname } = new URL(e.request.url);
  if (origin !== location.origin) return;
  if (FILES.includes(pathname)) e.respondWith(caches.match(pathname).then((stored) => stored ?? fetch(e.request))); // their names change with their content
  else if (e.request.mode === 'navigate') e.respondWith(page(e.request.url));
});

/**
 * The page itself comes from the internet, so an update arrives at once. When that fails or takes too long, the stored one
 * opens. It always belongs to the stored files, because each version's worker stores its own.
 */
const page = (url) => fetch(url, { signal: AbortSignal.timeout(4000) }).then((fresh) => (fresh.ok ? fresh : Promise.reject(fresh.status))).catch(() => caches.match('/'));
