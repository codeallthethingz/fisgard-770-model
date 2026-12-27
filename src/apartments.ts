import { area, courtyard, outline, rectangle, type Rectangle } from './building-dimensions';

export type Outlook = 'street' | 'courtyard' | 'corner' | 'penthouse';
export interface Apartment { name: string; level: number; outlook: Outlook; faces: string; parts: Rectangle[] }
export interface Listing { squareFeet?: number; note: string }

/** The corridor is a loop between the street-side and the courtyard-side apartments. Widths are estimates. */
export const corridor = { outer: rectangle(11, 11.6, 49.2, 62.8), inner: rectangle(12.6, 13.3, 47.5, 61.1) };

/** What published listings say about single apartments. */
export const listings: Record<string, Listing> = {
  '201': { squareFeet: 1168, note: 'Listing: 2 bedrooms, 2 bathrooms.' },
  '208': { squareFeet: 651, note: 'Listing: 1 bedroom and den, 15 ft ceilings.' },
  '213': { squareFeet: 561, note: 'Listing: 1 bedroom, patio of about 19 × 15 ft.' },
  '239': { squareFeet: 590, note: 'Listing: 306 sq ft patio facing the pond.' },
  '301': { squareFeet: 1174, note: 'Listing: south-east corner, 2 bedrooms and den.' },
  '304': { squareFeet: 702, note: 'Listing: south-facing windows.' },
  '313': { squareFeet: 546, note: 'Rooms drawn from a measured plan of this unit.' },
  '327': { squareFeet: 650, note: 'Listing: south-facing balcony.' },
  '339': { squareFeet: 596, note: 'Listing: west-facing balcony over the courtyard.' },
  '416': { squareFeet: 959, note: 'Listing: west-facing, two levels.' },
  '417': { squareFeet: 884, note: 'Listing says south-facing, which this estimated position does not match.' },
  '429': { squareFeet: 1100, note: 'Listing: loft with south-facing courtyard deck.' },
  '438': { squareFeet: 919, note: 'Listing: two levels.' },
  '500': { note: 'Listing: at Douglas and Fisgard, 1,146 sq ft patio.' },
};

function divide(from: number, to: number, count: number): [number, number][] {
  const step = (to - from) / count;
  return Array.from({ length: count }, (_, i) => [from + i * step, from + (i + 1) * step]);
}

type Placed = Omit<Apartment, 'name' | 'level'>;

/** Takes apartments from the street side (s) and the courtyard side (c) in the order given. */
function interleave(order: string, street: Placed[], court: Placed[]): Placed[] {
  let s = 0;
  let c = 0;
  return [...order].map((side) => (side === 's' ? street[s++] : court[c++]));
}

/** 46 apartments, numbered clockwise from the south-east corner as the listings and the level 4 hallway sign show. */
function typicalLevel(): Placed[] {
  const { outer, inner } = corridor;
  const cornerWidth = 11;
  const bayWidth = outline.east / 8;
  const street = (faces: string, r: Rectangle): Placed => ({ outlook: 'street', faces, parts: [r] });
  const court = (faces: string, r: Rectangle): Placed => ({ outlook: 'courtyard', faces, parts: [r] });
  const corner = (faces: string, r: Rectangle): Placed => ({ outlook: 'corner', faces, parts: [r] });

  const alongSouth = divide(cornerWidth, outline.east - bayWidth - 2, 6).reverse();
  const alongNorth = divide(cornerWidth, outline.east - bayWidth - 2, 6);
  const alongWest = divide(outer.north, outer.south, 8).reverse();
  const alongEast = divide(outer.north, outer.south, 8);
  const besideCourtyard = divide(courtyard.north, courtyard.south, 5);
  const besideTower = divide(courtyard.west, 36.2, 2);

  const south = interleave('ssscscss',
    alongSouth.map(([w, e]) => street('south, Fisgard Street', rectangle(w, outer.south, e, outline.south))),
    [...besideTower].reverse().map(([w, e]) => court('north, courtyard', rectangle(w, courtyard.south, e, inner.south))));
  const west = interleave('sscscsscscscs',
    alongWest.map(([n, s]) => street('west, Douglas Street', rectangle(0, n, outer.west, s))),
    [...besideCourtyard].reverse().map(([n, s]) => court('east, courtyard', rectangle(inner.west, n, courtyard.west, s))));
  const north = interleave('sscscsss',
    alongNorth.map(([w, e]) => street('north, Herald Street', rectangle(w, 0, e, outer.north))),
    besideTower.map(([w, e]) => court('south, courtyard', rectangle(w, inner.north, e, courtyard.north))));
  const east = interleave('sscsscscscscs',
    alongEast.map(([n, s]) => street('east, carriageway', rectangle(outer.east, n, outline.east, s))),
    besideCourtyard.map(([n, s]) => court('west, courtyard', rectangle(courtyard.east, n, inner.east, s))));

  const eastCorner = outline.east - bayWidth - 2;
  return [
    corner('south and east', rectangle(eastCorner, outer.south, outline.east, outline.south)), ...south,
    corner('south and west', rectangle(0, outer.south, cornerWidth, outline.south)), ...west,
    corner('north and west', rectangle(0, 0, cornerWidth, outer.north)), ...north,
    corner('north and east', rectangle(eastCorner, 0, outline.east, outer.north)), ...east,
  ];
}

/** The outer walls are measured. How the space inside is divided is an estimate; only 500 has a known position. */
function penthouses(level: number): Apartment[] {
  const make = (name: string, faces: string, ...parts: Rectangle[]): Apartment => ({ name, level, outlook: 'penthouse', faces, parts });
  return [
    make(level === 5 ? '500' : 'Penthouse', 'south and west, roof garden', rectangle(27.4, 59, 36.2, 68.5), rectangle(36.2, 64.6, 47.6, 68.5)),
    make('Penthouse', 'south and east', rectangle(49.2, 53, 58.2, 67.1)),
    make('Penthouse', 'east, carriageway', rectangle(49.2, 37, 58.2, 53)),
    make('Penthouse', 'east, carriageway', rectangle(49.2, 21.1, 58.2, 37)),
    make('Penthouse', 'north and east', rectangle(51, 6.7, 58.2, 21.1)),
    make('Penthouse', 'north and west, roof garden', rectangle(27.4, 6, 36.4, 15.4), rectangle(36.4, 6, 51, 9.9)),
    make('Penthouse', 'west, courtyard', rectangle(39.5, 27.2, 47.5, 37.9)),
    make('Penthouse', 'west, courtyard', rectangle(39.5, 37.9, 47.5, 48.6)),
  ];
}

export function apartmentsOn(level: number): Apartment[] {
  if (level >= 2 && level <= 4) return typicalLevel().map((a, i) => ({ ...a, level, name: `${level}${String(i + 1).padStart(2, '0')}` }));
  return level === 5 || level === 6 ? penthouses(level) : [];
}

export const squareMetres = (a: Apartment) => a.parts.reduce((sum, part) => sum + area(part), 0);
