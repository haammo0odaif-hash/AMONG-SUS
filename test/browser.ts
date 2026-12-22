import { createRequire } from 'node:module';

// Playwright comes with the machine that runs these tests; it is not a dependency of the game.
const { chromium } = createRequire(import.meta.url)('playwright');

export const IPADS = { mini: [1133, 660], air11: [1194, 750], pro13: [1366, 940] } as const;

const args = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'];

export async function openBrowser() {
  return chromium.launch({ args });
}

/** A browser of its own that can be stopped dead, network included, which is what locking an iPad does to Safari. */
export async function openLockable() {
  const server = await chromium.launchServer({ args }), signal = (name: string) => process.kill(-server.process().pid, name);
  return { browser: await chromium.connect(server.wsEndpoint()), lock: () => signal('SIGSTOP'), unlock: () => signal('SIGCONT') };
}

/**
 * One iPad: its own touch screen, its own storage. There is no graphics chip here, so drawing the map eats the
 * processor. `map: false` shrinks the map to a stamp for tests that only touch what is in front of it.
 */
export async function openIpad(browser: any, url: string, size: readonly [number, number] = IPADS.air11, { scale = 1, map = true } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: any) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  if (!map) await page.addStyleTag({ content: '#world { width: 96px; height: 64px; }' });
  return { page, context, errors, touch: await context.newCDPSession(page) };
}
