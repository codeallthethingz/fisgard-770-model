import * as THREE from 'three';
import { addBalconyFronts } from './balcony-facade';
import { addFloors } from './floors';
import { addCourtyardGarden, addEastPatios, addRoofGarden } from './gardens';
import { addHeritageFronts } from './heritage-facade';
import { addPenthouse } from './penthouse';
import { SolidBatch } from './solid-batch';
import { addUnit313Rooms } from './unit-313';

/** One group per level. Level 7 is the roof above the penthouses. */
export function buildLevels(): Record<number, THREE.Group> {
  const batches: Record<number, SolidBatch> = {};
  for (let level = 1; level <= 7; level++) batches[level] = new SolidBatch();
  addFloors(batches);
  addHeritageFronts(batches);
  addBalconyFronts(batches);
  addPenthouse(batches);
  addCourtyardGarden(batches[2]);
  addEastPatios(batches[2]);
  addRoofGarden(batches[5]);
  addUnit313Rooms(batches[3]);
  return Object.fromEntries(Object.entries(batches).map(([level, batch]) => [level, batch.build()]));
}
