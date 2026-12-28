import * as THREE from 'three';
import type { Rectangle } from '../building-dimensions';
import type { SolidBatch } from '../solid-batch';
import type { Department, FixtureKind, StoreYear } from './departments';
import { departmentStock } from './goods/department-stock';
import { DisplayBuilder, type DisplayPlan, type FittingMaterial } from './goods/display-plan';
import { goodsSizes, type GoodsName } from './goods/goods-sizes';

const solid = (color: number, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** What the store's rooms are made of. */
export const storeMaterials = { oak: solid(0x8a5a33), cream: solid(0xefe6d2), steel: solid(0x9aa2a8, 0.4, 0.5), linen: solid(0xf7f4ec), wall: solid(0xe8dfcb), floor: solid(0xc9b48f, 0.6) };

/** Adds solids to one floor, and keeps the ground that things stand on, so that nobody walks through them. */
export class FixtureSet {
  readonly obstacles: Rectangle[] = [];
  readonly displays: DisplayPlan[] = [];
  constructor(private batch: SolidBatch, private floor: number) {}

  box(material: THREE.Material, r: Rectangle, bottom: number, top: number) {
    this.batch.box(material, r, this.floor + bottom, this.floor + top, false);
  }
  obstacle(r: Rectangle) { this.obstacles.push(r); }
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

type Part = Parameters<DisplayBuilder['fitting']>[1][number];
interface Fixture { width: number; depth: number; aisle: number; build(set: DisplayBuilder, r: Rectangle, index: number): void }
/** Things of a store of its time: oak and brass in 1921, painted panels and steel in 1977. */
const styleOf = (set: DisplayBuilder): { body: FittingMaterial; board: FittingMaterial; trim: FittingMaterial } => (set.year === 1921 ? { body: 'oak', board: 'oak', trim: 'brass' } : { body: 'cream', board: 'darkWood', trim: 'steel' });
const ends = (r: Rectangle, thickness: number): Rectangle[] => [{ ...r, east: r.west + thickness }, { ...r, west: r.east - thickness }];
const sides = (r: Rectangle, thickness: number): Rectangle[] => [{ ...r, south: r.north + thickness }, { ...r, north: r.south - thickness }];

/** Seats and tables that are models themselves, set out in the ways of a furniture floor. */
const rooms: ((set: DisplayBuilder, east: number, south: number) => void)[] = [
  (set, east, south) => {
    set.goods('greenRug', east, 0, south);
    set.goods('bigSofa', east, 0.02, south - 0.95);
    const table = set.goods('coffeeTable', east, 0.02, south + 0.15);
    set.goods('blueVase', east + 0.3, 0.541, south + 0.15, { on: table });
    set.goods('novelRed', east - 0.35, 0.541, south + 0.1, { on: table, turn: 0.4 });
    set.goods('greenChair', east - 1.05, 0, south + 1.05, { turn: 2.5 });
    set.goods('greenChair', east + 1.05, 0, south + 1.05, { turn: -2.5 });
  },
  (set, east, south) => {
    const table = set.goods('roundTable', east, 0, south);
    set.goods('candelabra', east, 0.763, south, { on: table });
    for (const turn of [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2 + 0.3)) set.goods('carvedChair', east + 0.95 * Math.sin(turn), 0, south + 0.95 * Math.cos(turn), { turn: turn + Math.PI });
  },
  (set, east, south) => {
    set.goods('redRug', east, 0, south);
    const commode = set.goods('commode', east - 0.6, 0, south - 1.15);
    set.goods('mantelClock', east - 0.8, 1.212, south - 1.15, { on: commode });
    set.goods('brassVase', east - 0.3, 1.212, south - 1.15, { on: commode });
    set.goods('grandfatherClock', east + 1.1, 0, south - 1.2);
    set.goods('rockingChair', east - 0.7, 0.02, south + 0.7, { turn: 2.8 });
    set.goods('ottoman', east + 0.6, 0.02, south + 0.8, { turn: 0.3 });
  },
  (set, east, south) => {
    set.goods('blueRug', east, 0, south);
    set.goods('smallSofa', east - 0.4, 0.02, south - 1.05);
    set.goods('armchair', east + 1.05, 0.02, south - 0.2, { turn: -1.4 });
    const stool = set.goods('stool', east - 1.25, 0, south - 0.9);
    set.goods('oilLamp', east - 1.25, 0.631, south - 0.9, { on: stool });
    set.goods('armchair', east - 0.6, 0.02, south + 0.95, { turn: 2.9 });
    set.goods('plant', east + 1.15, 0, south + 1.05);
  },
];

const fixtures: Record<FixtureKind, Fixture> = {
  counters: { width: 4.6, depth: 1.1, aisle: 2.2, build(set, r, index) {
    const { body, trim } = styleOf(set);
    const panels = sides(r, 0.03).flatMap((side) => Array.from({ length: 4 }, (_, i): Part => [body, { ...side, west: r.west + 0.12 + i * 1.12, east: r.west + 1.12 + i * 1.12 }, 0.14, 0.42]));
    const base = set.fitting(120, [['darkWood', inset(r, 0.08), 0, 0.09], [body, inset(r, 0.03), 0.09, 0.46], [body, r, 0.46, 0.5], ...panels]);
    const walls = [...ends(r, 0.012), ...sides(r, 0.012)].map((side): Part => ['glass', side, 0.5, 1.03]);
    const posts = ends(r, 0.03).flatMap((end) => sides(end, 0.03)).map((post): Part => [trim, post, 0.5, 1.03]);
    const rim = [...ends(r, 0.05), ...sides(inset(r, 0), 0.05)].map((edge): Part => [body, edge, 1.03, 1.07]);
    set.row(base, { west: r.west + 0.08, east: r.east - 0.08, south: r.south - 0.3, up: 0.5, depth: 0.42, headroom: 0.22 });
    set.row(base, { west: r.west + 0.08, east: r.east - 0.08, south: r.north + 0.3, up: 0.5, depth: 0.42, headroom: 0.22, facesNorth: true });
    const pane = set.fitting(8, [['glass', { ...inset(r, 0.03), north: r.north + 0.2, south: r.south - 0.2 }, 0.75, 0.762]], base);
    set.row(pane, { west: r.west + 0.08, east: r.east - 0.08, south: set.south, up: 0.762, depth: 0.5, headroom: 0.25 });
    const top = set.fitting(25, [...walls, ...posts, ...rim, ['glass', inset(r, 0.05), 1.05, 1.062]], base);
    if (index % 2 === 0) set.goods('cashRegister', r.west + 0.5, 1.07, set.south, { turn: index % 4 ? 0 : Math.PI, scale: 0.8, on: top });
    const [west, count] = [r.west + 1.1 + set.random() * 2, 2 + Math.floor(set.random() * 3)];
    set.row(top, { west, east: west + count * 0.22, south: set.south, up: 1.07, depth: 0.5, headroom: 0.45 });
  } },
  racks: { width: 3.4, depth: 0.7, aisle: 2, build(set, r) {
    const metal = set.year === 1921 ? 'brass' : 'steel';
    const uprights = [r.west + 0.05, r.east - 0.05].flatMap((east): Part[] => [[metal, centred(east, set.south, 0.035, 0.035), 0.04, 1.53, 'rod'], [metal, centred(east, set.south, 0.05, r.south - r.north), 0, 0.04]]);
    const rack = set.fitting(70, [...uprights, [metal, centred(set.east, set.south, r.east - r.west - 0.06, 0.03), 1.51, 1.54, 'rod'], ['darkWood', centred(set.east, set.south, r.east - r.west - 0.16, 0.4), 0.16, 0.185]]);
    for (let east = r.west + 0.16; east < r.east - 0.16;) {
      const model = set.pick(set.stock);
      const { width, height } = goodsSizes[model];
      const tint = set.dyeFor(model);
      for (let left = 3 + Math.floor(set.random() * 5); left > 0 && east < r.east - 0.16; left--, east += Math.max(0.085, width * 0.72)) {
        set.goods(model, east, 1.545 - height, set.south, { turn: (set.random() - 0.5) * 0.24 + (set.random() < 0.12 ? Math.PI : 0), tint, on: rack });
      }
      east += 0.05;
    }
    const below: GoodsName[] = set.year === 1921 ? ['shoeBox', 'hat', 'boots'] : ['shoeBox', 'boots', 'suitcase'];
    if (set.random() < 0.7) set.row(rack, { west: r.west + 0.3, east: r.west + 0.3 + set.random() * 2.6, south: set.south, up: 0.185, depth: 0.4, headroom: 0.24, stock: below });
  } },
  shelves: { width: 5, depth: 0.9, aisle: 2.2, build(set, r) {
    const { body, board } = styleOf(set);
    const boards = [0.14, 0.68, 1.22];
    const shelf = set.fitting(150, [
      [body, { ...r, north: set.south - 0.02, south: set.south + 0.02 }, 0, 1.75],
      ...[...ends(r, 0.04), centred(set.east, set.south, 0.04, 0.88)].map((end): Part => [body, end, 0, 1.72]),
      ...boards.flatMap((height) => [-1, 1].map((side): Part => [board, { west: r.west + 0.04, east: r.east - 0.04, north: side < 0 ? r.north + 0.02 : set.south + 0.02, south: side < 0 ? set.south - 0.02 : r.south - 0.02 }, height - 0.03, height])),
      [board, { ...r, north: r.north - 0.01, south: r.south + 0.01 }, 1.72, 1.76], [board, { west: r.west + 0.04, east: r.east - 0.04, north: r.north + 0.05, south: r.south - 0.05 }, 0, 0.11],
    ]);
    for (const [west, east] of [[r.west + 0.06, set.east - 0.04], [set.east + 0.04, r.east - 0.06]]) for (const up of boards) {
      set.row(shelf, { west, east, south: r.south - 0.2, up, depth: 0.36, headroom: 0.45 });
      set.row(shelf, { west, east, south: r.north + 0.2, up, depth: 0.36, headroom: 0.45, facesNorth: true });
    }
  } },
  diningTables: { width: 1.3, depth: 2.4, aisle: 1.9, build(set, r) {
    const { east, south } = set;
    const table = set.fitting(60, [['darkWood', centred(east, south, 0.1, 0.1), 0.04, 0.72, 'rod'], ['darkWood', centred(east, south, 0.55, 0.55), 0, 0.04, 'rod'], ['darkWood', centred(east, south, 1.02, 1.02), 0.7, 0.735, 'rod'], ['linen', centred(east, south, 1.12, 1.12), 0.3, 0.745, 'tablecloth']]);
    for (const side of [-1, 1]) {
      set.goods('diningChair', east, 0, south + side * 0.82, { turn: side < 0 ? 0 : Math.PI });
      const plate = set.goods('plate', east, 0.745, south + side * 0.33, { scale: 1.3, on: table });
      if (set.random() < 0.35) set.goods('croissant', east, 0.765, south + side * 0.33, { on: plate, turn: set.random() * 3 });
      set.goods('goblet', east + side * 0.24, 0.745, south + side * 0.2, { scale: 0.6, on: table });
      set.goods('cupAndSaucer', east - side * 0.27, 0.745, south + side * 0.27, { on: table, turn: set.random() * 6 });
    }
    set.goods('candlestick', east + 0.07, 0.745, south, { scale: 0.8, on: table });
    set.goods(set.pick(['redWine', 'whiteWine', 'whiteVase', 'whiteVase']), east - 0.12, 0.745, south, { scale: 0.85, on: table });
  } },
  furniture: { width: 3.2, depth: 3, aisle: 2, build(set, _, index) { rooms[index % rooms.length](set, set.east, set.south); } },
  rugs: { width: 3.4, depth: 2.4, aisle: 2.2, build(set, r, index) {
    const flat = set.stock.filter((name) => goodsSizes[name].height < 0.1);
    const rolls = set.stock.filter((name) => goodsSizes[name].height > 1);
    if (!flat.length || index % 3 === 2) {
      // Rolls stand upright in a wooden frame, in two rows.
      const frame = inset(r, 0.25);
      const holder = set.fitting(80, [['darkWood', frame, 0, 0.08], ...[...sides(frame, 0.05), ...ends(frame, 0.05)].map((rail): Part => ['darkWood', rail, 0.62, 0.7]), ...ends(frame, 0.07).flatMap((end) => sides(end, 0.07)).map((post): Part => ['darkWood', post, 0.08, 0.75])]);
      for (const south of [set.south - 0.5, set.south, set.south + 0.5]) for (let i = 0; i < 6; i++) {
        if (set.random() < 0.12) continue;
        set.goods(set.pick(rolls), frame.west + 0.27 + i * 0.47, 0.08, south + (set.random() - 0.5) * 0.08, { turn: set.random() * 6, scale: 0.86 + set.random() * 0.18, on: holder });
      }
      return;
    }
    let below = set.fitting(120, [['darkWood', inset(r, 0.25), 0, 0.1]]);
    for (let i = 0; i < 13; i++) below = set.goods(set.pick(flat), set.east + (set.random() - 0.5) * 0.08, 0.1 + i * 0.026, set.south + (set.random() - 0.5) * 0.08, { turn: (set.random() - 0.5) * 0.05, on: below });
  } },
  stoves: { width: 1.3, depth: 0.8, aisle: 1.9, build(set, r, index) {
    const plinth = set.fitting(120, [['darkWood', r, 0, 0.06]]);
    const isBarrel = index % 3 !== 1;
    const stove = set.goods(isBarrel ? 'barrelStove' : 'electricStove', set.east - (isBarrel ? 0 : 0.25), 0.06, set.south, { on: plinth });
    if (isBarrel) {
      set.fitting(30, [['iron', centred(set.east, set.south - 0.2, 0.13, 0.13), 0.85, 2.3, 'rod'], ['iron', centred(set.east, set.south - 0.2, 0.2, 0.2), 1.5, 1.54, 'rod']], plinth);
      set.goods(set.pick(['brassPot', 'basket']), set.east + 0.47, 0.06, set.south + 0.15, { on: plinth });
      return;
    }
    set.goods(set.pick(['kettle', 'enamelPot']), set.east - 0.3, 0.918, set.south, { on: stove, turn: set.random() * 6 });
    set.goods('brassPot', set.east + 0.35, 0.06, set.south + 0.1, { on: plinth });
  } },
  fabricDisplays: { width: 3.2, depth: 0.5, aisle: 2.4, build(set, r, index) {
    if (index % 3 === 1) {
      const table = set.fitting(90, [['oak', r, 0.5, 0.54], ['oak', r, 0.04, 0.08], ...ends(r, 0.05).map((end): Part => ['oak', end, 0, 0.5])]);
      set.row(table, { west: r.west + 0.05, east: r.east - 0.05, south: set.south, up: 0.54, depth: 0.5, headroom: 0.5, stock: ['cushion', 'pillow'] });
      set.row(table, { west: r.west + 0.07, east: r.east - 0.07, south: set.south, up: 0.08, depth: 0.5, headroom: 0.4, stock: ['pillow', 'blankets', 'linen'] });
      return;
    }
    const frame = set.fitting(80, [...ends(r, 0.07).map((end): Part => ['oak', centred((end.west + end.east) / 2, set.south, 0.07, 0.07), 0, 2.02]), ...ends(r, 0.07).map((end): Part => ['oak', end, 0, 0.06]), ['oak', centred(set.east, set.south, 3.3, 0.1), 2.0, 2.06], ['brass', centred(set.east, set.south, 3.1, 0.025), 1.94, 1.965, 'rod']]);
    for (let i = 0; i < 5; i++) set.goods('drapery', r.west + 0.38 + i * 0.61, 1.97 - goodsSizes.drapery.height, set.south, { turn: Math.PI / 2, on: frame });
  } },
  pictures: { width: 4, depth: 0.3, aisle: 2.6, build(set, r, index) {
    const wall = set.fitting(140, [['linen', { ...r, north: set.south - 0.05, south: set.south + 0.05 }, 0.1, 2.15], ['darkWood', r, 0, 0.1], ['darkWood', { ...r, north: set.south - 0.07, south: set.south + 0.07 }, 2.15, 2.2]]);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) set.goods('landscape', r.west + 0.72 + i * 1.28, 1.15, set.south + side * 0.068, { turn: side < 0 ? Math.PI : 0, scale: 1.75, on: wall });
    if (index % 2) return;
    const ledge = set.fitting(40, [['oak', { ...r, north: set.south + 0.05, south: r.south + 0.06, west: r.west + 0.3, east: r.east - 0.3 }, 0.72, 0.75]], wall);
    set.row(ledge, { west: r.west + 0.4, east: r.east - 0.4, south: set.south + 0.13, up: 0.75, depth: 0.14, headroom: 0.3, stock: ['paints'] });
  } },
  salon: { width: 1.6, depth: 1.8, aisle: 2.2, build(set, r) {
    const top = { ...r, south: r.north + 0.48 };
    const table = set.fitting(90, [['cream', inset(top, 0.02), 0, 0.76], ['darkWood', top, 0.76, 0.8], ...[0, 1, 2].map((i): Part => ['oak', { west: r.west + 0.1 + i * 0.48, east: r.west + 0.54 + i * 0.48, north: top.south - 0.02, south: top.south }, 0.5, 0.7])]);
    set.goods('mirror', set.east, 0.8, r.north + 0.08, { scale: 1.35, on: table });
    set.row(table, { west: r.west + 0.05, east: r.west + 0.45, south: r.north + 0.3, up: 0.8, depth: 0.4, headroom: 0.4 });
    set.row(table, { west: r.east - 0.45, east: r.east - 0.05, south: r.north + 0.3, up: 0.8, depth: 0.4, headroom: 0.4 });
    set.goods('barberChair', set.east, 0, r.south - 0.55, { turn: Math.PI });
  } },
};

/** Fills an area with displays of what the department sold. */
export function placeFixtures(set: FixtureSet, { name, fixtures: kind }: Department, area: Rectangle, columns: Rectangle[], year: StoreYear, random: () => number) {
  const { width, depth, aisle, build } = fixtures[kind];
  const touches = (a: Rectangle, b: Rectangle) => a.west < b.east && a.east > b.west && a.north < b.south && a.south > b.north;
  places(inset(area, 0.6), width, depth, aisle).forEach((r, index) => {
    if (columns.some((column) => touches(column, r))) return;
    const builder = new DisplayBuilder(r, departmentStock[name], year, random);
    build(builder, r, index);
    set.displays.push({ ground: r, items: builder.items });
    set.obstacle(r);
  });
}
