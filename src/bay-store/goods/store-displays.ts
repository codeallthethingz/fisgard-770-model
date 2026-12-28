import * as THREE from 'three';
import type { BuiltFloor } from '../store-floors';
import { FloorDisplays } from './floor-displays';
import type { GoodsModels } from './goods-models';

/** The displays of every floor. Each floor is set out when it is first seen. */
export class StoreDisplays {
  private byFloor = new Map<number, FloorDisplays>();
  private shown: number[] = [];
  constructor(private building: THREE.Object3D, private floors: BuiltFloor[], private goods: GoodsModels) {}

  of(floor: number): FloorDisplays {
    let displays = this.byFloor.get(floor);
    if (!displays) {
      displays = new FloorDisplays(this.floors[floor], this.goods);
      this.byFloor.set(floor, displays);
      this.building.add(displays.group);
      displays.group.visible = this.shown.includes(floor);
    }
    return displays;
  }

  show(floors: number[]) {
    this.shown = floors;
    for (const floor of floors) this.of(floor);
    for (const [floor, { group }] of this.byFloor) group.visible = floors.includes(floor);
  }

  /** The displays that can be seen now. */
  get visible(): FloorDisplays[] { return this.shown.map((floor) => this.of(floor)); }

  /** Draws in full what is close to this place in the building. */
  lookFrom(eye: THREE.Vector3) { for (const displays of this.visible) displays.lookFrom(eye); }

  reset() {
    for (const displays of this.byFloor.values()) {
      displays.events = null;
      displays.reset();
    }
  }

  dispose() { for (const displays of this.byFloor.values()) displays.dispose(); }
}
