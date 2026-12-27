import { apartmentsOn } from './apartments';
import { floorElevation, rectangle } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';

/**
 * Rooms of unit 313 from its measured plan (August 2020). The plan puts north on the left and the balcony on top,
 * so `fromNorth` is the plan's left-to-right and `fromBalcony` its top-to-bottom, both in metres.
 */
export function addUnit313Rooms(batch: SolidBatch) {
  const unit = apartmentsOn(3).find((a) => a.name === '313')!.parts[0];
  const floor = floorElevation[3];
  const place = (fromNorth0: number, fromBalcony0: number, fromNorth1: number, fromBalcony1: number) =>
    rectangle(unit.east - 0.25 - fromBalcony1, unit.north + 0.1 + fromNorth0, unit.east - 0.25 - fromBalcony0, unit.north + 0.1 + fromNorth1);
  const wall = (...p: Parameters<typeof place>) => batch.box(m.interiorWall, place(...p), floor, floor + 2.6);

  batch.box(m.wood, place(0.05, 0.1, 0.65, 5.1), floor, floor + 0.92);
  batch.box(m.fixture, place(0.15, 0.75, 0.55, 1.3), floor + 0.9, floor + 0.95, false);
  wall(1.5, 2.85, 3.2, 2.97);
  wall(1.5, 2.85, 1.62, 7.6);
  wall(4.35, 4.2, 4.47, 7.6);
  wall(1.5, 5.85, 4.47, 5.97);
  wall(0, 5.1, 0.75, 5.22);
  batch.box(m.fixture, place(1.7, 6.1, 2.3, 7.5), floor, floor + 0.5);
  batch.box(m.panel, place(2.55, 6.05, 2.95, 6.7), floor, floor + 0.42);
  batch.box(m.panel, place(3.2, 6, 4.1, 6.5), floor, floor + 0.85);
  batch.box(m.panel, place(5.4, 3, 6, 4.15), floor, floor + 2.4);
  batch.box(m.panel, place(5.4, 5.65, 6, 7.55), floor, floor + 2.4);
  batch.box(m.concrete, place(5.7, 4.4, 6.1, 5.35), floor, floor + 4.4);
  batch.box(m.fixture, place(1.8, 3.6, 3.8, 5.1), floor + 0.15, floor + 0.55);
}
