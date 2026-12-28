import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { seededRandom } from './display-plan';
import { goodsSizes, type GoodsName } from './goods-sizes';

/** A piece that a model breaks into, moved so that its middle is the origin; `middle` is where that was in the model. */
export interface BrokenPiece { geometry: THREE.BufferGeometry; middle: THREE.Vector3; half: THREE.Vector3 }
export interface GoodsModel { near: THREE.BufferGeometry; /** With fewer triangles, for further off. */ far: THREE.BufferGeometry; pieces: BrokenPiece[] }
export interface GoodsModels { models: Map<GoodsName, GoodsModel>; pictures: { colour: THREE.Texture; relief: THREE.Texture; shine: THREE.Texture } }

let loading: Promise<GoodsModels> | null = null;
/** Loads the models once; later calls get the same ones. */
export const loadGoods = () => (loading ??= load());

async function load(): Promise<GoodsModels> {
  const picture = async (file: string) => {
    const texture = await new THREE.TextureLoader().loadAsync(`goods/${file}.webp`);
    texture.flipY = false;
    texture.anisotropy = 4;
    return texture;
  };
  const [{ scene }, colour, relief, shine] = await Promise.all([new GLTFLoader().loadAsync('goods/goods.glb'), picture('colour'), picture('relief'), picture('shine')]);
  colour.colorSpace = THREE.SRGBColorSpace;
  scene.updateMatrixWorld(true);
  const geometries = new Map<string, THREE.BufferGeometry>();
  scene.traverse((object) => { if (object instanceof THREE.Mesh) geometries.set(object.name, unpacked(object)); });
  const models = new Map((Object.keys(goodsSizes) as GoodsName[]).map((name) => {
    const near = geometries.get(name)!;
    return [name, { near, far: geometries.get(`${name}-far`) ?? near, pieces: breakUp(near) }];
  }));
  return { models, pictures: { colour, relief, shine } };
}

/** The file holds small whole numbers. Batches and breaking up need plain ones, in metres. */
function unpacked({ geometry, matrixWorld }: THREE.Mesh): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const packed = geometry.getAttribute(name);
    const values = new Float32Array(packed.count * packed.itemSize);
    for (let i = 0; i < packed.count; i++) for (let k = 0; k < packed.itemSize; k++) values[i * packed.itemSize + k] = packed.getComponent(i, k);
    plain.setAttribute(name, new THREE.BufferAttribute(values, packed.itemSize));
  }
  plain.setIndex(new THREE.BufferAttribute(new Uint16Array(geometry.index!.array), 1));
  return plain.applyMatrix4(matrixWorld);
}

/** Shares a model's triangles out among a few points in it, each to the nearest. */
function breakUp(whole: THREE.BufferGeometry): BrokenPiece[] {
  whole.computeBoundingBox();
  const size = whole.boundingBox!.getSize(new THREE.Vector3());
  const random = seededRandom(Math.round(size.x * 9e5 + size.y * 7e3));
  const count = size.length() > 0.9 ? 8 : size.length() > 0.3 ? 5 : 4;
  const seeds = Array.from({ length: count }, () => new THREE.Vector3(random(), random(), random()).multiply(size).add(whole.boundingBox!.min));
  const index = whole.index!.array;
  const [position, normal, uv] = ['position', 'normal', 'uv'].map((name) => whole.getAttribute(name));
  const corners = seeds.map((): number[] => []);
  const [corner, middle] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    middle.set(0, 0, 0);
    for (let k = 0; k < 3; k++) middle.add(corner.fromBufferAttribute(position, index[i + k]));
    middle.divideScalar(3);
    const nearest = seeds.reduce((best, seed, s) => (seed.distanceToSquared(middle) < seeds[best].distanceToSquared(middle) ? s : best), 0);
    corners[nearest].push(index[i], index[i + 1], index[i + 2]);
  }
  return corners.filter((those) => those.length > 6).map((those) => {
    const places = new Map([...new Set(those)].map((old, i) => [old, i]));
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of [['position', position], ['normal', normal], ['uv', uv]] as const) {
      const values = [...places.keys()].flatMap((old) => Array.from({ length: attribute.itemSize }, (_, k) => attribute.getComponent(old, k)));
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize));
    }
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(those.map((old) => places.get(old)!)), 1));
    geometry.computeBoundingBox();
    const at = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    geometry.translate(-at.x, -at.y, -at.z);
    return { geometry, middle: at, half };
  });
}
