import { createRequire } from 'node:module';

// Playwright comes with the machine that runs these tests; it is not a dependency of the game.
const { chromium } = createRequire(import.meta.url)('playwright');

export const IPADS = { mini: [1133, 660], air11: [1194, 750], pro13: [1366, 940] } as const;

export async function openBrowser() {
  return chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
}

/** One iPad: its own touch screen, its own storage. */
export async function openIpad(browser: any, url: string, size: readonly [number, number] = IPADS.air11, scale = 1) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: any) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  return { page, context, errors, touch: await context.newCDPSession(page) };
}
