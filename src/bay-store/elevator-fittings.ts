import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { elevatorCabin, elevatorShaft, outerCabins, type StoreYear } from './departments';
import { fittingLooks, fittingShape } from './goods/fitting-shapes';
import { shade } from './light/surface-shading';

/** Each half reaches past the edge of the doorway, which is 2.2 m wide and 2.3 m high, so that nothing shows round a shut door. */
export const elevatorDoorWidth = 1.2;
const [doorway, doorHeight] = [{ halfWidth: 1.1, height: 2.3 }, 2.4];
/** How far behind the face of the wall the doors run. They slide into the wall. */
export const doorSetback = 0.1;
const cabins = [outerCabins[0], elevatorCabin, outerCabins[1]];
const middles = cabins.map(({ north, south }) => (north + south) / 2);

type Finish = 'stone' | 'metal' | 'panel' | 'dark' | 'floor' | 'mirror' | 'lamp';
/** Bronze, walnut and green marble in 1921; steel, pale panels and travertine in 1977. */
const finishes = (year: StoreYear): Record<Finish, THREE.Material> => {
  const own = (parameters: THREE.MeshStandardMaterialParameters, mottled = false) => shade(new THREE.MeshStandardMaterial(parameters), { mottled });
  const { brass, steel, darkWood, oak } = fittingLooks();
  return {
    stone: year === 1921 ? own({ color: 0x3c5247, roughness: 0.22 }, true) : own({ color: 0xb9a688, roughness: 0.35 }, true),
    metal: (year === 1921 ? brass : steel).standing,
    panel: (year === 1921 ? darkWood : oak).standing,
    dark: own({ color: 0x17181a, roughness: 0.6 }),
    floor: own({ color: year === 1921 ? 0x4a2320 : 0x54504a, roughness: 0.9 }, true),
    mirror: own({ color: 0xdfe6ea, roughness: 0.06, metalness: 1 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d2).multiplyScalar(1.6) }),
  };
};
const made = new Map<StoreYear, { finish: Record<Finish, THREE.Material>; geometries: Map<string, [Finish, THREE.BufferGeometry][]> }>();
const ofYear = (year: StoreYear) => {
  const known = made.get(year) ?? { finish: finishes(year), geometries: new Map<string, [Finish, THREE.BufferGeometry][]>() };
  made.set(year, known);
  return known;
};

/** Boxes of several finishes, gathered into one shape for each. */
class Boxes {
  private parts = new Map<Finish, THREE.BufferGeometry[]>();
  add(finish: Finish, [west, east]: number[], [bottom, top]: number[], [north, south]: number[], shape: 'block' | 'rod' = 'block') {
    const part = fittingShape({ shape, size: [east - west, top - bottom, south - north], material: 'steel', at: [0, 0, 0] }).clone();
    this.parts.set(finish, [...(this.parts.get(finish) ?? []), part.translate((west + east) / 2, (bottom + top) / 2, (north + south) / 2)]);
  }
  merged() { return [...this.parts].map(([finish, parts]): [Finish, THREE.BufferGeometry] => [finish, mergeGeometries(parts)!]); }
}

/** The stone round the doorways and their metal surrounds, up to `height`. */
function addFront(boxes: Boxes, height: number) {
  const wall = elevatorShaft.west;
  const { halfWidth, height: head } = doorway;
  const surround = 0.14;
  const top = Math.min(3, height);
  const edges = [elevatorShaft.north, ...middles.flatMap((middle) => [middle - halfWidth - surround, middle + halfWidth + surround]), elevatorShaft.south];
  const face = [wall - 0.03, wall + 0.01];
  for (let i = 0; i < edges.length; i += 2) {
    const [north, south] = [edges[i], edges[i + 1]];
    const slabs = Math.round((south - north) / 0.7);
    for (let slab = 0; slab < slabs; slab++) {
      const at = (n: number) => north + ((south - north) * n) / slabs;
      for (const [bottom, up] of [[0.16, 1.24], [1.246, head + surround]]) boxes.add('stone', face, [bottom, up], [at(slab) + 0.003, at(slab + 1) - 0.003]);
    }
    boxes.add('dark', [wall - 0.045, wall + 0.01], [0, 0.16], [north, south]);
  }
  if (top > head + surround + 0.05) for (let slab = 0; slab < 14; slab++) boxes.add('stone', face, [head + surround + 0.006, top], [elevatorShaft.north + slab + 0.003, elevatorShaft.north + slab + 0.997]);
  boxes.add('metal', [wall - 0.05, wall + 0.01], [top - 0.03, top], [elevatorShaft.north, elevatorShaft.south]);
  for (const middle of middles) {
    for (const side of [-1, 1]) boxes.add('metal', [wall - 0.06, wall + 0.06], [0, head + surround], [middle + side * (halfWidth + 0.065) - 0.075, middle + side * (halfWidth + 0.065) + 0.075]);
    boxes.add('metal', [wall - 0.06, wall + 0.06], [head - 0.01, head + surround], [middle - halfWidth, middle + halfWidth]);
    // The sill has two grooves that the doors run in.
    boxes.add('metal', [wall - 0.05, wall + 0.24], [0, 0.012], [middle - halfWidth, middle + halfWidth]);
    for (const groove of [0.075, 0.115]) boxes.add('dark', [wall + groove, wall + groove + 0.012], [0.005, 0.0145], [middle - halfWidth, middle + halfWidth]);
  }
}

/** Panels, a handrail, a mirror and a lit ceiling, all within the walls of one cabin. */
function addCabin(boxes: Boxes, middle: number, top: number) {
  const [front, back] = [elevatorCabin.west + 0.24, elevatorCabin.east];
  const [north, south] = [middle - doorway.halfWidth, middle + doorway.halfWidth];
  const rows = [[0.14, 0.84], [0.96, 2.18]];
  boxes.add('floor', [front, back], [0, 0.01], [north, south]);
  boxes.add('dark', [front, back], [top - 0.03, top], [north, south]);
  for (const [x, z] of [[0.3, 0.27], [0.7, 0.27], [0.3, 0.73], [0.7, 0.73]]) {
    const [east, along] = [front + (back - front) * x, north + (south - north) * z];
    boxes.add('lamp', [east - 0.33, east + 0.33], [top - 0.045, top - 0.02], [along - 0.4, along + 0.4]);
  }
  for (const [inner, way] of [[north, 1], [south, -1]]) {
    const against = (from: number, to: number) => (way > 0 ? [inner + from, inner + to] : [inner - to, inner - from]);
    boxes.add('dark', [front, back], [0, doorway.height], against(0, 0.008));
    for (let i = 0; i < 3; i++) for (const row of rows) boxes.add('panel', [front + 0.02 + i * 0.715, front + 0.7 + i * 0.715], row, against(0.004, 0.025));
    boxes.add('metal', [front, back], [0.01, 0.11], against(0, 0.018));
    boxes.add('metal', [front + 0.1, back - 0.1], [0.88, 0.92], against(0.06, 0.1), 'rod');
    for (const stud of [front + 0.3, back - 0.3]) boxes.add('metal', [stud - 0.015, stud + 0.015], [0.885, 0.915], against(0.01, 0.08));
  }
  boxes.add('dark', [back - 0.008, back], [0, doorway.height], [north, south]);
  for (let i = 0; i < 3; i++) boxes.add('panel', [back - 0.025, back - 0.004], rows[0], [north + 0.03 + i * 0.718, north + 0.71 + i * 0.718]);
  // The buttons are between two mirrors.
  boxes.add('panel', [back - 0.025, back - 0.004], rows[1], [middle - 0.27, middle + 0.27]);
  for (const [from, to] of [[north + 0.03, middle - 0.3], [middle + 0.3, south - 0.03]]) {
    boxes.add('metal', [back - 0.022, back], rows[1], [from, to]);
    boxes.add('mirror', [back - 0.026, back - 0.01], [rows[1][0] + 0.03, rows[1][1] - 0.03], [from + 0.03, to - 0.03]);
  }
  boxes.add('metal', [back - 0.018, back], [0.01, 0.11], [north, south]);
  boxes.add('metal', [back - 0.1, back - 0.06], [0.88, 0.92], [north + 0.1, south - 0.1]);
}

/** One half of a door, round its own middle: raised bronze panels, or steel with upright grooves. */
function doorHalf(year: StoreYear): [Finish, THREE.BufferGeometry][] {
  const boxes = new Boxes();
  const [half, high] = [elevatorDoorWidth / 2, doorHeight / 2];
  boxes.add(year === 1921 ? 'metal' : 'dark', [-0.018, 0.018], [-high, high], [-half + 0.002, half - 0.002]);
  if (year === 1977) for (let i = 0; i < 8; i++) boxes.add('metal', [-0.026, 0.026], [-high, high], [-half + 0.002 + i * 0.15, -half + 0.146 + i * 0.15]);
  else for (const [bottom, top] of [[0.12, 0.85], [0.97, 1.35], [1.47, 2.2]]) for (const side of [0, 1]) {
    const [north, south] = [-half + 0.13 + side * 0.5, -half + 0.57 + side * 0.5];
    boxes.add('dark', [-0.021, 0.021], [bottom - high, top - high], [north, south]);
    boxes.add('metal', [-0.03, 0.03], [bottom - high + 0.03, top - high - 0.03], [north + 0.03, south - 0.03]);
  }
  return boxes.merged();
}

const meshesOf = (year: StoreYear, key: string, make: () => [Finish, THREE.BufferGeometry][]) => {
  const { finish, geometries } = ofYear(year);
  const shapes = geometries.get(key) ?? make();
  geometries.set(key, shapes);
  return shapes.map(([name, geometry]) => {
    const mesh = new THREE.Mesh(geometry, finish[name]);
    mesh.castShadow = mesh.receiveShadow = name !== 'lamp';
    return mesh;
  });
};

/** Everything of the three elevators that stands still. */
export function buildElevatorFronts(year: StoreYear, elevation: number, height: number): THREE.Mesh[] {
  const meshes = meshesOf(year, `fronts ${Math.min(3, height).toFixed(2)}`, () => {
    const boxes = new Boxes();
    addFront(boxes, height);
    for (const middle of middles) addCabin(boxes, middle, Math.min(doorway.height, height));
    return boxes.merged();
  });
  for (const mesh of meshes) mesh.position.y = elevation;
  return meshes;
}

/** The two halves of the door at `cabin`, north then south. */
export function buildElevatorDoors(year: StoreYear, elevation: number, { north, south }: { north: number; south: number }): THREE.Mesh[] {
  return [-1, 1].map((side) => {
    const [door, ...onIt] = meshesOf(year, 'door', () => doorHalf(year));
    if (onIt.length) door.add(...onIt);
    door.position.set(elevatorShaft.west + doorSetback, elevation + doorHeight / 2, (north + south) / 2 + (side * elevatorDoorWidth) / 2);
    return door;
  });
}
