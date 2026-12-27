import * as THREE from 'three';

const solid = (color: number, roughness = 0.85) =>
  new THREE.MeshStandardMaterial({ color, roughness, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const clear = (color: number, opacity: number) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.2, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });

export const materials = {
  terracotta: solid(0xf8f5ee),
  terracottaTrim: solid(0xebe6da),
  brick: solid(0xc2ab86),
  concrete: solid(0xc9c7c0),
  panel: solid(0xeceeec),
  frame: solid(0x24282d, 0.5),
  aluminium: solid(0xa9b0b5, 0.4),
  windowGlass: solid(0x6d8798, 0.15),
  clearGlass: clear(0x9cc3cf, 0.42),
  balconyGlass: clear(0xbfe0dc, 0.55),
  slab: solid(0xd8d5cd),
  interiorWall: solid(0xf7f6f2),
  tower: solid(0xb5bcc4),
  gravel: solid(0x8d8f8e, 1),
  paving: solid(0xcfcdc6, 1),
  redPaving: solid(0xc99f88, 1),
  soil: solid(0x6d5a45, 1),
  hedge: solid(0x6f8a3c, 1),
  heather: solid(0xb0703a, 1),
  foliage: solid(0x4f7a3f, 1),
  trunk: solid(0x6b5138, 1),
  water: solid(0x3f7382, 0.08),
  wood: solid(0x7a5a3c),
  fixture: solid(0x9ad0cc),
  market: solid(0xb3262b),
};
