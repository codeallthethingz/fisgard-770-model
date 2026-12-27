export type Phase = 'fighting' | 'cleared' | 'riding' | 'bossAssembling' | 'bossFight' | 'bossFalling' | 'wallOpen' | 'zipLine' | 'dinner';
export interface Progress {
  phase: Phase;
  isFirstFloor: boolean;
  metresWalked: number;
  radiansTurned: number;
  shotsFired: number;
  killed: number;
  left: number;
  doorsOpen: boolean;
  inCabin: boolean;
}

/** On the first floor the mannequins stay asleep until the player has walked, looked around and fired. */
export const knowsTheControls = (p: Progress) => p.metresWalked > 4 && p.radiansTurned > 1 && p.shotsFired > 0;

/** What the player should do next. The first floor explains everything; later floors only say what is new. */
export function instructionFor(p: Progress): string {
  if (p.phase === 'fighting') {
    if (!p.isFirstFloor) return '';
    if (p.metresWalked <= 4) return 'Walk with W A S D or the arrow keys. Hold Shift to run.';
    if (p.radiansTurned <= 1) return 'Move the mouse to look around.';
    if (p.shotsFired === 0) return 'This is your plasma cannon. Click, or press the space bar, to charge and fire it.';
    if (p.killed === 0) return 'Now kill a mannequin. The bar above its head shows how much it has left.';
    return `Good. Kill the other ${p.left} to unlock the elevator.`;
  }
  if (p.phase === 'cleared') {
    if (p.inCabin) return 'Look at the UP button and press the space bar.';
    if (p.doorsOpen) return 'Walk into the elevator.';
    return p.isFirstFloor
      ? 'Floor cleared. Go to the elevators in the middle of the east side, look at the green button and press the space bar. It does not fire while you look at a button.'
      : 'Floor cleared. Call the elevator with its green button.';
  }
  return {
    riding: 'Going up.',
    bossAssembling: 'Something is putting itself together.',
    bossFight: 'Kill the boss.',
    bossFalling: '',
    wallOpen: 'The boss broke through the Douglas Street wall. Go to the hole, look at the zip line handle and press the space bar.',
    zipLine: '',
    dinner: 'Dinner is served.',
  }[p.phase];
}
