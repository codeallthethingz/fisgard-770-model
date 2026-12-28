import * as THREE from 'three';
import { pier } from './harbour-land';
import { shade } from './light/surface-shading';
import { buildFigure } from './mannequin-figure';

const paint = (color: number, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness });
const cloth = shade(paint(0xfdfbf5), { scatter: 0xffd9b0 });
const wood = paint(0x4a2c1a);
const china = paint(0xffffff, 0.2);
const silver = new THREE.MeshStandardMaterial({ color: 0xd5dadf, metalness: 0.7, roughness: 0.25 });
const jacket = paint(0x15171b);
const wine = paint(0x6d0f22, 0.2);
const wax = shade(paint(0xf6eccd), { scatter: 0xffb070 });
const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffc65a });
const candlelight = 4;
const table = new THREE.Vector3(-154, pier.deck, 60);
/** The guest looks past the candles at the Empress and the Parliament Buildings. */
const yaw = 1.32;

export const guestSeat = { eye: new THREE.Vector3(0, 1.32, 1.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(table), yaw, pitch: -0.05 };

/** A table for one on the pier, with candles that burn in the daylight and a mannequin as the waiter. */
export class HarbourDinner {
  readonly group = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private light = new THREE.PointLight(0xffa64a, candlelight, 26, 1.7);
  private waiter = new THREE.Group();
  private seconds = 0;

  constructor() {
    this.group.position.copy(table);
    this.group.rotation.y = yaw;
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = material !== flameMaterial;
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    add(new THREE.CylinderGeometry(0.62, 0.7, 0.72, 40), cloth, 0, 0.38, 0);
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.02, 40), cloth, 0, 0.75, 0);
    for (const x of [-0.24, 0.24]) {
      add(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 16), silver, x, 0.78, -0.18);
      add(new THREE.CylinderGeometry(0.014, 0.018, 0.26, 10), wax, x, 0.92, -0.18);
      this.flames.push(add(new THREE.SphereGeometry(0.016, 10, 8).scale(1, 2.2, 1), flameMaterial, x, 1.085, -0.18));
    }
    this.light.position.set(0, 1.3, -0.1);
    this.group.add(this.light);
    // A plate with its fork and knife, a glass of red wine and a bottle.
    add(new THREE.CylinderGeometry(0.16, 0.12, 0.02, 32), china, 0, 0.77, 0.28);
    add(new THREE.SphereGeometry(0.07, 18, 10).scale(1.2, 0.5, 0.9), paint(0x8a4a24), 0, 0.8, 0.28);
    for (const z of [-0.02, 0.02]) add(new THREE.SphereGeometry(0.02, 10, 8), paint(0x3f7a35), 0.07, 0.795, 0.33 + z);
    for (const x of [-0.21, 0.21]) add(new THREE.BoxGeometry(0.015, 0.006, 0.2), silver, x, 0.765, 0.28);
    add(new THREE.CylinderGeometry(0.035, 0.03, 0.05, 16), wine, 0.27, 0.9, 0.12);
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 8), china, 0.27, 0.82, 0.12);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 16), china, 0.27, 0.767, 0.12);
    add(new THREE.CylinderGeometry(0.038, 0.038, 0.2, 16), paint(0x1d3a24, 0.2), -0.36, 0.86, 0.02);
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 12), paint(0x1d3a24, 0.2), -0.36, 1.0, 0.02);
    // An empty chair across the table.
    add(new THREE.BoxGeometry(0.42, 0.04, 0.42), wood, 0, 0.45, -1);
    add(new THREE.BoxGeometry(0.42, 0.55, 0.04), wood, 0, 0.75, -1.2);
    for (const x of [-0.18, 0.18]) for (const z of [-1.18, -0.82]) add(new THREE.BoxGeometry(0.04, 0.45, 0.04), wood, x, 0.225, z);

    const { figure, arms } = buildFigure();
    add(new THREE.CylinderGeometry(0.215, 0.17, 0.62, 16).scale(1, 1, 0.72), jacket, 0, 1.17, 0, figure);
    add(new THREE.BoxGeometry(0.1, 0.4, 0.02), cloth, 0, 1.25, 0.145, figure);
    for (const side of [-1, 1]) add(new THREE.ConeGeometry(0.03, 0.07, 4).rotateZ((side * Math.PI) / 2), jacket, side * 0.035, 1.47, 0.165, figure);
    arms[1].rotation.set(-1.35, 0, -0.15);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 28), silver, -0.33, 1.42, 0.62, figure);
    add(new THREE.SphereGeometry(0.14, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), silver, -0.33, 1.43, 0.62, figure);
    add(new THREE.SphereGeometry(0.02, 10, 8), silver, -0.33, 1.58, 0.62, figure);
    add(new THREE.BoxGeometry(0.02, 0.34, 0.22), cloth, 0.33, 1.1, 0.06, figure);
    this.waiter.add(figure);
    this.waiter.position.set(-0.95, 0, -0.75);
    this.waiter.rotation.order = 'YXZ';
    this.waiter.rotation.y = 0.5;
    this.group.add(this.waiter);
  }

  update(seconds: number) {
    this.seconds += seconds;
    const flicker = 1 + 0.09 * Math.sin(this.seconds * 11) + 0.06 * Math.sin(this.seconds * 23.7);
    this.light.intensity = candlelight * flicker;
    for (const flame of this.flames) flame.scale.y = flicker;
  }

  /** The waiter bows as the guest sits down; `since` is the time since then. */
  bow(since: number) { this.waiter.rotation.x = 0.45 * Math.sin(Math.min(Math.PI, since * 1.3)); }
}
