import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mannequinsInBoss } from './boss';
import { mannequinKinds } from './mannequin-kinds';
import { weaponNamed, weapons } from './weapons';
import { bossHealth, floorChallenges, kindsOnFloor } from './floor-challenges';
import { instructionFor, knowsTheControls, type Progress } from './instructions';
import { withoutOpening, holeCentre } from './wall-hole';
import { floorElevation } from '../building-dimensions';

const start: Progress = { phase: 'fighting', isFirstFloor: true, metresWalked: 0, radiansTurned: 0, jumps: 0, shotsFired: 0, weaponChanges: 0, collected: [], weaponToFind: weaponNamed('cleaver'), killed: 0, left: 8, doorsOpen: false, inCabin: false };

describe('floorChallenges', () => {
  it('starts on the main floor and gets harder on every floor', () => {
    expect(floorChallenges.map((c) => c.floor)).toEqual([1, 2, 3, 4, 5]);
    for (let i = 1; i < floorChallenges.length; i++) {
      const [below, above] = [floorChallenges[i - 1], floorChallenges[i]];
      expect(kindsOnFloor(above).length).toBeGreaterThan(kindsOnFloor(below).length);
      const toughest = (floor: typeof above) => kindsOnFloor(floor).reduce((sum, kind) => sum + mannequinKinds[kind].health, 0);
      expect(toughest(above)).toBeGreaterThan(toughest(below));
      expect(above.mannequins.plain).toBeGreaterThan(0);
      expect(above.speed).toBeGreaterThan(below.speed);
    }
  });
  it('leaves enough bodies on the last floor to build the boss, which takes 15 shots', () => {
    expect(kindsOnFloor(floorChallenges.at(-1)!).length).toBeGreaterThanOrEqual(mannequinsInBoss);
    for (const name of ['railGun', 'bfg', 'rocketLauncher'] as const) expect(bossHealth / weaponNamed(name).damage).toBe(15);
  });
});

describe('the tutorial', () => {
  it('explains walking, looking, jumping, the weapons, killing and the elevator in turn', () => {
    const steps: [Partial<Progress>, RegExp][] = [
      [{}, /walk/i], [{ metresWalked: 5 }, /look around/i], [{ radiansTurned: 2 }, /jump/i], [{ jumps: 1 }, /pick up the cleaver/i], [{ collected: ['cleaver'] }, /swing/i], [{ shotsFired: 1 }, /kill a mannequin/i],
      [{ killed: 1, left: 7 }, /pistol/], [{ collected: ['cleaver', 'pistol'] }, /number keys/], [{ weaponChanges: 1 }, /other 7/], [{ phase: 'cleared', left: 0 }, /green button/], [{ doorsOpen: true }, /walk into/i], [{ inCabin: true }, /UP button/],
    ];
    let progress = start;
    for (const [change, text] of steps) expect(instructionFor((progress = { ...progress, ...change }))).toMatch(text);
  });
  it('keeps the mannequins asleep until the player has walked, looked, jumped and swung the cleaver', () => {
    expect(knowsTheControls({ ...start, metresWalked: 5, radiansTurned: 2, shotsFired: 1 })).toBe(false);
    expect(knowsTheControls({ ...start, metresWalked: 5, radiansTurned: 2, jumps: 1, shotsFired: 1, collected: ['cleaver'] })).toBe(true);
  });
  it('is not repeated on later floors, which only name their weapon and the kinds of mannequin', () => {
    const later: Progress = { ...start, isFirstFloor: false, weaponToFind: weaponNamed('railGun') };
    expect(instructionFor(later)).toMatch(/rail gun.*Purple/);
    expect(instructionFor({ ...later, weaponToFind: null, killed: 1 })).toBe('');
    expect(instructionFor({ ...later, left: 0 })).toMatch(/pick up the rail gun/i);
  });
});

it('gives out the six weapons in the order of the number keys, at least one on every floor', () => {
  const found = weapons.map((w) => w.challenge);
  expect(found).toEqual([...found].sort());
  expect(new Set(found).size).toBe(floorChallenges.length);
});

it('cuts only the shapes inside the hole out of the wall', () => {
  const triangle = (south: number) => [0, 1, 2].flatMap((i) => [0.1, floorElevation[4] + 1 + i / 10, south + i / 10]);
  const wall = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...triangle(holeCentre.south), ...triangle(holeCentre.south + 20)], 3));
  const cut = withoutOpening(wall, 3).getAttribute('position');
  expect(cut.count).toBe(3);
  expect(cut.getZ(0)).toBeCloseTo(holeCentre.south + 20);
});
