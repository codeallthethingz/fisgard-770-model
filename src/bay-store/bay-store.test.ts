import { describe, expect, it } from 'vitest';
import type { Point } from '../building-dimensions';
import { SolidBatch } from '../solid-batch';
import { departmentAreas, elevatorLanding, storeFloors, type StoreYear } from './departments';
import { WalkingGrid } from './walking-grid';
import { layOutFloor } from './store-floors';

const cases = storeFloors.flatMap((floor) => ([1921, 1977] as StoreYear[]).map((year) => ({ floor, year, name: `${floor.name}, ${year}` })));

describe.each(cases)('$name', ({ floor, year }) => {
  it('gives every area to at most one department', () => {
    const used = floor.departments[year].flatMap((d) => d.areas);
    expect(new Set(used).size).toBe(used.length);
    if (floor.name !== 'Mezzanine') expect(used).toHaveLength(departmentAreas.length);
  });

  it('can be walked from the elevators to every open place', () => {
    const { obstacles } = layOutFloor(floor, year, new SolidBatch());
    const grid = new WalkingGrid(floor.extent, obstacles, 0.35);
    grid.aimAt([(elevatorLanding.west + elevatorLanding.east) / 2, 37]);
    const cutOff = grid.openPlaces().filter((place) => grid.distance(place) === Infinity);
    expect(cutOff).toEqual([]);
  });
});

describe.each(cases)('$name', ({ floor, year }) => {
  it('lets a mannequin reach the player from anywhere', () => {
    const { obstacles } = layOutFloor(floor, year, new SolidBatch());
    const grid = new WalkingGrid(floor.extent, obstacles, 0.35);
    const player: Point = [46.1, 37];
    grid.aimAt(player);
    const stuck = grid.openPlaces().filter((_, i) => i % 211 === 0).filter((start) => {
      // Mannequins push each other about, so they rarely stand in the middle of a cell.
      let at = grid.move(start, 0.21, -0.17);
      for (let step = 0; step < 6000 && Math.hypot(at[0] - player[0], at[1] - player[1]) > 0.95; step++) at = grid.stepToward(at, player, 0.033);
      return Math.hypot(at[0] - player[0], at[1] - player[1]) > 0.95;
    });
    expect(stuck).toEqual([]);
    // Walks many thousands of steps, which takes a slow machine some seconds.
  }, 30_000);
});

describe('WalkingGrid', () => {
  const room = { west: 0, north: 0, east: 10, south: 10 };
  const grid = new WalkingGrid(room, [{ west: 4, east: 5, north: 0, south: 8 }], 0.3);
  it('slides along a wall instead of passing it', () => {
    expect(grid.move([3.6, 5], 0.5, 0.5)).toEqual([3.6, 5.5]);
  });
  it('leads round the wall', () => {
    grid.aimAt([9, 1]);
    let at: [number, number] = [1, 1];
    for (let i = 0; i < 100; i++) at = grid.next(at) ?? at;
    expect(Math.hypot(at[0] - 9, at[1] - 1)).toBeLessThan(0.6);
  });
});
