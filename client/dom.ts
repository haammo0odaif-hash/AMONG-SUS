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

/** Rebuilds an element's children only when `data` changed, so taps and scrolling survive updates. */
export function sync(el: HTMLElement, data: unknown, build: () => Child[]) {
  const key = JSON.stringify(data);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.replaceChildren(...build().filter((c): c is Node | string => !!c));
}

let open: { el: HTMLDialogElement; onClose?: () => void } | null = null;

/** Shows one paper card over everything else, replacing any other. */
export function popup(title: string, body: Child[], onClose?: () => void, className = '') {
  closePopup();
  const el = h('dialog', { className: `card ${className}`, 'aria-label': title },
    h('header', {}, h('h2', {}, title), h('button', { className: 'round', 'aria-label': 'Close', onclick: closePopup }, '×')),
    ...body);
  el.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePopup();
  });
  open = { el, onClose };
  document.getElementById('ui')!.append(el);
  el.showModal();
  return el;
}

export function closePopup() {
  const was = open;
  open = null;
  was?.el.remove();
  was?.onClose?.();
}
export const popupOpen = () => !!open;
