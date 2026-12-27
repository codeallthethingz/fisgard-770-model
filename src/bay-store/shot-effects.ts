import * as THREE from 'three';

/** Something that shows for a moment. `fade` returns false once it is gone. */
export interface Effect { mesh: THREE.Object3D; fade(seconds: number): boolean; dispose(): void }

/** The streak of a bullet, or the thick beam of the rail gun. */
export function shotStreak(from: THREE.Vector3, to: THREE.Vector3, colour: number, width: number, lastsSeconds: number): Effect {
  const length = from.distanceTo(to);
  const material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(width, width, length, 8).rotateX(Math.PI / 2), material);
  mesh.position.copy(from).lerp(to, 0.5);
  mesh.lookAt(to);
  return fading(mesh, lastsSeconds, (left) => { material.opacity = left; });
}

/** The fireball of a rocket. */
export function explosion(at: THREE.Vector3, radius: number): Effect {
  const material = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material);
  mesh.position.copy(at);
  return fading(mesh, 0.5, (left) => {
    mesh.scale.setScalar(0.4 + (1 - left) * radius);
    material.opacity = left * 0.7;
  });
}

function fading(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>, lastsSeconds: number, show: (left: number) => void): Effect {
  let age = 0;
  show(1);
  return {
    mesh,
    fade(seconds) {
      age += seconds;
      show(Math.max(0, 1 - age / lastsSeconds));
      return age < lastsSeconds;
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
