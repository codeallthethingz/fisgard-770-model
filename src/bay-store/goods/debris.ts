import * as THREE from 'three';
import { usesTouch } from '../../screen-kind';
import { batchOf, materialsOf } from './display-drawing';
import type { DisplayItem } from './display-item';
import type { FittingMaterial, FittingPart } from './display-plan';
import { fittingLooks } from './fitting-shapes';
import { airDrag } from './goods-nature';
import type { GoodsModels } from './goods-models';
import type { GoodsName } from './goods-sizes';
import { randomSpin, type LoosePiece, type LoosePieces } from './loose-pieces';

const [mostChunks, mostBits] = usesTouch ? [150, 60] : [420, 180];
const gone = new THREE.Matrix4().makeScale(0, 0, 0);

/** A torn piece of cloth, crumpled, in a space of one metre each way. */
function rag(): THREE.BufferGeometry {
  const sheet = new THREE.PlaneGeometry(1, 1, 11, 11).rotateX(-Math.PI / 2);
  const place = sheet.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, z] = [place.getX(i), place.getZ(i)];
    const ragged = 1 - 0.16 * Math.abs(Math.sin(Math.atan2(z, x) * 5.3 + 1));
    place.setXYZ(i, x * ragged, 0.26 * Math.sin(x * 9 + z * 4) + 0.24 * Math.sin(z * 11 - x * 5 + 2), z * ragged);
  }
  sheet.computeVertexNormals();
  return sheet;
}

/** Hands out places in a mesh. When all are taken, the oldest piece vanishes. */
class Places {
  private pieces: (LoosePiece | undefined)[];
  private next = 0;
  constructor(private count: number, private loose: LoosePieces) { this.pieces = new Array(count); }
  take(make: (place: number) => LoosePiece) {
    const place = this.next;
    this.next = (place + 1) % this.count;
    const before = this.pieces[place];
    if (before) this.loose.remove(before);
    const piece = make(place);
    this.pieces[place] = piece;
    this.loose.add(piece);
  }
}

/** What is left of broken things: pieces of the goods themselves, and boards, rods and shards of the fittings. */
export class Debris {
  readonly group = new THREE.Group();
  private chunks: THREE.BatchedMesh;
  private chunkPlaces: Places;
  private pieceIds = new Map<GoodsName, number[]>();
  private bits = new Map<FittingMaterial, { mesh: THREE.InstancedMesh; places: Places }>();

  constructor(private loose: LoosePieces, private goods: GoodsModels) {
    const all = [...goods.models].flatMap(([name, { pieces }]) => pieces.map((piece) => ({ name, piece })));
    const { mesh, ids } = batchOf(all.map(({ piece }) => piece.geometry), mostChunks, materialsOf(goods).hard);
    all.forEach(({ name }, i) => this.pieceIds.set(name, [...(this.pieceIds.get(name) ?? []), ids[i]]));
    for (let i = 0; i < mostChunks; i++) mesh.setVisibleAt(mesh.addInstance(ids[0]), false);
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.chunks = mesh;
    this.chunkPlaces = new Places(mostChunks, loose);
    this.group.add(mesh);
  }

  breakGoods({ plan, matrix, nature }: DisplayItem, push: THREE.Vector3) {
    if (plan.kind !== 'goods') return;
    const place = new THREE.Vector3(), turn = new THREE.Quaternion(), scale = new THREE.Vector3();
    matrix.decompose(place, turn, scale);
    this.goods.models.get(plan.model)!.pieces.forEach(({ middle, half }, i) => this.chunkPlaces.take((at) => {
      this.chunks.setGeometryIdAt(at, this.pieceIds.get(plan.model)![i]);
      this.chunks.setColorAt(at, new THREE.Color(plan.tint));
      this.chunks.setVisibleAt(at, true);
      const from = middle.clone().applyMatrix4(matrix);
      return this.piece(from, turn, scale, half.clone().multiply(scale), push, airDrag[nature], (shown) => this.chunks.setMatrixAt(at, shown));
    }));
  }

  /** Splits a part across its longest side. */
  breakPart({ material, size, at, shape }: FittingPart, floor: number, push: THREE.Vector3) {
    const [isGlass, isCloth] = [material === 'glass', material === 'linen'];
    const long = Math.max(...size);
    const along = size.indexOf(long);
    const across = [0, 1, 2].filter((axis) => axis !== along).sort((a, b) => size[b] - size[a])[0];
    const count = Math.min(isGlass ? 9 : 5, 1 + Math.floor(long / (isGlass ? 0.25 : 0.5)));
    const rows = !isGlass && size[across] > 0.45 && shape !== 'tablecloth' ? 2 : 1;
    for (let i = 0; i < count * rows; i++) {
      const [step, row] = [i % count, Math.floor(i / count)];
      const scale = new THREE.Vector3(...size);
      scale.setComponent(along, (long / count) * (0.6 + Math.random() * 0.45));
      scale.setComponent(across, (size[across] / rows) * (isGlass ? 0.25 + Math.random() * 0.5 : 0.6 + Math.random() * 0.35));
      scale.clampScalar(0.006, isGlass ? 0.3 : 1.1);
      if (isCloth) scale.set(0.45 + Math.random() * 0.5, 0.09, 0.35 + Math.random() * 0.4);
      const from = new THREE.Vector3(at[0], floor + at[1], at[2]);
      from.setComponent(along, from.getComponent(along) + ((step + 0.5) / count - 0.5) * long);
      from.setComponent(across, from.getComponent(across) + ((row + 0.5) / rows - 0.5) * size[across]);
      this.bitsOf(material).take((mesh, place) => this.piece(from, new THREE.Quaternion(), scale, scale.clone().multiplyScalar(0.5), push, isCloth ? 2.5 : 0.15, (shown) => {
        mesh.setMatrixAt(place, shown);
        mesh.instanceMatrix.needsUpdate = true;
      }));
    }
  }

  private bitsOf(material: FittingMaterial) {
    let known = this.bits.get(material);
    if (!known) {
      const mesh = new THREE.InstancedMesh(material === 'linen' ? rag() : new THREE.BoxGeometry(1, 1, 1), fittingLooks()[material].broken, mostBits);
      for (let i = 0; i < mostBits; i++) mesh.setMatrixAt(i, gone);
      mesh.frustumCulled = false;
      mesh.castShadow = material !== 'glass';
      mesh.receiveShadow = true;
      known = { mesh, places: new Places(mostBits, this.loose) };
      this.bits.set(material, known);
      this.group.add(mesh);
    }
    const { mesh, places } = known;
    return { take: (make: (mesh: THREE.InstancedMesh, place: number) => LoosePiece) => places.take((place) => make(mesh, place)) };
  }

  private piece(place: THREE.Vector3, turn: THREE.Quaternion, scale: THREE.Vector3, half: THREE.Vector3, push: THREE.Vector3, drag: number, show: (matrix: THREE.Matrix4) => void): LoosePiece {
    const scatter = 1.2 + push.length() * 0.45;
    const velocity = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(scatter).addScaledVector(push, 0.5 + Math.random() * 0.6);
    return { place, turn: turn.clone(), scale: scale.clone(), velocity, half, drag, ...randomSpin(12), show };
  }

  clear() {
    for (let i = 0; i < mostChunks; i++) this.chunks.setVisibleAt(i, false);
    for (const { mesh } of this.bits.values()) {
      for (let i = 0; i < mostBits; i++) mesh.setMatrixAt(i, gone);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.chunks.dispose();
    for (const { mesh } of this.bits.values()) mesh.dispose();
  }
}
