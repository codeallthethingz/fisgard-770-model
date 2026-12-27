import * as THREE from 'three';
import { groundElevation, type Point } from '../building-dimensions';
import { BossRailGun } from './boss-rail-gun';
import { bossHealth, bossLimbs, type BossLimb } from './floor-challenges';
import { HealthBar } from './health-bar';
import { distanceToRod } from './line-of-fire';
import type { WalkingGrid } from './walking-grid';

const assemblySeconds = 3;
const hip = 1.8;
const shoulder = 3.3;
type Limb = 'body' | 'leftLeg' | 'rightLeg' | 'leftArm' | 'rightArm';
interface Slot { limb: Limb; position: THREE.Vector3; rotation: THREE.Euler; scale: number }
const slot = (limb: Limb, x: number, y: number, z: number, rotation = [0, 0, 0], scale = 1): Slot => ({ limb, position: new THREE.Vector3(x, y, z), rotation: new THREE.Euler(...(rotation as [number, number, number])), scale });

/** Where each fallen mannequin goes: two in each leg and arm, five in the trunk, one as the head. */
const slots: Slot[] = [
  ...(['leftLeg', 'rightLeg'] as const).flatMap((limb) => [-0.14, 0.14].map((x) => slot(limb, x, -hip, 0, [0, x * 8, 0]))),
  ...Array.from({ length: 5 }, (_, i) => slot('body', 0.3 * Math.sin((i * 2 * Math.PI) / 5), 1.6, 0.22 * Math.cos((i * 2 * Math.PI) / 5), [0, (i * 2 * Math.PI) / 5, 0])),
  ...(['leftArm', 'rightArm'] as const).flatMap((limb) => [-0.12, 0.12].map((x) => slot(limb, x, 0.1, 0, [Math.PI, x * 9, 0]))),
  slot('body', 0, 3.4, 0.05, [0, 0, 0], 0.62),
];
export const mannequinsInBoss = slots.length;

/**
 * A mannequin the boss is built from. `gather` brings the parts of a burst one back together, from 0 to 1.
 * `tearOff` blows it to pieces again, from where it is in the building.
 */
export interface BossPart { figure: THREE.Object3D; gather(share: number): void; tearOff(away: THREE.Vector3, grid: WalkingGrid): void }

/** Where each limb can be hit: from one end to the other in its group, and how thick it is. The bar floats at `bar`. */
const shapes: Record<BossLimb, { group: Limb; ends: [THREE.Vector3, THREE.Vector3]; radius: number; bar: [number, number, number] }> = {
  bareArm: { group: 'leftArm', ends: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1.75, 0)], radius: 0.4, bar: [-1.35, 3.75, 0] },
  gunArm: { group: 'rightArm', ends: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1.75, 0)], radius: 0.4, bar: [1.35, 3.75, 0] },
  leg: { group: 'rightLeg', ends: [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -hip, 0)], radius: 0.4, bar: [1.25, 1.2, 0.3] },
  head: { group: 'body', ends: [new THREE.Vector3(0, 3.55, 0.05), new THREE.Vector3(0, 4.45, 0.05)], radius: 0.4, bar: [0, 4.85, 0] },
};
const trunk = [new THREE.Vector3(0, 1.7, 0), new THREE.Vector3(0, 3.3, 0)];
/** Makes the limbs a little easier to hit than they look. */
const aimingHelp = 0.15;

/** A giant put together from mannequins that were killed. */
export class Boss {
  readonly group = new THREE.Group();
  readonly radius = 0.9;
  readonly height = 4.4;
  readonly voice = 0.5;
  untilNextBlow = 0;
  readonly assembledAt: Point;
  private limbs: Record<Limb, THREE.Group>;
  private gun: BossRailGun;
  private untilNextScream = 0;
  private pieces: { index: number; mannequin: BossPart; figure: THREE.Object3D; slot: Slot; position: THREE.Vector3; rotation: THREE.Quaternion }[] = [];
  private bars = bossLimbs.map(({ limb }) => ({ limb, bar: new HealthBar(1.1, 0.13) }));
  damage = 0;
  private assembled = 0;
  private stride = 0;
  private hopHeight = 0;
  private flinch = 0;
  private velocity = new THREE.Vector3(-7, 2.5, 0);

  /** `mannequins` are taken from wherever they lie in the building. With `damage`, those it has lost already stay there. */
  constructor(private building: THREE.Object3D, mannequins: BossPart[], public place: Point, private floor: number, damage = 0) {
    this.assembledAt = place;
    const limb = (x: number, y: number) => {
      const group = new THREE.Group();
      group.position.set(x, y, 0);
      this.group.add(group);
      return group;
    };
    this.limbs = { body: limb(0, 0), leftLeg: limb(-0.36, hip), rightLeg: limb(0.36, hip), leftArm: limb(-0.72, shoulder), rightArm: limb(0.72, shoulder) };
    for (const { limb: name, bar } of this.bars) {
      bar.group.position.set(...shapes[name].bar);
      bar.group.visible = false;
      this.group.add(bar.group);
    }
    this.gun = new BossRailGun(building, this.limbs.rightArm);
    building.add(this.group);
    this.moveTo(place);
    this.damage = damage;
    const lost = bossLimbs.filter(({ limb: name }) => this.healthOf(name) <= 0);
    slots.forEach((to, i) => {
      if (!mannequins[i] || lost.some((loss) => loss.slots.includes(i))) return;
      const { figure } = mannequins[i];
      this.limbs[to.limb].attach(figure);
      this.pieces.push({ index: i, mannequin: mannequins[i], figure, slot: to, position: figure.position.clone(), rotation: figure.quaternion.clone() });
    });
  }

  /** What a limb has left. Damage goes to one limb after another. */
  private healthOf(limb: BossLimb) {
    let left = this.damage;
    for (const { limb: name, health } of bossLimbs) {
      if (name === limb) return Math.max(0, health - left);
      left = Math.max(0, left - health);
    }
    return 0;
  }
  private has(limb: BossLimb) { return this.healthOf(limb) > 0; }
  /** The only limb that can be harmed now. */
  get nextLimb(): BossLimb | null { return bossLimbs.find(({ limb }) => this.has(limb))?.limb ?? null; }

  /** Metres a second. It runs once both arms are gone, and hops when it has one leg. */
  get speed() { return !this.has('leg') ? 3.4 * Math.abs(Math.sin(this.stride)) : this.has('gunArm') ? 2.1 : 3; }
  get standing() { return this.damage < bossHealth; }
  get middle() { return new THREE.Vector3(this.place[0], this.floor + 1.9, this.place[1]); }

  /** A place on a limb, in the building. */
  private inBuilding(group: Limb, place: THREE.Vector3) { return this.building.worldToLocal(this.limbs[group].localToWorld(place.clone())); }
  /** The middle of the limb that has to be shot off next. */
  get weakSpot() {
    if (!this.nextLimb) return this.middle;
    const { group, ends: [a, b] } = shapes[this.nextLimb];
    this.group.updateWorldMatrix(true, true);
    return this.inBuilding(group, a.clone().lerp(b, 0.5));
  }

  isTouched(at: THREE.Vector3, margin: number): boolean {
    if (Math.hypot(at.x - this.place[0], at.z - this.place[1]) > 2.6 || at.y > this.floor + 5) return false;
    this.group.updateWorldMatrix(true, true);
    const near = (group: Limb, [a, b]: THREE.Vector3[], radius: number) => new THREE.Line3(this.inBuilding(group, a), this.inBuilding(group, b)).closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at) < radius + margin;
    return near('body', trunk, 0.55) || near('leftLeg', shapes.leg.ends, 0.4) || bossLimbs.some(({ limb }) => this.has(limb) && near(shapes[limb].group, shapes[limb].ends, shapes[limb].radius));
  }

  /** Whether a bullet goes through the limb that has to be shot off next. */
  isWeakAlong(from: THREE.Vector3, direction: THREE.Vector3): boolean {
    if (!this.nextLimb) return false;
    const { group, ends: [a, b], radius } = shapes[this.nextLimb];
    this.group.updateWorldMatrix(true, true);
    return distanceToRod(from, direction, [this.inBuilding(group, a), this.inBuilding(group, b)]) < radius + aimingHelp;
  }

  /** Aims and fires its rail gun at the player, who is null while something hides them. Returns the shot when it goes off. */
  updateGun(seconds: number, player: THREE.Vector3 | null) {
    if (!this.has('gunArm')) return null;
    if (this.gun.isAiming) {
      const { aimedAt } = this.gun;
      this.group.rotation.y = Math.atan2(aimedAt.x - this.place[0], aimedAt.z - this.place[1]);
      this.limbs.rightArm.rotation.x = -Math.atan2(Math.hypot(aimedAt.x - this.place[0], aimedAt.z - this.place[1]), this.floor + shoulder - aimedAt.y);
    }
    return this.gun.update(seconds, player);
  }
  get isAiming() { return this.gun.isAiming; }

  private showBars() {
    const next = this.nextLimb;
    for (const { limb, bar } of this.bars) {
      bar.group.visible = this.has(limb);
      bar.show(this.healthOf(limb) / bossLimbs.find((l) => l.limb === limb)!.health, limb !== next);
    }
    this.gun.model.visible = this.has('gunArm');
  }

  /** Pulls the pieces together. Returns true once they are in place. */
  assemble(seconds: number): boolean {
    this.assembled = Math.min(assemblySeconds, this.assembled + seconds);
    this.pieces.forEach(({ mannequin, figure, slot: to, position, rotation, index }) => {
      // They arrive one after another, feet first.
      const share = THREE.MathUtils.smoothstep((this.assembled / assemblySeconds) * 2 - index / slots.length, 0, 1);
      mannequin.gather(share);
      figure.position.lerpVectors(position, to.position, share);
      figure.quaternion.slerpQuaternions(rotation, new THREE.Quaternion().setFromEuler(to.rotation), share);
      figure.scale.setScalar(1 + (to.scale - 1) * share);
    });
    const done = this.assembled >= assemblySeconds;
    if (done) this.showBars();
    return done;
  }

  moveTo(place: Point) {
    this.place = place;
    this.group.position.set(place[0], this.floor + this.hopHeight, place[1]);
  }

  /** Returns true when a foot comes down. */
  walk(seconds: number, toward: Point): boolean {
    const before = Math.sin(this.stride);
    const hops = !this.has('leg');
    this.stride += seconds * (hops ? 5 : this.has('gunArm') ? 4 : 5.5);
    const swing = Math.sin(this.stride);
    this.limbs.leftLeg.rotation.x = swing * 0.45;
    this.limbs.rightLeg.rotation.x = -swing * 0.45;
    this.limbs.leftArm.rotation.x = -1.1 + swing * 0.35;
    this.limbs.rightArm.rotation.x = -1.1 - swing * 0.35;
    this.limbs.body.rotation.z = swing * 0.04;
    // On one leg it leaps, and leans over that leg to stay up.
    this.hopHeight = hops ? 0.4 * Math.abs(swing) : 0;
    this.group.position.y = this.floor + this.hopHeight;
    this.group.rotation.z = hops ? 0.14 + 0.05 * swing : 0;
    if (hops) this.limbs.leftLeg.rotation.x = 0.3 * Math.cos(2 * this.stride);
    this.flinch = Math.max(0, this.flinch - seconds);
    this.group.rotation.x = 0;
    this.group.rotation.y = Math.atan2(toward[0] - this.place[0], toward[1] - this.place[1]);
    this.limbs.body.rotation.x = -this.flinch * 0.5;
    return Math.sign(before) !== Math.sign(swing);
  }

  /** Harms the next limb. `away` is the level direction of the shot. Returns whether the limb came off. */
  hit(damage: number, away: THREE.Vector3, grid: WalkingGrid): boolean {
    const limb = this.nextLimb;
    if (!limb) return false;
    // What is left over does not reach the limb after it.
    this.damage += Math.min(damage, this.healthOf(limb));
    this.flinch = 0.4;
    this.showBars();
    if (this.has(limb)) return false;
    if (limb === 'gunArm') this.gun.lose();
    const { slots: lost } = bossLimbs.find((l) => l.limb === limb)!;
    for (const { index, mannequin, figure } of this.pieces) {
      if (!lost.includes(index)) continue;
      this.building.attach(figure);
      mannequin.tearOff(away, grid);
    }
    this.pieces = this.pieces.filter(({ index }) => !lost.includes(index));
    return true;
  }

  /** On one leg it keeps screaming. Returns true when the next scream begins. */
  screams(seconds: number): boolean {
    if (this.has('leg') || (this.untilNextScream -= seconds) > 0) return false;
    this.untilNextScream = 1.7 + Math.random() * 1.2;
    return true;
  }

  /** Puts it back as it was in a saved game. */
  restore(place: Point, damage: number) {
    this.assemble(assemblySeconds);
    this.moveTo(place);
    this.damage = damage;
    this.showBars();
  }

  remove() {
    this.gun.remove();
    this.group.removeFromParent();
  }

  /** Tumbles from the hole to the street and stays there. */
  tumble(seconds: number) {
    const { position, rotation } = this.group;
    const street = groundElevation(position.x, position.z) + 0.6;
    if (position.y <= street) return;
    this.velocity.y -= 9.8 * seconds;
    position.addScaledVector(this.velocity, seconds);
    this.velocity.x *= 1 - 0.8 * seconds;
    rotation.x = Math.min(Math.PI / 2, rotation.x + seconds * 1.1);
    if (position.y < street) {
      position.y = street;
      rotation.x = Math.PI / 2;
    }
  }
}
