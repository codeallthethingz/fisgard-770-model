import type { BossLimb } from './floor-challenges';
import { kindsExplained } from './mannequin-kinds';
import type { Weapon, WeaponName } from './weapons';

export type Phase = 'fighting' | 'cleared' | 'riding' | 'macheteWave' | 'bossAssembling' | 'bossFight' | 'bossFalling' | 'wallOpen' | 'zipLine' | 'dinner';
/** What the player has tried so far. */
export interface Practice { metresWalked: number; radiansTurned: number; jumps: number; shotsFired: number; weaponChanges: number }
export interface Progress extends Practice {
  phase: Phase;
  /** Collected in this game or a floor below. */
  collected: WeaponName[];
  /** Still lying on this floor. */
  weaponToFind: Weapon | null;
  isFirstFloor: boolean;
  killed: number;
  left: number;
  doorsOpen: boolean;
  inCabin: boolean;
  /** What has to be shot off the boss next. */
  bossLimb?: BossLimb | null;
}

/** On the first floor the mannequins stay asleep until the player has walked, looked around, jumped and fired. */
export const knowsTheControls = (p: Progress) => p.metresWalked > 4 && p.radiansTurned > 1 && p.jumps > 0 && p.shotsFired > 0 && p.collected.includes('cleaver');

const bossSteps: Record<BossLimb, string> = {
  bareArm: 'Shoot off the arm without the rail gun. Only the limb with the coloured bar can be harmed. Step aside when the blue beam points at you.',
  gunArm: 'Now shoot off the arm with the rail gun.',
  leg: 'Now shoot off the leg with the coloured bar.',
  head: 'Now the head.',
};

function onLaterFloor({ left, killed, weaponToFind }: Progress): string {
  if (!weaponToFind) return killed === 0 ? kindsExplained : '';
  const found = `the ${weaponToFind.label === 'BFG' ? 'BFG' : weaponToFind.label.toLowerCase()}`;
  return left ? `Find ${found}: it lies in a green light. ${killed === 0 ? kindsExplained : ''}`.trim() : `Pick up ${found} to finish this floor.`;
}

/** What the player should do next. The first floor explains everything; later floors only say what is new. */
export function instructionFor(p: Progress, touch = false): string {
  const use = touch ? 'tap Use' : 'press the space bar';
  if (p.phase === 'fighting') {
    if (!p.isFirstFloor) return onLaterFloor(p);
    if (p.metresWalked <= 4) return touch ? 'Walk with your left thumb: put it on the left of the screen and push. Push further to run.' : 'Walk with W A S D or the arrow keys. Hold Shift to run.';
    if (p.radiansTurned <= 1) return touch ? 'Drag on the right of the screen to look around.' : 'Move the mouse to look around.';
    if (p.jumps === 0) return `${touch ? 'Tap Jump.' : 'Press the space bar to jump.'} A jump takes you over counters, and frees you when you are stuck.`;
    if (!p.collected.includes('cleaver')) return 'Follow the arrow and walk into the green light to pick up the cleaver.';
    if (p.shotsFired === 0) return touch ? 'Tap Fire to swing the cleaver.' : 'Click to swing the cleaver.';
    if (p.killed === 0) return 'Now kill a mannequin: let it come close, and chop. The bar above its head shows how much it has left.';
    if (!p.collected.includes('pistol')) return 'Good. Now follow the arrow to the pistol.';
    if (p.weaponChanges === 0) return touch ? 'Tap a weapon’s number to change to it.' : 'The number keys change weapons: press 1 for the cleaver and 2 for the pistol. The mouse wheel does too.';
    return `Kill the other ${p.left} to unlock the elevator.`;
  }
  if (p.phase === 'cleared') {
    if (p.inCabin) return `Look at the UP button and ${use}.`;
    if (p.doorsOpen) return 'Walk into the elevator.';
    return p.isFirstFloor
      ? `Floor cleared. Follow the arrow to the elevators, look at the green button and ${use}.`
      : 'Floor cleared. Call the elevator with its green button.';
  }
  return {
    riding: 'Going up.',
    bossAssembling: 'Something is putting itself together.',
    macheteWave: 'The elevators are full of mannequins with machetes. They hit harder, and jump aside when you aim at them.',
    bossFight: p.bossLimb ? bossSteps[p.bossLimb] : '',
    bossFalling: '',
    wallOpen: `The boss broke through the wall. Go to the hole, look at the zip line handle and ${use}.`,
    zipLine: '',
    dinner: '',
  }[p.phase];
}
