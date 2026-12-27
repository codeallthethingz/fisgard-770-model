import * as THREE from 'three';
import { courtyard, eastPodium, floorElevation, outline, type Rectangle } from './building-dimensions';
import { materials } from './materials';

/** Where a point of the model falls in a photo, from 0 to 1, or null when this photo does not cover that face. */
type Projection = (centre: THREE.Vector3, normal: THREE.Vector3, level: number) => ((point: THREE.Vector3) => [number, number]) | null;
export interface OverlayPhoto { file: string; project: Projection }

const contains = (r: Rectangle, p: THREE.Vector3) => p.x > r.west && p.x < r.east && p.z > r.north && p.z < r.south;

/** The wall photos were straightened by the scripts folder to exactly these ranges in metres. */
export function wallPhoto(file: string, outward: THREE.Vector3, at: number, depth: [number, number], along: [number, number], height: [number, number]): OverlayPhoto {
  const position = (p: THREE.Vector3) => (outward.x ? p.z : p.x);
  return {
    file,
    project: (centre, normal) => {
      const distance = centre.dot(outward) - at;
      const a = position(centre);
      if (normal.dot(outward) < 0.35 || distance < depth[0] || distance > depth[1] || a < along[0] - 1 || a > along[1] + 1 || centre.y > height[1]) return null;
      return (p) => [(position(p) - along[0]) / (along[1] - along[0]), (p.y - height[0]) / (height[1] - height[0])];
    },
  };
}

/** The aerial leans slightly with height: roofs appear about 1.4 m east and 0.8 m south of their true place. */
const aerialPhoto: OverlayPhoto = {
  file: 'aerial-2021.jpg',
  project: (centre, normal, level) => {
    const openToSky = level === 0 || level >= 5 || (level === 2 && (contains(courtyard, centre) || contains(eastPodium, centre)));
    if (normal.y < 0.6 || !openToSky || (level === 6 && centre.y < floorElevation[7] - 0.5)) return null;
    return (p) => {
      const lean = level === 0 ? 0 : Math.min(1, Math.max(0, (p.y - 18) / (floorElevation[5] - 18)));
      const x = (p.x + 1.4 * lean + 11.1) / 0.06109;
      const y = (p.z + 0.8 * lean + 11.3) / 0.06109;
      // Undoes the building's 1.2 degree turn against map north.
      return [(x + 0.0213 * y) / 1400, 1 - (y - 0.0213 * x) / 1596];
    };
  },
};

export const photosOfToday: OverlayPhoto[] = [
  wallPhoto('douglas-straightened.webp', new THREE.Vector3(-1, 0, 0), 0, [-0.5, 1.2], [0, outline.south], [16.5, 42.3]),
  wallPhoto('fisgard-straightened.webp', new THREE.Vector3(0, 0, 1), outline.south, [-0.5, 1.2], [0, outline.east], [16.5, 42.3]),
  wallPhoto('courtyard-west-straightened.webp', new THREE.Vector3(1, 0, 0), courtyard.west, [-0.3, 2.5], [courtyard.north, courtyard.south], [floorElevation[2], floorElevation[5]]),
  aerialPhoto,
];

/** Drapes the photos over the model's own surfaces. Level 0 is the streets. */
export class PhotoOverlay {
  private materials: THREE.MeshBasicMaterial[] = [];
  private meshes: THREE.Mesh[] = [];

  constructor(groups: Record<number, THREE.Object3D>, photos: OverlayPhoto[]) {
    const loader = new THREE.TextureLoader();
    for (const photo of photos) {
      const map = loader.load(`photos/${photo.file}`);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      this.materials.push(material);
      for (const [level, group] of Object.entries(groups)) {
        const geometry = drape(group, photo.project, Number(level));
        if (!geometry) continue;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.renderOrder = 1;
        this.meshes.push(mesh);
        group.add(mesh);
      }
    }
    this.setStrength(0);
  }

  setStrength(strength: number) {
    for (const material of this.materials) material.opacity = strength;
    for (const mesh of this.meshes) mesh.visible = strength > 0;
  }

  dispose() {
    for (const material of this.materials) {
      material.map?.dispose();
      material.dispose();
    }
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  }
}

function drape(group: THREE.Object3D, project: Projection, level: number): THREE.BufferGeometry | null {
  const positions: number[] = [];
  const uvs: number[] = [];
  const triangle = new THREE.Triangle();
  const [centre, normal] = [new THREE.Vector3(), new THREE.Vector3()];
  const sources = group instanceof THREE.Mesh ? [group] : group.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  for (const mesh of sources) {
    const material = mesh.material as THREE.Material;
    if (material.side === THREE.BackSide || (material as THREE.MeshBasicMaterial).isMeshBasicMaterial) continue;
    const source = mesh.geometry.getAttribute('position');
    for (let i = 0; i < source.count; i += 3) {
      triangle.setFromAttributeAndIndices(source, i, i + 1, i + 2);
      triangle.getMidpoint(centre);
      triangle.getNormal(normal);
      // Indoor floors are never seen from the air; outdoor ones have their own paving.
      if (material === materials.slab && normal.y > 0.6) continue;
      const toPhoto = project(centre, normal, level);
      if (!toPhoto) continue;
      for (const point of [triangle.a, triangle.b, triangle.c]) {
        positions.push(point.x, point.y, point.z);
        uvs.push(...toPhoto(point));
      }
    }
  }
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}
