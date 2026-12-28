import type { Step } from '../how-it-was-made';

const archive = (item: string) => `https://archive.org/details/${item}`;
const magazine1921 = { credit: 'The Beaver, October 1921', link: archive('sim_canadas-history_1921-10_2_1') };
const magazine1932 = { credit: 'The Beaver, June 1932', link: archive('sim_canadas-history_1932-06_1') };
const cityArchives = { credit: 'City of Victoria Archives, M07644, as shown by Storeys', link: 'https://storeys.com/hudson-bay-buildings-architectural-icons/' };
const colonist = (date: string, item: string) => ({ credit: `Daily Colonist, ${date}`, link: archive(item) });
const photograph = (file: string, name: string) => ({ name, link: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}` });
const thisGame = { credit: 'Picture from the game' };

/** The parts of "How it was made" about the old store and the game. */
export const storeSteps: Step[] = [
  {
    title: 'The Bay store',
    text: 'The departments come from the articles below. Invented: where each department stood on its floor, the shape of the counters and racks, the elevators and the lower floor’s depth. The mezzanine is too deep: the 1932 article gives 220 by 22 feet, while the model’s is about 60 feet deep, to leave room for the elevators and the game. The street fronts are today’s, including the part of the building added in 1939. The photo overlay uses the magazine’s cover for 1921 and a photo from 20 May 1959 for 1977, as none from the 1970s was found. Choose a floor with the overlay on to see photos of the inside, from 1932; none was found for 1977.',
    pictures: [
      { file: 'store-1921.jpg', caption: 'The new store on the company magazine’s cover, seen from Douglas and Fisgard. The printers retouched it', ...magazine1921 },
      { file: 'store-1959.jpg', caption: 'The store on 20 May 1959, seen from Douglas and Herald', ...cityArchives },
      { file: 'store-1932-main-floor.webp', caption: 'Main floor. The mezzanine’s railing is at the right', ...magazine1932 },
      { file: 'store-1932-dining-room.webp', caption: 'Dining room on the fourth floor', ...magazine1932 },
      { file: 'store-1932-meat-and-provisions.webp', caption: 'Meat and provisions on the lower main floor', ...magazine1932 },
    ],
    documents: [{ name: 'Canada’s Historic Places, on the 1939 extension', link: 'https://www.historicplaces.ca/en/rep-reg/place-lieu.aspx?id=1488&pid=0' }],
  },
  {
    title: 'The articles, and what each was used for',
    text: 'The store’s newspaper ads print the floor under each item, so reading them item by item gives a list of what was sold where. Click a page to read it.',
    pictures: [
      { file: 'articles/1921-09-18-directory.webp', caption: 'Opening ad with the store directory, the list of departments by floor. Used to check which floor every 1921 department was on', ...colonist('18 September 1921', 'dailycolonist0921uvic_14') },
      { file: 'articles/1921-09-18-opening.webp', caption: 'Opening ad. Used for the orchestra on the mezzanine, and afternoon tea in the Victorian Restaurant on the fourth floor', ...colonist('18 September 1921', 'dailycolonist0921uvic_14') },
      { file: 'articles/1921-09-28.webp', caption: 'Used for the raincoats, stoves, dinner sets, scarves and ribbons', ...colonist('28 September 1921', 'dailycolonist0921uvic_22') },
      { file: 'articles/1921-09-29.webp', caption: 'Used for the 50-cent lunch, the notions counter, apples and Oriental rugs', ...colonist('29 September 1921', 'dailycolonist0921uvic_23') },
      { file: 'articles/1921-10-01.webp', caption: 'Used for the coats, suits, dresses and skirts on the second floor', ...colonist('1 October 1921', 'dailycolonist0921uvic_25') },
      { file: 'articles/1921-10-11.webp', caption: 'Used for the tea and coffee, kid gloves, ribbons and furniture', ...colonist('11 October 1921', 'dailycolonist0921uvic_33') },
      { file: 'articles/1921-10-12.webp', caption: 'Used for the groceries, soaps, ranges, aprons and scarves', ...colonist('12 October 1921', 'dailycolonist0921uvic_34') },
      { file: 'articles/beaver-1921.webp', caption: 'Report on the opening. Used for the opening date and the restaurant', ...magazine1921 },
      { file: 'articles/beaver-1932-photos.webp', caption: 'Used for the three photos of the inside', ...magazine1932 },
      { file: 'articles/beaver-1932-text.webp', caption: 'A walk through the store, floor by floor. Used to check the floors and the mezzanine’s size', ...magazine1932 },
      { file: 'articles/1977-03-25.webp', caption: 'Bay Day ad. Used for most of the 1977 departments, such as Baymart, housewares and jewellery', ...colonist('25 March 1977', 'dailycolonist19770325') },
      { file: 'articles/1977-03-31.webp', caption: 'Used for books, The Gallery’s art supplies and Baymart’s jeans', ...colonist('31 March 1977', 'dailycolonist19770331') },
    ],
  },
  {
    title: 'The mannequin game',
    text: 'The game runs in the same 3D model as the Bay store tab, so you fight between the counters of the year you chose. The floors are divided into half-metre squares; four times a second the game works out the shortest way to you from every square, and the mannequins follow it. A mannequin’s colour shows its kind: white ones are plain, blue ones take more hits, purple ones step out of your aim and walk to a spot behind you, and black ones do both. When the last floor is cleared, twenty more black ones rush out of the three elevators with machetes, while the boss puts itself together from the ones you knocked down. Those with machetes hit harder and jump aside more often and faster, and they fall when the boss does. There are six weapons to collect. The BFG is modelled on the one from Doom: it charges, then fires a slow ball of plasma that also hits what is near its path, and its blast is shown in slow motion. The machine gun and everything above it blow a mannequin into its ten parts, which fly apart and stay where they land. You can shoot what lies on the floor too: the cleaver chops off a part, the pistol flips one away, the machine gun kicks them up, the rail gun shatters them, and rockets and the BFG throw everything about. Everything on sale, and the counters it stands on, can be shot to pieces, and stays broken. Bullets leave holes in the walls, and rockets leave soot. The boss carries a rail gun and has to be taken apart in order: the arm without the gun, the arm with it, one leg, and the head. Through the misted windows you see a small, blurred copy of the harbour picture described below. All sounds, groans included, are made by the browser as they play, except the woman who announces each floor: her voice is computer-made, recorded with the open voice model ZONOS3-Mini, with its voice Imogen. The game is saved in your browser every second. The figures are jointed shop mannequins built from simple shapes. The elevators, the boss, the zip line, the pier and the dinner are invented.',
    pictures: [
      { file: 'game-main-floor.webp', caption: 'The main floor, where the game explains itself', ...thisGame },
      { file: 'game-weapons.webp', caption: 'The restaurant just after a rocket has hit a table', ...thisGame },
      { file: 'game-elevator.webp', caption: 'The elevator arriving, with the announcement of what the floor sells', ...thisGame },
      { file: 'game-boss.webp', caption: 'The boss, made of other mannequins, and those with machetes', ...thisGame },
      { file: 'game-dinner.webp', caption: 'Dinner on the pier', ...thisGame },
    ],
    documents: [{ name: 'ZONOS3-Mini, the voice model', link: 'https://huggingface.co/Zyphra/ZONOS3-Mini' }],
  },
  {
    title: 'The goods and the light in the game',
    text: 'Most of the furniture, crockery, tools and other goods are scans of real things from the free library Poly Haven, made simpler so that a phone can draw a whole floor of them. Clothes, parcels, cloth and whatever the library lacks were made for the game. None of them is a real Hudson’s Bay product. The light is a low evening sun through the windows, and lamps on the ceiling. The corners and the gaps between things are darkened, shadows get softer further from what casts them, and dust shows the sunbeams. Wax, cloth and the mannequins let some light through. The view blurs at its edges when you run, and the colours are shifted slightly, as in a film. Phones get a lighter version of all this.',
    pictures: [],
    documents: [
      { name: 'Poly Haven, source of the scanned goods, woods, fabrics and evening sky', link: 'https://polyhaven.com' },
      { name: 'Its licence, CC0', link: 'https://polyhaven.com/license' },
    ],
  },
  {
    title: 'The harbour under the zip line',
    text: 'The waterfront is seven photographs from Wikimedia Commons, cropped, matched in colour and joined into one ring round the water. They were taken from different places, so this is not the view from the store, and the buildings do not stand in their true directions. The upper sky is an eighth photograph, “Evening Road 01” from Poly Haven. The moving water and its reflections, the boats, the float plane, the pier and its lamps are drawn by the program. The joined picture may be reused under the licence CC BY-SA 4.0, with the names of the photographers below.',
    pictures: [{ file: 'game-harbour.webp', caption: 'The harbour from the zip line', credit: 'Picture from the game, with the photographs below' }],
    documents: [
      photograph('The Empress and Inner Harbour, Victoria, southwest view 20240827 2.jpg', 'The Empress and Inner Harbour, by DXR, CC BY-SA 4.0'),
      photograph('2009-0605-Victoria-Harbor-PAN.JPG', 'Parliament Buildings and marina, by Bobak Ha’Eri, CC BY 3.0'),
      photograph('Vancouver island harbour (44723066481).jpg', 'Ferry terminal, by dronepicr, CC BY 2.0'),
      photograph('Fisherman\'s Wharf, Victoria, southeast view 20240827 1.jpg', 'Fisherman’s Wharf, by DXR, CC BY-SA 4.0'),
      photograph('Seaplane starting Victoria Vancouver island (44723928881).jpg', 'Songhees, by dronepicr, CC BY 2.0'),
      photograph('2025-05-21 03 OCEAN STEVNS - IMO 9224960 – Victoria Harbour BC CAN.jpg', 'Johnson Street Bridge, by Gordon Leggett, CC BY 4.0'),
      photograph('Wharf St waterfront, Victoria, southwest view 20240827 1.jpg', 'Wharf Street, by DXR, CC BY-SA 4.0'),
      { name: 'Licence CC BY-SA 4.0', link: 'https://creativecommons.org/licenses/by-sa/4.0/' },
      { name: 'Licence CC BY 4.0', link: 'https://creativecommons.org/licenses/by/4.0/' },
      { name: 'Licence CC BY 3.0', link: 'https://creativecommons.org/licenses/by/3.0/' },
      { name: 'Licence CC BY 2.0', link: 'https://creativecommons.org/licenses/by/2.0/' },
    ],
  },
];
