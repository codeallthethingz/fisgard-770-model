# 770 Fisgard Street, 3D model

A browser model of The Hudson, the former Hudson's Bay store in Victoria, BC. See it at https://codeallthethingz.github.io/fisgard-770-model/. To run it yourself, use `npm install`, then `npm run dev`. Every push to `main` is tested and published there.

Run the tests with `npm test`, or on GitHub, for the branch you have pushed, with `harness-command run-on-github "npm test"`.

- `src/building-dimensions.ts` holds every measured size. `src/apartments.ts` holds the apartment layout, most of which is estimated.
- The page's "How it was made" tab lists the sources and says what is measured and what is estimated.
- `src/bay-store/departments.ts` lists what the store sold on each floor in 1921 and 1977, from its newspaper ads. The rest of that folder draws the store and runs the mannequin game.
- `src/bay-store/mannequin-game.ts` runs the game: the floors and their difficulty are in `floor-challenges.ts`, the kinds of mannequin in `mannequin-kinds.ts`, the weapons in `weapons.ts`, the tutorial texts in `instructions.ts`. `saved-game.ts` keeps the game in the browser's local storage.
- `src/bay-store/goods` lays out what is for sale and breaks it; its models and textures in `public/goods` are packed by `scripts/store-goods/pack.mjs`, which says how to run it. `src/bay-store/light` holds the game's sun, shadows, sky, particles and picture effects.
- `src/view-link.ts` keeps what is shown (tab, floor, year, camera) in the page address, so it can be shared.
- `scripts/prepare-photos.py` and `scripts/prepare-store-photos.py` straighten the photos for the overlays.
- The photos in `public/photos` belong to the people credited on that tab. They were published without asking first; remove any photo whose owner objects.
