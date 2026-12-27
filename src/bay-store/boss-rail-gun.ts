import * as THREE from 'three';
import { buildWeapon } from './weapon-models';

const chargeSeconds = 1.3;
/** For this long before the shot it no longer follows the player, who can still step aside. */
const lockedSeconds = 0.4;
const restSeconds = 2.6;
const size = 2;
const muzzle = new THREE.Vector3(0, 0, -1).multiplyScalar(size);

/** The rail gun in the boss's hand. A thin beam shows where it aims before it fires. */
export class BossRailGun {
  readonly model = buildWeapon('railGun').model;
  private charge: number | null = null;
  private rest = restSeconds;
  private aim = new THREE.Vector3();
  private beam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x59c8ff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  private glow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), new THREE.MeshBasicMaterial({ color: 0x9fe2ff }));

  /** `hand` is the arm that holds it, which points down along -y. */
  constructor(private building: THREE.Object3D, hand: THREE.Object3D) {
    this.model.scale.setScalar(size);
    this.model.rotation.x = -Math.PI / 2;
    this.model.position.set(0, -1.65, 0.16);
    this.glow.position.copy(muzzle).divideScalar(size);
    this.model.add(this.glow);
    this.beam.visible = this.glow.visible = this.model.visible = false;
    hand.add(this.model);
    building.add(this.beam);
  }

  get aimedAt() { return this.aim; }
  get isAiming() { return this.charge !== null; }

  /** Returns the shot at the moment that it goes off. `player` is null while something hides them. */
  update(seconds: number, player: THREE.Vector3 | null): { from: THREE.Vector3; direction: THREE.Vector3 } | null {
    if (this.charge === null) {
      this.rest -= seconds;
      if (this.rest > 0 || !player) return null;
      this.charge = 0;
    }
    this.charge += seconds;
    if (player && this.charge < chargeSeconds - lockedSeconds) this.aim.copy(player);
    this.model.updateWorldMatrix(true, false);
    const from = this.building.worldToLocal(this.glow.getWorldPosition(new THREE.Vector3()));
    const direction = this.aim.clone().sub(from).normalize();
    this.beam.visible = this.glow.visible = true;
    this.beam.scale.z = from.distanceTo(this.aim);
    this.beam.position.copy(from).lerp(this.aim, 0.5);
    this.beam.lookAt(this.building.localToWorld(this.aim.clone()));
    this.glow.scale.setScalar(0.4 + (1.6 * this.charge) / chargeSeconds);
    if (this.charge < chargeSeconds) return null;
    this.stop();
    return { from, direction };
  }

  private stop() {
    this.charge = null;
    this.rest = restSeconds * (0.8 + Math.random() * 0.6);
    this.beam.visible = this.glow.visible = false;
  }

  /** Gone, with the arm that held it. */
  lose() {
    this.stop();
    this.model.visible = false;
  }

  remove() { this.beam.removeFromParent(); }
}
