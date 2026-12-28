import * as THREE from 'three';
import type { Point, Rectangle } from '../building-dimensions';
import type { BuiltFloor } from './store-floors';

export interface Target { place: Point; middle: THREE.Vector3; radius: number; height: number; /** For one whose shape is not a simple post. */ isTouched?(at: THREE.Vector3, margin: number): boolean }

/** What stands in the way. `isWall` marks a wall or door that its shape does not give away. */
export interface Obstacle extends Rectangle { isWall?: boolean }
/** What can stop a shot on a floor. */
export interface Surroundings { floor: BuiltFloor['floor']; obstacles: Obstacle[] }

/** Columns and the elevator shaft reach the ceiling. Goods stand up to about chest height, and shots pass over them. */
export function reachesCeiling(o: Obstacle) {
  if (o.isWall) return true;
  const [width, depth] = [o.east - o.west, o.south - o.north];
  return Math.abs(width - depth) < 0.01 || width > 7;
}

export function isSolid({ floor, obstacles }: Surroundings, at: THREE.Vector3): boolean {
  const { extent: e } = floor;
  if (at.y < floor.elevation + 0.1 || at.y > floor.ceiling - 0.1 || at.x < e.west || at.x > e.east || at.z < e.north || at.z > e.south) return true;
  return obstacles.some((o) => at.x > o.west && at.x < o.east && at.z > o.north && at.z < o.south && (at.y < floor.elevation + 1.2 || reachesCeiling(o)));
}

export function hasClearLine(built: Surroundings, from: THREE.Vector3, to: THREE.Vector3): boolean {
  const steps = Math.ceil(from.distanceTo(to) / 0.3);
  // Skips the first half metre, which may lie inside whatever was struck.
  for (let i = 2; i < steps; i++) if (isSolid(built, from.clone().lerp(to, i / steps).setY(built.floor.elevation + 1.5))) return false;
  return true;
}

export function touches(target: Target, at: THREE.Vector3, floor: number, margin: number): boolean {
  if (target.isTouched) return target.isTouched(at, margin);
  const { place, radius, height } = target;
  return Math.hypot(place[0] - at.x, place[1] - at.z) < radius + margin && at.y < floor + height + margin;
}

/** How near a bullet passes to a rod. */
export function distanceToRod(from: THREE.Vector3, direction: THREE.Vector3, [a, b]: [THREE.Vector3, THREE.Vector3]): number {
  // Rounding can make the square of a direct hit a little less than zero.
  return Math.sqrt(Math.max(0, new THREE.Ray(from, direction).distanceSqToSegment(a, b)));
}

/** What a bullet strikes, nearest first, and where it ends. A piercing one goes on through every target to the wall. */
export function alongLine<T extends Target>(built: Surroundings, eye: THREE.Vector3, direction: THREE.Vector3, targets: T[], piercing: boolean, most = 90): { struck: T[]; end: THREE.Vector3 } {
  const struck: T[] = [];
  const at = eye.clone();
  for (let far = 0; far < most && !isSolid(built, at); far += 0.1) {
    for (const target of targets) if (!struck.includes(target) && touches(target, at, built.floor.elevation, 0.08)) struck.push(target);
    if (struck.length && !piercing) return { struck: struck.slice(0, 1), end: at };
    at.addScaledVector(direction, 0.1);
  }
  return { struck, end: at };
}

/** What a swung blade reaches: everything within arm's length in front. */
export function withinSwing<T extends Target>(eye: THREE.Vector3, ahead: THREE.Vector3, targets: T[]): T[] {
  return targets.filter(({ place, radius }) => {
    const toward = new THREE.Vector3(place[0] - eye.x, 0, place[1] - eye.z);
    return toward.length() < 1.8 + radius && toward.angleTo(ahead.clone().setY(0)) < 0.8;
  });
}
