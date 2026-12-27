import type { Point } from '../building-dimensions';
import { reachesCeiling } from './line-of-fire';
import type { PlayerInput } from './player-input';
import type { BuiltFloor } from './store-floors';
import { WalkingGrid } from './walking-grid';

export const bodyRadius = 0.35;
const takeOffSpeed = 4.7;
const gravity = 11;

/** Where the player stands or jumps. In the air only columns and walls are in the way, so a jump crosses the counters. */
export class PlayerBody {
  place: Point = [0, 0];
  /** How far the feet are off the floor, in metres. */
  height = 0;
  private rising = 0;
  private inAir!: WalkingGrid;

  /** Puts the player on a floor. */
  goTo({ floor, obstacles }: BuiltFloor, place: Point) {
    this.place = place;
    this.height = this.rising = 0;
    this.inAir = new WalkingGrid(floor.extent, obstacles.filter(reachesCeiling), bodyRadius);
  }

  get jumping() { return this.height > 0 || this.rising > 0; }

  /** Returns false when already in the air. */
  jump(): boolean {
    if (this.jumping) return false;
    this.rising = takeOffSpeed;
    return true;
  }

  /** Walks or flies on as the keys ask, and returns the metres covered. */
  move(seconds: number, input: PlayerInput, onFloor: WalkingGrid): number {
    const { forward, right, turn, running } = input.movement();
    input.yaw += turn * seconds * 2.2;
    const before = this.place;
    if (this.jumping) {
      this.rising -= gravity * seconds;
      this.height = Math.max(0, this.height + this.rising * seconds);
      if (this.height === 0) this.rising = 0;
    }
    if (!this.jumping && !onFloor.canStand(...before)) {
      this.place = slideOff(before, onFloor, 5 * seconds);
      return 0;
    }
    const grid = this.jumping && this.inAir.canStand(...before) ? this.inAir : onFloor;
    const step = ((running ? 7.5 : 4.6) * seconds) / Math.max(1, Math.hypot(forward, right));
    const [sin, cos] = [Math.sin(input.yaw), Math.cos(input.yaw)];
    this.place = grid.move(before, (-sin * forward + cos * right) * step, (-cos * forward - sin * right) * step);
    return Math.hypot(this.place[0] - before[0], this.place[1] - before[1]);
  }
}

/** Glides off whatever the player came down on, to the nearest open floor. */
export function slideOff(from: Point, grid: WalkingGrid, length: number): Point {
  const open = grid.nearestPlace(from);
  if (!open) return from;
  const away = Math.hypot(open[0] - from[0], open[1] - from[1]);
  const share = Math.min(1, length / (away || 1));
  return [from[0] + (open[0] - from[0]) * share, from[1] + (open[1] - from[1]) * share];
}
