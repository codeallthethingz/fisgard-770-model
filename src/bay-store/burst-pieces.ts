import * as THREE from 'three';
import type { WalkingGrid } from './walking-grid';

const gravity = 9.8;
const settleSeconds = 0.25;
const long = new THREE.Vector3(0, 1, 0);
interface Piece { part: THREE.Object3D; velocity: THREE.Vector3; spinAxis: THREE.Vector3; spin: number; restHeight: number; settled: number; lying: { from: THREE.Quaternion; to: THREE.Quaternion } | null }

/** How far above the floor a part's origin is when it lies there. */
function restHeight(part: THREE.Object3D) {
  const { geometry } = part as THREE.Mesh;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  return Math.min(max.x - min.x, max.z - min.z) / 2;
}

/** Turns a part the shortest way until its length is level with the floor. */
function laidFlat(turned: THREE.Quaternion) {
  const along = long.clone().applyQuaternion(turned);
  const level = along.clone().setY(0);
  if (level.length() < 0.01) level.set(1, 0, 0);
  return new THREE.Quaternion().setFromUnitVectors(along, level.normalize()).multiply(turned);
}

/** The parts of a mannequin that was blown up. They fly off, drop, and stay on the floor. */
export class BurstPieces {
  private pieces: Piece[];

  /** `figure` stands on the floor; its parts are moved within it. `away` is the level direction of the shot. */
  constructor(private figure: THREE.Object3D, private parts: THREE.Object3D[], away: THREE.Vector3, private grid: WalkingGrid) {
    // From here on the parts turn by themselves, not with the figure.
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(figure.quaternion);
    for (const part of parts) part.applyMatrix4(turn);
    figure.quaternion.identity();
    const random = (most: number) => (Math.random() - 0.5) * 2 * most;
    this.pieces = parts.map((part) => ({
      part,
      velocity: new THREE.Vector3(away.x * (1.5 + Math.random() * 3) + random(2.2), 1.5 + Math.random() * 3, away.z * (1.5 + Math.random() * 3) + random(2.2)),
      spinAxis: new THREE.Vector3(random(1), random(1), random(1)).normalize(),
      spin: 4 + Math.random() * 9,
      restHeight: restHeight(part),
      settled: 0,
      lying: null,
    }));
  }

  update(seconds: number) {
    for (const piece of this.pieces) if (piece.settled < settleSeconds) this.fly(piece, seconds);
  }

  /** Lets everything come to rest at once. */
  finish() { for (let i = 0; i < 80; i++) this.update(0.05); }

  private fly(piece: Piece, seconds: number) {
    const { part, velocity, lying } = piece;
    if (lying) {
      piece.settled = Math.min(settleSeconds, piece.settled + seconds);
      part.quaternion.slerpQuaternions(lying.from, lying.to, piece.settled / settleSeconds);
      return;
    }
    velocity.y -= gravity * seconds;
    const { x, z } = this.figure.position;
    // Counters and walls stop it, so that it always ends on open floor.
    const [east, south] = this.grid.move([x + part.position.x, z + part.position.z], velocity.x * seconds, velocity.z * seconds);
    part.position.set(east - x, part.position.y + velocity.y * seconds, south - z);
    part.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(piece.spinAxis, piece.spin * seconds));
    if (part.position.y > piece.restHeight) return;
    part.position.y = piece.restHeight;
    piece.lying = { from: part.quaternion.clone(), to: laidFlat(part.quaternion) };
  }

  save(): number[][] {
    return this.parts.map((part) => [...part.position.toArray(), ...part.quaternion.toArray()].map((v) => Math.round(v * 1000) / 1000));
  }

  /** Puts the parts where a saved game had them, and lets any that were in the air drop straight down. */
  restore(saved: number[][]) {
    this.pieces.forEach((piece, i) => {
      piece.part.position.fromArray(saved[i]);
      piece.part.quaternion.fromArray(saved[i], 3);
      piece.velocity.set(0, 0, 0);
      piece.spin = 0;
    });
    this.finish();
  }
}
