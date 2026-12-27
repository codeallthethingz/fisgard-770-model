import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cannon, caughtInBlast, caughtInSweep } from './plasma-cannon';

const target = (x: number, z: number) => ({ middle: new Vector3(x, 1, z) });
const origin = new Vector3(0, 1, 0);

describe('the plasma cannon', () => {
  it('always catches what is close, and what is further off only in a straight line', () => {
    const [near, far, beyond] = [target(cannon.blastRadius - 1, 0), target(cannon.arcRadius - 1, 0), target(cannon.arcRadius + 1, 0)];
    expect(caughtInBlast(origin, [near, far, beyond], () => true)).toEqual([near, far]);
    expect(caughtInBlast(origin, [near, far, beyond], () => false)).toEqual([near]);
  });
  it('sweeps ahead of the player, not behind, and clears the space around them', () => {
    const [ahead, behind, besidePlayer] = [target(0, -10), target(0, 10), target(1, 0)];
    expect(caughtInSweep(origin, new Vector3(0, 0, -1), [ahead, behind, besidePlayer], () => true)).toEqual([ahead, besidePlayer]);
  });
});
