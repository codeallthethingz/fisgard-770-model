interface Picture { file: string; caption: string; credit: string; link: string }
interface Step { title: string; text: string; pictures: Picture[]; documents?: { name: string; link: string }[] }

const merrick = { credit: 'Merrick Architecture', link: 'https://merrickarch.com/work/bay-site-redevelopment/' };
const raef = { credit: 'RAEF Architecture + Aerial Visual Media', link: 'https://architecturalphotographer.com/featured-the-hudson' };
const unit239 = { credit: 'Listing of unit 239', link: 'https://amandayoungrealty.com/properties/770-fisgard-st-239-victoria-bc-v8w-0b8-980410' };
const unit313 = { credit: 'Listing of unit 313, Julia Abraham', link: 'https://www.juliaabraham.ca/showlisting/73357/313-770-Fisgard-Street-Downtown-Victoria/' };
const aerial = { credit: 'Capital Regional District, 2021', link: 'https://mapservices.crd.bc.ca/arcgis/rest/services/OrthoImagery2021/MapServer' };
const laser = { credit: 'Natural Resources Canada, 2018 scan', link: 'https://open.canada.ca/data/en/dataset/957782bf-847c-4644-a757-e383c0057995' };

const beaver = { credit: 'The Beaver, October 1921', link: 'https://archive.org/details/sim_canadas-history_1921-10_2_1' };
const cityArchives = { credit: 'City of Victoria Archives, M07644, as shown by Storeys', link: 'https://storeys.com/hudson-bay-buildings-architectural-icons/' };

const steps: Step[] = [
  {
    title: 'Outline and roof, from above',
    text: 'The City of Victoria’s building survey gives the outline (red): 58.7 by 74.1 m, the courtyard with its balconies, and the ground-floor extension on the carriageway side. Planters (yellow) and elevator towers (blue) were traced from the aerial photo, 6 cm per pixel. Tall parts lean about 1.5 m in the photo, which is why the red line sits slightly off the roof edge; the model corrects for this.',
    pictures: [{ file: 'aerial-traced.jpg', caption: 'Aerial photo with the traced shapes', ...aerial }, { file: 'aerial-2021.jpg', caption: 'The same photo without the tracing', ...aerial }],
  },
  {
    title: 'Heights, from a laser scan',
    text: 'An aircraft laser scan measured the height of every square metre. Above sea level, the level 2 patios are at 24.7 m, the roof garden at 40.2 m, the penthouse roof at 47.2 m and the towers at 51.6 m. The three apartment floors divide 15.5 m evenly, which agrees with the 14 ft 2 in ceilings on unit 313’s plan.',
    pictures: [{ file: 'laser-heights.png', caption: 'Blue is street level, yellow the roof garden, red the penthouses, white the towers', ...laser }],
  },
  {
    title: 'Street fronts, from photos',
    text: 'Counting columns gives 11 bays on Douglas and 8 on Fisgard. The photo was then straightened mathematically onto each wall. On Douglas, the model’s column positions and heights match the photo to about 2 pixels on average, and on Fisgard to about 5. Window heights were adjusted to the straightened photo. Herald is assumed to match Fisgard, as no photo of it was used.',
    pictures: [
      { file: 'corner-douglas-fisgard.jpg', caption: 'Corner of Douglas and Fisgard', ...merrick },
      { file: 'douglas-straightened.webp', caption: 'Douglas front, straightened from that photo', ...merrick },
      { file: 'fisgard-straightened.webp', caption: 'Fisgard front, straightened from the same photo', ...merrick },
      { file: 'corner-from-above.jpg', caption: 'Penthouse and tower behind the balustrade', ...merrick },
    ],
  },
  {
    title: 'Carriageway side',
    text: 'The brick corner, the concrete frame with hanging balconies and the patios above the entrance come from this photo. Their spacing is even in the model and was not measured.',
    pictures: [{ file: 'east-side.jpg', caption: 'Seen from Fisgard, with the entrance to 770', ...unit239 }],
  },
  {
    title: 'Courtyard',
    text: 'These show the five balcony bays, the concrete frame standing in front of the glass, the pond with its two fountains, and the raised planters. Tree positions come from the aerial photo.',
    pictures: [
      { file: 'courtyard-from-239.jpg', caption: 'Looking west from unit 239’s patio', ...unit239 },
      { file: 'courtyard-from-313.jpg', caption: 'Looking north from unit 313’s balcony', ...unit313 },
      { file: 'courtyard-west-straightened.webp', caption: 'West wall straightened for the overlay. It is mirrored because the image is stored north to south', ...unit239 },
    ],
  },
  {
    title: 'Apartments',
    text: 'Unit 313’s plan is the only floor plan found. It is one bay wide, so the other courtyard apartments were given the same shape. The hallway sign shows that the numbers run round a loop up to 46 on level 4. Listings that say which way a unit faces fixed the order: 301 is the south-east corner, 313 faces east to the courtyard, 327 south, 339 west.',
    pictures: [
      { file: 'unit-313-plan.png', caption: 'Measured plan of unit 313', ...unit313 },
      { file: 'level-4-sign.jpg', caption: 'Sign beside the level 4 elevators', ...raef },
      { file: 'elevator-lobby.jpg', caption: 'Ground-floor elevator lobby', ...raef },
    ],
  },
  {
    title: 'The Bay store',
    text: 'The store’s newspaper ads print the floor under each item. Six ads from September and October 1921, when the store opened, and two from March 1977 gave the departments. The scans are hard to read in places: furniture on the fourth floor in 1921 rests on a smudged label. The company magazine describes the opening and the restaurant. Where each department stood on its floor, the counters and racks, the elevators, the mezzanine’s size and the lower floor’s depth are invented. The street fronts are today’s, including the part of the building added in 1939. The photo overlay uses the magazine’s cover for 1921 and a photo from 20 May 1959 for 1977, as none from the 1970s was found.',
    pictures: [
      { file: 'store-1921.jpg', caption: 'The new store on the company magazine’s cover, seen from Douglas and Fisgard. The printers retouched it', ...beaver },
      { file: 'store-1959.jpg', caption: 'The store on 20 May 1959, seen from Douglas and Herald', ...cityArchives },
    ],
    documents: [
      { name: 'Daily Colonist, 18 September 1921', link: 'https://archive.org/details/dailycolonist0921uvic_14' },
      { name: '28 September 1921', link: 'https://archive.org/details/dailycolonist0921uvic_22' },
      { name: '29 September 1921', link: 'https://archive.org/details/dailycolonist0921uvic_23' },
      { name: '1 October 1921', link: 'https://archive.org/details/dailycolonist0921uvic_25' },
      { name: '11 October 1921', link: 'https://archive.org/details/dailycolonist0921uvic_33' },
      { name: '12 October 1921', link: 'https://archive.org/details/dailycolonist0921uvic_34' },
      { name: '25 March 1977', link: 'https://archive.org/details/dailycolonist19770325' },
      { name: '31 March 1977', link: 'https://archive.org/details/dailycolonist19770331' },
      { name: 'The Beaver, October 1921', link: 'https://archive.org/details/sim_canadas-history_1921-10_2_1' },
      { name: 'Canada’s Historic Places, on the 1939 extension', link: 'https://www.historicplaces.ca/en/rep-reg/place-lieu.aspx?id=1488&pid=0' },
    ],
  },
];

const certainty: [string, string][] = [
  ['Measured', 'Outline, courtyard, roof heights, street slope, tower sizes, unit 313’s rooms'],
  ['Read from photos', 'Bays, windows, columns, balconies, pond, roof garden, penthouse outline'],
  ['Estimated', 'Walls between apartments, corridor position, exact unit numbers, penthouse divisions, mezzanine depth, shop and lobby walls, height of level 6'],
  ['Left out', 'Underground parking, and rooms inside every apartment except 313'],
];

const create = <K extends keyof HTMLElementTagNameMap>(tag: K, properties: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]) => {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
};

export function fillHowItWasMade(page: HTMLElement) {
  page.append(create('h2', { textContent: 'How it was made' }));
  const rows = certainty.map(([kind, what]) => create('tr', {}, create('th', { textContent: kind, scope: 'row' }), create('td', { textContent: what })));
  page.append(create('table', {}, ...rows));
  for (const { title, text, pictures, documents = [] } of steps) {
    const figures = pictures.map(({ file, caption, credit, link }) => create('figure', {},
      create('a', { href: `photos/${file}`, target: '_blank' }, create('img', { src: `photos/${file}`, alt: caption, loading: 'lazy' })),
      create('figcaption', {}, create('span', { textContent: `${caption}. ` }), create('a', { href: link, target: '_blank', rel: 'noopener', textContent: credit }))));
    page.append(create('section', {}, create('h3', { textContent: title }), create('p', { textContent: text }), create('div', { className: 'pictures' }, ...figures),
      create('ul', {}, ...documents.map(({ name, link }) => create('li', {}, create('a', { href: link, target: '_blank', rel: 'noopener', textContent: name }))))));
  }
}
