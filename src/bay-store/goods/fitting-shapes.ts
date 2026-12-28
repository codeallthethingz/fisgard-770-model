import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shade } from '../light/surface-shading';
import type { FittingMaterial, FittingPart } from './display-plan';

const wood = (file: string) => {
  const picture = new THREE.TextureLoader().load(`surfaces/${file}.webp`);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.anisotropy = 8;
  return picture;
};
const standard = (parameters: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(parameters);

export interface FittingLook { /** For whole fittings. */ standing: THREE.MeshStandardMaterial; /** For bits of them. */ broken: THREE.MeshStandardMaterial; splinterColour: number }
let looks: Record<FittingMaterial, FittingLook> | null = null;
/** Made on first use, as the wood is a picture to load. */
export function fittingLooks(): Record<FittingMaterial, FittingLook> {
  if (looks) return looks;
  const look = (parameters: THREE.MeshStandardMaterialParameters, splinterColour: number, shading = {}): FittingLook => ({
    standing: shade(standard(parameters), { shiftsPicture: !!parameters.map, ...shading }), broken: shade(standard(parameters), shading), splinterColour,
  });
  const [oak, darkWood] = [wood('oak'), wood('darkWood')];
  looks = {
    oak: look({ map: oak, color: 0xe8c8a4, roughness: 0.42 }, 0xb98a58),
    darkWood: look({ map: darkWood, color: 0xffe2cc, roughness: 0.35 }, 0x6a3a22),
    cream: look({ color: 0xe9dfc8, roughness: 0.45 }, 0xe9dfc8, { mottled: true }),
    steel: look({ color: 0xb9c0c5, metalness: 0.9, roughness: 0.3 }, 0xb9c0c5),
    iron: look({ color: 0x33363a, metalness: 0.6, roughness: 0.5 }, 0x33363a, { mottled: true }),
    brass: look({ color: 0xc79a4a, metalness: 0.95, roughness: 0.28 }, 0xd9b060),
    glass: look({ color: 0xd4eef0, transparent: true, opacity: 0.16, depthWrite: false, roughness: 0.04, metalness: 0.1 }, 0xdaf4f6),
    linen: look({ color: 0xf6f2e8, roughness: 0.9, side: THREE.DoubleSide }, 0xf6f2e8, { scatter: 0xffe8c8 }),
  };
  return looks;
}

/** The floors of the store: boards laid in a herringbone. */
export function herringbone(): THREE.Texture {
  const picture = wood('parquet');
  picture.anisotropy = 16;
  return picture;
}

/** Lays a picture on every side of a block, a metre of it to a metre of block, with the grain along the longest side. */
function layPicture(geometry: THREE.BufferGeometry, size: number[], metres: number) {
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const uv = new Float32Array(position.count * 2);
  const along = size.indexOf(Math.max(...size));
  for (let i = 0; i < position.count; i++) {
    const facing = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    const through = facing.indexOf(Math.max(...facing));
    const [a, b] = [0, 1, 2].filter((axis) => axis !== through);
    const [grain, across] = a === along ? [a, b] : b === along ? [b, a] : [a, b];
    // The grain of these pictures runs from bottom to top.
    uv[i * 2] = position.getComponent(i, across) / metres + through * 0.31;
    uv[i * 2 + 1] = position.getComponent(i, grain) / metres;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/** A round cloth that hangs over the edge of a table in folds. */
function tablecloth(width: number, height: number): THREE.BufferGeometry {
  const [rings, steps] = [9, 72];
  const position: number[] = [], index: number[] = [];
  for (let ring = 0; ring <= rings; ring++) for (let step = 0; step <= steps; step++) {
    const turn = (step / steps) * Math.PI * 2;
    const hang = Math.max(0, (ring - 3) / (rings - 3));
    const fold = Math.sin(turn * 12) * 0.5 + Math.sin(turn * 7 + 1) * 0.5;
    const radius = (width / 2) * (ring < 3 ? ring / 3 : 1 + 0.02 * Math.sqrt(hang) + hang * (0.1 + 0.075 * fold));
    position.push(radius * Math.cos(turn), height / 2 - hang ** 1.15 * height * (1 + 0.05 * fold), radius * Math.sin(turn));
  }
  for (let ring = 0; ring < rings; ring++) for (let step = 0; step < steps; step++) {
    const [a, b] = [ring * (steps + 1) + step, (ring + 1) * (steps + 1) + step];
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const shapes = new Map<string, THREE.BufferGeometry>();
export const shapeKey = ({ shape, size }: FittingPart) => `${shape} ${size.map((v) => v.toFixed(3)).join(' ')}`;
/** The shape of a part, round its own middle. Parts of the same size share one. */
export function fittingShape(part: FittingPart): THREE.BufferGeometry {
  const key = shapeKey(part);
  const known = shapes.get(key);
  if (known) return known;
  const { shape, size } = part;
  const [width, height, depth] = size;
  let made: THREE.BufferGeometry;
  if (shape === 'tablecloth') made = layPicture(tablecloth(width, height), size, 1);
  else if (shape === 'rod') {
    // Rods stand up, or lie from west to east.
    const lies = width > height && width > depth * 1.5;
    made = lies ? new THREE.CylinderGeometry(height / 2, height / 2, width, 14).rotateZ(Math.PI / 2) : new THREE.CylinderGeometry(width / 2, width / 2, height, width > 0.3 ? 40 : 14);
    made = layPicture(made, size, 0.9);
  } else {
    const thinnest = Math.min(...size);
    // Sharp edges look drawn, so all but the thinnest boards have them rounded off.
    made = layPicture(thinnest > 0.012 ? new RoundedBoxGeometry(width, height, depth, 1, Math.min(0.006, thinnest * 0.3)) : new THREE.BoxGeometry(width, height, depth), size, 0.9);
  }
  made.clearGroups();
  if (!made.index) made.setIndex([...Array(made.getAttribute('position').count).keys()]);
  shapes.set(key, made);
  return made;
}
