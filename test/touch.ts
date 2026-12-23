export interface Point { x: number; y: number }
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Real touches on one screen. Every finger has a number, and several can be down at once. */
export class Fingers {
  private down = new Map<number, Point>();
  private screen: any;
  constructor(screen: any) {
    this.screen = screen;
  }
  private send(type: string, points: [number, Point][]) {
    return this.screen.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, { x, y }]) => ({ id, x, y })) });
  }
  press(at: Point, id = 1) {
    this.down.set(id, at);
    return this.send('touchStart', [...this.down]);
  }
  move(at: Point, id = 1) {
    this.down.set(id, at);
    return this.send('touchMove', [...this.down]);
  }
  /** Takes one finger off the screen. Lifting the last one must not name it. */
  async lift(id = 1) {
    const at = this.down.get(id);
    if (this.down.delete(id)) await this.send('touchEnd', this.down.size ? [[id, at!]] : []);
  }
  async tap(at: Point, id = 1) {
    await this.press(at, id);
    await this.lift(id);
  }
  async drag(from: Point, to: Point, id = 1) {
    await this.press(from, id);
    await this.move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, id);
    await this.move(to, id);
    await this.lift(id);
  }
}

/** Everything on the open mini-game's stage, in stage units. `px` turns those into places on the screen. */
async function see(page: any) {
  const seen = await page.evaluate(() => {
    const stage = document.querySelector<SVGSVGElement>('svg[viewBox="0 0 800 440"]');
    if (!stage) return null;
    const { a, e, f } = stage.getScreenCTM()!;
    return {
      a, e, f,
      pieces: [...stage.querySelectorAll<SVGElement>(':scope > g')].map(({ dataset: { kind, on, want }, style }) => {
        const [x, y, turn = 0] = style.transform.match(/-?[\d.]+/g)!.map(Number);
        return { kind: kind!, on, want: Number(want), x, y, turn };
      }),
      texts: [...stage.querySelectorAll('text')].map((t) => t.textContent!),
      full: Number(stage.querySelector('rect[width="118"]')?.getAttribute('height')) / 188, // how full the fuel can is
    };
  });
  return seen as null | { pieces: (Point & { kind: string; on?: string; want: number; turn: number })[]; texts: string[]; full: number; a: number; e: number; f: number };
}
type Seen = NonNullable<Awaited<ReturnType<typeof see>>>;

/** Plays the open mini-game to the end with real touches, the way a finger would. For the reactor it only puts the hand down. */
export async function solve({ page, fingers }: { page: any; fingers: Pick<Fingers, 'press' | 'move' | 'lift' | 'tap' | 'drag'> }, type: string, stop = 0) {
  const first = (await see(page))!, all = (kind: string, now: Seen = first) => now.pieces.filter((p) => p.kind === kind);
  const px = (x: number, y: number) => ({ x: x * first.a + first.e, y: y * first.a + first.f }), spot = (kind: string) => px(all(kind)[0].x, all(kind)[0].y);
  /** Calls `next` with what the stage looks like, until the game is over. */
  const untilDone = async (next: (now: Seen) => unknown = () => wait(50)) => { for (let now = await see(page); now && !all('done', now).length; now = await see(page)) await next(now); };
  const follow = async (where: (now: Seen) => Point) => {
    await fingers.press(where(first));
    await untilDone((now) => fingers.move(where(now)));
    await fingers.lift();
  };
  switch (type) {
    case 'wiring':
      for (const sign of ['star', 'heart', 'peak', 'square']) await fingers.drag(spot(sign), px(all(`plug ${sign}`)[0].x - 70, all(`plug ${sign}`)[0].y));
      return;
    case 'download':
      return follow((now) => px(all('bit', now).filter((bit) => bit.y < 350).sort((a, b) => b.y - a.y)[0]?.x ?? 344, 372));
    case 'upload':
      return follow((now) => px(all('target', now)[0].x, all('target', now)[0].y));
    case 'fuel':
      await fingers.press(spot(stop ? 'can' : 'pump'));
      if (stop) {
        await fingers.move(px(300, 150));
        await fingers.move(px(408, 66));
        await untilDone();
      } else while ((await see(page))!.full < 0.79) await wait(20);
      return fingers.lift();
    case 'filters':
      return untilDone((now) => {
        const top = all('junk', now).filter((p) => p.x < 570).at(-1);
        return top ? fingers.drag(px(top.x, top.y), px(676, 300)) : wait(50);
      });
    case 'align':
      await fingers.drag(spot('side'), px(630, 343));
      return fingers.drag(spot('up'), px(630, 171));
    case 'scan':
      return untilDone();
    case 'electrical':
      for (const [i, gauge] of all('gauge').entries()) while ((await see(page))!.texts[i] !== 'OK') {
        // Watches the needle inside the page, because asking from out here takes too long.
        await page.evaluate((n: number) => new Promise<void>((done) => {
          const needle = document.querySelectorAll<SVGElement>('svg [data-kind=needle]')[n], look = () => {
            if (Math.abs(Number(needle.style.transform.match(/-?[\d.]+/g)![2] ?? 0) - Number(needle.dataset.want)) < 10) done();
            else requestAnimationFrame(look);
          };
          look();
        }), i);
        await fingers.tap(px(gauge.x, gauge.y + 138));
      }
      return;
    case 'unlock':
      for (let n = 1; n <= 10; n++) await fingers.tap(spot(String(n)));
      return;
    case 'cables':
      await fingers.press(spot('node1'));
      for (let n = 2; n <= 7; n++) await fingers.move(spot(`node${n}`));
      return fingers.lift();
    case 'lights':
      for (const { x, y, on } of all('switch')) if (on === 'false') await fingers.tap(px(x, y));
      return;
    case 'oxygen':
      for (const c of `${first.texts[1]}✓`) await fingers.tap(spot(c));
      return;
    case 'comms': {
      const { x, y, want } = all('dial')[0], rim = (turn: number) => px(x + Math.cos((turn * Math.PI) / 180) * 70, y + Math.sin((turn * Math.PI) / 180) * 70);
      await fingers.press(rim(0));
      for (let i = 1; i <= 8; i++) await fingers.move(rim((want * i) / 8));
      await fingers.lift();
      return untilDone();
    }
    case 'reactor':
      return fingers.press(spot('pad'));
  }
}
