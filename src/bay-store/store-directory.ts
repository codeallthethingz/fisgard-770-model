import { storeFloors, type StoreFloor, type StoreYear } from './departments';

const createTextElement = <K extends keyof HTMLElementTagNameMap>(tag: K, textContent: string) => Object.assign(document.createElement(tag), { textContent });

function buildFloorEntry(floor: StoreFloor, year: StoreYear): HTMLElement[] {
  const list = document.createElement('dl');
  for (const { name, goods } of floor.departments[year]) list.append(createTextElement('dt', name), createTextElement('dd', goods));
  const title = createTextElement('h2', floor.name);
  return list.childElementCount ? [title, list] : [title, createTextElement('p', `None of the ${year} ads found names this floor.`)];
}

/** Lists the departments of one floor, or of all floors from the top down when no floor is chosen. */
export function fillDirectory(directory: HTMLElement, year: StoreYear, floor: number | null) {
  const listed = floor === null ? [...storeFloors].reverse() : [storeFloors[floor]];
  directory.replaceChildren(...listed.flatMap((each) => buildFloorEntry(each, year)));
}
