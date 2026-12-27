import * as THREE from 'three';
import { groundElevation, type Point } from '../building-dimensions';
import { bossHealth, bossLosses } from './floor-challenges';
import { HealthBar } from './health-bar';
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

/** A giant put together from mannequins that were killed. */
export class Boss {
  readonly group = new THREE.Group();
  readonly radius = 0.9;
  readonly height = 4.4;
  readonly voice = 0.5;
  untilNextBlow = 0;
  readonly assembledAt: Point;
  private limbs: Record<Limb, THREE.Group>;
  private limps = false;
  private untilNextScream = 0;
  private pieces: { index: number; mannequin: BossPart; figure: THREE.Object3D; slot: Slot; position: THREE.Vector3; rotation: THREE.Quaternion }[] = [];
  private bar = new HealthBar(2.2, 0.16);
  damage = 0;
  private assembled = 0;
  private stride = 0;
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
    this.bar.group.position.y = 4.75;
    this.bar.group.visible = false;
    this.group.add(this.bar.group);
    building.add(this.group);
    this.moveTo(place);
    const lost = bossLosses.filter(({ atDamage }) => damage >= atDamage);
    this.limps = lost.some(({ makesItLimp }) => makesItLimp);
    slots.forEach((to, i) => {
      if (!mannequins[i] || lost.some((loss) => loss.slots.includes(i))) return;
      const { figure } = mannequins[i];
      this.limbs[to.limb].attach(figure);
      this.pieces.push({ index: i, mannequin: mannequins[i], figure, slot: to, position: figure.position.clone(), rotation: figure.quaternion.clone() });
    });
  }

  /** Metres a second. With a damaged leg it lurches forward and then drags that leg after it. */
  get speed() { return this.limps ? 1.55 + 0.75 * Math.sin(this.stride) : 2.1; }
  get standing() { return this.damage < bossHealth; }
  get middle() { return new THREE.Vector3(this.place[0], this.floor + 1.9, this.place[1]); }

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
    this.bar.group.visible = this.assembled >= assemblySeconds;
    return this.bar.group.visible;
  }

  moveTo(place: Point) {
    this.place = place;
    this.group.position.set(place[0], this.floor, place[1]);
  }

  /** Returns true when a foot comes down. */
  walk(seconds: number, toward: Point): boolean {
    const before = Math.sin(this.stride);
    this.stride += seconds * (this.limps ? 3.1 : 4);
    const swing = Math.sin(this.stride);
    this.limbs.leftLeg.rotation.x = swing * 0.45;
    this.limbs.rightLeg.rotation.x = -swing * (this.limps ? 0.16 : 0.45);
    this.limbs.leftArm.rotation.x = -1.1 + swing * 0.35;
    this.limbs.rightArm.rotation.x = -1.1 - swing * 0.35;
    this.limbs.body.rotation.z = swing * 0.04;
    // It sinks and leans over the bad leg each time it has to stand on it.
    const sink = this.limps ? Math.max(0, -swing) : 0;
    this.group.position.y = this.floor - sink * 0.2;
    this.group.rotation.z = -sink * 0.16;
    this.flinch = Math.max(0, this.flinch - seconds);
    this.group.rotation.x = 0;
    this.group.rotation.y = Math.atan2(toward[0] - this.place[0], toward[1] - this.place[1]);
    this.limbs.body.rotation.x = -this.flinch * 0.5;
    return Math.sign(before) !== Math.sign(swing);
  }

  /** `away` is the level direction of the shot. Returns whether something blew off. */
  hit(damage: number, away: THREE.Vector3, grid: WalkingGrid): boolean {
    const before = this.damage;
    this.damage += damage;
    this.flinch = 0.4;
    this.bar.show(1 - this.damage / bossHealth);
    if (!this.standing) this.bar.group.visible = false;
    const losses = bossLosses.filter(({ atDamage }) => before < atDamage && this.damage >= atDamage);
    for (const { slots: lost, makesItLimp } of losses) {
      this.limps ||= !!makesItLimp;
      for (const { index, mannequin, figure } of this.pieces) {
        if (!lost.includes(index)) continue;
        this.building.attach(figure);
        mannequin.tearOff(away, grid);
      }
      this.pieces = this.pieces.filter(({ index }) => !lost.includes(index));
    }
    return losses.length > 0;
  }

  /** While it limps it keeps screaming. Returns true when the next scream begins. */
  screams(seconds: number): boolean {
    if (!this.limps || (this.untilNextScream -= seconds) > 0) return false;
    this.untilNextScream = 1.7 + Math.random() * 1.2;
    return true;
  }

  /** Puts it back as it was in a saved game. */
  restore(place: Point, damage: number) {
    this.assemble(assemblySeconds);
    this.moveTo(place);
    this.damage = damage;
    this.bar.show(1 - damage / bossHealth);
    this.bar.group.visible = this.standing;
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
