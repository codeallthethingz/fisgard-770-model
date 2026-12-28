import * as THREE from 'three';
import { buildCannon } from './plasma-cannon';
import { buildRocket } from './rocket';
import type { WeaponName } from './weapons';

const standard = (color: number, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const steel = standard(0xc9d0d6, 0.7, 0.25);
const gunMetal = standard(0x4a5259, 0.6, 0.4);
const black = standard(0x22262a, 0.4, 0.5);
const wood = standard(0x7a4a25, 0, 0.7);
const olive = standard(0x5f6e3c, 0.2, 0.6);
const blueGlow = new THREE.MeshBasicMaterial({ color: 0x59c8ff });

type Position = [x: number, y: number, z: number];
const box = (group: THREE.Group, material: THREE.Material, size: Position, at: Position, tilt = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.rotation.x = tilt;
  group.add(mesh);
};
const barrel = (group: THREE.Group, material: THREE.Material, radius: number, length: number, at: Position) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 48).rotateX(Math.PI / 2), material);
  mesh.position.set(...at);
  group.add(mesh);
};

/** Each weapon points along -z, with its grip near the origin. */
const builders: Record<Exclude<WeaponName, 'bfg'>, (group: THREE.Group) => void> = {
  cleaver(group) {
    box(group, wood, [0.035, 0.2, 0.05], [0, 0, 0]);
    box(group, steel, [0.012, 0.3, 0.17], [0, 0.25, -0.05]);
    box(group, black, [0.02, 0.3, 0.02], [0, 0.25, 0.04]);
  },
  pistol(group) {
    box(group, black, [0.045, 0.16, 0.06], [0, -0.06, 0.02], 0.2);
    box(group, gunMetal, [0.05, 0.06, 0.28], [0, 0.05, -0.08]);
    barrel(group, black, 0.014, 0.06, [0, 0.055, -0.24]);
  },
  machineGun(group) {
    box(group, gunMetal, [0.08, 0.11, 0.42], [0, 0.03, -0.1]);
    barrel(group, black, 0.045, 0.34, [0, 0.05, -0.46]);
    barrel(group, black, 0.018, 0.16, [0, 0.05, -0.7]);
    box(group, black, [0.05, 0.24, 0.08], [0, -0.13, -0.16], -0.2);
    box(group, wood, [0.05, 0.16, 0.06], [0, -0.09, 0.05], 0.25);
  },
  railGun(group) {
    box(group, black, [0.1, 0.12, 0.4], [0, 0, 0]);
    for (const y of [-0.03, 0.06]) box(group, steel, [0.03, 0.025, 0.85], [0, y, -0.55]);
    for (const z of [-0.3, -0.45, -0.6, -0.75, -0.9]) box(group, blueGlow, [0.05, 0.1, 0.025], [0, 0.015, z]);
    barrel(group, gunMetal, 0.03, 0.2, [0, 0.11, -0.05]);
  },
  rocketLauncher(group) {
    barrel(group, olive, 0.1, 1, [0, 0.05, -0.3]);
    barrel(group, black, 0.115, 0.06, [0, 0.05, -0.8]);
    box(group, black, [0.05, 0.16, 0.06], [0, -0.1, -0.05], 0.2);
    box(group, gunMetal, [0.03, 0.1, 0.1], [-0.12, 0.12, -0.25]);
    const { mesh, flame } = buildRocket();
    mesh.remove(flame);
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, 0.05, -0.7);
    group.add(mesh);
  },
};

/** Only mannequins carry one. The blade points up along y, with its edge along +z. */
export function buildMachete(): { model: THREE.Group } {
  const model = new THREE.Group();
  box(model, wood, [0.035, 0.16, 0.05], [0, 0, 0]);
  box(model, black, [0.045, 0.02, 0.08], [0, 0.09, 0]);
  box(model, steel, [0.01, 0.42, 0.065], [0, 0.31, 0.01]);
  box(model, steel, [0.01, 0.16, 0.09], [0, 0.56, 0.03], 0.15);
  return { model };
}

export interface WeaponModel { model: THREE.Group; setCharge(charge: number): void }

export function buildWeapon(name: WeaponName): WeaponModel {
  if (name === 'bfg') return buildCannon();
  const model = new THREE.Group();
  builders[name](model);
  return { model, setCharge: () => undefined };
}
