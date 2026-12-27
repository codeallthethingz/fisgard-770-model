import * as THREE from 'three';
import { floorElevation, groundElevation } from '../building-dimensions';

const start = new THREE.Vector3(1.4, floorElevation[4] + 2.75, 25);
const end = new THREE.Vector3(-10.6, groundElevation(-10.6, 59) + 2.6, 59);
const steel = new THREE.MeshStandardMaterial({ color: 0x3a4046, metalness: 0.6, roughness: 0.4 });
const grip = new THREE.MeshBasicMaterial({ color: 0x46ff5e });

/** A cable from the hole in the fourth-floor wall down to Douglas Street, with a handle to hang from. */
export class ZipLine {
  readonly group = new THREE.Group();
  private handle = new THREE.Group();
  private travelled = 0;
  private speed = 0;

  constructor() {
    const along = end.clone().sub(start);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, along.length(), 8), steel);
    cable.position.copy(start).addScaledVector(along, 0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize());
    const post = (at: THREE.Vector3, bottom: number, top: number) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, top - bottom, 12), steel);
      mesh.position.set(at.x, (top + bottom) / 2, at.z);
      return mesh;
    };
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 10).rotateZ(Math.PI / 2), grip);
    bar.position.y = -0.5;
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), steel);
    strap.position.y = -0.25;
    this.handle.add(bar, strap);
    this.handle.position.copy(start);
    this.group.add(cable, post(start, floorElevation[4], start.y + 0.1), post(end, end.y - 2.6, end.y + 0.1), this.handle);
  }

  get handlePlace() { return this.handle.position; }

  /** Slides on, and returns where the eyes of someone holding the handle are. */
  slide(seconds: number): THREE.Vector3 {
    this.speed = Math.min(13, this.speed + 6 * seconds);
    this.travelled = Math.min(1, this.travelled + (this.speed * seconds) / start.distanceTo(end));
    this.handle.position.lerpVectors(start, end, this.travelled);
    return this.handle.position.clone().add(new THREE.Vector3(0, -1, 0));
  }
  get hasArrived() { return this.travelled >= 1; }
}
