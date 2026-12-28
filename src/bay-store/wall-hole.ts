import * as THREE from 'three';
import { floorElevation, outline } from '../building-dimensions';
import { materials } from '../materials';

const bay = outline.south / 11;
const [north, south] = [3 * bay, 4 * bay];
const [bottom, top] = [floorElevation[4], floorElevation[4] + 3.7];
export const opening = new THREE.Box3(new THREE.Vector3(-1, bottom, north), new THREE.Vector3(0.49, top, south));
/** The middle of the hole, on the inside of the Douglas Street wall. */
export const holeCentre = { east: 0.6, south: (north + south) / 2 };

/** Leaves out every triangle and line that lies wholly inside the opening. */
export function withoutOpening(geometry: THREE.BufferGeometry, cornersPerShape: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const inside = (i: number) => position.getX(i) < 0.49 && position.getZ(i) > north - 0.01 && position.getZ(i) < south + 0.01 && position.getY(i) > bottom - 0.01 && position.getY(i) < top;
  const kept: number[] = [];
  for (let i = 0; i < position.count; i += cornersPerShape) {
    const corners = Array.from({ length: cornersPerShape }, (_, k) => i + k);
    if (!corners.every(inside)) kept.push(...corners);
  }
  const cut = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const size = attribute.itemSize;
    cut.setAttribute(name, new THREE.Float32BufferAttribute(kept.flatMap((i) => Array.from({ length: size }, (_, k) => attribute.array[i * size + k])), size));
  }
  return cut;
}

interface Chunk { mesh: THREE.Mesh; velocity: THREE.Vector3; rest: number }

/** The bay of the fourth-floor wall that the boss breaks out of. */
export class WallHole {
  readonly rubble = new THREE.Group();
  private replaced: { mesh: THREE.Mesh | THREE.LineSegments; whole: THREE.BufferGeometry }[] = [];
  private chunks: Chunk[] = [];

  constructor(fourthFloor: THREE.Group) {
    for (const mesh of fourthFloor.children) {
      if (!(mesh instanceof THREE.Mesh || mesh instanceof THREE.LineSegments)) continue;
      this.replaced.push({ mesh, whole: mesh.geometry });
      if (!mesh.geometry.index) mesh.geometry = withoutOpening(mesh.geometry, mesh instanceof THREE.LineSegments ? 2 : 3);
    }
    for (let i = 0; i < 70; i++) {
      const size = 0.12 + Math.random() ** 2 * 0.6;
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), i % 3 ? materials.terracotta : materials.brick);
      // Some pieces stay along the edges of the hole, which hides its straight sides; the rest fly out.
      const onEdge = i < 34;
      const side = i % 2 ? north : south;
      if (onEdge) mesh.position.set(-0.1 + Math.random() * 0.4, bottom + Math.random() * (top - bottom), side + (Math.random() - 0.5) * 0.5);
      else mesh.position.set(0, bottom + 0.4 + Math.random() * 3, north + Math.random() * bay);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.rubble.add(mesh);
      if (!onEdge) this.chunks.push({ mesh, velocity: new THREE.Vector3(i % 4 ? -3 - Math.random() * 6 : 2 + Math.random() * 2, 1 + Math.random() * 4, (Math.random() - 0.5) * 5), rest: size * 0.6 });
    }
  }

  update(seconds: number) {
    for (const { mesh, velocity, rest } of this.chunks) {
      const ground = mesh.position.x > 0 ? bottom + rest : 18 + rest;
      if (mesh.position.y <= ground) continue;
      velocity.y -= 9.8 * seconds;
      mesh.position.addScaledVector(velocity, seconds);
      mesh.rotation.x += seconds * 4;
      mesh.position.y = Math.max(ground, mesh.position.y);
    }
  }

  repair() {
    for (const { mesh, whole } of this.replaced) {
      if (mesh.geometry !== whole) mesh.geometry.dispose();
      mesh.geometry = whole;
    }
    this.replaced = [];
    this.rubble.removeFromParent();
  }
}
