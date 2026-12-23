import { createRequire } from 'node:module';
import { Fingers } from './touch.ts';

// Playwright comes with the machine that runs these tests; it is not a dependency of the game.
const { chromium } = createRequire(import.meta.url)('playwright');

/** Screen sizes in CSS pixels. "ipad" is an iPad 10 from the Home Screen, "safari" the same one with Safari's bar on top. */
export const SCREENS = { ipad: [1180, 820], safari: [1180, 745], upright: [820, 1180], desktop: [1440, 900] } as const;

const args = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'];
export const openBrowser = () => chromium.launch({ args });

/** A browser of its own that can be stopped dead, network included, which is what locking an iPad does to Safari. */
export async function openLockable() {
  const server = await chromium.launchServer({ args }), signal = (name: string) => process.kill(-server.process().pid, name);
  return { browser: await chromium.connect(server.wsEndpoint()), lock: () => signal('SIGSTOP'), unlock: () => signal('SIGCONT') };
}

/**
 * One iPad: its own touch screen, its own storage. There is no graphics chip here, so drawing the world eats the
 * processor. `map: false` shrinks the world to a stamp for tests that only touch what is in front of it.
 */
export async function openIpad(browser: any, url: string, size: readonly [number, number] = SCREENS.ipad, { scale = 1, map = true, touch = true } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  if (!map) await page.addInitScript(() => addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '#world { width: 96px !important; height: 64px !important; }' }))));
  page.setDefaultTimeout(8000);
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: any) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  return { page, context, errors, fingers: new Fingers(await context.newCDPSession(page)) };
}
