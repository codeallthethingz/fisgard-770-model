import { courtyard, courtyardFrame, eastFrame, eastPodium, floorElevation, outline } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';
import { wallBox, type WallLine } from './walls';

interface BalconyFront { line: WallLine; bays: number; frameDepth: number; frameTop: number; columns: boolean }

/** Glass walls with balconies hung in front, behind the exposed concrete frame of the old store. */
const fronts: BalconyFront[] = [
  { line: { direction: 'north-south', at: courtyard.west, outward: 1, from: courtyard.north, to: courtyard.south }, bays: 5, frameDepth: courtyardFrame.west - courtyard.west, frameTop: 40.2, columns: true },
  { line: { direction: 'north-south', at: courtyard.east, outward: -1, from: courtyard.north, to: courtyard.south }, bays: 5, frameDepth: courtyard.east - courtyardFrame.east, frameTop: 45, columns: true },
  { line: { direction: 'east-west', at: courtyard.north, outward: 1, from: courtyard.west, to: 36.2 }, bays: 2, frameDepth: 1.5, frameTop: 40.2, columns: false },
  { line: { direction: 'east-west', at: courtyard.south, outward: -1, from: courtyard.west, to: 36.2 }, bays: 2, frameDepth: 1.4, frameTop: 40.2, columns: false },
  { line: { direction: 'north-south', at: outline.east, outward: 1, from: eastPodium.north, to: eastPodium.south }, bays: 8, frameDepth: eastFrame - outline.east, frameTop: 45, columns: true },
];

export function addBalconyFronts(batches: Record<number, SolidBatch>) {
  for (const front of fronts) for (const level of [2, 3, 4]) addLevel(batches[level], front, level);
  for (const front of fronts.filter((f) => f.frameTop > floorElevation[5])) addFrame(batches[5], front, floorElevation[5], front.frameTop);
  addPlainWalls(batches);
}

function addLevel(batch: SolidBatch, front: BalconyFront, level: number) {
  const { line, bays, frameDepth, columns } = front;
  const [floor, next] = [floorElevation[level], floorElevation[level + 1]];
  const width = (line.to - line.from) / bays;
  for (let bay = 0; bay < bays; bay++) {
    const start = line.from + bay * width;
    addGlazing(batch, line, start, width, floor, next);
    if (level > 2) addBalcony(batch, line, start + width / 2, frameDepth, floor);
  }
  if (columns) addFrame(batch, front, floor, next);
}

function addGlazing(batch: SolidBatch, line: WallLine, start: number, width: number, floor: number, next: number) {
  const [a, b] = [start + 0.75, start + width - 0.75];
  const head = next - 0.75;
  wallBox(batch, m.panel, line, [start, a], [-0.25, 0], [floor, next]);
  wallBox(batch, m.panel, line, [b, start + width], [-0.25, 0], [floor, next]);
  wallBox(batch, m.panel, line, [a, b], [-0.25, 0], [head, next]);
  wallBox(batch, m.clearGlass, line, [a, b], [-0.14, -0.1], [floor + 0.15, head], false);
  wallBox(batch, m.aluminium, line, [a, b], [-0.2, 0], [floor, floor + 0.15], false);
  for (const share of [0, 0.27, 0.73, 1]) {
    const along = a + (b - a) * share;
    wallBox(batch, m.aluminium, line, [along - 0.05, along + 0.05], [-0.2, 0], [floor, head], false);
  }
  for (const height of [2.3, 3.2]) wallBox(batch, m.aluminium, line, [a, b], [-0.2, 0], [floor + height, floor + height + 0.09], false);
}

/** Unit 313's plan gives 10'1" by 7'10" for a balcony. */
function addBalcony(batch: SolidBatch, line: WallLine, centre: number, depth: number, floor: number) {
  const [a, b] = [centre - 1.54, centre + 1.54];
  wallBox(batch, m.concrete, line, [a, b], [0, depth], [floor - 0.2, floor]);
  const rail: [number, number] = [floor + 0.05, floor + 1.05];
  wallBox(batch, m.balconyGlass, line, [a, b], [depth - 0.05, depth], rail, false);
  wallBox(batch, m.balconyGlass, line, [a, a + 0.05], [0, depth], rail, false);
  wallBox(batch, m.balconyGlass, line, [b - 0.05, b], [0, depth], rail, false);
  wallBox(batch, m.aluminium, line, [a, b], [depth - 0.08, depth + 0.02], [floor + 1.05, floor + 1.12], false);
}

function addFrame(batch: SolidBatch, { line, bays, frameDepth }: BalconyFront, bottom: number, top: number) {
  const width = (line.to - line.from) / bays;
  const out: [number, number] = [frameDepth - 0.65, frameDepth];
  for (let i = 0; i <= bays; i++) {
    const centre = Math.min(line.to - 0.35, Math.max(line.from + 0.35, line.from + i * width));
    wallBox(batch, m.concrete, line, [centre - 0.35, centre + 0.35], out, [bottom, top]);
    wallBox(batch, m.concrete, line, [centre - 0.2, centre + 0.2], [0, frameDepth - 0.65], [top - 0.5, top]);
  }
  wallBox(batch, m.concrete, line, [line.from, line.to], out, [top - 0.5, top]);
}

/** Walls without balconies: the courtyard beside the elevator towers, and the brick ends of the east side. */
function addPlainWalls(batches: Record<number, SolidBatch>) {
  const besideTowers: WallLine[] = [
    { direction: 'east-west', at: courtyard.north, outward: 1, from: 36.2, to: courtyard.east },
    { direction: 'east-west', at: courtyard.south, outward: -1, from: 36.2, to: courtyard.east },
  ];
  const brickEnds: WallLine[] = [
    { direction: 'north-south', at: outline.east, outward: 1, from: 0.4, to: eastPodium.north },
    { direction: 'north-south', at: outline.east, outward: 1, from: eastPodium.south, to: outline.south - 0.4 },
  ];
  for (const level of [1, 2, 3, 4]) {
    const height: [number, number] = [level === 1 ? 16.4 : floorElevation[level], floorElevation[level + 1]];
    if (level > 1) for (const line of besideTowers) wallBox(batches[level], m.panel, line, [line.from, line.to], [-0.25, 0], height);
    for (const line of brickEnds) {
      wallBox(batches[level], m.brick, line, [line.from, line.to], [-0.4, 0], height);
      const middle = (line.from + line.to) / 2;
      wallBox(batches[level], m.frame, line, [middle - 1.4, middle + 1.4], [0, 0.04], [floorElevation[level] + 1, floorElevation[level] + 4]);
      for (const side of [-1.3, 0.05]) wallBox(batches[level], m.windowGlass, line, [middle + side, middle + side + 1.25], [0.03, 0.07], [floorElevation[level] + 1.1, floorElevation[level] + 3.9], false);
    }
  }
}
