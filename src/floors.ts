import { corridor, apartmentsOn } from './apartments';
import { courtyard, eastPodium, floorElevation, northTower, outline, penthouseOutline, rectangle, southTower, towerRoofElevation, type Point, type Rectangle } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';

const corners = (r: Rectangle): Point[] => [[r.west, r.north], [r.east, r.north], [r.east, r.south], [r.west, r.south]];
const slabThickness = 0.35;

export function addFloors(batches: Record<number, SolidBatch>) {
  const hole = [corners(courtyard)];
  const slab = (level: number, shape: Point[], holes: Point[][] = []) =>
    batches[level].prism(level === 5 ? m.paving : m.slab, shape, floorElevation[level] - slabThickness, floorElevation[level], holes);
  slab(1, corners(outline));
  slab(2, corners(outline));
  batches[2].box(m.paving, eastPodium, floorElevation[2] - 0.9, floorElevation[2]);
  slab(3, corners(outline), hole);
  slab(4, corners(outline), hole);
  slab(5, corners(outline), hole);
  slab(6, penthouseOutline);
  for (const level of [2, 3, 4]) addApartmentWalls(batches[level], level);
  addPenthousePartitions(batches);
  addTowers(batches);
  addMezzanines(batches[4]);
  addGroundLevel(batches[1]);
}

function addApartmentWalls(batch: SolidBatch, level: number) {
  const bottom = floorElevation[level];
  const top = floorElevation[level + 1] - slabThickness;
  for (const { parts: [r], faces } of apartmentsOn(level)) {
    // Party walls, except where the apartment ends at the building's own outer wall.
    const runsNorthSouth = r.west === 0 || r.east === outline.east || r.west === corridor.inner.west || r.east === corridor.inner.east;
    const lines = (runsNorthSouth ? [r.north, r.south] : [r.west, r.east]).filter((at) => at > 0.5 && at < (runsNorthSouth ? outline.south : outline.east) - 0.5);
    for (const at of lines)
      batch.box(m.interiorWall, runsNorthSouth ? rectangle(r.west + 0.4, at - 0.1, r.east - 0.1, at + 0.1) : rectangle(at - 0.1, r.north + 0.1, at + 0.1, r.south - 0.4), bottom, top);
    if (/ and /.test(faces)) continue;
    addCorridorWall(batch, r, bottom, top);
  }
  addCornerCorridorWalls(batch, bottom, top);
  addServiceRooms(batch, bottom, top);
}

function addCorridorWall(batch: SolidBatch, r: Rectangle, bottom: number, top: number) {
  const { outer, inner } = corridor;
  const doorWidth = 0.95;
  const wall = (side: Rectangle, gapFrom: number, vertical: boolean) => {
    const pieces = vertical
      ? [{ ...side, south: gapFrom }, { ...side, north: gapFrom + doorWidth }]
      : [{ ...side, east: gapFrom }, { ...side, west: gapFrom + doorWidth }];
    pieces.forEach((piece) => batch.box(m.interiorWall, piece, bottom, top));
    const lintel = vertical ? { ...side, north: gapFrom, south: gapFrom + doorWidth } : { ...side, west: gapFrom, east: gapFrom + doorWidth };
    batch.box(m.interiorWall, lintel, bottom + 2.1, top);
  };
  if (r.east === outer.west || r.west === inner.west) {
    const east = r.east === outer.west ? r.east : r.west;
    wall(rectangle(east - 0.08, r.north, east + 0.08, r.south), r.south - 2.1, true);
  } else if (r.west === outer.east || r.east === inner.east) {
    const at = r.west === outer.east ? r.west : r.east;
    wall(rectangle(at - 0.08, r.north, at + 0.08, r.south), r.north + 1.1, true);
  } else {
    const at = [outer.north, outer.south, inner.north, inner.south].find((line) => line === r.north || line === r.south)!;
    wall(rectangle(r.west, at - 0.08, r.east, at + 0.08), r.west + 1.1, false);
  }
}

function addCornerCorridorWalls(batch: SolidBatch, bottom: number, top: number) {
  const { outer } = corridor;
  const eastCorner = outline.east - outline.east / 8 - 2;
  for (const south of [outer.north, outer.south]) {
    batch.box(m.interiorWall, rectangle(eastCorner, south - 0.08, outer.east - 1, south + 0.08), bottom, top);
    batch.box(m.interiorWall, rectangle(outer.east, south - 0.08, outline.east - 0.4, south + 0.08), bottom, top);
    batch.box(m.interiorWall, rectangle(0.4, south - 0.08, outer.west, south + 0.08), bottom, top);
  }
}

/** The inside corners of the corridor loop have no windows; storage or service rooms are assumed there. */
function addServiceRooms(batch: SolidBatch, bottom: number, top: number) {
  const { inner } = corridor;
  for (const r of [rectangle(inner.west, inner.north, courtyard.west, courtyard.north), rectangle(inner.west, courtyard.south, courtyard.west, inner.south)]) addRoom(batch, r, bottom, top);
}

function addRoom(batch: SolidBatch, r: Rectangle, bottom: number, top: number) {
  batch.box(m.interiorWall, { ...r, south: r.north + 0.16 }, bottom, top);
  batch.box(m.interiorWall, { ...r, north: r.south - 0.16 }, bottom, top);
  batch.box(m.interiorWall, { ...r, east: r.west + 0.16 }, bottom, top);
  batch.box(m.interiorWall, { ...r, west: r.east - 0.16 }, bottom, top);
}

/** Draws only the sides of each penthouse that are not already an outer wall. */
function addPenthousePartitions(batches: Record<number, SolidBatch>) {
  for (const level of [5, 6]) for (const { parts } of apartmentsOn(level)) for (const r of parts) {
    const [east, south] = [(r.west + r.east) / 2, (r.north + r.south) / 2];
    const sides: [Rectangle, Point][] = [
      [{ ...r, south: r.north + 0.16 }, [east, r.north - 0.5]],
      [{ ...r, north: r.south - 0.16 }, [east, r.south + 0.5]],
      [{ ...r, east: r.west + 0.16 }, [r.west - 0.5, south]],
      [{ ...r, west: r.east - 0.16 }, [r.east + 0.5, south]],
    ];
    const joinsNextPart = ([e, s]: Point) => parts.some((p) => e > p.west && e < p.east && s > p.north && s < p.south);
    for (const [wall, beyond] of sides) if (isInside(beyond, penthouseOutline) && !joinsNextPart(beyond))
      batches[level].box(m.interiorWall, wall, floorElevation[level], floorElevation[level + 1] - slabThickness);
  }
}

function isInside([east, south]: Point, shape: Point[]): boolean {
  return shape.reduce((inside, [e0, s0], i) => {
    const [e1, s1] = shape[(i + 1) % shape.length];
    return s0 > south !== s1 > south && east < ((e1 - e0) * (south - s0)) / (s1 - s0) + e0 ? !inside : inside;
  }, false);
}

/** Each tower holds two elevators and a stair. The lobby photos show the elevator pair; positions inside the tower are estimates. */
function addTowers(batches: Record<number, SolidBatch>) {
  const { inner } = corridor;
  const cores = [
    { below: rectangle(36.4, inner.north, inner.east, courtyard.north), above: northTower },
    { below: rectangle(36.2, courtyard.south, inner.east, inner.south), above: southTower },
  ];
  for (const { below, above } of cores) {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      const [bottom, top] = [floorElevation[level], floorElevation[level + 1]];
      const batch = batches[level];
      const r = below;
      const wall = (w: number, n: number, e: number, s: number) => batch.box(m.tower, rectangle(w, n, e, s), bottom, top);
      wall(r.west, r.north, r.west + 0.3, r.south);
      wall(r.east - 0.3, r.north, r.east, r.south);
      wall(r.west, r.north, r.east, r.north + 0.3);
      wall(r.west, r.south - 0.3, r.west + 6.2, r.south);
      wall(r.west + 3, r.north, r.west + 3.25, r.south);
      wall(r.west + 5.95, r.north, r.west + 6.2, r.south);
      wall(r.west + 3, r.north + 3.2, r.west + 6.2, r.north + 3.4);
      const steps = 14;
      for (let i = 0; i < steps; i++) {
        const south = r.south - 1.4 - i * 0.35;
        batch.box(m.concrete, rectangle(r.west + 0.4, south - 0.35, r.west + 2.9, south), bottom + (i * (top - bottom)) / steps, bottom + ((i + 1) * (top - bottom)) / steps, false);
      }
    }
    batches[7].box(m.panel, above, floorElevation[7], towerRoofElevation);
    batches[7].box(m.gravel, rectangle(above.west + 0.3, above.north + 0.3, above.east - 0.3, above.south - 0.3), towerRoofElevation - 0.1, towerRoofElevation + 0.02);
  }
}

/** Level 4 has hanging concrete mezzanines; their depth is an estimate. */
function addMezzanines(batch: SolidBatch) {
  const height = floorElevation[4] + 2.75;
  for (const { parts: [r], outlook } of apartmentsOn(4)) {
    if (outlook === 'corner') continue;
    const depth = 4;
    const { outer, inner } = corridor;
    const m4 = { ...r };
    if (r.east === outer.west) m4.west = r.east - depth;
    else if (r.west === outer.east) m4.east = r.west + depth;
    else if (r.west === inner.west) m4.east = r.west + depth;
    else if (r.east === inner.east) m4.west = r.east - depth;
    else if (r.south === outer.north) m4.north = r.south - depth;
    else if (r.north === outer.south) m4.south = r.north + depth;
    else if (r.north === inner.north) m4.south = r.north + depth;
    else m4.north = r.south - depth;
    batch.box(m.concrete, m4, height, height + 0.2);
  }
}

/** Shops and lobby. The entrance is known from photos; the dividing walls are estimates. */
function addGroundLevel(batch: SolidBatch) {
  const [bottom, top] = [floorElevation[1], floorElevation[2] - slabThickness];
  const wall = (w: number, n: number, e: number, s: number) => batch.box(m.interiorWall, rectangle(w, n, e, s), bottom, top);
  wall(28, 0.5, 28.2, 60);
  wall(0.5, 18, 28, 18.2);
  wall(0.5, 58, 47.6, 58.2);
  wall(19.5, 58, 19.7, 73.6);
  wall(38.5, 58, 38.7, 73.6);
  wall(47.6, 55, 47.8, 66);
  wall(47.6, 66, 58.4, 66.2);
  wall(47.6, 55, 58.4, 55.2);
  for (let i = 0; i <= 8; i++) {
    const south = eastPodium.north + 0.4 + (i * (eastPodium.south - eastPodium.north - 0.8)) / 8;
    batch.box(m.brick, rectangle(eastPodium.east - 0.9, south - 0.45, eastPodium.east, south + 0.45), 18.5, floorElevation[2] - 0.9);
    batch.box(m.brick, rectangle(outline.east - 0.4, south - 0.35, outline.east, south + 0.35), 18.5, floorElevation[2] - slabThickness);
    if (i < 8) batch.box(m.clearGlass, rectangle(outline.east - 0.2, south + 0.35, outline.east - 0.12, south + 7), bottom, floorElevation[2] - 0.9, false);
  }
  batch.box(m.market, rectangle(-0.75, 26.4, -0.6, 44.5), 21.5, 22.9);
  for (let row = 0; row < 7; row++) for (let line = 0; line < 9; line++)
    batch.column(m.concrete, [7.34 * (row + 1), 6.74 * (line + 1) + 3], 0.4, bottom, top);
}
