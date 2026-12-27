import * as THREE from 'three';
import type { Point, Rectangle } from '../building-dimensions';
import { cannon, caughtInBlast, caughtInSweep, PlasmaBall, PlasmaBlast } from './plasma-cannon';
import type { BuiltFloor } from './store-floors';

export interface Target { place: Point; middle: THREE.Vector3; radius: number }

/** Columns and the elevator shaft reach the ceiling. Goods stand up to about chest height, and plasma passes over them. */
export function reachesCeiling(o: Rectangle) {
  const [width, depth] = [o.east - o.west, o.south - o.north];
  return Math.abs(width - depth) < 0.01 || width > 7;
}

/** The balls and blasts in the air on one floor. */
export class PlasmaFire {
  private balls: PlasmaBall[] = [];
  private blasts: PlasmaBlast[] = [];
  constructor(private building: THREE.Object3D) {}

  shoot(eye: THREE.Vector3, direction: THREE.Vector3) {
    const ball = new PlasmaBall(eye.clone().addScaledVector(direction, 0.6).add(new THREE.Vector3(0, -0.15, 0)), direction);
    this.balls.push(ball);
    this.building.add(ball.mesh);
  }

  /** Calls `strike` with whatever each bursting ball catches. */
  update<T extends Target>(seconds: number, built: BuiltFloor, targets: T[], eye: THREE.Vector3, ahead: THREE.Vector3, strike: (caught: T[], from: THREE.Vector3) => void) {
    this.balls = this.balls.filter((ball) => {
      if (!ball.fly(seconds, (at) => isSolid(built, at) || targets.some((t) => Math.hypot(t.place[0] - at.x, t.place[1] - at.z) < t.radius + cannon.ballRadius))) return true;
      this.building.remove(ball.mesh);
      const at = ball.mesh.position;
      const canReach = (from: THREE.Vector3, to: THREE.Vector3) => hasClearLine(built, from, to);
      const caught = [...new Set([...caughtInBlast(at, targets, canReach), ...caughtInSweep(eye, ahead, targets, canReach)])];
      const blast = new PlasmaBlast(at, caught.map((t) => t.middle));
      this.blasts.push(blast);
      this.building.add(blast.mesh);
      strike(caught, at);
      return false;
    });
    this.blasts = this.blasts.filter((blast) => {
      if (blast.fade(seconds)) return true;
      this.building.remove(blast.mesh);
      blast.dispose();
      return false;
    });
  }

  clear() {
    for (const thing of [...this.balls, ...this.blasts]) this.building.remove(thing.mesh);
    this.balls = [];
    this.blasts = [];
  }
}

function isSolid({ floor, obstacles }: BuiltFloor, at: THREE.Vector3): boolean {
  const { extent: e } = floor;
  if (at.y < floor.elevation + 0.1 || at.y > floor.ceiling - 0.1 || at.x < e.west || at.x > e.east || at.z < e.north || at.z > e.south) return true;
  return obstacles.some((o) => at.x > o.west && at.x < o.east && at.z > o.north && at.z < o.south && (at.y < floor.elevation + 1.2 || reachesCeiling(o)));
}

function hasClearLine(built: BuiltFloor, from: THREE.Vector3, to: THREE.Vector3): boolean {
  const steps = Math.ceil(from.distanceTo(to) / 0.3);
  // Skips the first half metre, which may lie inside whatever the ball struck.
  for (let i = 2; i < steps; i++) if (isSolid(built, from.clone().lerp(to, i / steps).setY(built.floor.elevation + 1.5))) return false;
  return true;
}
