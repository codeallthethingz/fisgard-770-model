import * as THREE from 'three';
import type { Rectangle } from '../building-dimensions';
import type { SolidBatch } from '../solid-batch';
import type { FixtureKind } from './departments';

const solid = (color: number, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
export const storeMaterials = {
  oak: solid(0x8a5a33), darkWood: solid(0x5a3a24), cream: solid(0xefe6d2), steel: solid(0x9aa2a8, 0.4), iron: solid(0x2c2f33, 0.5),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfdfe6, transparent: true, opacity: 0.4, depthWrite: false, roughness: 0.1 }),
  mirror: solid(0xb9cfd6, 0.1), linen: solid(0xf7f4ec), wall: solid(0xe8dfcb), floor: solid(0xc9b48f, 0.6),
};
const goodsColours = [0xb23a48, 0x2f6690, 0xe0a030, 0x3d7a57, 0x7a4d8b, 0xd9734e, 0xe9dcc0, 0x33475b].map((colour) => solid(colour));

/** Adds things to one floor and keeps the ground they stand on, so that nobody walks through them. */
export class FixtureSet {
  readonly obstacles: Rectangle[] = [];
  private goodsPlaced = 0;
  constructor(private batch: SolidBatch, private floor: number) {}

  box(material: THREE.Material, r: Rectangle, bottom: number, top: number) {
    this.batch.box(material, r, this.floor + bottom, this.floor + top, false);
  }
  obstacle(r: Rectangle) { this.obstacles.push(r); }
  nextGoods() { return goodsColours[(this.goodsPlaced++ * 5 + Math.floor(this.goodsPlaced / 8)) % goodsColours.length]; }
}

const inset = (r: Rectangle, by: number): Rectangle => ({ west: r.west + by, east: r.east - by, north: r.north + by, south: r.south - by });
const centred = (east: number, south: number, width: number, depth: number): Rectangle => ({ west: east - width / 2, east: east + width / 2, north: south - depth / 2, south: south + depth / 2 });

/** Evenly spaced places for fixtures of one size, with at least `aisle` metres between them. */
function places(area: Rectangle, width: number, depth: number, aisle: number): Rectangle[] {
  const along = (from: number, to: number, size: number) => {
    const count = Math.max(1, Math.floor((to - from + aisle) / (size + aisle)));
    return Array.from({ length: count }, (_, i) => from + ((i + 0.5) * (to - from)) / count);
  };
  return along(area.north, area.south, depth).flatMap((south) => along(area.west, area.east, width).map((east) => centred(east, south, width, depth)));
}

/** Splits a rectangle west to east into items for sale. */
function goodsRow(set: FixtureSet, r: Rectangle, bottom: number, heights: [number, number], count: number) {
  const step = (r.east - r.west) / count;
  for (let i = 0; i < count; i++) set.box(set.nextGoods(), { ...r, west: r.west + i * step + 0.04, east: r.west + (i + 1) * step - 0.04 }, bottom, bottom + (i % 2 ? heights[0] : heights[1]));
}

interface Fixture { width: number; depth: number; aisle: number; build(set: FixtureSet, r: Rectangle, index: number): void }
const table = (set: FixtureSet, r: Rectangle, top: number, material: THREE.Material) => {
  set.box(material, r, top - 0.06, top);
  set.box(storeMaterials.darkWood, centred((r.west + r.east) / 2, (r.north + r.south) / 2, 0.25, 0.25), 0, top - 0.06);
};
const chair = (set: FixtureSet, east: number, south: number, backSouth: boolean) => {
  const seat = centred(east, south, 0.45, 0.45);
  set.box(storeMaterials.oak, seat, 0, 0.45);
  set.box(storeMaterials.oak, backSouth ? { ...seat, north: seat.south - 0.07 } : { ...seat, south: seat.north + 0.07 }, 0.45, 0.95);
};

const fixtures: Record<FixtureKind, Fixture> = {
  counters: { width: 4.6, depth: 1.1, aisle: 2.2, build(set, r) {
    set.box(storeMaterials.oak, r, 0, 0.55);
    goodsRow(set, inset(r, 0.15), 0.55, [0.12, 0.22], 9);
    set.box(storeMaterials.glass, r, 0.55, 1.02);
    set.box(storeMaterials.oak, r, 1.02, 1.07);
  } },
  racks: { width: 3.4, depth: 0.7, aisle: 2, build(set, r) {
    const middle = (r.north + r.south) / 2;
    for (const east of [r.west, r.east - 0.06]) set.box(storeMaterials.steel, { west: east, east: east + 0.06, north: r.north, south: r.south }, 0, 1.55);
    set.box(storeMaterials.steel, { ...r, north: middle - 0.03, south: middle + 0.03 }, 1.49, 1.55);
    goodsRow(set, { ...inset(r, 0.1), north: r.north + 0.08, south: r.south - 0.08 }, 0.45, [0.95, 1.02], 13);
  } },
  shelves: { width: 5, depth: 0.9, aisle: 2.2, build(set, r) {
    const middle = (r.north + r.south) / 2;
    set.box(storeMaterials.cream, { ...r, north: middle - 0.04, south: middle + 0.04 }, 0, 1.75);
    for (const height of [0.12, 0.68, 1.22]) {
      set.box(storeMaterials.oak, r, height - 0.05, height);
      goodsRow(set, { ...inset(r, 0.05), south: middle - 0.05 }, height, [0.28, 0.4], 10);
      goodsRow(set, { ...inset(r, 0.05), north: middle + 0.05 }, height, [0.24, 0.42], 10);
    }
  } },
  diningTables: { width: 1.3, depth: 2.4, aisle: 1.9, build(set, r) {
    const [east, south] = [(r.west + r.east) / 2, (r.north + r.south) / 2];
    table(set, centred(east, south, 1.2, 1.1), 0.75, storeMaterials.linen);
    set.box(set.nextGoods(), centred(east, south, 0.12, 0.12), 0.75, 0.98);
    chair(set, east, r.north + 0.25, false);
    chair(set, east, r.south - 0.25, true);
  } },
  furniture: { width: 3.2, depth: 3, aisle: 2, build(set, r, index) {
    const cloth = set.nextGoods();
    set.box(cloth, { ...r, west: r.west + 0.4, east: r.east - 0.4, south: r.north + 0.9 }, 0.12, 0.45);
    set.box(cloth, { ...r, west: r.west + 0.4, east: r.east - 0.4, south: r.north + 0.25 }, 0.45, 0.95);
    for (const west of [r.west + 0.2, r.east - 0.4]) set.box(cloth, { ...r, west, east: west + 0.2, south: r.north + 0.9 }, 0, 0.65);
    table(set, centred((r.west + r.east) / 2, r.north + 1.7, 1.3, 0.7), index % 2 ? 0.7 : 0.5, storeMaterials.oak);
    chair(set, r.west + 0.8, r.south - 0.25, true);
    chair(set, r.east - 0.8, r.south - 0.25, true);
  } },
  rugs: { width: 3.4, depth: 2.4, aisle: 2.2, build(set, r, index) {
    if (index % 3 === 2) {
      for (let i = 0; i < 7; i++) set.box(set.nextGoods(), centred(r.west + 0.35 + i * 0.45, (r.north + r.south) / 2, 0.36, 0.36), 0, 1.5 + (i % 3) * 0.12);
      return;
    }
    for (let i = 0; i < 6; i++) set.box(set.nextGoods(), inset(r, i * 0.04), i * 0.09, i * 0.09 + 0.09);
    set.box(set.nextGoods(), inset(r, 0.6), 0.54, 0.56);
  } },
  stoves: { width: 1.3, depth: 0.8, aisle: 1.9, build(set, r) {
    set.box(storeMaterials.iron, r, 0.15, 0.9);
    set.box(storeMaterials.steel, { ...r, north: r.south - 0.04, south: r.south + 0.02, west: r.west + 0.2, east: r.east - 0.5 }, 0.35, 0.7);
    set.box(storeMaterials.iron, centred(r.west + 0.3, r.north + 0.15, 0.16, 0.16), 0.9, 2);
    for (const east of [r.west + 0.15, r.east - 0.15]) set.box(storeMaterials.steel, centred(east, r.south - 0.12, 0.08, 0.08), 0, 0.15);
  } },
  fabricDisplays: { width: 3.2, depth: 0.5, aisle: 2.4, build(set, r) {
    set.box(storeMaterials.oak, r, 1.95, 2.02);
    for (const east of [r.west, r.east - 0.08]) set.box(storeMaterials.oak, { ...r, west: east, east: east + 0.08 }, 0, 1.95);
    goodsRow(set, { ...inset(r, 0.12) }, 0.2, [1.72, 1.74], 5);
  } },
  pictures: { width: 4, depth: 0.3, aisle: 2.6, build(set, r) {
    set.box(storeMaterials.linen, r, 0, 2.1);
    for (const [north, south] of [[r.north - 0.04, r.north], [r.south, r.south + 0.04]]) for (let i = 0; i < 3; i++) {
      const west = r.west + 0.25 + i * 1.25;
      set.box(storeMaterials.darkWood, { west, east: west + 1, north, south }, 0.95, 1.8);
      set.box(set.nextGoods(), { west: west + 0.1, east: west + 0.9, north: north - 0.01, south: south + 0.01 }, 1.05, 1.7);
    }
  } },
  salon: { width: 1.6, depth: 1.8, aisle: 2.2, build(set, r) {
    set.box(storeMaterials.cream, { ...r, south: r.north + 0.45 }, 0, 0.8);
    set.box(storeMaterials.mirror, { ...inset(r, 0.2), north: r.north, south: r.north + 0.06 }, 0.85, 1.75);
    set.box(set.nextGoods(), centred((r.west + r.east) / 2, r.south - 0.4, 0.65, 0.65), 0.25, 0.55);
    set.box(storeMaterials.steel, centred((r.west + r.east) / 2, r.south - 0.4, 0.12, 0.12), 0, 0.25);
    set.box(storeMaterials.iron, { ...centred((r.west + r.east) / 2, r.south - 0.1, 0.65, 0.12) }, 0.55, 1.15);
  } },
};

export function placeFixtures(set: FixtureSet, kind: FixtureKind, area: Rectangle, columns: Rectangle[]) {
  const { width, depth, aisle, build } = fixtures[kind];
  const touches = (a: Rectangle, b: Rectangle) => a.west < b.east && a.east > b.west && a.north < b.south && a.south > b.north;
  places(inset(area, 0.6), width, depth, aisle).forEach((r, index) => {
    if (columns.some((column) => touches(column, r))) return;
    build(set, r, index);
    set.obstacle(r);
  });
}
