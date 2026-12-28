import type { StoreYear } from '../departments';
import type { GoodsName } from './goods-sizes';

/** The models that stand for what each department sold. Every department name is used in one year only. */
export const departmentStock: Record<string, GoodsName[]> = {
  // 1921
  'Groceries': ['beans', 'tomatoes', 'jam', 'honey', 'cheeseBox', 'flour', 'sugar', 'sardines', 'oilTin', 'onion', 'lemon', 'croissant', 'carrotCake', 'strawberryCake', 'milk'],
  'Tea and coffee': ['teaTin', 'coffeeTin', 'teapot', 'cupAndSaucer', 'sugarBowl', 'teaTin', 'coffeeTin'],
  'Stoves and ranges': ['barrelStove', 'electricStove', 'kettle', 'enamelPot', 'brassPot'],
  'China': ['plate', 'cupAndSaucer', 'teapot', 'sugarBowl', 'whiteVase', 'blueVase', 'goblet'],
  'Drugs and soaps': ['soapBox', 'perfumedSoap', 'perfume', 'bathSalts', 'soapBox'],
  'Notions': ['buttons', 'ribbonRoll', 'spectacles', 'pocketWatch', 'buttons'],
  'Gloves and hosiery': ['gloveBox', 'hosieryBox', 'hat'],
  'Ribbons and belts': ['ribbonRoll', 'ribbonRoll', 'buttons', 'hat'],
  'Blankets and towelling': ['blankets', 'towels', 'linen', 'pillow', 'blankets'],
  'Men’s clothing': ['suitJacket', 'coat', 'shirt'],
  'Shoes': ['oxfords', 'boots', 'heels', 'shoeBox'],
  'Beauty shop': ['perfume', 'perfumedSoap', 'bathSalts'],
  'Art needlework and library': ['novelRed', 'novelBlue', 'novelGreen', 'novelYellow', 'encyclopedia', 'linen', 'cushion', 'basket'],
  'Coats and suits': ['coat', 'suitJacket', 'coat'],
  'Dresses and skirts': ['dress', 'longSkirt', 'dress'],
  'Blouses and scarves': ['silkBlouse', 'scarf', 'silkBlouse'],
  'Whitewear': ['linen', 'foldedShirt', 'towels', 'hosieryBox'],
  'Corsets': ['hosieryBox', 'linen', 'necklace', 'gloveBox'],
  'Rugs': ['redRug', 'blueRug', 'greenRug', 'rolledRug'],
  'Linoleum': ['linoleum'],
  'Cushions and draperies': ['drapery', 'cushion', 'pillow'],
  'Victorian Restaurant': ['plate', 'cupAndSaucer', 'goblet', 'candlestick', 'whiteVase', 'redWine', 'whiteWine'],
  'Furniture': ['armchair', 'bigSofa'],
  // 1977
  'Baymart men’s clothing': ['teeShirt', 'shirt', 'jeans', 'checkedShirt'],
  'Baymart young apparel': ['jeans', 'teeShirt'],
  'Baymart children’s wear': ['denimShirt', 'overalls', 'checkedShirt'],
  'Baymart bargains': ['pantyhose', 'towels', 'pillow', 'pinkCleaner', 'cleanerBottle'],
  'Sporting goods': ['golfBalls', 'football', 'soccerBall', 'baseball', 'golfBalls', 'suitcase'],
  'Jewellery': ['necklace', 'pocketWatch', 'necklace', 'perfume'],
  'Health and beauty aids': ['bathSalts', 'perfume', 'leatherSpray', 'perfumedSoap'],
  'Fashion accessories': ['hat', 'spectacles', 'gloveBox', 'necklace'],
  'Stationery': ['yellowPad', 'notepaper', 'binder', 'pencilCup', 'stapler'],
  'Candies': ['jujubes', 'mints', 'chocolates'],
  'Books': ['novelRed', 'novelBlue', 'novelGreen', 'novelYellow', 'encyclopedia'],
  'Cameras': ['camera', 'filmBox', 'slideTray', 'videoCamera', 'binoculars', 'cassetteRecorder'],
  'Men’s furnishings': ['foldedShirt', 'sweater', 'linen', 'hat'],
  'Sportswear': ['longSkirt', 'silkBlouse', 'teeShirt', 'dress'],
  'Sweater shop': ['sweater', 'sweater', 'foldedShirt'],
  'Girls’ wear': ['teeShirt', 'overalls'],
  'Boys’ wear': ['denimShirt', 'overalls', 'checkedShirt'],
  'Children’s wear': ['overalls', 'teeShirt'],
  'Housewares': ['saucepan', 'lightBulbs', 'enamelPot', 'kettle', 'woodenBowl', 'pinkCleaner', 'jug', 'brassPan'],
  'Chinaware': ['mug', 'mug', 'plate', 'teapot'],
  'The Gallery': ['landscape', 'paints', 'bust'],
  'Draperies': ['drapery', 'cushion', 'drapery'],
};

/** What the pale goods are dyed in. */
export const dyes: Record<StoreYear, number[]> = {
  1921: [0x2c3550, 0x5a2a2f, 0x3d4a38, 0x6b5a48, 0x34302e, 0x8a7a66, 0xb8a894, 0x6f3b4a, 0x4a5a6e, 0xd8cdb8],
  1977: [0xc8622a, 0xd9a02e, 0x6f7f3a, 0x2f7f86, 0x8a4a2a, 0xb23a48, 0x3d5f9a, 0xe8dcc0, 0x7a4d8b, 0x4f8a5a],
};
/** Bed and table linen, in both years. */
export const paleDyes = [0xffffff, 0xf4ead6, 0xdfe6ea, 0xeed6d2, 0xdce4d0, 0xc9d3e2];
export const denimDyes = [0x3b5278, 0x2a3a58, 0x5a7499, 0x6e86a6];
