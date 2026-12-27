/**
 * Every measured size of the building, in metres.
 * `east` runs from the Douglas Street wall, `south` from the Herald Street wall.
 * Elevations are metres above sea level.
 */
export interface Rectangle { west: number; north: number; east: number; south: number }
export type Point = [east: number, south: number];

export const rectangle = (west: number, north: number, east: number, south: number): Rectangle => ({ west, north, east, south });
export const area = (r: Rectangle) => (r.east - r.west) * (r.south - r.north);

/** City of Victoria building survey (outline 71745). */
export const outline = rectangle(0, 0, 58.7, 74.1);
export const eastPodium = rectangle(58.7, 7.9, 65.8, 66.9);

/** Courtyard walls: aerial photo. Concrete frame in front of them: city survey. */
export const courtyard = rectangle(20.6, 21.3, 39.5, 53.1);
export const courtyardFrame = { west: 22.9, east: 37.4 };
export const eastFrame = 60.9;

/** 2018 laser scan: levels 2 and 5, penthouse roof and towers. Levels 3, 4 and 6 divide the space evenly. */
export const floorElevation: Record<number, number> = { 1: 19.2, 2: 24.7, 3: 29.87, 4: 35.03, 5: 40.2, 6: 43.7, 7: 47.2 };
export const towerRoofElevation = 51.6;

/** Elevator and stair towers: laser scan and aerial photo. */
export const northTower = rectangle(36.4, 9.9, 51, 21.1);
export const southTower = rectangle(36.2, 53.6, 47.6, 64.6);

/** Penthouse walls, traced from the 2021 aerial photo. */
export const penthouseOutline: Point[] = [
  [27.4, 6], [36.4, 6], [42.7, 6], [42.7, 3.4], [52.1, 3.4], [52.1, 6.7], [58.2, 6.7], [58.2, 67.1], [54, 67.1], [54, 68.5],
  [50.6, 68.5], [50.6, 69.9], [43.8, 69.9], [43.8, 68.5], [27.4, 68.5], [27.4, 59], [36.2, 59], [36.2, 53.6], [42, 53.6],
  [42, 48.6], [39.5, 48.6], [39.5, 27.2], [42, 27.2], [42, 21.1], [36.4, 21.1], [36.4, 15.4], [27.4, 15.4],
];

/** Street level at the four corners of the building: laser scan. */
const corner = { northWest: 17.2, northEast: 19.2, southWest: 19, southEast: 20.1 };
export function groundElevation(east: number, south: number): number {
  const e = Math.min(1.3, Math.max(-0.3, east / outline.east));
  const s = Math.min(1.3, Math.max(-0.3, south / outline.south));
  return (corner.northWest * (1 - e) + corner.northEast * e) * (1 - s) + (corner.southWest * (1 - e) + corner.southEast * e) * s;
}

/** Converts a pixel of the 2021 regional aerial photo to building metres at roof height. */
export const fromAerialPixel = (x: number, y: number): Point => [0.06109 * x - 0.0013 * y - 12.5, 0.06109 * y + 0.0013 * x - 12.1];
export function rectangleFromAerial(x0: number, y0: number, x1: number, y1: number): Rectangle {
  const [west, north] = fromAerialPixel(x0, y0);
  const [east, south] = fromAerialPixel(x1, y1);
  return rectangle(west, north, east, south);
}
