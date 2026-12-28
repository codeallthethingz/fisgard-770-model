import * as THREE from 'three';
import type { Point, Rectangle } from '../../building-dimensions';
import { usesTouch } from '../../screen-kind';
import type { BuiltFloor } from '../store-floors';
import { Debris } from './debris';
import { DisplayDrawing, type Detail } from './display-drawing';
import { partBox, setOut, type Display, type DisplayItem } from './display-item';
import { airDrag, type Nature } from './goods-nature';
import type { GoodsModels } from './goods-models';
import { goodsSizes } from './goods-sizes';
import { LoosePieces, randomSpin } from './loose-pieces';

/** Where a shot meets something in the shop. */
export interface GoodsHit { item: DisplayItem; distance: number; at: THREE.Vector3; normal: THREE.Vector3 }
/** What the game does when things break, such as smoke and noise. */
export interface DisplayEvents {
  broken(what: { nature: Nature; at: THREE.Vector3; box: THREE.Box3; colour: number; force: number }): void;
  /** A display is gone, so that its ground can be walked on. */
  cleared(ground: Rectangle): void;
}
/** Which items are broken, one bit each, and where those lie that were thrown: index, place and turn. */
export interface SavedDisplays { broken: string; thrown: number[][] }

const [nearMetres, farMetres] = usesTouch ? [5, 22] : [9, 48];
/** Shots go through whatever is no tougher than this. */
export const thinToughness = 12;
const still = new THREE.Vector3();

/** All the displays of one floor, which can be shot to pieces. */
export class FloorDisplays {
  readonly group = new THREE.Group();
  events: DisplayEvents | null = null;
  private displays: Display[];
  private items: DisplayItem[];
  private drawing: DisplayDrawing;
  private loose: LoosePieces;
  private debris: Debris | null = null;
  private thrown = new Set<DisplayItem>();
  private sinking = new Set<DisplayItem>();
  private details = new Map<Display, Detail>();
  private saved: SavedDisplays | null = null;
  private floor: number;

  constructor(private built: BuiltFloor, private goods: GoodsModels) {
    const { elevation, ceiling, extent } = built.floor;
    this.floor = elevation;
    ({ displays: this.displays, items: this.items } = setOut(built.displays, elevation));
    this.drawing = new DisplayDrawing(this.items, goods);
    this.loose = new LoosePieces(elevation, ceiling - 0.1, { west: extent.west + 0.7, east: extent.east - 0.7, north: extent.north + 0.7, south: extent.south - 0.7 });
    this.group.add(this.drawing.group);
  }

  /** Draws in full what is close to this place in the building. */
  lookFrom(eye: THREE.Vector3) {
    for (const display of this.displays) {
      const far = display.box.distanceToPoint(eye);
      const detail = far < nearMetres ? 'near' : far < farMetres ? 'far' : 'distant';
      if (this.details.get(display) === detail) continue;
      this.details.set(display, detail);
      for (const item of display.items) this.drawing.show(item, detail);
    }
  }

  update(seconds: number) {
    this.loose.update(seconds);
    for (const item of this.sinking) {
      const by = Math.min(item.sinking, 2.4 * seconds);
      this.lower(item, by);
      if ((item.sinking -= by) <= 0.0001) this.sinking.delete(item);
      this.drawing.move(item);
    }
  }

  /** What a bullet meets, nearest first: thin things that it goes through, and the first that stops it unless it is `piercing`. */
  along(from: THREE.Vector3, direction: THREE.Vector3, most: number, piercing = false): GoodsHit[] {
    const ray = new THREE.Ray(from, direction);
    const inBox = new THREE.Vector3();
    const candidates = this.displays.filter(({ box }) => ray.intersectBox(box, inBox) && inBox.distanceTo(from) < most).flatMap(({ items }) => items.filter(({ state }) => state === 'standing'));
    const hits: GoodsHit[] = [];
    for (const item of [...candidates, ...this.thrown]) {
      if (item.state === 'broken' || !ray.intersectBox(item.box, inBox)) continue;
      const hit = item.plan.kind === 'fitting' ? this.meetFitting(item, ray) : this.meetGoods(item, ray);
      if (hit && hit.distance < most) hits.push(hit);
    }
    hits.sort((a, b) => a.distance - b.distance);
    const last = piercing ? -1 : hits.findIndex(({ item }) => item.toughness > thinToughness);
    return last < 0 ? hits : hits.slice(0, last + 1);
  }

  /** What a swung blade cuts into: the nearest thing straight ahead and to either side. */
  inSwing(from: THREE.Vector3, ahead: THREE.Vector3): GoodsHit[] {
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x).normalize();
    const caught = new Map<DisplayItem, GoodsHit>();
    for (const aside of [0, -0.25, 0.25, -0.5, 0.5]) for (const down of [0, 0.35, 0.8]) {
      const [hit] = this.along(from, ahead.clone().addScaledVector(right, aside).add(new THREE.Vector3(0, -down, 0)).normalize(), 1.9);
      if (hit && !caught.has(hit.item)) caught.set(hit.item, hit);
    }
    return [...caught.values()].sort((a, b) => a.distance - b.distance).slice(0, 3);
  }

  private meetFitting(item: DisplayItem, ray: THREE.Ray): GoodsHit | null {
    let best: GoodsHit | null = null;
    if (item.plan.kind !== 'fitting') return null;
    for (const { at, size } of item.plan.parts) {
      const box = partBox(at, size, this.floor);
      const place = ray.intersectBox(box, new THREE.Vector3());
      const distance = place?.distanceTo(ray.origin) ?? Infinity;
      if (!place || (best && best.distance <= distance)) continue;
      // The side that the ray comes in by is the one on which the place lies.
      const middle = box.getCenter(new THREE.Vector3());
      const share = [0, 1, 2].map((axis) => (place.getComponent(axis) - middle.getComponent(axis)) / (size[axis] / 2));
      const side = share.reduce((most, value, axis) => (Math.abs(value) > Math.abs(share[most]) ? axis : most), 0);
      best = { item, distance, at: place, normal: new THREE.Vector3().setComponent(side, Math.sign(share[side])) };
    }
    return best;
  }

  private meetGoods(item: DisplayItem, ray: THREE.Ray): GoodsHit | null {
    if (item.plan.kind !== 'goods') return null;
    const { near } = this.goods.models.get(item.plan.model)!;
    const within = ray.clone().applyMatrix4(item.matrix.clone().invert());
    const [index, position] = [near.index!.array, near.getAttribute('position')];
    const [a, b, c, at] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let nearest = Infinity;
    const place = new THREE.Vector3(), normal = new THREE.Vector3();
    for (let i = 0; i < index.length; i += 3) {
      a.fromBufferAttribute(position, index[i]);
      b.fromBufferAttribute(position, index[i + 1]);
      c.fromBufferAttribute(position, index[i + 2]);
      if (!within.intersectTriangle(a, b, c, false, at) || at.distanceToSquared(within.origin) >= nearest) continue;
      nearest = at.distanceToSquared(within.origin);
      place.copy(at);
      THREE.Triangle.getNormal(a, b, c, normal);
    }
    if (nearest === Infinity) return null;
    if (normal.dot(within.direction) > 0) normal.negate();
    place.applyMatrix4(item.matrix);
    return { item, distance: place.distanceTo(ray.origin), at: place, normal: normal.transformDirection(item.matrix) };
  }

  /** Harms an item. `push` is the way the blow goes, in metres a second. Returns whether it broke. */
  damage(item: DisplayItem, by: number, push: THREE.Vector3): boolean {
    if (item.state === 'broken') return false;
    item.damage += by;
    if (item.damage < item.toughness) return false;
    this.break(item, push);
    return true;
  }

  /** Breaks what is close to a bang and throws what is further off. */
  blast(at: THREE.Vector3, radius: number) {
    const caught = this.within(at, radius * 1.5).map((item) => ({ item, far: item.box.distanceToPoint(at) / radius }));
    // From the middle outward, so that the pieces that count are not the first to be reused.
    for (const { item, far } of caught.sort((a, b) => b.far - a.far)) {
      if (item.state === 'broken') continue;
      const away = item.box.getCenter(new THREE.Vector3()).sub(at);
      const push = away.normalize().add(new THREE.Vector3(0, 0.45, 0)).multiplyScalar(Math.max(1.5, 9 * (1.4 - far)));
      const harm = 170 * (1 - far) * (0.6 + Math.random() * 0.7);
      if (far < 0.35 || (far < 1 && harm > 45 + item.toughness * 0.4)) this.damage(item, 1000, push);
      else if (item.plan.kind === 'goods') this.throw(item, push);
      else if (harm > 0) this.damage(item, harm, push);
    }
  }

  /** Crushes what the boss wades through. */
  trample(place: Point, radius: number) {
    const at = new THREE.Vector3(place[0], this.floor + 0.8, place[1]);
    for (const item of this.within(at, radius)) {
      if (item.state !== 'standing') continue;
      const push = item.box.getCenter(new THREE.Vector3()).sub(at).setY(0).normalize().multiplyScalar(3).setY(2);
      if (item.plan.kind === 'fitting' || Math.random() < 0.4) this.damage(item, 1000, push);
      else this.throw(item, push);
    }
  }

  private within(at: THREE.Vector3, radius: number): DisplayItem[] {
    const near = this.displays.filter(({ box }) => box.distanceToPoint(at) < radius).flatMap(({ items }) => items.filter(({ state }) => state === 'standing'));
    return [...near, ...this.thrown].filter(({ box }) => box.distanceToPoint(at) < radius);
  }

  private break(item: DisplayItem, push: THREE.Vector3) {
    this.takeAway(item);
    const { plan, nature } = item;
    this.debris ??= this.makeDebris();
    if (plan.kind === 'goods') this.debris.breakGoods(item, push);
    else for (const part of plan.parts) this.debris.breakPart(part, this.floor, push);
    this.events?.broken({ nature, at: item.box.getCenter(new THREE.Vector3()), box: item.box, colour: plan.kind === 'goods' ? plan.tint : 0xffffff, force: push.length() });
    this.letGo(item, push);
  }

  private makeDebris() {
    const debris = new Debris(this.loose, this.goods);
    this.group.add(debris.group);
    return debris;
  }

  /** Marks it broken, without a sound. */
  private takeAway(item: DisplayItem) {
    if (item.loose) this.loose.remove(item.loose);
    item.state = 'broken';
    this.thrown.delete(item);
    this.sinking.delete(item);
    this.drawing.show(item, 'near');
    this.saved = null;
  }

  /** Whatever it held falls, and what was piled on it comes down. */
  private letGo(item: DisplayItem, push: THREE.Vector3) {
    this.sinkPile(item);
    for (const held of item.holds) {
      if (held.state !== 'standing') continue;
      if (held.plan.kind === 'fitting') this.break(held, push.clone().multiplyScalar(0.5));
      else this.throw(held, push.clone().multiplyScalar(0.25 + Math.random() * 0.2));
    }
    this.checkCleared(item.display);
  }

  private sinkPile({ plan, display, box }: DisplayItem) {
    if (plan.kind !== 'goods' || plan.on === undefined) return;
    const middle = box.getCenter(new THREE.Vector3());
    const height = box.max.y - box.min.y;
    let top = box.max.y;
    for (const above of display.items) {
      if (above.plan.on !== plan.on || above.state !== 'standing' || above.plan.kind !== 'goods' || above.plan.model !== plan.model) continue;
      const bottom = above.box.min.y - above.sinking;
      if (Math.abs(bottom - top) > 0.03 || Math.abs((above.box.min.x + above.box.max.x) / 2 - middle.x) > 0.1 || Math.abs((above.box.min.z + above.box.max.z) / 2 - middle.z) > 0.1) continue;
      top = above.box.max.y - above.sinking;
      above.sinking += height;
      this.sinking.add(above);
    }
  }

  private lower({ box, matrix }: DisplayItem, by: number) {
    matrix.elements[13] -= by;
    box.min.y -= by;
    box.max.y -= by;
  }

  /** Sends an item flying whole. It can be shot again, and china does not survive the landing. */
  private throw(item: DisplayItem, velocity: THREE.Vector3) {
    const { plan, nature, matrix } = item;
    if (plan.kind !== 'goods') return;
    const wasStanding = item.state === 'standing';
    const { width, height, depth } = goodsSizes[plan.model];
    const half = new THREE.Vector3(width, height, depth).multiplyScalar(plan.scale / 2);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(matrix));
    const place = new THREE.Vector3(0, height / 2, 0).applyMatrix4(matrix);
    if (item.loose) this.loose.remove(item.loose);
    // Heavy things go less far.
    const lightness = 1 / (1 + 5 * width * height * depth);
    item.state = 'loose';
    item.loose = {
      place, turn, half, scale: new THREE.Vector3().setScalar(plan.scale), drag: airDrag[nature],
      velocity: velocity.clone().multiplyScalar(lightness * (0.8 + Math.random() * 0.4)).add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5)),
      ...randomSpin(8 * lightness),
      show: () => this.placeLoose(item),
      lands: (speed) => {
        if (speed < 2.2 || (nature !== 'china' && nature !== 'glass')) return false;
        this.break(item, still.clone().setY(1.2));
        return true;
      },
      rests: () => { this.saved = null; },
    };
    this.thrown.add(item);
    this.sinking.delete(item);
    this.loose.add(item.loose);
    this.saved = null;
    if (wasStanding) this.letGo(item, velocity);
  }

  private placeLoose(item: DisplayItem) {
    const { loose, plan, matrix, box } = item;
    if (!loose || plan.kind !== 'goods') return;
    const { width, height, depth } = goodsSizes[plan.model];
    matrix.compose(loose.place, loose.turn, loose.scale).multiply(new THREE.Matrix4().makeTranslation(0, -height / 2, 0));
    box.set(new THREE.Vector3(-width / 2, 0, -depth / 2), new THREE.Vector3(width / 2, height, depth / 2)).applyMatrix4(matrix);
    this.drawing.move(item);
  }

  /** The ground is free once nothing stands on it that reaches above the knee. */
  private checkCleared(display: Display) {
    if (display.isCleared || display.items.some(({ state, plan, box }) => state === 'standing' && plan.on === undefined && (plan.kind === 'fitting' || box.max.y - box.min.y > 0.4))) return;
    display.isCleared = true;
    this.events?.cleared(display.ground);
  }

  save(): SavedDisplays {
    if (this.saved) return this.saved;
    const bytes = new Uint8Array(Math.ceil(this.items.length / 8));
    for (const { state, index } of this.items) if (state === 'broken') bytes[index >> 3] |= 1 << (index & 7);
    const thrown = [...this.thrown].slice(-250).map(({ index, loose }) => [index, ...[...loose!.place.toArray(), ...loose!.turn.toArray()].map((value) => Math.round(value * 1000) / 1000)]);
    return (this.saved = { broken: btoa(String.fromCharCode(...bytes)), thrown });
  }

  /** Puts everything where it was when the game was saved. */
  restore({ broken, thrown }: SavedDisplays) {
    const bytes = Uint8Array.from(atob(broken), (letter) => letter.charCodeAt(0));
    const { events } = this;
    // Only the free ground has to be told: the noise was made before.
    this.events = events && { ...events, broken: () => {}, cleared: (ground) => events.cleared(ground) };
    for (const [index, ...at] of thrown) {
      const item = this.items[index];
      if (!item) continue;
      this.throw(item, still);
      item.loose!.place.fromArray(at);
      item.loose!.turn.fromArray(at, 3).normalize();
      item.loose!.velocity.set(0, 0, 0);
      item.loose!.spin = 0;
      this.placeLoose(item);
    }
    for (const item of this.items) if (bytes[item.index >> 3] & (1 << (item.index & 7)) && item.state !== 'broken') {
      const wasStanding = item.state === 'standing';
      this.takeAway(item);
      if (wasStanding) this.letGo(item, still);
    }
    this.events = events;
  }

  /** Puts everything back on its shelf. */
  reset() {
    this.loose.clear();
    this.debris?.clear();
    this.thrown.clear();
    this.sinking.clear();
    this.saved = null;
    const fresh = setOut(this.built.displays, this.floor);
    this.items.forEach((item, i) => {
      const isMoved = item.state !== 'standing' || item.box.min.y !== fresh.items[i].box.min.y;
      Object.assign(item, { state: 'standing', damage: 0, sinking: 0, loose: undefined });
      item.box.copy(fresh.items[i].box);
      item.matrix.copy(fresh.items[i].matrix);
      if (isMoved) this.drawing.move(item);
    });
    for (const display of this.displays) display.isCleared = false;
    this.details.clear();
  }

  dispose() {
    this.group.removeFromParent();
    this.drawing.dispose();
    this.debris?.dispose();
  }
}
