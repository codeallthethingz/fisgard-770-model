import { vi } from 'vitest';

/** As much of an HTML element as the store tab uses, so that its tests need no browser. */
export class FakeElement {
  textContent = '';
  hidden = false;
  open = false;
  scrollTop = 7;
  dataset: Record<string, string> = {};
  children: FakeElement[] = [];
  private attributes = new Map<string, string>();
  private listeners = new Map<string, (() => void)[]>();
  constructor(readonly tag: string) {}

  get childElementCount() { return this.children.length; }
  append(...added: FakeElement[]) { this.children.push(...added); }
  replaceChildren(...next: FakeElement[]) { this.children = next; }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  addEventListener(type: string, listener: () => void) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]); }
  click() { for (const listener of this.listeners.get('click') ?? []) listener(); }
}

const ids = ['store-view', 'store-photo-toggle', 'store-directory', 'store-photo-note', 'store-photo-text', 'store-departments', 'store-floors', 'store-years', 'play-game'];

/** The part of index.html that the store tab fills in, put in place of the browser's document. */
export function openFakeStorePage() {
  const byId = new Map(ids.map((id) => [id, new FakeElement(id === 'store-photo-toggle' || id === 'play-game' ? 'button' : 'div')]));
  const element = (id: string) => {
    const found = byId.get(id);
    if (!found) throw new Error(`The fake page has no element "${id}".`);
    return found;
  };
  for (const year of ['1921', '1977']) element('store-years').append(Object.assign(new FakeElement('button'), { dataset: { year } }));
  vi.stubGlobal('document', {
    getElementById: element,
    createElement: (tag: string) => new FakeElement(tag),
    querySelectorAll: (selector: string) => element(selector.replace(/^#(\S+) button$/, '$1')).children,
  });
  const pressed = (id: string) => element(id).children.filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.dataset.floor ?? button.dataset.year);
  const button = (id: string, value: string) => element(id).children.find(({ dataset }) => (dataset.floor ?? dataset.year) === value)!;
  return { element, pressed, button };
}
