import * as THREE from 'three';
import { floorElevation } from '../building-dimensions';
import { phoneSized } from '../screen-kind';
import { createStage } from '../stage';
import { buildStreets } from '../streets';
import { storeFloors, type StoreYear } from './departments';
import { FurnishedStore } from './furnished-store';
import { dressRooms } from './light/room-materials';
import { installSoftShadows, setShadowSize } from './light/soft-shadows';
import { MannequinGame, startingPoints, type StartingPoint } from './mannequin-game';
import type { GoodsModels } from './goods/goods-models';
import { interiorNote } from './interior-photos';
import { numberIn, type ViewState } from '../view-link';
import { readSavedGame, wasOpen } from './saved-game';
import { fillDirectory } from './store-directory';
import { storePhotos } from './store-photos';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const findButtons = (id: string) => document.querySelectorAll<HTMLButtonElement>(`#${id} button`);

function createStoreStage() {
  const stage = createStage(element('store-view'), { left: 220, right: 320 });
  installSoftShadows();
  dressRooms();
  stage.renderer.shadowMap.type = THREE.BasicShadowMap;
  setShadowSize(stage.sun, 65, 230, 0.03);
  return stage;
}

// A phone has no room for the texts beside the store, so there they open at a tap.
function foldTextsOnPhones() {
  const foldTexts = () => { for (const id of ['store-directory', 'store-photo-note']) element<HTMLDetailsElement>(id).open = !phoneSized.matches; };
  foldTexts();
  phoneSized.addEventListener('change', foldTexts);
}

class StoreView {
  private stage = createStoreStage();
  private streets = buildStreets();
  private photoButton = element<HTMLButtonElement>('store-photo-toggle');
  private store: FurnishedStore;
  private game: MannequinGame;
  private shownFloor: number | null;
  private lastDrawnAt: number;

  constructor(address: URLSearchParams, private goods: GoodsModels) {
    this.stage.building.add(this.streets);
    this.shownFloor = numberIn(address, 'store-floor', 0, storeFloors.length - 1);
    this.store = new FurnishedStore(this.stage.building, address.get('year') === '1977' ? 1977 : 1921, goods);
    foldTextsOnPhones();
    this.game = new MannequinGame(this.stage, () => this.returnFromGame());
    this.fillFloorList();
    this.listenToButtons();
    this.store.addToBuilding();
    this.stage.resize();
    this.photoButton.setAttribute('aria-pressed', String(address.get('photos') !== null));
    this.showFloor(this.shownFloor, true);
    this.stage.restoreCamera(address.get('camera'));
    this.openRequestedGame(address.get('play'));
    this.lastDrawnAt = performance.now();
  }

  describe(): ViewState {
    return { year: String(this.store.year), 'store-floor': this.shownFloor === null ? null : String(this.shownFloor), photos: this.photosShown ? 'on' : null, camera: this.stage.describeCamera() };
  }

  resize() {
    this.stage.resize();
    this.game.resize();
  }

  render() {
    const now = performance.now();
    const seconds = Math.min(0.05, (now - this.lastDrawnAt) / 1000);
    this.lastDrawnAt = now;
    if (this.game.isOpen) this.game.update(seconds);
    else {
      this.store.displays.lookFrom(this.stage.building.worldToLocal(this.stage.camera.position.clone()));
      this.stage.render();
    }
  }

  private get photosShown() { return this.photoButton.getAttribute('aria-pressed') === 'true'; }

  private addFloorButton(floor: number | null, name: string) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.dataset.floor = String(floor ?? 'all');
    button.addEventListener('click', () => this.showFloor(floor, false));
    element('store-floors').append(button);
  }

  private fillFloorList() {
    this.addFloorButton(null, 'Whole store');
    for (let i = storeFloors.length - 1; i >= 0; i--) this.addFloorButton(i, storeFloors[i].name);
  }

  private listenToButtons() {
    findButtons('store-years').forEach((button) => button.addEventListener('click', () => this.showYear(Number(button.dataset.year) as StoreYear)));
    this.photoButton.addEventListener('click', () => {
      this.photoButton.setAttribute('aria-pressed', String(!this.photosShown));
      this.updatePhotos();
    });
    element('play-game').addEventListener('click', () => this.playGame(null));
  }

  private showFloor(floor: number | null, atOnce: boolean) {
    this.shownFloor = floor;
    this.updateView();
    element('store-directory').scrollTop = 0;
    this.flyToFloor(floor, atOnce);
  }

  private flyToFloor(floor: number | null, atOnce: boolean) {
    const distance = Math.max(1, 1.95 / this.stage.camera.aspect);
    if (floor === null) this.stage.flyTo(new THREE.Vector3(-72, 48, 88).multiplyScalar(distance), new THREE.Vector3(0, 7, 0), atOnce);
    else {
      const height = storeFloors[floor].elevation - floorElevation[1];
      this.stage.flyTo(new THREE.Vector3(-14 * distance, height + 105 * distance, 72 * distance), new THREE.Vector3(0, height, 0), atOnce);
    }
  }

  private showYear(year: StoreYear) {
    this.store.removeFromBuilding();
    this.store = new FurnishedStore(this.stage.building, year, this.goods);
    this.store.addToBuilding();
    this.updateView();
  }

  /** Brings the model, the buttons and the texts in line with the chosen floor and year. */
  private updateView() {
    this.streets.visible = this.shownFloor !== 0;
    this.store.showFloor(this.shownFloor);
    this.updateButtons();
    fillDirectory(element('store-departments'), this.store.year, this.shownFloor);
    this.updatePhotos();
  }

  private updateButtons() {
    findButtons('store-floors').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.floor === String(this.shownFloor ?? 'all'))));
    findButtons('store-years').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.year === String(this.store.year))));
    element('play-game').textContent = readSavedGame() ? 'Continue the game' : 'Fight the mannequins';
  }

  private updatePhotos() {
    const { year } = this.store;
    if (this.photosShown) this.store.showPhotos(this.shownFloor);
    else this.store.hidePhotos();
    element('store-photo-note').hidden = !this.photosShown;
    element('store-photo-text').textContent = this.shownFloor === null ? storePhotos[year].note : interiorNote(year, this.shownFloor);
  }

  /** A link with `play` opens a late part of the game. A reload during the game goes back into it. */
  private openRequestedGame(startAt: string | null) {
    if (startAt && startAt in startingPoints) this.playGame(startAt as StartingPoint);
    else if (wasOpen() && readSavedGame()) this.playGame(null);
  }

  private playGame(startAt: StartingPoint | null) {
    const saved = startAt ? null : readSavedGame();
    if (saved && saved.year !== this.store.year) this.showYear(saved.year);
    const { floors, displays, roof, year } = this.store;
    roof.visible = this.streets.visible = false;
    this.store.hidePhotos();
    this.stage.controls.enabled = false;
    this.game.start(floors, displays, { streets: this.streets, roof }, year, startAt);
  }

  private returnFromGame() {
    this.stage.controls.enabled = true;
    this.stage.resize();
    this.updateView();
  }
}

/** The Bay store tab. It opens as the address asks. */
export const createStoreView = (address: URLSearchParams, goods: GoodsModels) => new StoreView(address, goods);
