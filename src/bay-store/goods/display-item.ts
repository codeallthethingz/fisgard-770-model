import * as THREE from 'three';
import type { DisplayPlan, PlannedItem } from './display-plan';
import { natureOf, toughnessOf, type Nature } from './goods-nature';
import { goodsSizes } from './goods-sizes';
import type { LoosePiece } from './loose-pieces';

/** One thing in the shop as it is now: a rack, a pane of glass, or something for sale. All places are in the building. */
export interface DisplayItem {
  plan: PlannedItem;
  display: Display;
  /** Its place in the list of the floor, by which a saved game names it. */
  index: number;
  /** What rests on it or hangs from it. */
  holds: DisplayItem[];
  /** Around it where it is now. */
  box: THREE.Box3;
  /** Where the origin of its model is. */
  matrix: THREE.Matrix4;
  state: 'standing' | 'loose' | 'broken';
  damage: number;
  toughness: number;
  nature: Nature;
  /** Metres that it still has to come down, after what lay under it has gone. */
  sinking: number;
  loose?: LoosePiece;
}
export interface Display { ground: DisplayPlan['ground']; box: THREE.Box3; items: DisplayItem[]; isCleared: boolean }

const upright = new THREE.Vector3(0, 1, 0);

/** Sets out the displays of a floor as they are when the shop closes. */
export function setOut(plans: DisplayPlan[], floor: number): { displays: Display[]; items: DisplayItem[] } {
  const items: DisplayItem[] = [];
  const displays = plans.map(({ ground, items: planned }) => {
    const display: Display = { ground, box: new THREE.Box3(), items: [], isCleared: false };
    display.items = planned.map((plan) => itemFrom(plan, display, floor));
    for (const item of display.items) {
      if (item.plan.on !== undefined) display.items[item.plan.on].holds.push(item);
      display.box.union(item.box);
      item.index = items.push(item) - 1;
    }
    return display;
  });
  return { displays, items };
}

function itemFrom(plan: PlannedItem, display: Display, floor: number): DisplayItem {
  const box = new THREE.Box3();
  const matrix = new THREE.Matrix4();
  const common = { plan, display, index: 0, holds: [], box, matrix, state: 'standing' as const, damage: 0, sinking: 0 };
  if (plan.kind === 'fitting') {
    for (const { at, size } of plan.parts) box.union(partBox(at, size, floor));
    matrix.setPosition(0, floor, 0);
    const [{ material }] = plan.parts;
    return { ...common, toughness: plan.toughness, nature: material === 'glass' ? 'glass' : material === 'oak' || material === 'darkWood' || material === 'cream' ? 'wood' : material === 'linen' ? 'cloth' : 'metal' };
  }
  const { width, height, depth } = goodsSizes[plan.model];
  const [east, up, south] = plan.at;
  matrix.compose(new THREE.Vector3(east, floor + up, south), new THREE.Quaternion().setFromAxisAngle(upright, plan.turn), new THREE.Vector3().setScalar(plan.scale));
  box.set(new THREE.Vector3(-width / 2, 0, -depth / 2), new THREE.Vector3(width / 2, height, depth / 2)).applyMatrix4(matrix);
  return { ...common, toughness: toughnessOf(plan.model), nature: natureOf(plan.model) };
}

export function partBox([east, up, south]: number[], [width, height, depth]: number[], floor: number): THREE.Box3 {
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(east, floor + up, south), new THREE.Vector3(width, height, depth));
}
