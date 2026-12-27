import * as THREE from 'three';
import type { WalkingGrid } from './walking-grid';

const gravity = 9.8;
const settleSeconds = 0.25;
/** Metres a second at which a part still bounces instead of coming to rest. */
const bounceSpeed = 2.5;
const long = new THREE.Vector3(0, 1, 0);
const glowing = new THREE.MeshBasicMaterial({ color: 0x7dff5a });
interface Piece { part: THREE.Mesh; material: THREE.Mesh['material']; velocity: THREE.Vector3; spinAxis: THREE.Vector3; spin: number; restHeight: number; settled: number; lying: { from: THREE.Quaternion; to: THREE.Quaternion } | null }
/** What throws a part. `glows` lights it up until it lands. */
export interface Push { velocity: THREE.Vector3; spin: number; glows?: boolean }

const random = (most: number) => (Math.random() - 0.5) * 2 * most;

/** How far above the floor a part's origin is when it lies there. */
function restHeight({ geometry }: THREE.Mesh) {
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

/** The push on a part of a mannequin that is blown up by a shot in the level direction `away`. */
export const burstPush = (away: THREE.Vector3): Push => ({
  velocity: new THREE.Vector3(away.x * (1.5 + Math.random() * 3) + random(2.2), 1.5 + Math.random() * 3, away.z * (1.5 + Math.random() * 3) + random(2.2)),
  spin: 4 + Math.random() * 9,
});

/** The loose parts of a mannequin. They drop, fly off when pushed, and stay on the floor. A shattered one is hidden. */
export class BurstPieces {
  private pieces: Piece[];

  /** `figure` stands on the floor; its parts are moved within it, and drop from where they are. */
  constructor(private figure: THREE.Object3D, private parts: THREE.Mesh[], private grid: WalkingGrid, private headroom: number) {
    // From here on the parts turn by themselves, not with the figure.
    const turn = new THREE.Matrix4().makeRotationFromQuaternion(figure.quaternion);
    for (const part of parts) part.applyMatrix4(turn);
    figure.quaternion.identity();
    this.pieces = parts.map((part) => ({ part, material: part.material, velocity: new THREE.Vector3(), spinAxis: long, spin: 0, restHeight: restHeight(part), settled: 0, lying: null }));
  }

  push(part: THREE.Mesh, { velocity, spin, glows }: Push) {
    const piece = this.pieces.find((p) => p.part === part)!;
    piece.velocity.copy(velocity);
    if (!this.isOnOpenFloor(part)) {
      // It lies half under a counter: it comes out towards where the mannequin stood.
      const speed = Math.hypot(velocity.x, velocity.z);
      const out = new THREE.Vector3(-part.position.x, 0, -part.position.z).normalize().multiplyScalar(speed);
      piece.velocity.set(out.x, velocity.y, out.z);
    }
    Object.assign(piece, { spin, spinAxis: new THREE.Vector3(random(1), random(1), random(1)).normalize(), settled: 0, lying: null });
    part.material = glows ? glowing : piece.material;
  }

  pushAll(push: () => Push) { for (const part of this.parts) this.push(part, push()); }

  update(seconds: number) {
    for (const piece of this.pieces) if (piece.settled < settleSeconds) this.fly(piece, seconds);
  }

  /** Lets everything come to rest at once. */
  finish() { for (let i = 0; i < 120; i++) this.update(0.05); }

  private isOnOpenFloor({ position }: THREE.Object3D) { return this.grid.canStand(this.figure.position.x + position.x, this.figure.position.z + position.z); }

  private fly(piece: Piece, seconds: number) {
    const { part, velocity, lying } = piece;
    if (lying) {
      piece.settled = Math.min(settleSeconds, piece.settled + seconds);
      part.quaternion.slerpQuaternions(lying.from, lying.to, piece.settled / settleSeconds);
      return;
    }
    velocity.y -= gravity * seconds;
    if (part.position.y > this.headroom - 0.3) velocity.y = Math.min(velocity.y, 0);
    const { x, z } = this.figure.position;
    const [byEast, bySouth] = [velocity.x * seconds, velocity.z * seconds];
    // Counters and walls stop it, so that it always ends on open floor.
    const [east, south] = this.isOnOpenFloor(part) ? this.grid.move([x + part.position.x, z + part.position.z], byEast, bySouth) : [x + part.position.x + byEast, z + part.position.z + bySouth];
    part.position.set(east - x, part.position.y + velocity.y * seconds, south - z);
    part.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(piece.spinAxis, piece.spin * seconds));
    if (part.position.y > piece.restHeight) return;
    part.position.y = piece.restHeight;
    if (velocity.y < -bounceSpeed) {
      velocity.set(velocity.x * 0.6, velocity.y * -0.35, velocity.z * 0.6);
      piece.spin *= 0.6;
      return;
    }
    part.material = piece.material;
    piece.lying = { from: part.quaternion.clone(), to: laidFlat(part.quaternion) };
  }

  /** For each part: its place, how it is turned, and 0 when it was shattered. */
  save(): number[][] {
    return this.parts.map((part) => [...part.position.toArray(), ...part.quaternion.toArray(), part.visible ? 1 : 0].map((v) => Math.round(v * 1000) / 1000));
  }

  /** Puts the parts where a saved game had them, and lets any that were in the air drop straight down. */
  restore(saved: number[][]) {
    this.parts.forEach((part, i) => {
      part.position.fromArray(saved[i]);
      part.quaternion.fromArray(saved[i], 3);
      part.visible = saved[i][7] !== 0;
      const piece = this.pieces[i];
      piece.velocity.set(0, 0, 0);
      Object.assign(piece, { spin: 0, settled: 0, lying: null });
    });
    this.finish();
  }
}
