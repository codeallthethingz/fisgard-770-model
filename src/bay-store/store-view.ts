import * as THREE from 'three';
import { floorElevation } from '../building-dimensions';
import { createStage } from '../stage';
import { buildStreets } from '../streets';
import { storeFloors, type StoreYear } from './departments';
import { MannequinGame } from './mannequin-game';
import { PhotoOverlay } from '../photo-overlay';
import { buildStore } from './store-floors';
import { storePhotos } from './store-photos';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function createStoreView() {
  const stage = createStage(element('store-view'), { left: 220, right: 320 });
  const { building, camera, renderer, scene } = stage;
  const streets = buildStreets();
  building.add(streets);
  let year: StoreYear = 1921;
  let shownFloor: number | null = null;
  let store = buildStore(year);
  let photoOverlay = overlayPhotos();
  const photoButton = element<HTMLButtonElement>('store-photo-toggle');
  const game = new MannequinGame(renderer, scene, building, () => {
    stage.controls.enabled = true;
    stage.resize();
    showFloor(shownFloor, true);
  });

  function overlayPhotos() {
    return new PhotoOverlay({ ...store.floors.map((f) => f.group), [store.floors.length]: store.roof }, storePhotos[year].photos);
  }

  function showPhotos() {
    const shown = photoButton.getAttribute('aria-pressed') === 'true';
    photoOverlay.setStrength(shown ? 1 : 0);
    element('store-photo-note').hidden = !shown;
    element('store-photo-note').textContent = storePhotos[year].note;
  }

  function addStore() {
    for (const { group, ceiling, hangingSigns, nameLabels } of store.floors) building.add(group, ceiling, hangingSigns, nameLabels);
    building.add(store.roof);
  }

  function removeStore() {
    photoOverlay.dispose();
    const parts = [store.roof, ...store.floors.flatMap((f) => [f.group, f.ceiling, f.hangingSigns, f.nameLabels])];
    for (const part of parts) {
      building.remove(part);
      part.traverse((object) => { if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) object.geometry.dispose(); });
    }
  }

  function fillDirectory() {
    const shown = shownFloor === null ? [...storeFloors].reverse() : [storeFloors[shownFloor]];
    element('store-directory').replaceChildren(...shown.flatMap((floor) => {
      const list = document.createElement('dl');
      for (const { name, goods } of floor.departments[year]) list.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: goods }));
      const title = Object.assign(document.createElement('h2'), { textContent: floor.name });
      return list.childElementCount ? [title, list] : [title, Object.assign(document.createElement('p'), { textContent: `None of the ${year} ads found names this floor.` })];
    }));
  }

  function showFloor(index: number | null, atOnce = false) {
    shownFloor = index;
    streets.visible = index !== 0;
    store.roof.visible = index === null;
    store.floors.forEach(({ group, ceiling, hangingSigns, nameLabels }, i) => {
      group.visible = index === null ? i > 0 : i <= index && !(i === 2 && index > 2);
      ceiling.visible = hangingSigns.visible = false;
      nameLabels.visible = i === index;
    });
    document.querySelectorAll<HTMLButtonElement>('#store-floors button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.floor === String(index ?? 'all'))));
    fillDirectory();
    element('store-directory').scrollTop = 0;
    const distance = Math.max(1, 1.95 / camera.aspect);
    if (index === null) stage.flyTo(new THREE.Vector3(-72, 48, photoButton.getAttribute('aria-pressed') === 'true' && year === 1977 ? -88 : 88).multiplyScalar(distance), new THREE.Vector3(0, 7, 0), atOnce);
    else {
      const height = storeFloors[index].elevation - floorElevation[1];
      stage.flyTo(new THREE.Vector3(-14 * distance, height + 105 * distance, 72 * distance), new THREE.Vector3(0, height, 0), atOnce);
    }
  }

  function showYear(next: StoreYear) {
    removeStore();
    year = next;
    store = buildStore(year);
    photoOverlay = overlayPhotos();
    showPhotos();
    addStore();
    document.querySelectorAll<HTMLButtonElement>('#store-years button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.year === String(year))));
    showFloor(shownFloor);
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
    const shown = photoButton.getAttribute('aria-pressed') !== 'true';
    photoButton.setAttribute('aria-pressed', String(shown));
    showPhotos();
    if (shown) showFloor(null);
  });
  element('play-game').addEventListener('click', () => {
    store.roof.visible = streets.visible = false;
    stage.controls.enabled = false;
    game.start(store.floors, { streets, roof: store.roof });
  });

  addStore();
  stage.resize();
  showFloor(null, true);

  let before = performance.now();
  return {
    resize() {
      stage.resize();
      game.resize();
    },
    render() {
      const now = performance.now();
      const seconds = Math.min(0.05, (now - before) / 1000);
      before = now;
      if (game.isOpen) game.update(seconds);
      else stage.render();
    },
  };
}
