import * as THREE from 'three';
import { outline } from '../building-dimensions';
import { wallPhoto, type OverlayPhoto } from '../photo-overlay';
import type { StoreYear } from './departments';

const height: [number, number] = [16.5, 42.3];
const douglas = (file: string) => wallPhoto(file, new THREE.Vector3(-1, 0, 0), 0, [-0.5, 1.2], [0, outline.south], height);

/** The pictures nearest in time to each year, and the fronts they show. */
export const storePhotos: Record<StoreYear, { note: string; photos: OverlayPhoto[] }> = {
  1921: {
    note: 'From the magazine cover of October 1921. It shows Douglas and the first five bays of Fisgard; the other three were built in 1939.',
    photos: [
      douglas('douglas-1921-straightened.webp'),
      wallPhoto('fisgard-1921-straightened.webp', new THREE.Vector3(0, 0, 1), outline.south, [-0.5, 1.2], [0, outline.east], height),
    ],
  },
  1977: {
    note: 'From a photo of 20 May 1959, the closest to 1977 that was found. It shows Douglas and Herald.',
    photos: [
      douglas('douglas-1959-straightened.webp'),
      wallPhoto('herald-1959-straightened.webp', new THREE.Vector3(0, 0, -1), 0, [-0.5, 1.2], [0, outline.east], height),
    ],
  },
};
