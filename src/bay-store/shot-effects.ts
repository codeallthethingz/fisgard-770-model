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

/** Bits that fly out from a point and drop. */
export function splinters(at: THREE.Vector3, colour: number): Effect {
  const count = 16;
  const lastsSeconds = 0.8;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.07, 0.012), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4 }), count);
  mesh.frustumCulled = false;
  mesh.position.copy(at);
  const bits = Array.from({ length: count }, () => ({ velocity: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).multiplyScalar(5), turn: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), spin: Math.random() * 14 }));
  const bit = new THREE.Object3D();
  const effect = fading(mesh, lastsSeconds, (left) => {
    const age = (1 - left) * lastsSeconds;
    bits.forEach(({ velocity, turn, spin }, i) => {
      bit.position.copy(velocity).multiplyScalar(age);
      bit.position.y = Math.max(-0.04, bit.position.y - 4.9 * age * age);
      bit.rotation.set(turn.x + spin * age, turn.y, spin * age);
      bit.scale.setScalar(Math.min(1, left * 3));
      bit.updateMatrix();
      mesh.setMatrixAt(i, bit.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return {
    ...effect,
    dispose() {
      mesh.dispose();
      effect.dispose();
    },
  };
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
