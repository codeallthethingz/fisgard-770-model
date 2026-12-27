import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import type { WalkingGrid } from './walking-grid';
import { buildWeapon } from './weapon-models';
import { weapons, type Weapon, type WeaponName } from './weapons';

const beamMaterial = new THREE.MeshBasicMaterial({ color: 0x46ff5e, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
interface Pickup { weapon: Weapon; place: Point; group: THREE.Group; model: THREE.Object3D }

/** The weapons lying on the floor being fought, each turning in a green light. */
export class WeaponPickups {
  private waiting: Pickup[] = [];
  private turn = 0;
  constructor(private building: THREE.Object3D) {}

  /** The next one to pick up, and where it is. */
  get next(): { weapon: Weapon; place: Point } | null { return this.waiting[0] ?? null; }

  layOut(challenge: number, collected: WeaponName[], grid: WalkingGrid, elevation: number) {
    this.clear();
    this.waiting = weapons.filter((w) => w.challenge === challenge && !collected.includes(w.name)).map((weapon) => {
      const place = grid.nearestPlace(weapon.place)!;
      const group = new THREE.Group();
      group.position.set(place[0], elevation, place[1]);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 2.2, 24, 1, true).translate(0, 1.1, 0), beamMaterial);
      const { model } = buildWeapon(weapon.name);
      model.position.set(0, 1.1, 0);
      const turning = new THREE.Group().add(model);
      group.add(beam, turning);
      this.building.add(group);
      return { weapon, place, group, model: turning };
    });
  }

  /** Turns them, and returns one the player has walked into. */
  update(seconds: number, player: Point): Weapon | null {
    this.turn += seconds * 1.6;
    for (const { model } of this.waiting) model.rotation.y = this.turn;
    const reached = this.waiting.find(({ place }) => Math.hypot(place[0] - player[0], place[1] - player[1]) < 1);
    if (!reached) return null;
    this.building.remove(reached.group);
    this.waiting = this.waiting.filter((p) => p !== reached);
    return reached.weapon;
  }

  clear() {
    for (const { group } of this.waiting) this.building.remove(group);
    this.waiting = [];
  }
}
