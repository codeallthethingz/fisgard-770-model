import * as THREE from 'three';
import type { Point } from '../building-dimensions';

const shell = new THREE.MeshStandardMaterial({ color: 0xf3ead9, roughness: 0.25 });
const joint = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.5 });
const awakeJoint = new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3a10, emissiveIntensity: 1.2 });
const geometry = {
  head: new THREE.SphereGeometry(0.13, 16, 12).scale(0.85, 1.2, 0.95),
  chest: new THREE.CylinderGeometry(0.2, 0.13, 0.5, 14).scale(1, 1, 0.65),
  hips: new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.75, 0.75),
  arm: new THREE.CapsuleGeometry(0.045, 0.52, 4, 8).translate(0, -0.3, 0),
  leg: new THREE.CapsuleGeometry(0.07, 0.72, 4, 8).translate(0, -0.43, 0),
  joint: new THREE.SphereGeometry(0.06, 10, 8),
};
interface FlyingPart { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: number }

/** A faceless shop mannequin: stands still until woken, walks stiffly, and falls apart when hit. */
export class Mannequin {
  readonly figure = new THREE.Group();
  awake = false;
  standing = true;
  untilNextBlow = 0;
  private stride = Math.random() * 6;
  private limbs: THREE.Mesh[] = [];
  private joints: THREE.Mesh[] = [];
  private flying: FlyingPart[] = [];
  private flyingFor = 0;
  readonly speed = 1.5 + Math.random() * 1.1;

  constructor(public place: Point, private floor: number) {
    const add = (shape: THREE.BufferGeometry, x: number, y: number, material = shell) => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(x, y, 0);
      this.figure.add(mesh);
      return mesh;
    };
    add(geometry.head, 0, 1.68);
    add(geometry.chest, 0, 1.22);
    add(geometry.hips, 0, 0.93);
    this.limbs = [add(geometry.leg, -0.1, 0.9), add(geometry.leg, 0.1, 0.9), add(geometry.arm, 0.25, 1.42), add(geometry.arm, -0.25, 1.42)];
    this.joints = [add(geometry.joint, 0, 1.51, joint), add(geometry.joint, 0.24, 1.42, joint), add(geometry.joint, -0.24, 1.42, joint)];
    this.limbs[2].rotation.z = 0.25;
    this.limbs[3].rotation.z = -0.5;
    this.figure.rotation.y = Math.random() * Math.PI * 2;
    this.moveTo(place);
  }

  get middle() { return new THREE.Vector3(this.place[0], this.floor + 1.1, this.place[1]); }

  wake() {
    this.awake = true;
    for (const mesh of this.joints) mesh.material = awakeJoint;
  }

  moveTo(place: Point) {
    this.place = place;
    this.figure.position.set(place[0], this.floor, place[1]);
  }

  walk(seconds: number, toward: Point) {
    this.stride += seconds * this.speed * 3.4;
    const swing = Math.sin(this.stride) * 0.5;
    this.limbs[0].rotation.x = swing;
    this.limbs[1].rotation.x = -swing;
    this.limbs[2].rotation.x = -1.4 + swing * 0.2;
    this.limbs[3].rotation.x = -1.4 - swing * 0.2;
    this.figure.rotation.y = Math.atan2(toward[0] - this.place[0], toward[1] - this.place[1]);
  }

  breakApart(from: THREE.Vector3) {
    this.standing = false;
    const away = this.middle.sub(from).setY(0).normalize();
    this.flying = this.figure.children.map((child) => ({
      mesh: child as THREE.Mesh,
      velocity: away.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.figure.rotation.y).multiplyScalar(2 + Math.random() * 4)
        .add(new THREE.Vector3(Math.random() * 3 - 1.5, 2 + Math.random() * 3.5, Math.random() * 3 - 1.5)),
      spin: Math.random() * 14 - 7,
    }));
  }

  /** Returns false once the pieces have been cleared away. */
  scatter(seconds: number): boolean {
    this.flyingFor += seconds;
    for (const part of this.flying) {
      if (part.mesh.position.y <= 0.08 && part.velocity.y < 0) continue;
      part.velocity.y -= 9.8 * seconds;
      part.mesh.position.addScaledVector(part.velocity, seconds);
      part.mesh.rotation.x += part.spin * seconds;
      part.mesh.rotation.z += part.spin * 0.6 * seconds;
    }
    return this.flyingFor < 4;
  }
}
