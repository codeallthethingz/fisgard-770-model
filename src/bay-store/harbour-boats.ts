import * as THREE from 'three';
import { ring, waterLevel } from './harbour-view';

const paint = (color: number, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });
const white = paint(0xf7f7f2);
const green = paint(0x1f7a4a);
const glass = paint(0x26343d, 0.15);
const black = paint(0x20242a);
const yellow = paint(0xf0b81e);
const navy = paint(0x1b2c52);

function builder() {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  return { group, add };
}

/** One of the little harbour ferries, bow to the north. */
function buildFerry() {
  const { group, add } = builder();
  const hull = new THREE.CylinderGeometry(1.3, 1.05, 1, 24).scale(1, 1, 2.3);
  add(hull, green, 0, 0.35, 0);
  add(new THREE.CylinderGeometry(1.34, 1.32, 0.14, 24).scale(1, 1, 2.3), white, 0, 0.88, 0);
  add(new THREE.BoxGeometry(1.7, 1, 3.6), glass, 0, 1.45, 0.1);
  for (const x of [-0.86, 0.86]) for (const z of [-1.65, -0.45, 0.7, 1.85]) add(new THREE.BoxGeometry(0.09, 1.05, 0.14), white, x, 1.45, z);
  add(new THREE.BoxGeometry(2.1, 0.12, 4.3), white, 0, 2.02, 0.1);
  add(new THREE.CylinderGeometry(0.02, 0.02, 1, 6), black, 0, 2.5, 1.6);
  add(new THREE.BoxGeometry(0.02, 0.25, 0.45), paint(0xc8202c), 0, 2.85, 1.85);
  return group;
}

/** A float plane like those that fly from the harbour, nose to the north. */
function buildSeaplane() {
  const { group, add } = builder();
  add(new THREE.CapsuleGeometry(0.75, 5.6, 8, 18).rotateX(Math.PI / 2), white, 0, 0, 0);
  add(new THREE.CapsuleGeometry(0.77, 0.6, 8, 18).rotateX(Math.PI / 2), yellow, 0, 0, -2.6);
  add(new THREE.BoxGeometry(1.4, 0.5, 1.1), glass, 0, 0.5, -1.7);
  add(new THREE.BoxGeometry(14.6, 0.16, 1.7), white, 0, 0.95, -0.6);
  for (const x of [-6.6, 6.6]) add(new THREE.BoxGeometry(1.4, 0.18, 1.72), yellow, x, 0.95, -0.6);
  add(new THREE.BoxGeometry(0.16, 2.1, 1.3), navy, 0, 1.4, 3.6);
  add(new THREE.BoxGeometry(5, 0.12, 0.9), white, 0, 0.5, 3.7);
  for (const x of [-1.25, 1.25]) {
    add(new THREE.CapsuleGeometry(0.32, 5.2, 6, 14).rotateX(Math.PI / 2), white, x, -1.75, -0.5);
    for (const z of [-1.8, 0.8]) add(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6).rotateZ(Math.sign(x) * 0.4), black, x * 0.8, -1.05, z);
  }
  const propeller = add(new THREE.BoxGeometry(2.7, 0.16, 0.05), black, 0, 0, -3.75);
  return { group, propeller };
}

/** Two ferries that go round the harbour and a float plane that circles over it. */
export class HarbourBoats {
  readonly group = new THREE.Group();
  private ferries = [
    { boat: buildFerry(), centre: [-205, 22], size: [75, 48], speed: 0.045, turn: 5.2 },
    { boat: buildFerry(), centre: [-95, 95], size: [52, 40], speed: -0.06, turn: 2.4 },
  ];
  private plane = buildSeaplane();
  private seconds = 0;

  constructor() {
    this.group.add(this.plane.group, ...this.ferries.map(({ boat }) => boat));
    this.plane.group.rotation.order = 'YXZ';
    this.update(0);
  }

  update(seconds: number) {
    this.seconds += seconds;
    for (const { boat, centre, size, speed, turn } of this.ferries) {
      const at = turn + speed * this.seconds;
      boat.position.set(centre[0] + size[0] * Math.cos(at), waterLevel + 0.08 * Math.sin(this.seconds * 1.7 + turn), centre[1] + size[1] * Math.sin(at));
      boat.rotation.set(0.02 * Math.sin(this.seconds * 1.3), Math.atan2(size[0] * Math.sin(at) * Math.sign(speed), -size[1] * Math.cos(at) * Math.sign(speed)), 0.05 * Math.sin(this.seconds * 1.9 + turn));
    }
    const at = 1.7 + 0.13 * this.seconds;
    this.plane.group.position.set(ring.centre.x - 35 + 150 * Math.cos(at), waterLevel + 44 + 6 * Math.sin(at * 2), ring.centre.y + 150 * Math.sin(at));
    // Leans into its turn.
    this.plane.group.rotation.set(0, Math.PI - at, -0.32);
    this.plane.propeller.rotation.z += seconds * 40;
  }
}
