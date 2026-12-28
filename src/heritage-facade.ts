import { floorElevation, groundElevation, outline, type Point } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';
import { wallBox, wallRectangle, type WallLine } from './walls';

/** The 1921 terracotta fronts. Bay counts come from photos: 11 on Douglas, 8 on Fisgard and on Herald. The later extension has flat piers instead of columns. */
const fronts: { line: WallLine; bays: number; flatPiersFrom?: number }[] = [
  { line: { direction: 'north-south', at: 0, outward: -1, from: 0, to: outline.south }, bays: 11 },
  { line: { direction: 'east-west', at: outline.south, outward: 1, from: 0, to: outline.east }, bays: 8, flatPiersFrom: 5 },
  { line: { direction: 'east-west', at: 0, outward: -1, from: 0, to: outline.east }, bays: 8, flatPiersFrom: 5 },
];
const lowestStreet = 16.4;

export function addHeritageFronts(batches: Record<number, SolidBatch>) {
  for (const { line, bays, flatPiersFrom = Infinity } of fronts) {
    const width = (line.to - line.from) / bays;
    for (let bay = 0; bay < bays; bay++) {
      const start = line.from + bay * width;
      addShopfront(batches[1], line, start, width);
      for (const level of [2, 3, 4]) addWindowBay(batches[level], line, start, width, level);
    }
    for (let pier = 0; pier <= bays; pier++) {
      const isCorner = pier === 0 || pier === bays;
      const centre = Math.min(line.to - 0.75, Math.max(line.from + 0.75, line.from + pier * width));
      addPier(batches, line, centre, isCorner || pier >= flatPiersFrom);
    }
    addCornice(batches, line, bays, width);
  }
}

function addShopfront(batch: SolidBatch, line: WallLine, start: number, width: number) {
  const top = floorElevation[2];
  const [a, b] = [start + 0.7, start + width - 0.7];
  const middle = (a + b) / 2;
  const street = line.direction === 'east-west' ? groundElevation(middle, line.at) : groundElevation(line.at, middle);
  wallBox(batch, m.terracottaTrim, line, [start, start + width], [-0.45, 0], [lowestStreet, street + 0.45]);
  wallBox(batch, m.windowGlass, line, [a, b], [-0.3, -0.2], [street + 0.45, top - 0.9]);
  for (const along of [a, a + (b - a) / 3, b - (b - a) / 3, b]) wallBox(batch, m.frame, line, [along - 0.05, along + 0.05], [-0.35, -0.1], [street + 0.45, top - 0.9], false);
  wallBox(batch, m.frame, line, [a, b], [-0.35, -0.08], [top - 2.1, top - 1.95], false);
  wallBox(batch, m.terracotta, line, [start, start + width], [-0.45, 0.05], [top - 0.9, top]);
  wallBox(batch, m.terracottaTrim, line, [line.from - 0.5, line.to + 0.5].map((v, i) => (i ? Math.min(v, start + width) : Math.max(v, start))) as [number, number], [0, 0.5], [top - 0.3, top]);
}

function addWindowBay(batch: SolidBatch, line: WallLine, start: number, width: number, level: number) {
  const floor = floorElevation[level];
  const next = floorElevation[level + 1];
  const sill = floor + 0.5;
  const head = floor + 3.65;
  const [a, b] = [start + 0.6, start + width - 0.6];
  wallBox(batch, m.terracotta, line, [start, start + width], [-0.4, 0], [floor, sill]);
  wallBox(batch, m.terracotta, line, [start, start + width], [-0.4, 0], [head, next]);
  wallBox(batch, m.terracottaTrim, line, [a, b], [0, 0.18], [sill - 0.18, sill], false);
  wallBox(batch, m.terracottaTrim, line, [a + 0.2, b - 0.2], [0, 0.07], [head + 0.35, next - 0.2]);
  // Narrow, wide, narrow: the three-part windows seen in every bay.
  const post = 0.4;
  const glazed = b - a - 4 * post;
  let along = a;
  for (const share of [0.28, 0.44, 0.28]) {
    wallBox(batch, m.terracotta, line, [along, along + post], [-0.4, 0], [sill, head]);
    along += post;
    const end = along + glazed * share;
    // Open in the middle, so that the sun shines in where the glass lets it.
    for (const bar of [[sill, sill + 0.1], [head - 1.05, head - 0.9], [head - 0.1, head]] as [number, number][]) wallBox(batch, m.frame, line, [along, end], [-0.3, -0.16], bar, false);
    for (const side of [along, end - 0.1]) wallBox(batch, m.frame, line, [side, side + 0.1], [-0.3, -0.16], [sill, head], false);
    wallBox(batch, m.windowGlass, line, [along + 0.1, end - 0.1], [-0.32, -0.13], [sill + 0.1, head - 1.05], false);
    wallBox(batch, m.windowGlass, line, [along + 0.1, end - 0.1], [-0.32, -0.13], [head - 0.9, head - 0.1], false);
    along = end;
  }
  wallBox(batch, m.terracotta, line, [along, along + post], [-0.4, 0], [sill, head]);
  wallBox(batch, m.terracotta, line, [start, a], [-0.4, 0], [sill, head], false);
  wallBox(batch, m.terracotta, line, [b, start + width], [-0.4, 0], [sill, head], false);
}

function addPier(batches: Record<number, SolidBatch>, line: WallLine, centre: number, square: boolean) {
  wallBox(batches[1], m.terracotta, line, [centre - 0.7, centre + 0.7], [-0.45, 0.3], [lowestStreet, floorElevation[2] - 0.3]);
  const place = wallRectangle(line, centre, centre, 0.05, 0.05);
  const point: Point = [place.west, place.north];
  for (const level of [2, 3, 4]) {
    const [bottom, top] = [floorElevation[level], level === 4 ? floorElevation[5] - 0.9 : floorElevation[level + 1]];
    if (square) wallBox(batches[level], m.terracotta, line, [centre - 0.75, centre + 0.75], [-0.4, 0.35], [bottom, top]);
    else batches[level].column(m.terracotta, point, 0.52, bottom, top);
  }
  if (square) return;
  wallBox(batches[2], m.terracottaTrim, line, [centre - 0.7, centre + 0.7], [0, 0.68], [floorElevation[2], floorElevation[2] + 0.5]);
  wallBox(batches[4], m.terracottaTrim, line, [centre - 0.65, centre + 0.65], [0, 0.65], [floorElevation[5] - 1.6, floorElevation[5] - 0.9]);
}

function addCornice(batches: Record<number, SolidBatch>, line: WallLine, bays: number, width: number) {
  const deck = floorElevation[5];
  const full: [number, number] = [line.from - 0.55, line.to + 0.55];
  wallBox(batches[4], m.terracotta, line, full, [-0.4, 0.55], [deck - 0.9, deck - 0.35]);
  for (let along = line.from; along < line.to; along += 0.75) wallBox(batches[4], m.terracottaTrim, line, [along, along + 0.32], [0.5, 0.85], [deck - 0.35, deck - 0.1], false);
  wallBox(batches[4], m.terracotta, line, full, [-0.4, 0.5], [deck - 0.35, deck]);
  const roof = batches[5];
  wallBox(roof, m.terracotta, line, [line.from - 1.1, line.to + 1.1], [-0.4, 1.1], [deck, deck + 0.3]);
  wallBox(roof, m.terracotta, line, [line.from, line.to], [-0.35, 0.1], [deck + 0.3, deck + 0.65]);
  wallBox(roof, m.terracotta, line, [line.from, line.to], [-0.35, 0.1], [deck + 1.3, deck + 1.5]);
  for (let bay = 0; bay < bays; bay++) for (let i = 0; i < 12; i++) {
    const along = line.from + bay * width + 0.95 + (i * (width - 1.9)) / 11;
    wallBox(roof, m.terracottaTrim, line, [along - 0.09, along + 0.09], [-0.22, -0.03], [deck + 0.65, deck + 1.3], false);
  }
  for (let pier = 0; pier <= bays; pier++) {
    const centre = Math.min(line.to - 0.6, Math.max(line.from + 0.6, line.from + pier * width));
    wallBox(roof, m.terracotta, line, [centre - 0.6, centre + 0.6], [-0.6, 0.3], [deck + 0.3, deck + 1.65]);
    wallBox(roof, m.terracottaTrim, line, [centre - 0.4, centre + 0.4], [-0.45, 0.15], [deck + 1.65, deck + 1.95]);
  }
}
