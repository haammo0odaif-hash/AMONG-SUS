type Child = Node | string | false | null | undefined;

/** Builds an element. Children are nodes or plain text, never HTML, so nothing a player types can become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

/** Turns SVG written in our own code into an element. Never pass player text. */
export function svg(markup: string, viewBox: string, className = ''): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" class="${className}" aria-hidden="true">${markup}</svg>`;
  return t.content.firstElementChild as SVGSVGElement;
}

// A mouse or trackpad click is lost if its button is replaced between press and release, so a rebuild waits for the release.
let press: PointerEvent | null = null;
const waiting = new Map<HTMLElement, () => void>();
document.addEventListener('pointerdown', (e) => { press = e; }, true);
for (const type of ['pointerup', 'pointercancel'] as const) document.addEventListener(type, (e) => {
  const was = press;
  if (e.pointerId === was?.pointerId) setTimeout(() => {
    if (press !== was) return; // already pressing the next thing
    press = null;
    for (const rebuild of waiting.values()) rebuild();
  }, 50); // the click comes just after the release
}, true);

// Browsers drop some taps: a second finger's while the first one steers, and any tap right after a fast swipe.
// So a finger that lifts from the button it landed on counts as a click.
document.addEventListener('touchend', (e) => {
  for (const t of Array.from(e.changedTouches)) {
    const button = (t.target as Element).closest('button');
    if (!button || button !== document.elementFromPoint(t.clientX, t.clientY)?.closest('button')) continue;
    e.preventDefault(); // the browser must not add a click of its own
    button.click();
  }
}, { passive: false });

/** Rebuilds an element's children only when `data` changed, so taps and scrolling survive updates. */
export function sync(el: HTMLElement, data: unknown, build: () => Child[]) {
  const key = JSON.stringify(data);
  waiting.delete(el);
  if (el.dataset.key === key) return;
  if (press && el.contains(press.target as Node)) return void waiting.set(el, () => sync(el, data, build));
  el.dataset.key = key;
  el.replaceChildren(...build().filter((c): c is Node | string => !!c));
}

let open: { el: HTMLDialogElement; onClose?: () => void } | null = null;

/** Shows one paper card over everything else, replacing any other. */
export function popup(title: string, body: Child[], onClose?: () => void, className = '') {
  closePopup();
  const el = h('dialog', { className: `card ${className}`, 'aria-label': title, tabIndex: -1 },
    h('header', {}, h('h2', {}, title), h('button', { className: 'round', 'aria-label': 'Close', onclick: closePopup }, '×')),
    ...body);
  el.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePopup();
  });
  open = { el, onClose };
  document.getElementById('ui')!.append(el);
  el.showModal();
  el.focus(); // or the close button would get it, with a ring around it
  return el;
}

export function closePopup() {
  const was = open;
  open = null;
  was?.el.remove();
  was?.onClose?.();
}
export const popupOpen = () => !!open;
