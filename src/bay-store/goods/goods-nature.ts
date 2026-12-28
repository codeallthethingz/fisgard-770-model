import { goodsSizes, type GoodsName } from './goods-sizes';

/** What a thing is made of, which decides how it breaks and sounds. */
export type Nature = 'china' | 'glass' | 'wood' | 'metal' | 'cloth' | 'paper' | 'food';
const natures: Partial<Record<Nature, GoodsName[]>> = {
  china: ['teapot', 'cupAndSaucer', 'plate', 'sugarBowl', 'blueVase', 'whiteVase', 'jug', 'mug', 'bust', 'saucepan', 'soapBox'],
  glass: ['goblet', 'jam', 'honey', 'jujubes', 'mints', 'redWine', 'whiteWine', 'perfume', 'oilLamp', 'mirror', 'lightBulbs', 'spectacles', 'television'],
  metal: ['barberChair', 'electricStove', 'barrelStove', 'cashRegister', 'kettle', 'brassVase', 'brassPot', 'brassPan', 'enamelPot', 'candelabra', 'candlestick', 'beans', 'tomatoes', 'sardines', 'oilTin', 'teaTin', 'coffeeTin', 'camera', 'videoCamera', 'binoculars', 'cassetteRecorder', 'boombox', 'stapler', 'pocketWatch', 'chandelier'],
  wood: ['armchair', 'smallSofa', 'bigSofa', 'greenChair', 'coffeeTable', 'commode', 'rockingChair', 'ottoman', 'grandfatherClock', 'roundTable', 'diningChair', 'carvedChair', 'stool', 'plant', 'mantelClock', 'basket', 'woodenBowl', 'baseballBat', 'landscape', 'suitcase'],
  food: ['lemon', 'croissant', 'onion', 'carrotCake', 'strawberryCake', 'cheeseBox', 'flour', 'sugar', 'milk'],
};
const byName = new Map(Object.entries(natures).flatMap(([nature, names]) => names.map((name) => [name, nature as Nature])));
export const natureOf = (name: GoodsName): Nature => byName.get(name) ?? (goodsSizes[name].scatters ? 'cloth' : 'paper');

/** What flies about as dust when it breaks. */
export const dustColours: Record<Nature, number> = { china: 0xf4f0e8, glass: 0xd8f0f2, wood: 0xb08a5e, metal: 0x9aa0a4, cloth: 0xd8d0c4, paper: 0xe8e0cc, food: 0xf0e6cc };
/** How much the air slows a loose piece. */
export const airDrag: Record<Nature, number> = { china: 0.1, glass: 0.1, wood: 0.2, metal: 0.05, cloth: 2.6, paper: 1, food: 0.2 };

/** What it takes to break it, as weapons count damage. */
export function toughnessOf(name: GoodsName): number {
  const { width, height, depth } = goodsSizes[name];
  const volume = width * height * depth;
  const nature = natureOf(name);
  if (nature === 'cloth') return volume > 0.1 ? 40 : 12;
  return volume < 0.02 ? 1 : Math.min(110, 25 + volume * (nature === 'metal' ? 260 : 90));
}

/** Bullets go through whatever is no tougher than a pane of glass or a shirt. */
export const stopsBullets = ({ toughness }: { toughness: number }) => toughness > 12;
