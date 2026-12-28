import * as THREE from 'three';
import { groundElevation, type Point } from '../building-dimensions';
import { waterLevel } from './harbour-view';

/** The pier that the zip line runs to. */
export const pier = { west: -161, east: -141, north: 53, south: 67, deck: waterLevel + 1.3 };
const streetsEdge = { west: -20, east: 78, north: -18, south: 95.1 };

const stone = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 1, side: THREE.DoubleSide });
const timber = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
const pile = new THREE.MeshStandardMaterial({ color: 0x4d4034, roughness: 1 });
const iron = new THREE.MeshStandardMaterial({ color: 0x1f3a2c, roughness: 0.5, metalness: 0.3 });
const globe = new THREE.MeshStandardMaterial({ color: 0xfffdf4, roughness: 0.25, emissive: 0x99968c });
const leaves = new THREE.MeshStandardMaterial({ color: 0x3f7a35, roughness: 1 });
const petals = [0xd23a6a, 0xf2f0ff, 0x8a4fd0].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));

/** Walls from the edge of the streets down into the water. */
function buildQuayWalls() {
  const { west, east, north, south } = streetsEdge;
  const along = (from: Point, to: Point, steps = 12) => Array.from({ length: steps }, (_, i): Point => [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
  const corners: Point[] = [[west, north], [west, south], [east, south], [east, north], [west, north]];
  const edge = [...corners.slice(0, -1).flatMap((corner, i) => along(corner, corners[i + 1])), corners[4]];
  const position = edge.flatMap(([x, z]) => [x, waterLevel - 1, z, x, groundElevation(x, z) + 0.35, z]);
  const index = edge.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, stone);
}

/** One of Victoria's street lamps, with five globes and two hanging baskets of flowers. */
function buildLamp(east: number, elevation: number, south: number) {
  const lamp = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    lamp.add(mesh);
  };
  add(new THREE.CylinderGeometry(0.06, 0.1, 3.4, 12), iron, 0, 1.7);
  add(new THREE.CylinderGeometry(0.16, 0.2, 0.4, 12), iron, 0, 0.2);
  add(new THREE.SphereGeometry(0.2, 18, 12), globe, 0, 3.75);
  for (const [x, z] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) add(new THREE.SphereGeometry(0.16, 16, 10), globe, x, 3.35, z);
  add(new THREE.BoxGeometry(0.95, 0.04, 0.04), iron, 0, 3.17);
  add(new THREE.BoxGeometry(0.04, 0.04, 0.95), iron, 0, 3.17);
  add(new THREE.BoxGeometry(1.3, 0.03, 0.03), iron, 0, 2.6);
  for (const x of [-0.6, 0.6]) {
    add(new THREE.SphereGeometry(0.27, 12, 8).scale(1, 0.8, 1), leaves, x, 2.2);
    for (let i = 0; i < 16; i++) {
      const [turn, up] = [i * 2.4, -0.15 + (i % 5) * 0.08];
      add(new THREE.SphereGeometry(0.055, 6, 5), petals[i % 3], x + 0.25 * Math.cos(turn), 2.2 + up, 0.25 * Math.sin(turn));
    }
  }
  lamp.position.set(east, elevation, south);
  return lamp;
}

function buildPier() {
  const group = new THREE.Group();
  const { west, east, north, south, deck } = pier;
  const width = 0.24;
  const boards = Math.round((east - west) / width);
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(width - 0.015, 0.1, south - north), timber, boards);
  for (let i = 0; i < boards; i++) {
    planks.setMatrixAt(i, new THREE.Matrix4().makeTranslation(west + (i + 0.5) * width, deck - 0.05, (north + south) / 2));
    planks.setColorAt(i, new THREE.Color().setHSL(0.09, 0.2 + 0.1 * Math.random(), 0.36 + 0.13 * Math.random()));
  }
  planks.castShadow = planks.receiveShadow = true;
  group.add(planks);
  const beam = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), pile);
    mesh.position.set(x, deck - 0.3, z);
    group.add(mesh);
  };
  for (const z of [north, south]) beam(east - west, 0.3, (west + east) / 2, z);
  for (const x of [west, east]) beam(0.3, south - north, x, (north + south) / 2);
  for (const x of [west, west + 5, west + 10, west + 15, east]) for (const z of [north - 0.2, south + 0.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.6, 12), pile);
    post.position.set(x, deck - 0.9, z);
    group.add(post);
  }
  return group;
}

/** The edge of the streets and the pier with its lamps. */
export function buildHarbourLand() {
  const group = new THREE.Group();
  group.add(buildQuayWalls(), buildPier());
  for (const south of [-10, 14, 38, 62, 86]) group.add(buildLamp(-18.6, groundElevation(-18.6, south), south));
  for (const [east, south] of [[pier.west + 1, pier.north + 1], [pier.west + 1, pier.south - 1], [pier.east - 1, pier.south - 1]]) group.add(buildLamp(east, pier.deck, south));
  return group;
}
