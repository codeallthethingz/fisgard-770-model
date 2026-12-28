import * as THREE from 'three';
import { PhotoOverlay } from '../photo-overlay';
import type { StoreYear } from './departments';
import type { GoodsModels } from './goods/goods-models';
import { StoreDisplays } from './goods/store-displays';
import { InteriorPhotos } from './interior-photos';
import { buildStore } from './store-floors';
import { storePhotos } from './store-photos';

/** Whether a floor is drawn while `shownFloor` is looked at, or the whole store when that is null. */
function isFloorVisible(floor: number, shownFloor: number | null): boolean {
  if (shownFloor === null) return floor > 0;
  return floor <= shownFloor && !(floor === 2 && shownFloor > 2);
}

/** The floors whose goods are set out. The mezzanine, floor 2, is open to the main floor below it. */
function listFloorsWithGoods(shownFloor: number | null): number[] {
  if (shownFloor === null) return [];
  return shownFloor === 2 ? [1, 2] : [shownFloor];
}

function disposeGeometry(object: THREE.Object3D) {
  if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) object.geometry.dispose();
}

/** The store as it was in one year, with its goods and with the photos of that time. */
export class FurnishedStore {
  readonly displays: StoreDisplays;
  private built: ReturnType<typeof buildStore>;
  private photoOverlay: PhotoOverlay;
  private interiorPhotos: InteriorPhotos;

  constructor(private building: THREE.Object3D, readonly year: StoreYear, goods: GoodsModels) {
    this.built = buildStore(year);
    this.displays = new StoreDisplays(building, this.floors, goods);
    this.photoOverlay = new PhotoOverlay({ ...this.floors.map((f) => f.group), [this.floors.length]: this.roof }, storePhotos[year].photos);
    this.interiorPhotos = new InteriorPhotos(year);
  }

  get floors() { return this.built.floors; }
  get roof() { return this.built.roof; }

  addToBuilding() {
    for (const { group, ceiling, hangingSigns, nameLabels } of this.floors) this.building.add(group, ceiling, hangingSigns, nameLabels);
    this.building.add(this.roof, this.interiorPhotos.group);
  }

  removeFromBuilding() {
    this.displays.dispose();
    this.photoOverlay.dispose();
    this.interiorPhotos.dispose();
    const parts = [this.roof, ...this.floors.flatMap((f) => [f.group, f.ceiling, f.hangingSigns, f.nameLabels])];
    for (const part of parts) {
      this.building.remove(part);
      part.traverse(disposeGeometry);
    }
  }

  /** Shows one floor with what is under it, or the whole store from outside. */
  showFloor(shownFloor: number | null) {
    this.roof.visible = shownFloor === null;
    this.floors.forEach(({ group, ceiling, hangingSigns, nameLabels }, floor) => {
      group.visible = isFloorVisible(floor, shownFloor);
      ceiling.visible = hangingSigns.visible = false;
      nameLabels.visible = floor === shownFloor;
    });
    this.displays.show(listFloorsWithGoods(shownFloor));
  }

  /** Lays the photos over the fronts, and stands the one of the shown floor on it. */
  showPhotos(shownFloor: number | null) {
    this.photoOverlay.setStrength(1);
    this.interiorPhotos.show(shownFloor);
  }

  hidePhotos() {
    this.photoOverlay.setStrength(0);
    this.interiorPhotos.show(null);
  }
}
