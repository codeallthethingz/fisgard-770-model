import * as THREE from 'three';
import { shade } from './light/surface-shading';
import { mannequinKinds, type MannequinKind } from './mannequin-kinds';
import { buildMachete } from './weapon-models';

const shellMaterial = (color: number) => shade(new THREE.MeshStandardMaterial({ color, roughness: 0.32 }), { scatter: new THREE.Color(color).lerp(new THREE.Color(0xff6a3c), 0.45) });
const shells = new Map(Object.values(mannequinKinds).map(({ colour }) => [colour, shellMaterial(colour)]));
export const jointMaterials = {
  asleep: new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.5 }),
  awake: new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: 0xff3a10, emissiveIntensity: 1.2 }),
};
const geometry = {
  head: new THREE.SphereGeometry(0.13, 16, 12).scale(0.85, 1.2, 0.95),
  chest: new THREE.CylinderGeometry(0.2, 0.13, 0.5, 14).scale(1, 1, 0.65),
  hips: new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.75, 0.75),
  arm: new THREE.CapsuleGeometry(0.045, 0.52, 4, 8).translate(0, -0.3, 0),
  leg: new THREE.CapsuleGeometry(0.07, 0.72, 4, 8).translate(0, -0.43, 0),
  joint: new THREE.SphereGeometry(0.06, 10, 8),
};

/** A faceless shop mannequin, 1.85 m tall, standing on its group's origin and facing +z. */
export function buildFigure({ colour, hasMachete }: MannequinKind = mannequinKinds.plain): { figure: THREE.Group; legs: THREE.Mesh[]; arms: THREE.Mesh[]; joints: THREE.Mesh[] } {
  const figure = new THREE.Group();
  const shell = shells.get(colour)!;
  const add = (shape: THREE.BufferGeometry, x: number, y: number, material: THREE.Material = shell) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, 0);
    figure.add(mesh);
    return mesh;
  };
  add(geometry.head, 0, 1.68);
  add(geometry.chest, 0, 1.22);
  add(geometry.hips, 0, 0.93);
  const legs = [add(geometry.leg, -0.1, 0.9), add(geometry.leg, 0.1, 0.9)];
  const arms = [add(geometry.arm, 0.25, 1.42), add(geometry.arm, -0.25, 1.42)];
  const joints = [[0, 1.51], [0.24, 1.42], [-0.24, 1.42]].map(([x, y]) => add(geometry.joint, x, y, jointMaterials.asleep));
  arms[0].rotation.z = 0.25;
  arms[1].rotation.z = -0.5;
  if (hasMachete) {
    const { model } = buildMachete();
    // In the hand, across the arm, so that the blade stands up when the arm is held out.
    model.position.set(0, -0.6, 0);
    model.rotation.x = Math.PI / 2;
    arms[0].add(model);
  }
  return { figure, legs, arms, joints };
}
