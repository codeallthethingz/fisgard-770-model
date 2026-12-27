import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import { BurstPieces, burstPush, type Push } from './burst-pieces';
import type { WalkingGrid } from './walking-grid';
import { HealthBar } from './health-bar';
import type { SavedMannequin } from './saved-game';
import type { MannequinKind } from './mannequin-kinds';
import { buildFigure, jointMaterials } from './mannequin-figure';

const up = new THREE.Vector3(0, 1, 0);
const fallSeconds = 0.75;
const slashSeconds = 0.4;

/** `lies` is set when `from` is already the way it lies. */
interface Fall { axis: THREE.Vector3; from: THREE.Quaternion; seconds: number; lies?: boolean }

interface Pose { position: THREE.Vector3; turned: THREE.Quaternion }

/** A shop mannequin: stands still until woken, walks stiffly, staggers when hit, and falls down or bursts when killed. What is left stays on the floor. */
export class Mannequin {
  readonly radius = 0.3;
  readonly speed: number;
  /** Each has its own pitch of voice. */
  readonly voice = 0.8 + Math.random() * 0.5;
  awake = false;
  untilNextBlow = 0;
  readonly height = 1.85;
  dodgeSeconds = 0;
  dodgeSide = 1;
  private parts: ReturnType<typeof buildFigure>;
  private bar = new HealthBar(0.6, 0.07);
  private stride = Math.random() * 6;
  private damage = 0;
  private staggerFor = 0;
  private slashFor = 0;
  private fall: Fall | null = null;
  private pieces: BurstPieces | null = null;
  /** Where the parts belong in the figure. */
  private home: Pose[];
  /** Where they lay when the boss began to gather them. */
  private scattered: Pose[] | null = null;
  /** Shattered parts, which grow back in the boss. */
  private growing: THREE.Mesh[] = [];

  constructor(readonly kind: MannequinKind, public place: Point, private floor: number, speedFactor: number, /** From the floor to the ceiling. */ private headroom = 4) {
    this.parts = buildFigure(kind);
    this.home = this.poses();
    this.speed = (1.5 + Math.random() * 1.1) * speedFactor * kind.speed;
    this.bar.group.position.y = 2.05;
    this.figure.add(this.bar.group);
    this.figure.rotation.order = 'YXZ';
    this.figure.rotation.y = Math.random() * Math.PI * 2;
    this.moveTo(place);
  }

  get figure() { return this.parts.figure; }
  get standing() { return this.damage < this.kind.health; }
  /** Lies on the floor, whole or in parts, and not on its way down. */
  get isDown() { return !this.standing && (!!this.pieces || (this.fall?.seconds ?? 0) >= fallSeconds); }
  get staggering() { return this.staggerFor > 0; }
  get middle() { return new THREE.Vector3(this.place[0], this.floor + 1.1, this.place[1]); }

  wake() {
    this.awake = true;
    for (const mesh of this.parts.joints) mesh.material = jointMaterials.awake;
  }

  moveTo(place: Point) {
    this.place = place;
    this.figure.position.set(place[0], this.floor, place[1]);
  }

  walk(seconds: number, toward: Point) {
    const { legs, arms } = this.parts;
    this.stride += seconds * this.speed * 3.4;
    const swing = Math.sin(this.stride) * 0.5;
    legs[0].rotation.x = swing;
    legs[1].rotation.x = -swing;
    arms[0].rotation.x = -1.4 + swing * 0.2;
    arms[1].rotation.x = -1.4 - swing * 0.2;
    this.figure.rotation.y = Math.atan2(toward[0] - this.place[0], toward[1] - this.place[1]);
  }

  /** Swings the machete down. */
  slash() { this.slashFor = slashSeconds; }

  /** `fallToward` is the level direction it topples in if this kills it. */
  hit(damage: number, fallToward: THREE.Vector3) {
    if (!this.standing) return;
    this.damage += damage;
    this.wake();
    // The tough ones hardly notice a light hit.
    this.staggerFor = Math.max(this.staggerFor, Math.min(0.7, (0.9 * damage) / this.kind.health));
    this.bar.show(1 - this.damage / this.kind.health);
    if (this.standing) return;
    this.bar.group.visible = false;
    for (const mesh of this.parts.joints) mesh.material = jointMaterials.asleep;
    this.fall = { axis: new THREE.Vector3().crossVectors(up, fallToward).normalize(), from: this.figure.quaternion.clone(), seconds: 0 };
  }

  isKilledBy(damage: number) { return this.standing && this.damage + damage >= this.kind.health; }

  /** Kills it and blows it to pieces. */
  burst(away: THREE.Vector3, grid: WalkingGrid) {
    this.damage = this.kind.health;
    this.awake = true;
    this.staggerFor = 0;
    this.bar.group.visible = false;
    for (const mesh of this.parts.joints) mesh.material = jointMaterials.asleep;
    this.pieces = new BurstPieces(this.figure, this.limbs, grid, this.headroom);
    this.pieces.pushAll(() => burstPush(away));
  }

  /** The parts of one that lies whole come loose, and drop to the floor. */
  private comeApart(grid: WalkingGrid): BurstPieces {
    if (this.pieces) return this.pieces;
    const { figure } = this;
    const above = figure.position.y - this.floor;
    this.pieces = new BurstPieces(figure, this.limbs, grid, this.headroom);
    for (const part of this.limbs) part.position.y += above;
    figure.position.y = this.floor;
    return this.pieces;
  }

  /** Throws one part of a mannequin that is down. */
  throwPart(part: THREE.Mesh, push: Push, grid: WalkingGrid) { this.comeApart(grid).push(part, push); }

  /** Makes one part of a mannequin that is down disappear. */
  shatterPart(part: THREE.Mesh, grid: WalkingGrid) {
    this.comeApart(grid);
    part.visible = false;
  }

  /** Blows off the boss it was part of. The figure is in the building again, wherever the boss held it. */
  tearOff(away: THREE.Vector3, grid: WalkingGrid) {
    const { figure } = this;
    this.scattered = null;
    figure.updateMatrix();
    // The parts take over the way the figure was held, so that it can stand where it fell before, as a saved game expects.
    for (const part of this.limbs) part.applyMatrix4(figure.matrix);
    figure.quaternion.identity();
    figure.scale.setScalar(1);
    this.moveTo(this.place);
    for (const part of this.limbs) {
      const at: Point = [part.position.x, part.position.z];
      const [east, south] = grid.canStand(...at) ? at : grid.nearestPlace(at) ?? this.place;
      part.position.set(east - figure.position.x, part.position.y - figure.position.y, south - figure.position.z);
    }
    this.pieces = new BurstPieces(figure, this.limbs, grid, this.headroom);
    this.pieces.pushAll(() => burstPush(away));
  }

  finishFalling() {
    this.recoil(fallSeconds);
    this.pieces?.finish();
  }

  /** Brings the parts back together as the boss takes this one, from 0 to 1. */
  gather(share: number) {
    if (!this.pieces) return;
    if (!this.scattered) {
      this.scattered = this.poses();
      this.growing = this.limbs.filter((part) => !part.visible);
      for (const part of this.growing) part.visible = true;
    }
    for (const part of this.growing) part.scale.setScalar(Math.max(0.01, share));
    const { home, scattered } = this;
    this.limbs.forEach((part, i) => {
      part.position.lerpVectors(scattered[i].position, home[i].position, share);
      part.quaternion.slerpQuaternions(scattered[i].turned, home[i].turned, share);
    });
  }

  get limbs() { return this.figure.children.filter((part): part is THREE.Mesh => part !== this.bar.group); }
  private poses(): Pose[] { return this.limbs.map((part) => ({ position: part.position.clone(), turned: part.quaternion.clone() })); }

  save(): SavedMannequin {
    const round = (value: number) => Math.round(value * 1000) / 1000;
    const lying = this.fall && this.onGround(this.fall).toArray().map(round);
    return { place: [round(this.place[0]), round(this.place[1])], damage: Math.round(this.damage), awake: this.awake, lying, pieces: this.pieces?.save() ?? null };
  }

  restore({ damage, awake, lying, pieces }: SavedMannequin, grid: WalkingGrid) {
    this.damage = damage;
    if (damage) this.bar.show(1 - damage / this.kind.health);
    if (this.standing) {
      if (awake) this.wake();
      return;
    }
    if (pieces) {
      this.burst(new THREE.Vector3(), grid);
      this.pieces!.restore(pieces);
      return;
    }
    this.awake = true;
    this.bar.group.visible = false;
    this.fall = { axis: up, from: new THREE.Quaternion(), seconds: fallSeconds };
    if (lying) this.figure.quaternion.fromArray(lying);
    this.figure.position.y = this.floor + 0.14;
    this.fall.from.copy(this.figure.quaternion);
    this.fall.lies = true;
    this.poseLimbs(1);
  }

  /** How the figure is turned once it is down. */
  private onGround({ axis, from, lies }: Fall) {
    return lies ? from : new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(from);
  }

  private poseLimbs(share: number) {
    this.parts.legs.forEach((leg, i) => { leg.rotation.x += (0.25 - i * 0.5 - leg.rotation.x) * share; });
    this.parts.arms.forEach((arm, i) => { arm.rotation.x += (-0.5 - i * 1.8 - arm.rotation.x) * share; });
  }

  /** Plays the stagger or the fall. Once down, it stays where it lies. */
  recoil(seconds: number) {
    if (this.pieces) {
      // Once the boss has taken it, its parts are the boss's to move.
      if (!this.scattered) this.pieces.update(seconds);
      return;
    }
    this.staggerFor = Math.max(0, this.staggerFor - seconds);
    if (!this.fall) {
      this.figure.rotation.x = -0.35 * this.staggerFor;
      if (this.slashFor > 0) {
        this.slashFor = Math.max(0, this.slashFor - seconds);
        // Up over the head, then down.
        this.parts.arms[0].rotation.x = -1.4 - 1.3 * Math.sin((2 * Math.PI * this.slashFor) / slashSeconds + Math.PI);
      }
      return;
    }
    if (this.fall.seconds >= fallSeconds) return;
    this.fall.seconds = Math.min(fallSeconds, this.fall.seconds + seconds);
    const share = this.fall.seconds / fallSeconds;
    // Slow at first and fast at the end, as a toppling pole does.
    const down = share ** 2.4;
    this.figure.quaternion.setFromAxisAngle(this.fall.axis, (down * Math.PI) / 2).multiply(this.fall.from);
    this.figure.position.y = this.floor + 0.14 * down;
    this.poseLimbs(share);
  }
}
