import type { KindName } from './mannequin-kinds';

/** The floors in the order they are fought, by their place in `storeFloors`. The way up starts on the main floor. */
export interface FloorChallenge { floor: number; mannequins: Record<Exclude<KindName, 'machete'>, number>; speed: number }
export const floorChallenges: FloorChallenge[] = [
  { floor: 1, mannequins: { plain: 7, tough: 1, clever: 0, toughAndClever: 0 }, speed: 0.8 },
  { floor: 2, mannequins: { plain: 6, tough: 2, clever: 2, toughAndClever: 0 }, speed: 0.9 },
  { floor: 3, mannequins: { plain: 9, tough: 4, clever: 4, toughAndClever: 1 }, speed: 1 },
  { floor: 4, mannequins: { plain: 10, tough: 6, clever: 5, toughAndClever: 3 }, speed: 1.1 },
  { floor: 5, mannequins: { plain: 10, tough: 8, clever: 7, toughAndClever: 5 }, speed: 1.2 },
];
/** One entry for each mannequin of a floor. */
export const kindsOnFloor = ({ mannequins }: FloorChallenge) => (Object.entries(mannequins) as [KindName, number][]).flatMap(([kind, count]) => Array<KindName>(count).fill(kind));
/** They come out of the elevators once the last floor is cleared. */
export const macheteMannequins = 20;
/** The limbs of the boss in the order that they have to be shot off, and the mannequins each is made of: see `slots` in boss.ts. */
export type BossLimb = 'bareArm' | 'gunArm' | 'leg' | 'head';
export const bossLimbs: { limb: BossLimb; health: number; slots: number[] }[] = [
  { limb: 'bareArm', health: 300, slots: [9, 10] },
  { limb: 'gunArm', health: 400, slots: [11, 12] },
  { limb: 'leg', health: 400, slots: [2, 3] },
  { limb: 'head', health: 400, slots: [13] },
];
/** 15 shots of the rail gun, the BFG or the rocket launcher, which do 100 each. */
export const bossHealth = bossLimbs.reduce((sum, { health }) => sum + health, 0);
