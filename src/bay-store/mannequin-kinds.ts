/** The colour of a mannequin tells how much it takes and how it fights. */
export type KindName = 'plain' | 'tough' | 'clever' | 'toughAndClever' | 'machete';
/** How one jumps out of the player's aim: how fast, for how long, how long it rests between two jumps, how far off it does so, and how near to it the aim has to be, in metres. */
export interface Dodge { metresPerSecond: number; seconds: number; rest: number; within: number; aimWithin: number }
export interface MannequinKind { colour: number; health: number; speed: number; /** What the player loses at each blow. */ blow: number; /** Those that dodge also come round behind the player. */ dodge: Dodge | null; hasMachete?: boolean }
const sideStep: Dodge = { metresPerSecond: 4.5, seconds: 0.35, rest: 1.1, within: 20, aimWithin: 0.5 };
export const mannequinKinds: Record<KindName, MannequinKind> = {
  plain: { colour: 0xf3ead9, health: 60, speed: 1, blow: 5, dodge: null },
  tough: { colour: 0x2f78cf, health: 200, speed: 0.9, blow: 5, dodge: null },
  clever: { colour: 0x9b4fd0, health: 100, speed: 1.25, blow: 5, dodge: sideStep },
  toughAndClever: { colour: 0x24262b, health: 300, speed: 1.15, blow: 5, dodge: sideStep },
  machete: { colour: 0x24262b, health: 100, speed: 1.4, blow: 12, dodge: { metresPerSecond: 7.5, seconds: 0.28, rest: 0.4, within: 30, aimWithin: 0.9 }, hasMachete: true },
};
export const kindsExplained = 'Blue ones take more hits. Purple ones dodge and come up behind you. Black ones do both.';
