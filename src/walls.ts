import type { Material } from 'three';
import type { Rectangle } from './building-dimensions';
import type { SolidBatch } from './solid-batch';

/** A straight wall line. `along` runs west to east or north to south; `out` points away from the rooms behind it. */
export interface WallLine { direction: 'east-west' | 'north-south'; at: number; outward: 1 | -1; from: number; to: number }

export function wallRectangle(line: WallLine, along0: number, along1: number, out0: number, out1: number): Rectangle {
  const a = line.at + line.outward * out0;
  const b = line.at + line.outward * out1;
  const [low, high] = [Math.min(a, b), Math.max(a, b)];
  return line.direction === 'east-west'
    ? { west: along0, east: along1, north: low, south: high }
    : { west: low, east: high, north: along0, south: along1 };
}

export function wallBox(batch: SolidBatch, material: Material, line: WallLine, along: [number, number], out: [number, number], height: [number, number], outlined = true) {
  batch.box(material, wallRectangle(line, along[0], along[1], out[0], out[1]), height[0], height[1], outlined);
}
