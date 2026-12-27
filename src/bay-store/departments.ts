import { floorElevation, outline, rectangle, type Rectangle } from '../building-dimensions';

export type StoreYear = 1921 | 1977;
export type FixtureKind = 'counters' | 'racks' | 'shelves' | 'diningTables' | 'furniture' | 'rugs' | 'stoves' | 'fabricDisplays' | 'pictures' | 'salon';
export interface Department {
  name: string;
  goods: string;
  fixtures: FixtureKind;
  /** Indexes into `departmentAreas`. */
  areas: number[];
}
export interface StoreFloor {
  name: string;
  elevation: number;
  ceiling: number;
  extent: Rectangle;
  departments: Record<StoreYear, Department[]>;
}

/** Aisles run between these areas. Where each department stood on its floor is not known. */
export const departmentAreas: Rectangle[] = [
  rectangle(1.5, 1.5, 20.5, 23.5), rectangle(1.5, 26.5, 20.5, 47.5), rectangle(1.5, 50.5, 20.5, 72.5),
  rectangle(23.5, 1.5, 41.5, 23.5), rectangle(23.5, 26.5, 41.5, 47.5), rectangle(23.5, 50.5, 41.5, 72.5),
  rectangle(44.5, 1.5, 57, 27), rectangle(44.5, 47, 57, 72.5),
];
export const elevatorShaft = rectangle(46.5, 30, 54, 44);
/** The middle elevator can be entered. */
export const elevatorCabin = rectangle(46.5, 35.9, 48.9, 38.1);
/** The elevators on either side of it only open to let mannequins out. */
export const outerCabins = [rectangle(46.5, 31.4, 48.9, 33.6), rectangle(46.5, 40.4, 48.9, 42.6)];
export const elevatorLanding = rectangle(42, 30, 46.5, 44);

const slab = 0.35;
const whole = rectangle(0.5, 0.5, outline.east - 0.5, outline.south - 0.5);
const mezzanineElevation = 22.1;
const department = (name: string, goods: string, fixtures: FixtureKind, ...areas: number[]): Department => ({ name, goods, fixtures, areas });

/** Which floor each department was on comes from the store's newspaper ads, which print the floor under each item. Bottom floor first. */
export const storeFloors: StoreFloor[] = [
  {
    name: 'Lower main floor', elevation: 14.4, ceiling: floorElevation[1] - slab, extent: whole,
    departments: {
      1921: [
        department('Groceries', 'Tinned soup and vegetables, jam, honey, cheese, apples, sugar, bread flour', 'shelves', 0, 1, 2),
        department('Tea and coffee', 'Seal of Quality tea and coffee, with a tasting counter', 'counters', 4),
        department('Stoves and ranges', 'Coal, wood and gas ranges, electric disc stoves, airtight heaters', 'stoves', 3, 6),
        department('China', 'English semi-porcelain dinner sets', 'counters', 5, 7),
      ],
      1977: [
        department('Baymart men’s clothing', 'Golf shirts, T-shirts, walking shorts, work socks, jeans', 'racks', 0, 1),
        department('Baymart young apparel', 'French-cut jeans', 'racks', 2),
        department('Baymart children’s wear', 'Chambray and denim shirts', 'racks', 3),
        department('Baymart bargains', 'Pantyhose, tea towels, foam pillows', 'shelves', 4, 5),
        department('Sporting goods', 'Golf balls', 'shelves', 6, 7),
      ],
    },
  },
  {
    name: 'Main floor', elevation: floorElevation[1], ceiling: floorElevation[2] - slab, extent: whole,
    departments: {
      1921: [
        department('Drugs and soaps', 'Cold cream soap, baby soap, French perfumed soap', 'counters', 0),
        department('Notions', 'Buttons, pins, hooks and eyes, dome fasteners, boot laces', 'counters', 1),
        department('Gloves and hosiery', 'Cape kid gloves, silk hose, cashmere hose', 'counters', 2),
        department('Ribbons and belts', 'Taffeta and tinsel ribbon, suede belts', 'counters', 3),
        department('Blankets and towelling', 'Pure wool blankets, roller towelling', 'shelves', 4),
        department('Men’s clothing', 'Suits, rubber raincoats', 'racks', 5, 6),
        department('Shoes', 'Men’s and women’s shoes and boots', 'shelves', 7),
      ],
      1977: [
        department('Jewellery', 'Earrings, chains, beads', 'counters', 0),
        department('Health and beauty aids', 'Bubble bath oil, bath salts', 'counters', 1),
        department('Fashion accessories', 'Scarves', 'counters', 2),
        department('Stationery', 'Note pads, tape', 'shelves', 3),
        department('Candies', 'Jujubes, mints', 'counters', 4),
        department('Books', 'Pocket books, discontinued library books', 'shelves', 5),
        department('Cameras', 'Slide trays', 'counters', 6),
        department('Men’s furnishings', 'Socks, handkerchiefs, underwear', 'shelves', 7),
      ],
    },
  },
  {
    name: 'Mezzanine', elevation: mezzanineElevation, ceiling: floorElevation[2] - slab, extent: { ...whole, west: 40 },
    departments: {
      1921: [
        department('Beauty shop', 'Hairdressing and manicure parlours. An orchestra played on this floor during opening week', 'salon', 6),
        department('Art needlework and library', 'Knitting wools, and books to borrow', 'shelves', 7),
      ],
      1977: [],
    },
  },
  {
    name: 'Second floor', elevation: floorElevation[2], ceiling: floorElevation[3] - slab, extent: whole,
    departments: {
      1921: [
        department('Coats and suits', 'Tweed coats, serge and tricotine suits', 'racks', 0, 1),
        department('Dresses and skirts', 'Tailored dresses, plaid sport skirts', 'racks', 2, 5),
        department('Blouses and scarves', 'Silk blouses, brushed wool scarves', 'racks', 3),
        department('Whitewear', 'House aprons, flannelette kimonos, silk underwear', 'shelves', 4, 6),
        department('Corsets', 'D & A corsets', 'counters', 7),
      ],
      1977: [
        department('Sportswear', 'Velveteen and long skirts, tops, blouses, satin pants', 'racks', 0, 1, 2, 3, 6),
        department('Sweater shop', 'Wraps, turtlenecks, cowl necks', 'shelves', 4, 5, 7),
      ],
    },
  },
  {
    name: 'Third floor', elevation: floorElevation[3], ceiling: floorElevation[4] - slab, extent: whole,
    departments: {
      1921: [
        department('Rugs', 'Oriental, union and fringed bedroom rugs', 'rugs', 0, 1, 4),
        department('Linoleum', 'Bordered linoleum rugs in five sizes', 'rugs', 3, 6),
        department('Cushions and draperies', 'Kapok cushion forms, window shades, awnings', 'fabricDisplays', 2, 5, 7),
      ],
      1977: [
        department('Girls’ wear', 'T-shirts, corduroy bib overalls', 'racks', 0, 1),
        department('Boys’ wear', 'Denim vests, bib overalls', 'racks', 2, 5),
        department('Children’s wear', 'Toddlers’ co-ordinates', 'racks', 3),
        department('Housewares', 'CorningWare saucepans, cutlery trays, light bulbs, glass jars', 'shelves', 4, 6),
        department('Chinaware', 'Mugs printed with CB radio phrases', 'counters', 7),
      ],
    },
  },
  {
    name: 'Fourth floor', elevation: floorElevation[4], ceiling: floorElevation[5] - slab, extent: whole,
    departments: {
      1921: [
        department('Victorian Restaurant', 'A 50-cent lunch of four courses, and afternoon tea', 'diningTables', 0, 1, 2, 5),
        department('Furniture', 'Parlour tables, carved mahogany parlour chairs', 'furniture', 3, 4, 6, 7),
      ],
      1977: [
        department('The Gallery', 'Paints, canvases, drawing pads, photographic prints', 'pictures', 0, 1, 2, 3, 4),
        department('Draperies', 'Stick-on hooks', 'fabricDisplays', 5, 6, 7),
      ],
    },
  },
];
