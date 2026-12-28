import * as THREE from 'three';
import type { FloorDisplays, GoodsHit } from './goods/floor-displays';
import { stopsBullets } from './goods/goods-nature';
import { alongLine, hasClearLine, isSolid, touches, withinSwing, type Surroundings, type Target } from './line-of-fire';
import { cannon, caughtInBlast, caughtInSweep, PlasmaBall, PlasmaBlast } from './plasma-cannon';
import { buildRocket, rocket } from './rocket';
import { explosion, shotStreak, splinters, type Effect } from './shot-effects';
import type { Weapon } from './weapons';

/** Who holds the weapon and what is in front of it. */
export interface Aim<T extends Target> { built: Surroundings; displays?: FloorDisplays; targets: T[]; eye: THREE.Vector3; ahead: THREE.Vector3 }
export interface Hit<T> { caught: T[]; /** What it struck in the shop, nearest first. */ goods: GoodsHit[]; from: THREE.Vector3; weapon: Weapon; /** Whether it struck with a bang. */ blast: boolean; /** The way of a bullet. */ line?: { direction: THREE.Vector3; end: THREE.Vector3 } }
interface Projectile { mesh: THREE.Object3D; weapon: Weapon; radius: number; speed: number; direction: THREE.Vector3; flicker(): void }

/** The shots, rockets, balls of plasma and blasts in the air on one floor. */
export class WeaponFire {
  private projectiles: Projectile[] = [];
  private effects: Effect[] = [];
  constructor(private building: THREE.Object3D) {}

  /** Fires, and returns what is struck at once. Rockets and plasma strike later, in `update`. */
  shoot<T extends Target>(weapon: Weapon, { built, displays, targets, eye, ahead }: Aim<T>): Hit<T> | null {
    const { name } = weapon;
    const hit = (caught: T[], goods: GoodsHit[] = []): Hit<T> => ({ caught, goods, from: eye.clone(), weapon, blast: false });
    if (name === 'cleaver') return hit(withinSwing(eye, ahead, targets), displays?.inSwing(eye, ahead));
    if (name === 'bfg' || name === 'rocketLauncher') {
      this.launch(weapon, eye, ahead);
      return null;
    }
    const spread = name === 'machineGun' ? 0.025 : 0;
    const direction = ahead.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread)).normalize();
    const piercing = name === 'railGun';
    const inTheWay = displays?.along(eye, direction, 90, piercing) ?? [];
    const stoppedBy = piercing ? undefined : inTheWay.find(({ item }) => stopsBullets(item));
    const { struck, end } = alongLine(built, eye, direction, targets, piercing, stoppedBy?.distance);
    const far = end.distanceTo(eye) + 0.1;
    const right = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0)).normalize();
    const muzzle = eye.clone().addScaledVector(ahead, 0.8).addScaledVector(right, 0.2).add(new THREE.Vector3(0, -0.17, 0));
    this.show(name === 'railGun' ? shotStreak(muzzle, end, 0x59c8ff, 0.045, 0.6) : shotStreak(muzzle, end, 0xffd27a, 0.012, 0.08));
    return { ...hit(struck, inTheWay.filter(({ distance }) => distance < far)), line: { direction, end } };
  }

  private launch(weapon: Weapon, eye: THREE.Vector3, ahead: THREE.Vector3) {
    const start = eye.clone().addScaledVector(ahead, 0.6).add(new THREE.Vector3(0, -0.15, 0));
    let projectile: Projectile;
    if (weapon.name === 'bfg') {
      const ball = new PlasmaBall();
      projectile = { mesh: ball.mesh, flicker: () => ball.flicker(), weapon, radius: cannon.ballRadius, speed: cannon.ballSpeed, direction: ahead.clone() };
    } else {
      const { mesh, flame } = buildRocket();
      projectile = { mesh, flicker: () => flame.scale.setScalar(0.7 + Math.random() * 0.6), weapon, radius: rocket.radius, speed: rocket.speed, direction: ahead.clone() };
    }
    projectile.mesh.position.copy(start);
    projectile.mesh.lookAt(start.clone().add(ahead));
    this.projectiles.push(projectile);
    this.building.add(projectile.mesh);
  }

  /** Moves everything on, and calls `strike` with whatever each burst catches. */
  update<T extends Target>(seconds: number, aim: Aim<T>, strike: (hit: Hit<T>) => void) {
    this.projectiles = this.projectiles.filter((projectile) => {
      if (!this.fly(projectile, seconds, aim)) return true;
      this.building.remove(projectile.mesh);
      strike({ caught: this.burst(projectile, aim), goods: [], from: projectile.mesh.position, weapon: projectile.weapon, blast: true });
      return false;
    });
    this.effects = this.effects.filter((effect) => {
      if (effect.fade(seconds)) return true;
      this.building.remove(effect.mesh);
      effect.dispose();
      return false;
    });
  }

  /** Moves in short steps and returns true when it has struck something. */
  private fly<T extends Target>({ mesh, radius, speed, direction, flicker }: Projectile, seconds: number, { built, displays, targets }: Aim<T>): boolean {
    const steps = Math.ceil((seconds * speed) / 0.15);
    const step = (seconds * speed) / steps;
    for (let i = 0; i < steps; i++) {
      if (displays?.along(mesh.position, direction, step + radius).length) return true;
      mesh.position.addScaledVector(direction, step);
      if (isSolid(built, mesh.position) || targets.some((t) => touches(t, mesh.position, built.floor.elevation, radius))) return true;
    }
    flicker();
    return false;
  }

  private burst<T extends Target>({ mesh, weapon }: Projectile, { built, targets, eye, ahead }: Aim<T>): T[] {
    const at = mesh.position;
    const canReach = (from: THREE.Vector3, to: THREE.Vector3) => hasClearLine(built, from, to);
    if (weapon.name === 'rocketLauncher') {
      this.show(explosion(at, rocket.blastRadius));
      return targets.filter((t) => Math.hypot(t.place[0] - at.x, t.place[1] - at.z) < rocket.blastRadius + t.radius && canReach(at, t.middle));
    }
    const caught = [...new Set([...caughtInBlast(at, targets, canReach), ...caughtInSweep(eye, ahead, targets, canReach)])];
    this.show(new PlasmaBlast(at, caught.map((t) => t.middle)));
    return caught;
  }

  /** The beam of the boss's rail gun. */
  streak(from: THREE.Vector3, to: THREE.Vector3) { this.show(shotStreak(from, to, 0x59c8ff, 0.06, 0.7)); }

  /** A bang that harms nobody. */
  explode(at: THREE.Vector3) { this.show(explosion(at, rocket.blastRadius)); }

  /** A part of a mannequin that flies to bits. */
  shatter(at: THREE.Vector3, colour: number) { this.show(splinters(at, colour)); }

  private show(effect: Effect) {
    this.effects.push(effect);
    this.building.add(effect.mesh);
  }

  clear() {
    for (const thing of [...this.projectiles, ...this.effects]) this.building.remove(thing.mesh);
    this.projectiles = [];
    this.effects = [];
  }
}
