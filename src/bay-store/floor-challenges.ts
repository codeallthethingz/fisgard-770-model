/** The floors in the order they are fought, by their place in `storeFloors`. The way up starts on the main floor. */
export interface FloorChallenge { floor: number; mannequins: number; hitsToKill: number; speed: number }
export const floorChallenges: FloorChallenge[] = [
  { floor: 1, mannequins: 8, hitsToKill: 2, speed: 0.8 },
  { floor: 2, mannequins: 10, hitsToKill: 2, speed: 0.9 },
  { floor: 3, mannequins: 18, hitsToKill: 3, speed: 1 },
  { floor: 4, mannequins: 24, hitsToKill: 3, speed: 1.1 },
  { floor: 5, mannequins: 30, hitsToKill: 4, speed: 1.2 },
];
export const bossHitsToKill = 15;
