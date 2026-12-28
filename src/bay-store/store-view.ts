import * as THREE from 'three';
import { floorElevation } from '../building-dimensions';
import { phoneSized } from '../screen-kind';
import { createStage } from '../stage';
import { buildStreets } from '../streets';
import { storeFloors, type StoreYear } from './departments';
import { dressRooms } from './light/room-materials';
import { installSoftShadows, setShadowSize } from './light/soft-shadows';
import { MannequinGame, startingPoints, type StartingPoint } from './mannequin-game';
import type { GoodsModels } from './goods/goods-models';
import { StoreDisplays } from './goods/store-displays';
import { InteriorPhotos, interiorNote } from './interior-photos';
import { numberIn, type ViewState } from '../view-link';
import { PhotoOverlay } from '../photo-overlay';
import { readSavedGame, wasOpen } from './saved-game';
import { buildStore } from './store-floors';
import { storePhotos } from './store-photos';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The Bay store tab. It opens as the address asks. */
export function createStoreView(address: URLSearchParams, goods: GoodsModels) {
  const stage = createStage(element('store-view'), { left: 220, right: 320 });
  installSoftShadows();
  dressRooms();
  stage.renderer.shadowMap.type = THREE.BasicShadowMap;
  setShadowSize(stage.sun, 65, 230, 0.03);
  const { building, camera } = stage;
  const streets = buildStreets();
  building.add(streets);
  let year: StoreYear = address.get('year') === '1977' ? 1977 : 1921;
  let shownFloor = numberIn(address, 'store-floor', 0, storeFloors.length - 1);
  let store = buildStore(year);
  let displays = new StoreDisplays(building, store.floors, goods);
  let photoOverlay = overlayPhotos();
  let interiorPhotos = new InteriorPhotos(year);
  const photoButton = element<HTMLButtonElement>('store-photo-toggle');
  // A phone has no room for the texts beside the store, so there they open at a tap.
  const foldTexts = () => { for (const id of ['store-directory', 'store-photo-note']) element<HTMLDetailsElement>(id).open = !phoneSized.matches; };
  foldTexts();
  phoneSized.addEventListener('change', foldTexts);
  const game = new MannequinGame(stage, () => {
    stage.controls.enabled = true;
    stage.resize();
    showParts();
  });

  function overlayPhotos() {
    return new PhotoOverlay({ ...store.floors.map((f) => f.group), [store.floors.length]: store.roof }, storePhotos[year].photos);
  }

  const photosShown = () => photoButton.getAttribute('aria-pressed') === 'true';

  function showPhotos() {
    const shown = photosShown();
    photoOverlay.setStrength(shown ? 1 : 0);
    element('store-photo-note').hidden = !shown;
    interiorPhotos.show(shown ? shownFloor : null);
    element('store-photo-text').textContent = shownFloor === null ? storePhotos[year].note : interiorNote(year, shownFloor);
  }

  function addStore() {
    for (const { group, ceiling, hangingSigns, nameLabels } of store.floors) building.add(group, ceiling, hangingSigns, nameLabels);
    building.add(store.roof, interiorPhotos.group);
  }

  function removeStore() {
    displays.dispose();
    photoOverlay.dispose();
    interiorPhotos.dispose();
    const parts = [store.roof, ...store.floors.flatMap((f) => [f.group, f.ceiling, f.hangingSigns, f.nameLabels])];
    for (const part of parts) {
      building.remove(part);
      part.traverse((object) => { if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) object.geometry.dispose(); });
    }
  }

  function fillDirectory() {
    const shown = shownFloor === null ? [...storeFloors].reverse() : [storeFloors[shownFloor]];
    element('store-departments').replaceChildren(...shown.flatMap((floor) => {
      const list = document.createElement('dl');
      for (const { name, goods } of floor.departments[year]) list.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: goods }));
      const title = Object.assign(document.createElement('h2'), { textContent: floor.name });
      return list.childElementCount ? [title, list] : [title, Object.assign(document.createElement('p'), { textContent: `None of the ${year} ads found names this floor.` })];
    }));
  }

  function showParts() {
    const index = shownFloor;
    streets.visible = index !== 0;
    store.roof.visible = index === null;
    store.floors.forEach(({ group, ceiling, hangingSigns, nameLabels }, i) => {
      group.visible = index === null ? i > 0 : i <= index && !(i === 2 && index > 2);
      ceiling.visible = hangingSigns.visible = false;
      nameLabels.visible = i === index;
    });
    displays.show(index === null ? [] : index === 2 ? [1, 2] : [index]);
    document.querySelectorAll<HTMLButtonElement>('#store-floors button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.floor === String(index ?? 'all'))));
    document.querySelectorAll<HTMLButtonElement>('#store-years button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.year === String(year))));
    element('play-game').textContent = readSavedGame() ? 'Continue the game' : 'Fight the mannequins';
    fillDirectory();
    showPhotos();
  }

  function showFloor(index: number | null, atOnce = false) {
    shownFloor = index;
    showParts();
    element('store-directory').scrollTop = 0;
    const distance = Math.max(1, 1.95 / camera.aspect);
    if (index === null) stage.flyTo(new THREE.Vector3(-72, 48, 88).multiplyScalar(distance), new THREE.Vector3(0, 7, 0), atOnce);
    else {
      const height = storeFloors[index].elevation - floorElevation[1];
      stage.flyTo(new THREE.Vector3(-14 * distance, height + 105 * distance, 72 * distance), new THREE.Vector3(0, height, 0), atOnce);
    }
  }

  function showYear(next: StoreYear) {
    removeStore();
    year = next;
    store = buildStore(year);
    displays = new StoreDisplays(building, store.floors, goods);
    photoOverlay = overlayPhotos();
    interiorPhotos = new InteriorPhotos(year);
    addStore();
    showParts();
  }

  const addFloorButton = (index: number | null, name: string) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.dataset.floor = String(index ?? 'all');
    button.addEventListener('click', () => showFloor(index));
    element('store-floors').append(button);
  };
  addFloorButton(null, 'Whole store');
  for (let i = storeFloors.length - 1; i >= 0; i--) addFloorButton(i, storeFloors[i].name);
  document.querySelectorAll<HTMLButtonElement>('#store-years button').forEach((button) => button.addEventListener('click', () => showYear(Number(button.dataset.year) as StoreYear)));
  photoButton.addEventListener('click', () => {
    photoButton.setAttribute('aria-pressed', String(!photosShown()));
    showPhotos();
  });
  function playGame(startAt: StartingPoint | null = null) {
    const saved = startAt ? null : readSavedGame();
    if (saved && saved.year !== year) showYear(saved.year);
    store.roof.visible = streets.visible = false;
    photoOverlay.setStrength(0);
    interiorPhotos.show(null);
    stage.controls.enabled = false;
    game.start(store.floors, displays, { streets, roof: store.roof }, year, startAt);
  }
  element('play-game').addEventListener('click', () => playGame());

  addStore();
  stage.resize();
  photoButton.setAttribute('aria-pressed', String(address.get('photos') !== null));
  showFloor(shownFloor, true);
  stage.restoreCamera(address.get('camera'));
  // A link with `play` opens a late part of the game. A reload during the game goes back into it.
  const startAt = address.get('play');
  if (startAt && startAt in startingPoints) playGame(startAt as StartingPoint);
  else if (wasOpen() && readSavedGame()) playGame();

  let before = performance.now();
  return {
    describe(): ViewState {
      return { year: String(year), 'store-floor': shownFloor === null ? null : String(shownFloor), photos: photosShown() ? 'on' : null, camera: stage.describeCamera() };
    },
    resize() {
      stage.resize();
      game.resize();
    },
    render() {
      const now = performance.now();
      const seconds = Math.min(0.05, (now - before) / 1000);
      before = now;
      if (game.isOpen) game.update(seconds);
      else {
        displays.lookFrom(building.worldToLocal(camera.position.clone()));
        stage.render();
      }
    },
  };
}
