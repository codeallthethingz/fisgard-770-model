import * as THREE from 'three';
import { floorElevation, outline, rectangle, type Rectangle } from '../building-dimensions';
import { addHeritageFronts } from '../heritage-facade';
import { materials } from '../materials';
import { SolidBatch } from '../solid-batch';
import { buildElevatorDoors, buildElevatorFronts } from './elevator-fittings';
import { departmentAreas, elevatorCabin, elevatorShaft, outerCabins, storeFloors, type StoreFloor, type StoreYear } from './departments';
import { FixtureSet, placeFixtures, storeMaterials } from './fixtures';
import { seededRandom, type DisplayPlan } from './goods/display-plan';

export interface BuiltFloor {
  floor: StoreFloor;
  group: THREE.Group;
  /** Covers the floor from above; shown only while someone walks inside. */
  ceiling: THREE.Group;
  /** Department names hanging under the ceiling, for someone walking inside. */
  hangingSigns: THREE.Group;
  /** Department names that face the viewer from outside. */
  nameLabels: THREE.Group;
  obstacles: Rectangle[];
  /** The counters, racks and tables, with the goods on them. */
  displays: DisplayPlan[];
  year: StoreYear;
  /** Metres from the floor to the ceiling over the elevators. */
  elevatorHeight: number;
  /** The two halves of the middle elevator's door, north then south. */
  elevatorDoors: THREE.Mesh[];
  /** The doors of the two outer elevators, in pairs like those of the middle one. */
  outerElevatorDoors: THREE.Mesh[][];
}

const columnRadius = 0.32;
/** Columns stand on the lines of the outside bays: 8 across, 11 deep. */
const columns = Array.from({ length: 7 }, (_, i) => ((i + 1) * outline.east) / 8).flatMap((east) =>
  Array.from({ length: 10 }, (_, j): Rectangle => {
    const south = ((j + 1) * outline.south) / 11;
    return { west: east - columnRadius, east: east + columnRadius, north: south - columnRadius, south: south + columnRadius };
  })).filter((c) => !(c.east > elevatorShaft.west - 4 && c.west < elevatorShaft.east && c.south > elevatorShaft.north && c.north < elevatorShaft.south));

const signTextures = new Map<string, { texture: THREE.CanvasTexture; ratio: number }>();
function signTexture(text: string) {
  const known = signTextures.get(text);
  if (known) return known;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = '600 72px Georgia, serif';
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 80;
  canvas.height = 128;
  context.fillStyle = '#1f3d2f';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = font;
  context.fillStyle = '#fdf6e3';
  context.textBaseline = 'middle';
  context.fillText(text, 40, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const made = { texture, ratio: canvas.width / canvas.height };
  signTextures.set(text, made);
  return made;
}

function hangingSign(text: string, east: number, elevation: number, south: number): THREE.Group {
  const { texture, ratio } = signTexture(text);
  const sign = new THREE.Group();
  const board = new THREE.PlaneGeometry(0.42 * ratio, 0.42);
  for (const turn of [0, Math.PI]) {
    const face = new THREE.Mesh(board, new THREE.MeshBasicMaterial({ map: texture }));
    face.rotation.y = turn;
    face.position.z = turn ? -0.02 : 0.02;
    sign.add(face);
  }
  sign.position.set(east, elevation, south);
  return sign;
}

function nameLabel(text: string, east: number, elevation: number, south: number): THREE.Sprite {
  const { texture, ratio } = signTexture(text);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  label.scale.set(1.9 * ratio, 1.9, 1);
  label.position.set(east, elevation, south);
  label.renderOrder = 10;
  return label;
}

/** Floors and ceilings reach into the walls, so that no light comes through between them. */
const intoWalls = ({ west, east, north, south }: Rectangle): Rectangle => ({ west: west > 1 ? west : west - 0.3, east: east + 0.3, north: north - 0.3, south: south + 0.3 });

/** Puts the floor, columns, elevators and fixtures in the batch and returns what stands in the way. */
export function layOutFloor(floor: StoreFloor, year: StoreYear, shell: SolidBatch): { obstacles: Rectangle[]; displays: DisplayPlan[] } {
  const { extent, elevation, ceiling } = floor;
  const set = new FixtureSet(shell, elevation);
  const standingHere = columns.filter((c) => c.west > extent.west);
  shell.box(storeMaterials.floor, intoWalls(extent), elevation - 0.3, elevation);
  for (const c of standingHere) {
    shell.column(storeMaterials.cream, [(c.west + c.east) / 2, (c.north + c.south) / 2], columnRadius, elevation, ceiling);
    set.obstacle(c);
  }
  addElevators(set, heightOfElevators(floor));
  const random = seededRandom(year * 10 + storeFloors.indexOf(floor));
  for (const department of floor.departments[year]) for (const index of department.areas) placeFixtures(set, department, departmentAreas[index], standingHere, year, random);
  if (extent.west > 1) {
    const rail = rectangle(extent.west, extent.north, extent.west + 0.12, extent.south);
    set.box(storeMaterials.oak, rail, 0, 1.05);
    set.obstacle(rail);
  }
  return { obstacles: set.obstacles, displays: set.displays };
}

function buildFloor(floor: StoreFloor, year: StoreYear, shell: SolidBatch): BuiltFloor {
  const { extent, elevation, ceiling } = floor;
  const { obstacles, displays } = layOutFloor(floor, year, shell);
  const hangingSigns = new THREE.Group();
  const nameLabels = new THREE.Group();
  for (const { name, areas } of floor.departments[year]) areas.forEach((index, i) => {
    const area = departmentAreas[index];
    const [east, south] = [(area.west + area.east) / 2, (area.north + area.south) / 2];
    for (const at of [area.north, area.south]) hangingSigns.add(hangingSign(name, east, elevation + Math.min(ceiling - elevation - 0.3, 2.75), at));
    if (i === 0) nameLabels.add(nameLabel(name, east, elevation + 3, south));
  });
  const lid = new SolidBatch();
  lid.box(storeMaterials.linen, intoWalls(extent), ceiling, ceiling + 0.05, false);
  for (let east = extent.west + 3.7; east < extent.east; east += 7.34) for (let south = 3.4; south < extent.south; south += 6.74) {
    if (east > elevatorShaft.west && south > elevatorShaft.north && south < elevatorShaft.south) continue;
    lid.shape(lamp, new THREE.SphereGeometry(0.2, 12, 8), east, ceiling - 0.3, south);
  }
  const group = shell.build();
  const elevatorHeight = heightOfElevators(floor);
  group.add(...buildElevatorFronts(year, elevation, elevatorHeight));
  const [elevatorDoors, ...outerElevatorDoors] = [elevatorCabin, ...outerCabins].map((cabin) => buildElevatorDoors(year, elevation, cabin));
  group.add(...elevatorDoors, ...outerElevatorDoors.flat());
  return { floor, year, elevatorHeight, elevatorDoors, outerElevatorDoors, group, ceiling: lid.build(), hangingSigns, nameLabels, obstacles, displays };
}
const lamp = new THREE.MeshBasicMaterial({ color: 0xfff3cf });

/** The main floor's elevators end under the mezzanine, which has its own. */
function heightOfElevators({ elevation, ceiling }: StoreFloor) {
  const above = storeFloors.find((other) => other.elevation > elevation && other.elevation < ceiling);
  return (above ? above.elevation - 0.3 : ceiling) - elevation;
}

function addElevators(set: FixtureSet, height: number) {
  // The shaft is solid but for the three cabins.
  const { west, north, east, south } = elevatorShaft;
  const cabins = [outerCabins[0], elevatorCabin, outerCabins[1]];
  const between = [north, ...cabins.flatMap((cabin) => [cabin.north, cabin.south]), south];
  for (let i = 0; i < between.length; i += 2) set.box(storeMaterials.wall, rectangle(west, between[i], elevatorCabin.east, between[i + 1]), 0, height);
  set.box(storeMaterials.wall, rectangle(elevatorCabin.east, north, east, south), 0, height);
  if (height > 2.3) for (const cabin of cabins) set.box(storeMaterials.wall, cabin, 2.3, height);
  set.obstacle(elevatorShaft);
}

/** The store as one block: no courtyard and no penthouses, both of which came with the apartments. */
export function buildStore(year: StoreYear): { floors: BuiltFloor[]; roof: THREE.Group } {
  // The street fronts are built per level of today's building: 1 is the main floor, 5 the roof edge.
  const levels: Record<number, SolidBatch> = Object.fromEntries([1, 2, 3, 4, 5].map((level) => [level, new SolidBatch()]));
  addHeritageFronts(levels);
  for (const level of [1, 2, 3, 4]) levels[level].box(materials.brick, rectangle(outline.east - 0.45, 0, outline.east, outline.south), floorElevation[level], floorElevation[level + 1]);
  levels[5].box(materials.gravel, outline, floorElevation[5] - 0.3, floorElevation[5]);
  const batches = [new SolidBatch(), levels[1], new SolidBatch(), levels[2], levels[3], levels[4]];
  const { elevation, ceiling } = storeFloors[0];
  for (const wall of [rectangle(0, 0, 0.5, 74.1), rectangle(58.2, 0, 58.7, 74.1), rectangle(0.5, 0, 58.2, 0.5), rectangle(0.5, 73.6, 58.2, 74.1)]) batches[0].box(materials.concrete, wall, elevation, ceiling);
  return { floors: storeFloors.map((floor, i) => buildFloor(floor, year, batches[i])), roof: levels[5].build() };
}
