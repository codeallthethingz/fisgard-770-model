import * as THREE from 'three';
import { departmentAreas, storeFloors, type StoreYear } from './departments';

/** Photos of the store's inside: where they stand in the model, by floor. The width is in metres, the ratio is width to height. */
const interiorPhotos: Record<StoreYear, Record<number, { file: string; ratio: number; area: number }>> = {
  1921: {
    0: { file: 'store-1932-meat-and-provisions.webp', ratio: 1.85, area: 1 },
    1: { file: 'store-1932-main-floor.webp', ratio: 1.42, area: 1 },
    5: { file: 'store-1932-dining-room.webp', ratio: 1.69, area: 1 },
  },
  1977: {},
};
const width = 22;

export const interiorNote = (year: StoreYear, floor: number) => interiorPhotos[year][floor]
  ? 'Taken inside this store and printed in the company magazine of June 1932. Where on the floor it was taken is not known.'
  : `No photo of the inside of this floor around ${year} was found.`;

/** Stands each photo upright on its floor, always facing the viewer. */
export class InteriorPhotos {
  readonly group = new THREE.Group();
  private byFloor = new Map<number, THREE.Sprite>();

  constructor(year: StoreYear) {
    for (const [floor, { file, ratio, area }] of Object.entries(interiorPhotos[year])) {
      const map = new THREE.TextureLoader().load(`photos/${file}`);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
      const { west, east, north, south } = departmentAreas[area];
      sprite.center.set(0.5, 0);
      sprite.scale.set(width, width / ratio, 1);
      sprite.position.set((west + east) / 2, storeFloors[Number(floor)].elevation + 1, (north + south) / 2);
      sprite.renderOrder = 11;
      this.group.add(sprite);
      this.byFloor.set(Number(floor), sprite);
    }
    this.show(null);
  }

  /** Shows the photo of one floor, or none. */
  show(floor: number | null) {
    for (const [at, sprite] of this.byFloor) sprite.visible = at === floor;
  }

  dispose() {
    this.group.removeFromParent();
    for (const { material } of this.byFloor.values()) {
      material.map?.dispose();
      material.dispose();
    }
  }
}
