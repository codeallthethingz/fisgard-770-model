import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoodsModels } from './goods/goods-models';
import { openFakeStorePage } from './fake-store-page';
import type { SavedGame } from './saved-game';

type Year = 1921 | 1977;

const made = vi.hoisted(() => ({
  stage: null as any,
  streets: null as any,
  stores: [] as any[],
  displays: [] as any[],
  overlays: [] as any[],
  interiors: [] as any[],
  games: [] as any[],
  saved: null as { year: number } | null,
  wasOpen: false,
  phone: { matches: false, listeners: [] as (() => void)[], addEventListener(type: string, listener: () => void) { if (type === 'change') this.listeners.push(listener); } },
}));

vi.mock('../screen-kind', () => ({ phoneSized: made.phone, usesTouch: false }));
vi.mock('../stage', () => ({ createStage: vi.fn(() => made.stage) }));
vi.mock('../streets', () => ({ buildStreets: () => made.streets }));
vi.mock('./light/room-materials', () => ({ dressRooms: vi.fn() }));
vi.mock('./light/soft-shadows', () => ({ installSoftShadows: vi.fn(), setShadowSize: vi.fn() }));
vi.mock('./saved-game', () => ({ readSavedGame: () => made.saved, wasOpen: () => made.wasOpen }));
vi.mock('./store-floors', () => ({ buildStore: (year: Year) => made.stores[made.stores.push(fakeStore(year)) - 1] }));
vi.mock('./goods/store-displays', () => ({
  StoreDisplays: class {
    show = vi.fn();
    lookFrom = vi.fn();
    dispose = vi.fn();
    constructor(readonly building: unknown, readonly floors: unknown, readonly goods: unknown) { made.displays.push(this); }
  },
}));
vi.mock('../photo-overlay', async (original) => ({
  ...await original<typeof import('../photo-overlay')>(),
  PhotoOverlay: class {
    setStrength = vi.fn();
    dispose = vi.fn();
    constructor(readonly targets: unknown, readonly photos: unknown) { made.overlays.push(this); }
  },
}));
vi.mock('./interior-photos', async (original) => ({
  ...await original<typeof import('./interior-photos')>(),
  InteriorPhotos: class {
    group = new THREE.Group();
    show = vi.fn();
    dispose = vi.fn(() => this.group.removeFromParent());
    constructor(readonly year: Year) { made.interiors.push(this); }
  },
}));
vi.mock('./mannequin-game', () => ({
  startingPoints: { boss: 'The boss' },
  MannequinGame: class {
    isOpen = false;
    start = vi.fn();
    resize = vi.fn();
    update = vi.fn();
    constructor(readonly stage: unknown, readonly closed: () => void) { made.games.push(this); }
  },
}));

const { createStage } = await import('../stage');
const { dressRooms } = await import('./light/room-materials');
const { installSoftShadows, setShadowSize } = await import('./light/soft-shadows');
const { storeFloors } = await import('./departments');
const { storePhotos } = await import('./store-photos');
const { createStoreView } = await import('./store-view');

function fakeStore(year: Year) {
  const mesh = () => new THREE.Mesh(new THREE.BufferGeometry());
  const lines = () => new THREE.LineSegments(new THREE.BufferGeometry());
  const floors = storeFloors.map(() => ({
    group: new THREE.Group().add(mesh(), lines()), ceiling: mesh(), hangingSigns: new THREE.Group().add(mesh()), nameLabels: new THREE.Group().add(new THREE.Sprite()),
  }));
  const roof = new THREE.Group().add(mesh());
  const geometries: THREE.BufferGeometry[] = [];
  for (const part of [roof, ...floors.flatMap((floor) => Object.values(floor))]) part.traverse((object) => { if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) geometries.push(object.geometry); });
  const disposed = new Set<THREE.BufferGeometry>();
  for (const geometry of geometries) geometry.addEventListener('dispose', () => disposed.add(geometry));
  return { year, floors, roof, geometries, disposed };
}

const goods = { models: 'the goods' } as unknown as GoodsModels;
const savedIn = (year: Year) => ({ year }) as SavedGame;
const last = <T>(list: T[]) => list[list.length - 1];
let page: ReturnType<typeof openFakeStorePage>;
let clock = 0;

const open = (address = '') => createStoreView(new URLSearchParams(address), goods);
const visibleGroups = () => last(made.stores).floors.flatMap(({ group }: any, i: number) => (group.visible ? [i] : []));
const visibleLabels = () => last(made.stores).floors.flatMap(({ nameLabels }: any, i: number) => (nameLabels.visible ? [i] : []));
const titles = () => page.element('store-departments').children.filter(({ tag }) => tag === 'h2').map(({ textContent }) => textContent);
const partsOf = (store: any) => [...store.floors.flatMap((f: any) => [f.group, f.ceiling, f.hangingSigns, f.nameLabels]), store.roof];
/** Where the last flight went: the camera's place, what it looks at, and whether it jumped there. */
function lastFlight() {
  const [position, target, atOnce] = last(made.stage.flyTo.mock.calls) as [THREE.Vector3, THREE.Vector3, boolean];
  return { position: position.toArray(), target: target.toArray(), atOnce };
}

beforeEach(() => {
  vi.clearAllMocks();
  page = openFakeStorePage();
  clock = 1000;
  vi.stubGlobal('performance', { now: () => clock });
  const building = new THREE.Group();
  building.position.set(-10, -20, -30);
  building.updateMatrixWorld();
  made.stage = {
    building, camera: new THREE.PerspectiveCamera(38, 3), controls: { enabled: true }, sun: { name: 'sun' }, renderer: { shadowMap: { type: null } },
    resize: vi.fn(), render: vi.fn(), flyTo: vi.fn(), restoreCamera: vi.fn(), describeCamera: vi.fn(() => '1,2,3,4,5,6'),
  };
  made.streets = new THREE.Group();
  for (const list of [made.stores, made.displays, made.overlays, made.interiors, made.games, made.phone.listeners]) list.length = 0;
  made.phone.matches = false;
  made.saved = null;
  made.wasOpen = false;
});
afterEach(() => vi.unstubAllGlobals());

describe('opening the store tab', () => {
  it('sets up the stage, its light and its shadows', () => {
    open();
    expect(createStage).toHaveBeenCalledExactlyOnceWith(page.element('store-view'), { left: 220, right: 320 });
    expect(installSoftShadows).toHaveBeenCalledOnce();
    expect(dressRooms).toHaveBeenCalledOnce();
    expect(made.stage.renderer.shadowMap.type).toBe(THREE.BasicShadowMap);
    expect(setShadowSize).toHaveBeenCalledExactlyOnceWith(made.stage.sun, 65, 230, 0.03);
    expect(made.stage.resize).toHaveBeenCalledOnce();
    expect(made.games).toHaveLength(1);
    expect(made.games[0].stage).toBe(made.stage);
  });

  it('puts the streets and every part of the store in the building', () => {
    open();
    expect(made.stage.building.children).toEqual([made.streets, ...partsOf(made.stores[0]), made.interiors[0].group]);
    expect(made.displays[0]).toMatchObject({ building: made.stage.building, floors: made.stores[0].floors, goods });
    const { floors, roof } = made.stores[0];
    expect(made.overlays[0].targets).toEqual({ ...floors.map((f: any) => f.group), 6: roof });
    expect(made.overlays[0].photos).toBe(storePhotos[1921].photos);
  });

  it.each([['', 1921], ['year=1977', 1977], ['year=1950', 1921]])('shows for "%s" the year %i', (address, year) => {
    const view = open(address);
    expect(made.stores.map((store) => store.year)).toEqual([year]);
    expect(made.interiors.map((photos) => photos.year)).toEqual([year]);
    expect(page.pressed('store-years')).toEqual([String(year)]);
    expect(view.describe().year).toBe(String(year));
  });

  it.each([['0', '0'], ['5', '5'], ['6', null], ['-1', null], ['x', null]])('reads floor "%s" from the address as %s', (asked, shown) => {
    expect(open(`store-floor=${asked}`).describe()['store-floor']).toBe(shown);
  });

  it('passes the camera in the address to the stage after flying to the floor', () => {
    open('camera=6,5,4,3,2,1');
    expect(made.stage.restoreCamera).toHaveBeenCalledExactlyOnceWith('6,5,4,3,2,1');
    expect(made.stage.restoreCamera.mock.invocationCallOrder[0]).toBeGreaterThan(made.stage.flyTo.mock.invocationCallOrder[0]);
  });

  it('describes itself as the address that opens it', () => {
    expect(open().describe()).toEqual({ year: '1921', 'store-floor': null, photos: null, camera: '1,2,3,4,5,6' });
    expect(open('year=1977&store-floor=3&photos=on').describe()).toEqual({ year: '1977', 'store-floor': '3', photos: 'on', camera: '1,2,3,4,5,6' });
  });
});

describe('the texts beside the store', () => {
  it('are open on a wide window and folded on a phone', () => {
    const texts = () => ['store-directory', 'store-photo-note'].map((id) => page.element(id).open);
    open();
    expect(texts()).toEqual([true, true]);
    made.phone.matches = true;
    made.phone.listeners.forEach((listener) => listener());
    expect(texts()).toEqual([false, false]);
  });
});

describe('the floor buttons', () => {
  it('list the whole store and then the floors from the top down', () => {
    open();
    const buttons = page.element('store-floors').children;
    expect(buttons.map((button) => [button.textContent, button.dataset.floor])).toEqual([
      ['Whole store', 'all'], ['Fourth floor', '5'], ['Third floor', '4'], ['Second floor', '3'], ['Mezzanine', '2'], ['Main floor', '1'], ['Lower main floor', '0'],
    ]);
    expect(buttons.every((button) => button.tag === 'button' && (button as unknown as HTMLButtonElement).type === 'button')).toBe(true);
  });

  it.each([
    { floor: 'all', groups: [1, 2, 3, 4, 5], labels: [], displays: [], roof: true, streets: true },
    { floor: '0', groups: [0], labels: [0], displays: [0], roof: false, streets: false },
    { floor: '1', groups: [0, 1], labels: [1], displays: [1], roof: false, streets: true },
    { floor: '2', groups: [0, 1, 2], labels: [2], displays: [1, 2], roof: false, streets: true },
    { floor: '3', groups: [0, 1, 3], labels: [3], displays: [3], roof: false, streets: true },
    { floor: '5', groups: [0, 1, 3, 4, 5], labels: [5], displays: [5], roof: false, streets: true },
  ])('show the parts of floor $floor', ({ floor, groups, labels, displays, roof, streets }) => {
    open(floor === 'all' ? 'store-floor=3' : '');
    page.element('store-directory').scrollTop = 50;
    page.button('store-floors', floor).click();
    expect(visibleGroups()).toEqual(groups);
    expect(visibleLabels()).toEqual(labels);
    expect(last(made.displays[0].show.mock.calls)).toEqual([displays]);
    expect(made.stores[0].roof.visible).toBe(roof);
    expect(made.streets.visible).toBe(streets);
    expect(made.stores[0].floors.some((f: any) => f.ceiling.visible || f.hangingSigns.visible)).toBe(false);
    expect(page.pressed('store-floors')).toEqual([floor]);
    expect(page.element('store-directory').scrollTop).toBe(0);
  });
});

describe('the camera', () => {
  it('jumps to its place when the tab opens and flies there after a tap', () => {
    open();
    expect(lastFlight()).toEqual({ position: [-72, 48, 88], target: [0, 7, 0], atOnce: true });
    page.button('store-floors', '3').click();
    const height = 24.7 - 19.2;
    expect(lastFlight()).toEqual({ position: [-14, height + 105, 72], target: [0, height, 0], atOnce: false });
  });

  it('stands further back in a narrow window', () => {
    made.stage.camera.aspect = 0.975;
    open();
    expect(lastFlight().position).toEqual([-144, 96, 176]);
    page.button('store-floors', '1').click();
    expect(lastFlight()).toEqual({ position: [-28, 210, 144], target: [0, 0, 0], atOnce: false });
  });
});

describe('the directory', () => {
  it('lists all floors from the top down, or the one that is shown', () => {
    open();
    expect(titles()).toEqual(['Fourth floor', 'Third floor', 'Second floor', 'Mezzanine', 'Main floor', 'Lower main floor']);
    page.button('store-floors', '1').click();
    expect(titles()).toEqual(['Main floor']);
  });

  it('lists what each department sold', () => {
    open('store-floor=1');
    const list = page.element('store-departments').children[1];
    expect(list.tag).toBe('dl');
    expect(list.children.map(({ tag, textContent }) => [tag, textContent])).toEqual(storeFloors[1].departments[1921].flatMap(({ name, goods }) => [['dt', name], ['dd', goods]]));
  });

  it('says so when no department of a floor is known', () => {
    const year = ([1921, 1977] as const).find((y) => storeFloors[2].departments[y].length === 0)!;
    open(`store-floor=2&year=${year}`);
    expect(page.element('store-departments').children.map(({ tag, textContent }) => [tag, textContent])).toEqual([['h2', 'Mezzanine'], ['p', `None of the ${year} ads found names this floor.`]]);
  });
});

describe('the photos', () => {
  it('are hidden until asked for', () => {
    open('store-floor=1');
    expect(page.element('store-photo-toggle').getAttribute('aria-pressed')).toBe('false');
    expect(last(made.overlays[0].setStrength.mock.calls)).toEqual([0]);
    expect(last(made.interiors[0].show.mock.calls)).toEqual([null]);
    expect(page.element('store-photo-note').hidden).toBe(true);
  });

  it('can be switched on and off', () => {
    const view = open('store-floor=1');
    page.element('store-photo-toggle').click();
    expect(view.describe().photos).toBe('on');
    expect(last(made.overlays[0].setStrength.mock.calls)).toEqual([1]);
    expect(last(made.interiors[0].show.mock.calls)).toEqual([1]);
    expect(page.element('store-photo-note').hidden).toBe(false);
    page.element('store-photo-toggle').click();
    expect(view.describe().photos).toBeNull();
    expect(last(made.overlays[0].setStrength.mock.calls)).toEqual([0]);
  });

  it('come with a note about the store or the floor', () => {
    open();
    expect(page.element('store-photo-text').textContent).toBe(storePhotos[1921].note);
    page.button('store-floors', '3').click();
    expect(page.element('store-photo-text').textContent).toBe('No photo of the inside of this floor around 1921 was found.');
  });
});

describe('the year buttons', () => {
  it('replace the store by that of the other year, on the same floor', () => {
    const view = open('store-floor=3&photos=on');
    page.button('store-years', '1977').click();
    expect(view.describe()).toMatchObject({ year: '1977', 'store-floor': '3', photos: 'on' });
    expect(page.pressed('store-years')).toEqual(['1977']);
    const [old, next] = made.stores;
    expect(next.year).toBe(1977);
    expect(made.stage.building.children).toEqual([made.streets, ...partsOf(next), made.interiors[1].group]);
    expect(old.disposed.size).toBe(old.geometries.length);
    expect(next.disposed.size).toBe(0);
    for (const list of [made.displays, made.overlays, made.interiors]) {
      expect(list).toHaveLength(2);
      expect(list[0].dispose).toHaveBeenCalledOnce();
      expect(list[1].dispose).not.toHaveBeenCalled();
    }
    expect(made.displays[1]).toMatchObject({ building: made.stage.building, floors: next.floors, goods });
    expect(made.overlays[1].photos).toBe(storePhotos[1977].photos);
    expect(made.overlays[1].targets[6]).toBe(next.roof);
    expect(last(made.overlays[1].setStrength.mock.calls)).toEqual([1]);
    expect(visibleGroups()).toEqual([0, 1, 3]);
    expect(made.stage.flyTo).toHaveBeenCalledOnce();
  });
});

describe('the game', () => {
  const startOf = () => last(made.games[0].start.mock.calls) as unknown[];

  it('starts from its button in the year that is shown', () => {
    open('year=1977&photos=on');
    expect(made.games[0].start).not.toHaveBeenCalled();
    expect(page.element('play-game').textContent).toBe('Fight the mannequins');
    page.element('play-game').click();
    const { floors, roof } = made.stores[0];
    expect(made.stores).toHaveLength(1);
    expect(startOf()).toEqual([floors, made.displays[0], { streets: made.streets, roof }, 1977, null]);
    expect(roof.visible).toBe(false);
    expect(made.streets.visible).toBe(false);
    expect(made.stage.controls.enabled).toBe(false);
    expect(last(made.overlays[0].setStrength.mock.calls)).toEqual([0]);
    expect(last(made.interiors[0].show.mock.calls)).toEqual([null]);
  });

  it('continues a saved game in the year it was played in', () => {
    made.saved = savedIn(1977);
    open();
    expect(page.element('play-game').textContent).toBe('Continue the game');
    expect(made.games[0].start).not.toHaveBeenCalled();
    page.element('play-game').click();
    expect(made.stores.map((store) => store.year)).toEqual([1921, 1977]);
    expect(startOf()).toEqual([made.stores[1].floors, made.displays[1], { streets: made.streets, roof: made.stores[1].roof }, 1977, null]);
  });

  it('keeps the store when the saved game is in the same year', () => {
    made.saved = savedIn(1921);
    open();
    page.element('play-game').click();
    expect(made.stores).toHaveLength(1);
    expect(startOf()[3]).toBe(1921);
  });

  it('opens a late part by link, whatever game is saved', () => {
    made.saved = savedIn(1977);
    open('play=boss');
    expect(made.stores).toHaveLength(1);
    expect(made.games[0].start).toHaveBeenCalledOnce();
    expect(startOf().slice(3)).toEqual([1921, 'boss']);
  });

  it('does not open by a link to an unknown part', () => {
    open('play=nowhere');
    expect(made.games[0].start).not.toHaveBeenCalled();
  });

  it('opens again after a reload, if there is a game to go back to', () => {
    made.wasOpen = true;
    open();
    expect(made.games[0].start).not.toHaveBeenCalled();
    made.games.length = 0;
    made.saved = savedIn(1921);
    open();
    expect(made.games[0].start).toHaveBeenCalledOnce();
    expect(startOf()[4]).toBeNull();
  });

  it('gives the store back when it closes', () => {
    open();
    page.element('play-game').click();
    made.stage.resize.mockClear();
    made.saved = savedIn(1921);
    made.games[0].closed();
    expect(made.stage.controls.enabled).toBe(true);
    expect(made.stage.resize).toHaveBeenCalledOnce();
    expect(made.stores[0].roof.visible).toBe(true);
    expect(made.streets.visible).toBe(true);
    expect(page.element('play-game').textContent).toBe('Continue the game');
  });
});

describe('drawing', () => {
  it('resizes the stage and the game', () => {
    const view = open();
    made.stage.resize.mockClear();
    view.resize();
    expect(made.stage.resize).toHaveBeenCalledOnce();
    expect(made.games[0].resize).toHaveBeenCalledOnce();
  });

  it('draws the store as seen from the place of the camera in the building', () => {
    const view = open();
    made.stage.camera.position.set(1, 2, 3);
    view.render();
    expect(made.displays[0].lookFrom.mock.calls[0][0].toArray()).toEqual([11, 22, 33]);
    expect(made.stage.camera.position.toArray()).toEqual([1, 2, 3]);
    expect(made.stage.render).toHaveBeenCalledOnce();
    expect(made.games[0].update).not.toHaveBeenCalled();
  });

  it('moves the game by the time since the last picture, at most a twentieth of a second', () => {
    const view = open();
    made.games[0].isOpen = true;
    for (const now of [1020, 1050, 4000]) {
      clock = now;
      view.render();
    }
    expect(made.games[0].update.mock.calls).toEqual([[0.02], [0.03], [0.05]]);
    expect(made.stage.render).not.toHaveBeenCalled();
    expect(made.displays[0].lookFrom).not.toHaveBeenCalled();
  });
});
