import * as THREE from 'three';
import { groundElevation, outline } from './building-dimensions';

const colour = { road: 0x565b61, pavement: 0xc6c2b8, brickLane: 0xb09a86 };

function kindOfGround(east: number, south: number): keyof typeof colour {
  if (east < -5 || south < -5 || (south > outline.south + 4 && south < outline.south + 17)) return 'road';
  return east > 66 && south > 0 && south < outline.south ? 'brickLane' : 'pavement';
}

/** Streets follow the measured slope: Herald and Douglas is the low corner, about 3 m below Fisgard's east end. */
export function buildStreets(): THREE.Mesh {
  const easts = [-20, -12, -5, 0, 15, 30, 45, outline.east, 66, 72, 78];
  const souths = [-18, -11, -5, 0, 19, 37, 55, outline.south, outline.south + 4, outline.south + 10, outline.south + 17, outline.south + 21];
  const positions: number[] = [];
  const colours: number[] = [];
  for (let i = 0; i < easts.length - 1; i++) for (let j = 0; j < souths.length - 1; j++) {
    const [w, e, n, s] = [easts[i], easts[i + 1], souths[j], souths[j + 1]];
    if (w >= 0 && e <= outline.east && n >= 0 && s <= outline.south) continue;
    const kind = kindOfGround((w + e) / 2, (n + s) / 2);
    const tint = new THREE.Color(colour[kind]);
    for (const [east, south] of [[w, n], [w, s], [e, s], [w, n], [e, s], [e, n]]) {
      positions.push(east, groundElevation(east, south), south);
      colours.push(tint.r, tint.g, tint.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}
