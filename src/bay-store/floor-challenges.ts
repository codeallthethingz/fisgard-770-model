import type { KindName } from './mannequin-kinds';

/** The floors in the order they are fought, by their place in `storeFloors`. The way up starts on the main floor. */
export interface FloorChallenge { floor: number; mannequins: Record<KindName, number>; speed: number }
export const floorChallenges: FloorChallenge[] = [
  { floor: 1, mannequins: { plain: 7, tough: 1, clever: 0, toughAndClever: 0 }, speed: 0.8 },
  { floor: 2, mannequins: { plain: 6, tough: 2, clever: 2, toughAndClever: 0 }, speed: 0.9 },
  { floor: 3, mannequins: { plain: 9, tough: 4, clever: 4, toughAndClever: 1 }, speed: 1 },
  { floor: 4, mannequins: { plain: 10, tough: 6, clever: 5, toughAndClever: 3 }, speed: 1.1 },
  { floor: 5, mannequins: { plain: 10, tough: 8, clever: 7, toughAndClever: 5 }, speed: 1.2 },
];
/** One entry for each mannequin of a floor. */
export const kindsOnFloor = ({ mannequins }: FloorChallenge) => (Object.entries(mannequins) as [KindName, number][]).flatMap(([kind, count]) => Array<KindName>(count).fill(kind));
/** 15 shots of the rail gun, the BFG or the rocket launcher, which do 100 each. */
export const bossHealth = 1500;
/** What blows off the boss once its damage reaches `atDamage`: the numbers of the mannequins it is built from, see `slots` in boss.ts. */
export const bossLosses: { atDamage: number; slots: number[]; makesItLimp?: boolean }[] = [
  { atDamage: 400, slots: [9, 10] }, // the left arm
  { atDamage: 700, slots: [5] }, // a piece of the trunk
  { atDamage: 1000, slots: [2], makesItLimp: true }, // half of the right leg
  { atDamage: 1300, slots: [7, 8] }, // two more pieces of the trunk
];
