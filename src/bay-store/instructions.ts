export type Phase = 'fighting' | 'cleared' | 'riding' | 'bossAssembling' | 'bossFight' | 'bossFalling' | 'wallOpen' | 'zipLine' | 'dinner';
/** What the player has tried so far. */
export interface Practice { metresWalked: number; radiansTurned: number; jumps: number; shotsFired: number }
export interface Progress extends Practice {
  phase: Phase;
  isFirstFloor: boolean;
  killed: number;
  left: number;
  doorsOpen: boolean;
  inCabin: boolean;
}

/** On the first floor the mannequins stay asleep until the player has walked, looked around, jumped and fired. */
export const knowsTheControls = (p: Progress) => p.metresWalked > 4 && p.radiansTurned > 1 && p.jumps > 0 && p.shotsFired > 0;

/** What the player should do next. The first floor explains everything; later floors only say what is new. */
export function instructionFor(p: Progress): string {
  if (p.phase === 'fighting') {
    if (!p.isFirstFloor) return '';
    if (p.metresWalked <= 4) return 'Walk with W A S D or the arrow keys. Hold Shift to run.';
    if (p.radiansTurned <= 1) return 'Move the mouse to look around.';
    if (p.jumps === 0) return 'Press the space bar to jump. A jump takes you over counters, and frees you when you are stuck.';
    if (p.shotsFired === 0) return 'This is your plasma cannon. Click to charge and fire it.';
    if (p.killed === 0) return 'Now kill a mannequin. The bar above its head shows how much it has left.';
    return `Good. Kill the other ${p.left} to unlock the elevator.`;
  }
  if (p.phase === 'cleared') {
    if (p.inCabin) return 'Look at the UP button and press the space bar.';
    if (p.doorsOpen) return 'Walk into the elevator.';
    return p.isFirstFloor
      ? 'Floor cleared. Follow the arrow to the elevators, look at the green button and press the space bar.'
      : 'Floor cleared. Call the elevator with its green button.';
  }
  return {
    riding: 'Going up.',
    bossAssembling: 'Something is putting itself together.',
    bossFight: 'Kill the boss.',
    bossFalling: '',
    wallOpen: 'The boss broke through the wall. Follow the arrow to the hole, look at the zip line handle and press the space bar.',
    zipLine: '',
    dinner: '',
  }[p.phase];
}
