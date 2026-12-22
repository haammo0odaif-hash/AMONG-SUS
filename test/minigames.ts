import type { JobType } from '../shared/types.ts';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Point = { x: number; y: number };

/** Drags one finger through a list of places on the screen. */
export async function swipe(touch: any, points: Point[]) {
  const send = (type: string, at: Point[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(({ x, y }) => ({ x, y, id: 1 })) });
  await send('touchStart', [points[0]]);
  for (const p of points.slice(1)) await send('touchMove', [p]);
  await send('touchEnd', []);
}

/** Where everything with a name is on the mini-game's stage, in screen pixels; `at` converts stage units. */
async function look(page: any) {
  const { m, list } = await page.evaluate(() => {
    const stage = document.querySelector('.stage') as SVGSVGElement, { a, e, f } = stage.getScreenCTM()!;
    return {
      m: { a, e, f },
      list: [...stage.querySelectorAll<SVGElement>('[data-kind]')].filter((el) => el.dataset.kind).map((el) => {
        const [x, y] = el.style.transform.match(/-?[\d.]+/g)!.map(Number);
        return { kind: el.dataset.kind!, x: x * a + e, y: y * a + f };
      }),
    };
  });
  return { list: list as (Point & { kind: string })[], k: m.a as number, at: (x: number, y: number) => ({ x: x * m.a + m.e, y: y * m.a + m.f }) };
}

/** Plays the open mini-game with real touches, the way a finger would. */
export async function solve(page: any, touch: any, type: JobType, step = 0) {
  const { list, k, at } = await look(page);
  const drag = (from: Point, to: Point) => swipe(touch, [from, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, to]);
  const tap = (p: Point) => swipe(touch, [p]);
  const pairs = () => [...new Set(list.map((p) => p.kind))].map((kind) => list.filter((p) => p.kind === kind));
  switch (type) {
    case 'heads':
      for (const [body, head] of pairs()) await drag(head, { x: body.x, y: body.y - 88 * k });
      return;
    case 'wires':
      for (const [goal, end] of pairs()) await drag(end, { x: goal.x - 40 * k, y: goal.y });
      return;
    case 'marbles': {
      const bins = list.slice(-3);
      for (const m of list.slice(0, -3)) await drag(m, { x: bins.find((b) => b.kind === m.kind)!.x, y: at(0, 290).y });
      return;
    }
    case 'labels':
      for (let n = 1; n <= 8; n++) await tap(list.find((p) => p.kind === String(n))!);
      return;
    case 'wind':
      return swipe(touch, Array.from({ length: 66 }, (_, i) => at(400 + Math.cos(i / 2) * 85, 236 + Math.sin(i / 2) * 85)));
    case 'paint': {
      const rgb: number[] = await page.evaluate(() => [...document.querySelectorAll('.stage [data-kind=goal] path')].map((p) => p.getAttribute('fill')!).find((f) => f.startsWith('rgb'))!.match(/\d+/g)!.map(Number));
      for (const [i, kind] of ['red', 'green', 'blue'].entries()) {
        const knob = list.find((p) => p.kind === kind)!;
        await drag(knob, { x: at(350 + ((rgb[i] - 30) / 2.1) * 3.8, 0).x, y: knob.y });
      }
      return;
    }
    case 'boxes':
      for (let n = 0; n < 4; n++) {
        await page.evaluate(() => new Promise<void>((done) => {
          const middle = (el: Element) => Number((el as SVGElement).style.transform.match(/-?[\d.]+/)![0]);
          const wait = () => {
            const boxes = [...document.querySelectorAll('.stage [data-kind=box]')], goal = boxes.length > 1 ? middle(boxes.at(-2)!) : 400;
            if (Math.abs(middle(boxes.at(-1)!) - goal) < 14) done();
            else requestAnimationFrame(wait);
          };
          wait();
        }));
        await tap(at(400, 200));
        await wait(450);
      }
      return;
    case 'carry':
      if (step === 0) for (const w of list.filter((p) => p.kind === 'wheel')) await tap(w);
      else for (const [i, w] of list.filter((p) => p.kind === 'wheel').entries()) await drag(w, at([330, 440, 600, 710][i], 330));
  }
}
