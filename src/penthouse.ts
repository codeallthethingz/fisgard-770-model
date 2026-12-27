import { floorElevation, penthouseOutline, type Point } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';
import { wallBox, type WallLine } from './walls';

/** Glass and white panels follow the traced outline; the pattern of panels is an estimate from the photos. */
export function addPenthouse(batches: Record<number, SolidBatch>) {
  const isTower = ([e0, s0]: Point, [e1, s1]: Point) => e0 >= 36 && e1 <= 42.1 && e0 <= 42.1 && ((s0 >= 15 && s1 <= 21.2) || (s0 >= 53 && s1 <= 59.1));
  penthouseOutline.forEach((start, i) => {
    const end = penthouseOutline[(i + 1) % penthouseOutline.length];
    if (Math.abs(start[0] - end[0]) + Math.abs(start[1] - end[1]) < 0.05) return;
    // The outline runs clockwise on the map, so the outside is on the left of each segment.
    const eastWest = start[1] === end[1];
    const line: WallLine = eastWest
      ? { direction: 'east-west', at: start[1], outward: end[0] > start[0] ? -1 : 1, from: Math.min(start[0], end[0]), to: Math.max(start[0], end[0]) }
      : { direction: 'north-south', at: start[0], outward: end[1] > start[1] ? 1 : -1, from: Math.min(start[1], end[1]), to: Math.max(start[1], end[1]) };
    for (const level of [5, 6]) addWall(batches[level], line, floorElevation[level], floorElevation[level + 1], isTower(start, end));
  });
  batches[7].prism(m.panel, widened(0.8), floorElevation[7] - 0.35, floorElevation[7]);
  batches[7].prism(m.gravel, widened(0.4), floorElevation[7], floorElevation[7] + 0.05);
}

function addWall(batch: SolidBatch, line: WallLine, floor: number, next: number, solid: boolean) {
  const length = line.to - line.from;
  if (solid || length < 1.6) {
    wallBox(batch, m.panel, line, [line.from, line.to], [-0.2, 0], [floor, next - 0.35]);
    return;
  }
  const bays = Math.max(1, Math.round(length / 5));
  const width = length / bays;
  for (let bay = 0; bay < bays; bay++) {
    const [a, b] = [line.from + bay * width, line.from + (bay + 1) * width];
    wallBox(batch, m.panel, line, [a, a + 0.5], [-0.2, 0], [floor, next - 0.35]);
    wallBox(batch, m.panel, line, [b - 0.5, b], [-0.2, 0], [floor, next - 0.35]);
    wallBox(batch, m.clearGlass, line, [a + 0.5, b - 0.5], [-0.12, -0.08], [floor + 0.1, next - 0.35], false);
    for (let i = 0; i <= 3; i++) {
      const along = a + 0.5 + (i * (width - 1)) / 3;
      wallBox(batch, m.aluminium, line, [along - 0.04, along + 0.04], [-0.16, 0], [floor, next - 0.35], false);
    }
    wallBox(batch, m.aluminium, line, [a + 0.5, b - 0.5], [-0.16, 0], [floor + 0.95, floor + 1.03], false);
  }
}

/** The outline moved outwards for the roof overhang. */
function widened(by: number): Point[] {
  const n = penthouseOutline.length;
  return penthouseOutline.map(([east, south], i) => {
    const before = penthouseOutline[(i - 1 + n) % n];
    const after = penthouseOutline[(i + 1) % n];
    let [de, ds] = [0, 0];
    for (const [p, q] of [[before, [east, south]], [[east, south], after]] as [Point, Point][]) {
      if (p[1] === q[1]) ds = q[0] > p[0] ? -by : by;
      else de = q[1] > p[1] ? by : -by;
    }
    return [east + de, south + ds];
  });
}
