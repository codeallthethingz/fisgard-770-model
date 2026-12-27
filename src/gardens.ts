import * as THREE from 'three';
import { courtyard, eastPodium, floorElevation, outline, rectangle, rectangleFromAerial, type Rectangle } from './building-dimensions';
import { materials as m } from './materials';
import type { SolidBatch } from './solid-batch';

const inset = (r: Rectangle, by: number) => rectangle(r.west + by, r.north + by, r.east - by, r.south - by);

function planter(batch: SolidBatch, r: Rectangle, floor: number, plant: THREE.Material, wall = 0.6) {
  batch.box(m.concrete, r, floor, floor + wall);
  batch.box(plant, inset(r, 0.25), floor + wall - 0.05, floor + wall + 0.35, false);
}

function tree(batch: SolidBatch, east: number, south: number, floor: number, height: number) {
  batch.column(m.trunk, [east, south], 0.12, floor, floor + height * 0.55);
  for (const [de, up, ds, r] of [[0, 0.72, 0, 0.27], [0.18, 0.55, 0.12, 0.2], [-0.17, 0.58, -0.1, 0.2], [0.02, 0.52, -0.2, 0.18]])
    batch.shape(m.foliage, new THREE.IcosahedronGeometry(height * r, 1), east + de * height, floor + up * height, south + ds * height);
}

function table(batch: SolidBatch, east: number, south: number, floor: number) {
  batch.box(m.panel, rectangle(east - 0.9, south - 0.45, east + 0.9, south + 0.45), floor + 0.68, floor + 0.76, false);
  for (const side of [-0.75, 0.75]) {
    batch.box(m.panel, rectangle(east - 0.8, south + side - 0.18, east + 0.8, south + side + 0.18), floor + 0.38, floor + 0.45, false);
    batch.box(m.panel, rectangle(east + side * 0.8 - 0.1, south - 0.7, east + side * 0.8 + 0.1, south + 0.7), floor, floor + 0.4, false);
  }
}

/** Pond, planters and patio walls, placed from the aerial photo and the photo taken from unit 239's patio. */
export function addCourtyardGarden(batch: SolidBatch) {
  const floor = floorElevation[2];
  const [west, east] = [courtyard.west + 4.6, courtyard.east - 4.8];
  batch.box(m.paving, courtyard, floor, floor + 0.04, false);
  planter(batch, rectangle(west, 24.4, east, 33.6), floor, m.hedge, 0.75);
  planter(batch, rectangle(west, 40.4, east, 50), floor, m.hedge, 0.75);
  batch.box(m.concrete, rectangle(west, 33.6, east, 40.4), floor, floor + 0.8);
  batch.box(m.water, rectangle(west + 0.3, 34, east - 0.3, 40), floor + 0.8, floor + 0.84, false);
  for (const south of [35.4, 38.6]) batch.box(m.concrete, rectangle(west + 0.5, south - 0.25, west + 1, south + 0.25), floor + 0.8, floor + 2.1);
  for (let i = 1; i < 5; i++) {
    const south = courtyard.north + (i * (courtyard.south - courtyard.north)) / 5;
    batch.box(m.concrete, rectangle(courtyard.west, south - 0.1, west, south + 0.1), floor, floor + 1.3);
    batch.box(m.concrete, rectangle(east, south - 0.1, courtyard.east, south + 0.1), floor, floor + 1.3);
  }
  tree(batch, 31.2, 30.4, floor + 0.7, 6);
  tree(batch, 31.8, 42.6, floor + 0.7, 5);
  tree(batch, 27.4, 45.5, floor + 0.7, 3.4);
  tree(batch, 27.2, 27.4, floor + 0.7, 3);
}

/** Patios on top of the ground-floor extension along the carriageway. */
export function addEastPatios(batch: SolidBatch) {
  const floor = floorElevation[2];
  const { north, south, east } = eastPodium;
  planter(batch, rectangle(east - 1, north, east, south), floor, m.hedge, 0.8);
  for (let i = 0; i <= 8; i++) {
    const at = Math.min(south - 0.1, Math.max(north + 0.1, north + (i * (south - north)) / 8));
    batch.box(m.panel, rectangle(outline.east, at - 0.08, east - 1, at + 0.08), floor, floor + 1.7);
  }
}

/** Every planter and paved area is traced from the 2021 aerial photo; the numbers are its pixels. */
export function addRoofGarden(batch: SolidBatch) {
  const deck = floorElevation[5];
  const heather: [number, number, number, number][] = [[265, 455, 432, 530], [265, 415, 390, 455], [325, 630, 435, 705], [270, 630, 325, 785], [325, 900, 440, 960], [272, 817, 325, 960], [278, 1065, 440, 1125], [278, 1125, 415, 1185], [480, 545, 553, 1035]];
  const hedges: [number, number, number, number][] = [[495, 465, 595, 540], [507, 1050, 605, 1120], [505, 238, 580, 380], [522, 1220, 590, 1355], [600, 487, 805, 525], [607, 1068, 815, 1095]];
  const redPaving: [number, number, number, number][] = [[270, 540, 428, 622], [345, 722, 437, 880], [275, 970, 440, 1058]];
  heather.forEach((p) => planter(batch, rectangleFromAerial(...p), deck, m.heather));
  hedges.forEach((p) => planter(batch, rectangleFromAerial(...p), deck, m.hedge));
  redPaving.forEach((p) => batch.box(m.redPaving, rectangleFromAerial(...p), deck, deck + 0.04, false));
  for (const p of [[443, 383, 555, 430], [487, 1172, 582, 1217]] as [number, number, number, number][]) batch.box(m.panel, rectangleFromAerial(...p), deck, deck + 1.8);
  for (const p of [[303, 582], [385, 582], [392, 750], [390, 852], [305, 1015]]) {
    const r = rectangleFromAerial(p[0], p[1], p[0], p[1]);
    table(batch, r.west, r.north, deck + 0.04);
  }
  for (const south of [1.6, outline.south - 1.6]) batch.column(m.aluminium, [1.6, south], 0.06, deck, deck + 9);
}
