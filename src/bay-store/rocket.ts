import * as THREE from 'three';

export const rocket = { speed: 24, radius: 0.15, blastRadius: 4 };
const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x5b6b3a, roughness: 0.5 });
const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffb03a });
const bodyShape = new THREE.CapsuleGeometry(0.07, 0.34, 4, 10).rotateX(Math.PI / 2);
const flameShape = new THREE.ConeGeometry(0.07, 0.4, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.4);

/** A rocket pointing along +z, as `lookAt` turns it. */
export function buildRocket(): { mesh: THREE.Group; flame: THREE.Mesh } {
  const mesh = new THREE.Group();
  const flame = new THREE.Mesh(flameShape, flameMaterial);
  mesh.add(new THREE.Mesh(bodyShape, bodyMaterial), flame);
  return { mesh, flame };
}
