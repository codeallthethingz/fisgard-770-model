import { Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Point } from '../building-dimensions';
import { PlayerWeapons } from './player-weapons';
import type { BuiltFloor } from './store-floors';
import { WeaponFire } from './weapon-fire';
import { weaponNamed, type WeaponName } from './weapons';

const room = { floor: { extent: { west: 0, east: 20, north: 0, south: 20 }, elevation: 0, ceiling: 4 }, obstacles: [{ west: 9, east: 11, north: 4, south: 5 }] } as unknown as BuiltFloor;
const target = (east: number, south: number) => ({ place: [east, south] as Point, middle: new Vector3(east, 1.1, south), radius: 0.3, height: 1.85 });
const eye = new Vector3(10, 1.65, 15);
const ahead = new Vector3(0, 0, -1);
const [close, near, far, beside] = [target(10, 13.6), target(10, 10), target(10, 7), target(13, 10)];
const targets = [close, near, far, beside];
const shoot = (name: WeaponName, at: ReturnType<typeof target>[]) => new WeaponFire(new Object3D()).shoot(weaponNamed(name), { built: room, targets: at, eye, ahead });

describe('WeaponFire', () => {
  it('chops only what is within arm’s reach', () => expect(shoot('cleaver', targets)!.caught).toEqual([close]));
  it('stops a bullet at the first target', () => expect(shoot('pistol', [far, near, beside])!.caught).toEqual([near]));
  it('sends the rail gun’s shot through everything in line', () => expect(shoot('railGun', targets)!.caught).toEqual([close, near, far]));
  it('bursts a rocket on the first target and catches those around it', () => {
    const fire = new WeaponFire(new Object3D());
    const aim = { built: room, targets: [near, far, beside], eye, ahead };
    expect(fire.shoot(weaponNamed('rocketLauncher'), aim)).toBeNull();
    const caught: unknown[] = [];
    for (let i = 0; i < 60; i++) fire.update(1 / 60, aim, (hit) => caught.push(...hit.caught));
    expect(caught).toEqual([near, far, beside]);
  });
});

describe('PlayerWeapons', () => {
  const armed = () => {
    const carried = new PlayerWeapons();
    for (const name of ['cleaver', 'machineGun'] as const) carried.collect(weaponNamed(name));
    return carried;
  };
  it('changes only to a weapon that is collected', () => {
    const carried = armed();
    expect(carried.choose(2)).toBe(false);
    expect(carried.choose(1)).toBe(true);
    expect(carried.step(1) && carried.held?.name).toBe('machineGun');
    expect(carried.step(1) && carried.held?.name).toBe('cleaver');
  });
  it('fires no faster than the weapon allows, and stops when the energy is gone', () => {
    const carried = armed();
    let shots = 0;
    for (let i = 0; i < 600; i++) {
      carried.pullTrigger();
      if (carried.update(1 / 60)) shots++;
    }
    expect(shots).toBeGreaterThan(60);
    expect(shots).toBeLessThan(100);
  });
});
