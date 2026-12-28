import * as THREE from 'three';
import type { Rectangle } from '../../building-dimensions';

const gravity = 9.8;
const settleSeconds = 0.18;
/** Metres a second at which a thing still bounces instead of coming to rest. */
const bounceSpeed = 1.8;
const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** Something that flies through the shop and comes to rest on its flattest side. */
export interface LoosePiece {
  /** Its middle, in the building. */
  place: THREE.Vector3;
  turn: THREE.Quaternion;
  scale: THREE.Vector3;
  velocity: THREE.Vector3;
  /** Half its size along its own axes, in metres. */
  half: THREE.Vector3;
  spinAxis: THREE.Vector3;
  spin: number;
  /** How much the air slows it: 0 for a stone, 3 for a scarf. */
  drag: number;
  /** Draws it at its new place. */
  show(matrix: THREE.Matrix4): void;
  /** Called when it strikes the floor, with its speed. Returns true when it is gone after that. */
  lands?(speed: number): boolean;
  rests?(): void;
  settling?: { seconds: number; from: THREE.Quaternion; to: THREE.Quaternion; fromHeight: number; toHeight: number };
}

const random = (most: number) => (Math.random() - 0.5) * 2 * most;
export const randomSpin = (most: number) => ({ spinAxis: new THREE.Vector3(random(1), random(1), random(1)).normalize(), spin: Math.random() * most });

/** How far a turned box reaches down from its middle. */
function reachDown({ half, turn }: LoosePiece) {
  return axes.reduce((sum, axis, i) => sum + Math.abs(axis.clone().applyQuaternion(turn).y) * half.getComponent(i), 0);
}

/** The shortest turn after which one of its own axes stands upright, and how high its middle then is. */
function laidDown({ half, turn }: LoosePiece): { to: THREE.Quaternion; height: number } {
  const turned = axes.map((axis) => axis.clone().applyQuaternion(turn));
  // A flat thing hardly ever stays on its edge.
  const steadiness = turned.map((axis, i) => Math.abs(axis.y) + 0.25 * (half.length() / (half.getComponent(i) + 0.02)) ** 0.5);
  const upright = steadiness.indexOf(Math.max(...steadiness));
  const up = new THREE.Vector3(0, Math.sign(turned[upright].y) || 1, 0);
  return { to: new THREE.Quaternion().setFromUnitVectors(turned[upright], up).multiply(turn), height: half.getComponent(upright) };
}

/** Everything that is flying on one floor. What has come to rest is forgotten here. */
export class LoosePieces {
  private flying = new Set<LoosePiece>();
  private matrix = new THREE.Matrix4();
  constructor(private floor: number, private ceiling: number, private room: Rectangle) {}

  add(piece: LoosePiece) {
    piece.settling = undefined;
    this.flying.add(piece);
  }
  remove(piece: LoosePiece) { this.flying.delete(piece); }
  get isEmpty() { return !this.flying.size; }
  clear() { this.flying.clear(); }

  update(seconds: number) {
    for (const piece of this.flying) {
      if (piece.settling ? this.settle(piece, piece.settling, seconds) : this.fly(piece, seconds)) this.flying.delete(piece);
      else piece.show(this.matrix.compose(piece.place, piece.turn, piece.scale));
    }
  }

  /** Moves one on. Returns true when it is gone. */
  private fly(piece: LoosePiece, seconds: number): boolean {
    const { place, velocity, drag } = piece;
    velocity.y -= gravity * seconds;
    velocity.multiplyScalar(Math.max(0, 1 - drag * seconds));
    place.addScaledVector(velocity, seconds);
    const { west, east, north, south } = this.room;
    const inside = THREE.MathUtils.clamp;
    if (place.x < west || place.x > east) velocity.x *= -0.3;
    if (place.z < north || place.z > south) velocity.z *= -0.3;
    place.set(inside(place.x, west, east), Math.min(place.y, this.ceiling), inside(place.z, north, south));
    piece.turn.premultiply(new THREE.Quaternion().setFromAxisAngle(piece.spinAxis, piece.spin * seconds)).normalize();
    const rest = this.floor + reachDown(piece);
    if (place.y > rest || velocity.y > 0) return false;
    place.y = rest;
    const speed = -velocity.y;
    if (piece.lands?.(speed)) return true;
    if (speed > bounceSpeed) {
      velocity.set(velocity.x * 0.6, speed * 0.3, velocity.z * 0.6);
      piece.spin *= 0.6;
      return false;
    }
    const { to, height } = laidDown(piece);
    piece.settling = { seconds: 0, from: piece.turn.clone(), to, fromHeight: place.y, toHeight: this.floor + height + 0.002 };
    return false;
  }

  private settle(piece: LoosePiece, settling: NonNullable<LoosePiece['settling']>, seconds: number): boolean {
    const { from, to, fromHeight, toHeight } = settling;
    settling.seconds += seconds;
    const share = Math.min(1, settling.seconds / settleSeconds);
    piece.turn.slerpQuaternions(from, to, share);
    piece.place.y = fromHeight + (toHeight - fromHeight) * share;
    if (share < 1) return false;
    piece.show(this.matrix.compose(piece.place, piece.turn, piece.scale));
    piece.rests?.();
    return true;
  }
}
