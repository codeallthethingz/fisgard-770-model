import type { Point } from '../building-dimensions';

export type WeaponName = 'cleaver' | 'pistol' | 'machineGun' | 'railGun' | 'bfg' | 'rocketLauncher';
export interface Weapon {
  name: WeaponName;
  label: string;
  damage: number;
  secondsBetweenShots: number;
  energyPerShot: number;
  /** Time between the click and the shot. */
  chargeSeconds: number;
  /** Goes on firing while the mouse button is held. */
  automatic: boolean;
  /** Blows a mannequin to pieces when it kills. The others make it fall over. */
  bursts: boolean;
  /** The fight it is found in, counted from the main floor, and where about it lies. */
  challenge: number;
  place: Point;
}

/** In the order of the number keys 1 to 6. */
export const weapons: Weapon[] = [
  { name: 'cleaver', label: 'Cleaver', damage: 35, secondsBetweenShots: 0.45, energyPerShot: 0, chargeSeconds: 0, automatic: false, bursts: false, challenge: 0, place: [37, 37] },
  { name: 'pistol', label: 'Pistol', damage: 30, secondsBetweenShots: 0.3, energyPerShot: 4, chargeSeconds: 0, automatic: false, bursts: false, challenge: 0, place: [25, 37] },
  { name: 'machineGun', label: 'Machine gun', damage: 14, secondsBetweenShots: 0.1, energyPerShot: 2.5, chargeSeconds: 0, automatic: true, bursts: true, challenge: 1, place: [43, 25] },
  { name: 'railGun', label: 'Rail gun', damage: 100, secondsBetweenShots: 1, energyPerShot: 16, chargeSeconds: 0.25, automatic: false, bursts: true, challenge: 2, place: [30, 49] },
  { name: 'bfg', label: 'BFG', damage: 100, secondsBetweenShots: 0.1, energyPerShot: 25, chargeSeconds: 0.75, automatic: false, bursts: true, challenge: 4, place: [30, 49] },
  { name: 'rocketLauncher', label: 'Rocket launcher', damage: 100, secondsBetweenShots: 0.8, energyPerShot: 18, chargeSeconds: 0, automatic: false, bursts: true, challenge: 3, place: [30, 25] },
];
export const energyPerSecond = 14;
export const weaponNamed = (name: WeaponName) => weapons.find((w) => w.name === name)!;
