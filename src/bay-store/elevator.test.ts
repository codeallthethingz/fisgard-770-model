import { Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Point } from '../building-dimensions';
import { SolidBatch } from '../solid-batch';
import { storeFloors } from './departments';
import { Elevator } from './elevator';
import { alongLine } from './line-of-fire';
import { layOutFloor, type BuiltFloor } from './store-floors';

const floor = storeFloors[1];
const { obstacles } = layOutFloor(floor, 1921, new SolidBatch());
let elevator: Elevator;
beforeAll(() => {
  // The button's sign is drawn on a canvas, which only a browser has.
  const context = { fillRect() {}, fillText() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  elevator = new Elevator();
  elevator.goTo({ floor, obstacles, elevatorDoors: [], outerElevatorDoors: [] } as unknown as BuiltFloor);
});
const besideShaft: Point[] = [[48, 29.5], [48, 44.5], [47.7, 20], [50, 60], [54.4, 37], [44.4, 37]];
const cabin: Point = [47.7, 37];

describe('Elevator', () => {
  it('keeps those beside and behind its shaft in the shop while it is shut', () => {
    for (const place of besideShaft) expect(elevator.gridFor(place)).not.toBe(elevator.gridFor(cabin));
    expect([...besideShaft, cabin].filter((place) => elevator.contains(place))).toEqual([cabin]);
    expect(elevator.gridFor([44.4, 37]).canStand(...cabin)).toBe(false);
  });
  it('lets shots out of the cabin only when its doors are open', () => {
    const shoot = () => {
      const eye = new Vector3(cabin[0], floor.elevation + 1.65, cabin[1]);
      return alongLine({ floor, obstacles: elevator.shotObstacles }, eye, new Vector3(-1, 0, 0), [], false).end.x;
    };
    expect(shoot()).toBeGreaterThan(46);
    elevator.setDoors(true);
    for (let i = 0; i < 30; i++) elevator.update(0.1);
    expect(shoot()).toBeLessThan(43);
  });
});
