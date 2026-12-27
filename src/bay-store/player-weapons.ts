import * as THREE from 'three';
import { buildWeapon } from './weapon-models';
import { energyPerSecond, weaponNamed, weapons, type Weapon, type WeaponName } from './weapons';

const swingSeconds = 0.3;
/** Where each weapon is held, right of and below the eye. The BFG places itself. */
const heldAt: Record<WeaponName, [x: number, y: number, z: number]> = {
  cleaver: [0.3, -0.36, -0.6], pistol: [0.2, -0.24, -0.55], machineGun: [0.24, -0.27, -0.5], railGun: [0.26, -0.28, -0.5], bfg: [0, 0, 0], rocketLauncher: [0.27, -0.24, -0.5],
};

/** The weapons the player has collected, and the one in hand. */
export class PlayerWeapons {
  readonly group = new THREE.Group();
  collected: WeaponName[] = [];
  held: Weapon | null = null;
  energy = 100;
  private models = new Map(weapons.map(({ name }) => [name, buildWeapon(name)]));
  private charging: number | null = null;
  private untilNextShot = 0;
  private sinceShot = 1;

  constructor() {
    for (const { model } of this.models.values()) this.group.add(model);
    // At full size it hides a third of the view.
    this.models.get('rocketLauncher')!.model.scale.setScalar(0.6);
    this.reset([], null, 100);
  }

  reset(collected: WeaponName[], held: WeaponName | null, energy: number) {
    this.collected = [...collected];
    this.energy = energy;
    this.group.visible = true;
    this.hold(held && weaponNamed(held));
  }

  collect(weapon: Weapon) {
    this.collected.push(weapon.name);
    this.hold(weapon);
  }

  /** Takes the weapon with this number, from 1. Returns false when it is not collected yet or already in hand. */
  choose(number: number): boolean {
    const weapon = weapons[number - 1];
    if (!weapon || weapon === this.held || !this.collected.includes(weapon.name)) return false;
    this.hold(weapon);
    return true;
  }

  /** Takes the next collected weapon, or the one before with -1. */
  step(by: 1 | -1): boolean {
    const own = weapons.filter((w) => this.collected.includes(w.name));
    if (own.length < 2) return false;
    return this.choose(weapons.indexOf(own[(own.indexOf(this.held!) + by + own.length) % own.length]) + 1);
  }

  private hold(weapon: Weapon | null) {
    this.held = weapon;
    this.charging = null;
    // It takes a moment to bring a weapon up.
    this.untilNextShot = 0.2;
    this.sinceShot = 1;
    for (const [name, { model }] of this.models) model.visible = name === weapon?.name;
    this.pose();
  }

  /** Pulls the trigger. Returns false when the weapon cannot fire yet. */
  pullTrigger(): boolean {
    const { held } = this;
    if (!held || !this.group.visible || this.charging !== null || this.untilNextShot > 0 || this.energy < held.energyPerShot) return false;
    this.energy -= held.energyPerShot;
    this.charging = 0;
    return true;
  }

  /** Returns the weapon at the moment that it goes off. */
  update(seconds: number): Weapon | null {
    this.untilNextShot = Math.max(0, this.untilNextShot - seconds);
    this.sinceShot += seconds;
    let fired: Weapon | null = null;
    if (this.charging === null) this.energy = Math.min(100, this.energy + energyPerSecond * seconds);
    else if ((this.charging += seconds) >= this.held!.chargeSeconds) {
      fired = this.held;
      this.charging = null;
      this.untilNextShot = fired!.secondsBetweenShots;
      this.sinceShot = 0;
    }
    this.pose();
    return fired;
  }

  private pose() {
    const { held, charging, sinceShot } = this;
    if (!held) return;
    const { model, setCharge } = this.models.get(held.name)!;
    if (held.name === 'bfg') return setCharge(charging === null ? 0 : charging / held.chargeSeconds);
    const [x, y, z] = heldAt[held.name];
    model.position.set(x, y, z);
    if (held.name === 'cleaver') {
      const swing = Math.sin(Math.PI * Math.min(1, sinceShot / swingSeconds));
      model.position.x -= swing * 0.22;
      model.rotation.set(-0.15 - swing * 1.3, 0.35, swing * 0.5);
      return;
    }
    const kick = Math.max(0, 1 - sinceShot / 0.18);
    model.position.z += kick * 0.06;
    model.rotation.x = kick * 0.1;
  }
}
