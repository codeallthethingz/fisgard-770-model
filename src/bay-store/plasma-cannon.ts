import * as THREE from 'three';

const green = new THREE.MeshBasicMaterial({ color: 0x6dff5a });
const glow = new THREE.MeshBasicMaterial({ color: 0x35ff2a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
const metal = new THREE.MeshStandardMaterial({ color: 0x59626a, metalness: 0.6, roughness: 0.35 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262b30, metalness: 0.5, roughness: 0.5 });

export const cannon = { chargeSeconds: 0.75, shotEnergy: 25, energyPerSecond: 11, ballSpeed: 15, ballRadius: 0.4, blastRadius: 4.5, arcRadius: 13, sweepRadius: 18, sweepHalfAngle: 0.7, shieldRadius: 3 };

/** What the blast at a point destroys: everything close by, and everything further off that the plasma can reach in a straight line. */
export function caughtInBlast<T extends { middle: THREE.Vector3 }>(at: THREE.Vector3, targets: T[], canReach: (from: THREE.Vector3, to: THREE.Vector3) => boolean): T[] {
  return targets.filter((target) => {
    const away = target.middle.distanceTo(at);
    return away <= cannon.blastRadius || (away <= cannon.arcRadius && canReach(at, target.middle));
  });
}

/** When the ball bursts, the gun also strikes whatever its holder can see ahead, and anything within arm's reach on any side. */
export function caughtInSweep<T extends { middle: THREE.Vector3 }>(eye: THREE.Vector3, ahead: THREE.Vector3, targets: T[], canReach: (from: THREE.Vector3, to: THREE.Vector3) => boolean): T[] {
  return targets.filter((target) => {
    const toward = target.middle.clone().sub(eye).setY(0);
    if (toward.length() <= cannon.shieldRadius) return true;
    return toward.length() <= cannon.sweepRadius && toward.angleTo(ahead.clone().setY(0)) <= cannon.sweepHalfAngle && canReach(eye, target.middle);
  });
}

/** The gun in the player's hands. */
export function buildCannon(): { model: THREE.Group; setCharge(charge: number): void } {
  const model = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  };
  const tube = (radius: number, length: number) => new THREE.CylinderGeometry(radius, radius, length, 18).rotateX(Math.PI / 2);
  add(new THREE.BoxGeometry(0.24, 0.2, 0.5), metal, 0, 0, 0.05);
  add(tube(0.13, 0.42), darkMetal, 0, 0.01, -0.4);
  add(new THREE.TorusGeometry(0.135, 0.03, 10, 22), metal, 0, 0.01, -0.61);
  add(new THREE.TorusGeometry(0.14, 0.02, 10, 22), metal, 0, 0.01, -0.35);
  for (const side of [-0.14, 0.14]) add(tube(0.025, 0.6), darkMetal, side, 0.1, -0.2);
  for (const z of [-0.05, 0.06, 0.17]) add(new THREE.BoxGeometry(0.25, 0.03, 0.05), green, 0, 0.09, z);
  const muzzle = add(new THREE.SphereGeometry(0.1, 16, 12), green, 0, 0.01, -0.58);
  const halo = add(new THREE.SphereGeometry(0.2, 16, 12), glow, 0, 0.01, -0.6);
  model.scale.setScalar(0.72);
  const setCharge = (charge: number) => {
    muzzle.scale.setScalar(0.25 + charge * 0.9);
    halo.scale.setScalar(0.1 + charge * 1.3);
    model.position.set(0.27 + Math.random() * 0.012 * charge, -0.29 + Math.random() * 0.012 * charge, -0.66 + charge * 0.06);
  };
  setCharge(0);
  return { model, setCharge };
}

export class PlasmaBall {
  readonly mesh = new THREE.Group();
  constructor(start: THREE.Vector3, private direction: THREE.Vector3) {
    this.mesh.add(new THREE.Mesh(new THREE.SphereGeometry(cannon.ballRadius * 0.65, 20, 14), green), new THREE.Mesh(new THREE.SphereGeometry(cannon.ballRadius * 1.5, 20, 14), glow));
    this.mesh.position.copy(start);
  }

  /** Moves in short steps and returns true when it has struck something. */
  fly(seconds: number, strikes: (at: THREE.Vector3) => boolean): boolean {
    const steps = Math.ceil((seconds * cannon.ballSpeed) / 0.15);
    for (let i = 0; i < steps; i++) {
      this.mesh.position.addScaledVector(this.direction, (seconds * cannon.ballSpeed) / steps);
      if (strikes(this.mesh.position)) return true;
    }
    this.mesh.children[1].scale.setScalar(1 + Math.random() * 0.25);
    return false;
  }
}

/** A growing green flash with an arc to everything it caught. */
export class PlasmaBlast {
  readonly mesh = new THREE.Group();
  private age = 0;
  private flash = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), glow.clone());
  private arcs: THREE.LineSegments;

  constructor(at: THREE.Vector3, caught: THREE.Vector3[]) {
    this.flash.position.copy(at);
    const points: THREE.Vector3[] = [];
    for (const end of caught) for (let strand = 0; strand < 3; strand++) {
      let from = at.clone();
      for (let i = 1; i <= 8; i++) {
        const to = at.clone().lerp(end, i / 8);
        if (i < 8) to.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7));
        points.push(from, to);
        from = to;
      }
    }
    this.arcs = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xa8ff9a, transparent: true }));
    this.arcs.frustumCulled = false;
    this.mesh.add(this.flash, this.arcs);
  }

  /** Returns false when it has faded. */
  fade(seconds: number): boolean {
    this.age += seconds;
    const left = Math.max(0, 1 - this.age / 0.55);
    this.flash.scale.setScalar(0.5 + (1 - left) * cannon.blastRadius);
    this.flash.material.opacity = left * 0.6;
    (this.arcs.material as THREE.LineBasicMaterial).opacity = left;
    return left > 0;
  }

  dispose() {
    this.flash.geometry.dispose();
    this.flash.material.dispose();
    this.arcs.geometry.dispose();
    (this.arcs.material as THREE.Material).dispose();
  }
}
