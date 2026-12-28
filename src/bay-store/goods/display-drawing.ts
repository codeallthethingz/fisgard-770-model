import * as THREE from 'three';
import { shade } from '../light/surface-shading';
import type { DisplayItem } from './display-item';
import type { FittingMaterial } from './display-plan';
import { fittingLooks, fittingShape, shapeKey } from './fitting-shapes';
import type { GoodsModels } from './goods-models';
import { goodsSizes, type GoodsName } from './goods-sizes';

/** How much of the goods is drawn: all of each, a rougher copy, or no longer the smallest. */
export type Detail = 'near' | 'far' | 'distant';
const smallest = 0.14;

let goodsMaterials: { hard: THREE.MeshStandardMaterial; cloth: THREE.MeshStandardMaterial } | null = null;
export function materialsOf({ pictures: { colour, relief, shine } }: GoodsModels) {
  const material = () => new THREE.MeshStandardMaterial({ map: colour, normalMap: relief, normalScale: new THREE.Vector2(1, -1), roughnessMap: shine, metalnessMap: shine, aoMap: shine, roughness: 1, metalness: 1, side: THREE.DoubleSide, alphaTest: 0.5 });
  return (goodsMaterials ??= { hard: shade(material()), cloth: shade(material(), { scatter: 0xffd2b0 }) });
}

const verticesAndCorners = (geometries: Iterable<THREE.BufferGeometry>) => {
  let [vertices, corners] = [0, 0];
  for (const geometry of geometries) {
    vertices += geometry.getAttribute('position').count;
    corners += geometry.index!.count;
  }
  return [vertices, corners] as const;
};

/** Makes one mesh that draws many copies of many shapes. */
export function batchOf(geometries: THREE.BufferGeometry[], copies: number, material: THREE.Material): { mesh: THREE.BatchedMesh; ids: number[] } {
  const mesh = new THREE.BatchedMesh(copies, ...verticesAndCorners(geometries), material);
  mesh.frustumCulled = false;
  mesh.sortObjects = false;
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, ids: geometries.map((geometry) => mesh.addGeometry(geometry)) };
}

interface Drawn { mesh: THREE.BatchedMesh; instance: number; /** The shapes of goods for near and far. */ near?: number; far?: number }

/** Draws every item of one floor with a few large meshes. */
export class DisplayDrawing {
  readonly group = new THREE.Group();
  private drawn: Drawn[][];

  constructor(items: DisplayItem[], goods: GoodsModels) {
    this.drawn = items.map(() => []);
    this.addFittings(items);
    const materials = materialsOf(goods);
    for (const isCloth of [true, false]) this.addGoods(items.filter(({ plan }) => plan.kind === 'goods' && !!goodsSizes[plan.model].scatters === isCloth), goods, isCloth ? materials.cloth : materials.hard);
  }

  private addFittings(items: DisplayItem[]) {
    const parts = items.flatMap((item) => (item.plan.kind === 'fitting' ? item.plan.parts.map((part) => ({ item, part })) : []));
    for (const [material, look] of Object.entries(fittingLooks())) {
      const those = parts.filter(({ part }) => part.material === (material as FittingMaterial));
      if (!those.length) continue;
      const shapes = new Map(those.map(({ part }) => [shapeKey(part), fittingShape(part)]));
      const { mesh, ids } = batchOf([...shapes.values()], those.length, look.standing);
      const idOf = new Map([...shapes.keys()].map((key, i) => [key, ids[i]]));
      if (material === 'glass') mesh.castShadow = false;
      for (const { item, part } of those) {
        const instance = mesh.addInstance(idOf.get(shapeKey(part))!);
        mesh.setMatrixAt(instance, new THREE.Matrix4().makeTranslation(...part.at).premultiply(item.matrix));
        this.drawn[item.index].push({ mesh, instance });
      }
      this.group.add(mesh);
    }
  }

  private addGoods(items: DisplayItem[], { models }: GoodsModels, material: THREE.Material) {
    if (!items.length) return;
    const names = [...new Set(items.map(({ plan }) => (plan as { model: GoodsName }).model))];
    const { mesh, ids } = batchOf(names.flatMap((name) => [models.get(name)!.near, models.get(name)!.far]), items.length, material);
    const colour = new THREE.Color();
    for (const { plan, index, matrix } of items) if (plan.kind === 'goods') {
      const at = names.indexOf(plan.model) * 2;
      const instance = mesh.addInstance(ids[at + 1]);
      mesh.setMatrixAt(instance, matrix);
      mesh.setColorAt(instance, colour.set(plan.tint));
      this.drawn[index].push({ mesh, instance, near: ids[at], far: ids[at + 1] });
    }
    this.group.add(mesh);
  }

  move({ index, matrix }: DisplayItem) { for (const { mesh, instance } of this.drawn[index]) mesh.setMatrixAt(instance, matrix); }

  show({ index, plan, state }: DisplayItem, detail: Detail) {
    const isTiny = plan.kind === 'goods' && Math.max(goodsSizes[plan.model].width, goodsSizes[plan.model].height) < smallest;
    for (const { mesh, instance, near, far } of this.drawn[index]) {
      mesh.setVisibleAt(instance, state !== 'broken' && !(isTiny && detail === 'distant'));
      const wanted = detail === 'near' ? near : far;
      if (wanted !== undefined && mesh.getGeometryIdAt(instance) !== wanted) mesh.setGeometryIdAt(instance, wanted);
    }
  }

  dispose() { for (const mesh of this.group.children) (mesh as THREE.BatchedMesh).dispose(); }
}
