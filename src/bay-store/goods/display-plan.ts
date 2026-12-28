import type { Rectangle } from '../../building-dimensions';
import type { StoreYear } from '../departments';
import { denimDyes, dyes, paleDyes } from './department-stock';
import { goodsSizes, type GoodsName } from './goods-sizes';

export type FittingMaterial = 'oak' | 'darkWood' | 'cream' | 'steel' | 'iron' | 'brass' | 'glass' | 'linen';
/** One board, post or pane. `at` is its middle: metres east, above the floor, and south. */
export interface FittingPart { material: FittingMaterial; shape: 'block' | 'rod' | 'tablecloth'; size: [width: number, height: number, depth: number]; at: [number, number, number] }
/** What the shop put its goods on. `on` is the place in the display of what an item rests on or hangs from. */
export interface PlannedFitting { kind: 'fitting'; parts: FittingPart[]; toughness: number; on?: number }
export interface PlannedGoods { kind: 'goods'; model: GoodsName; at: [number, number, number]; turn: number; scale: number; tint: number; on?: number }
export type PlannedItem = PlannedFitting | PlannedGoods;
/** A counter, rack or table with all that stands on it. `ground` is where nobody can walk while it stands. */
export interface DisplayPlan { ground: Rectangle; items: PlannedItem[] }

/** The same numbers for the same seed, so that a saved game finds the goods where they were. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const denim: GoodsName[] = ['jeans', 'overalls', 'denimShirt'];
const pale: GoodsName[] = ['linen', 'towels', 'pillow', 'silkBlouse', 'blankets'];
/** Things that look the same from every side. */
const round: GoodsName[] = ['beans', 'tomatoes', 'jam', 'honey', 'onion', 'lemon', 'jujubes', 'mints', 'perfume', 'leatherSpray', 'whiteVase', 'blueVase', 'goblet', 'brassPot', 'baseball', 'soccerBall', 'redWine', 'whiteWine', 'candlestick', 'bust'];
/** Fallen over, or badly piled, these would look wrong. */
const neverPiled: GoodsName[] = ['cheeseBox', 'croissant', 'spectacles', 'camera', 'binoculars', 'stapler', 'baseball', 'carrotCake', 'strawberryCake', 'cupAndSaucer', 'oxfords', 'heels', 'buttons', 'pocketWatch', 'lemon', 'onion'];

/** Builds up one display. */
export class DisplayBuilder {
  readonly items: PlannedItem[] = [];
  constructor(readonly ground: Rectangle, readonly stock: GoodsName[], readonly year: StoreYear, readonly random: () => number) {}

  get east() { return (this.ground.west + this.ground.east) / 2; }
  get south() { return (this.ground.north + this.ground.south) / 2; }

  pick<T>(from: readonly T[]): T { return from[Math.floor(this.random() * from.length)]; }

  /** A fitting from its parts, each a box from `bottom` to `top`. Returns its place in the display. */
  fitting(toughness: number, parts: [material: FittingMaterial, r: Rectangle, bottom: number, top: number, shape?: FittingPart['shape']][], on?: number): number {
    return this.items.push({ kind: 'fitting', toughness, on, parts: parts.map(([material, r, bottom, top, shape = 'block']) => ({ material, shape, size: [r.east - r.west, top - bottom, r.south - r.north], at: [(r.west + r.east) / 2, (bottom + top) / 2, (r.north + r.south) / 2] })) }) - 1;
  }

  goods(model: GoodsName, east: number, up: number, south: number, { turn = 0, scale = 1, tint = this.dyeFor(model), on }: { turn?: number; scale?: number; tint?: number; on?: number } = {}): number {
    return this.items.push({ kind: 'goods', model, at: [east, up, south], turn, scale, tint, on }) - 1;
  }

  dyeFor(model: GoodsName): number {
    if (!goodsSizes[model].tinted) return 0xffffff;
    return this.pick(denim.includes(model) ? denimDyes : pale.includes(model) && this.random() < 0.75 ? paleDyes : dyes[this.year]);
  }

  /** Fills a board from west to east with groups of the same thing, as a shop does. They face south, or north. */
  row(on: number, { west, east, south, up, depth, headroom, facesNorth = false, stock = this.stock }: { west: number; east: number; south: number; up: number; depth: number; headroom: number; facesNorth?: boolean; stock?: GoodsName[] }) {
    const fitting = stock.filter((name) => goodsSizes[name].height < headroom && goodsSizes[name].depth < depth + 0.06);
    if (!fitting.length) return;
    for (let at = west + 0.02; at < east;) {
      const model = this.pick(fitting);
      const { width, height } = goodsSizes[model];
      const gap = 0.014 + width * 0.08;
      const count = 1 + Math.floor(this.random() * (width < 0.2 ? 5 : 2.6));
      const tint = this.dyeFor(model);
      const pileable = height < 0.17 && !round.includes(model) && !neverPiled.includes(model);
      const mostInPile = pileable ? Math.min(height < 0.035 ? 7 : 3, Math.floor((headroom - 0.02) / height)) : 1;
      for (let i = 0; i < count && at + width < east; i++, at += width + gap) {
        // Someone has already bought a few.
        if (this.random() < 0.06) continue;
        const pile = 1 + Math.floor(this.random() * mostInPile);
        for (let layer = 0; layer < pile; layer++) {
          const turn = round.includes(model) ? this.random() * 0.8 - 0.4 : (this.random() - 0.5) * 0.09;
          this.goods(model, at + width / 2, up + layer * height, south + (this.random() - 0.5) * 0.02, { turn: turn + (facesNorth ? Math.PI : 0), tint: i ? tint : undefined, on });
        }
      }
      at += 0.03 + this.random() * 0.07;
    }
  }
}
