export type ViewState = Record<string, string | null>;

/** What the address asks to show. */
export const readAddress = (address = location.search) => new URLSearchParams(address);

/** The address for a view, without what is at its usual setting (null). */
export function addressFor(state: ViewState): string {
  const parameters = new URLSearchParams(Object.entries(state).filter((entry): entry is [string, string] => entry[1] !== null));
  // Commas are allowed in an address, and are easier to read than %2C.
  const text = parameters.toString().replaceAll('%2C', ',');
  return text ? `?${text}` : '';
}

/** A number from the address, or null when it is missing, not a number or out of range. */
export function numberIn(parameters: URLSearchParams, name: string, lowest: number, highest: number): number | null {
  const text = parameters.get(name);
  const value = Number(text);
  return text && value >= lowest && value <= highest ? value : null;
}

/** Keeps the page's address up to date, so that it can be copied at any time. */
export function keepAddressCurrent(describe: () => ViewState) {
  let last = '';
  setInterval(() => {
    const next = addressFor(describe());
    // Waits until the view has stopped moving; browsers limit how often an address may change.
    if (next === last && next !== location.search) history.replaceState(null, '', `${location.pathname}${next}${location.hash}`);
    last = next;
  }, 400);
}
