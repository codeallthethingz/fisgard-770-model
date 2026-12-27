/** The colour of a mannequin tells how much it takes and how it fights. */
export type KindName = 'plain' | 'tough' | 'clever' | 'toughAndClever';
export interface MannequinKind { colour: number; health: number; speed: number; /** Steps out of your aim and comes round behind you. */ clever: boolean }
export const mannequinKinds: Record<KindName, MannequinKind> = {
  plain: { colour: 0xf3ead9, health: 60, speed: 1, clever: false },
  tough: { colour: 0x2f78cf, health: 200, speed: 0.9, clever: false },
  clever: { colour: 0x9b4fd0, health: 100, speed: 1.25, clever: true },
  toughAndClever: { colour: 0x24262b, health: 300, speed: 1.15, clever: true },
};
export const kindsExplained = 'Blue ones take more hits. Purple ones dodge and come up behind you. Black ones do both.';
