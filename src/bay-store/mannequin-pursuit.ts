import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import type { Mannequin } from './mannequin';
import type { WalkingGrid } from './walking-grid';

const reach = 0.95;
const levelDistance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Where the mannequins of one floor walk. The clever ones step out of the player's aim, and come round behind. */
export class MannequinPursuit {
  private behind: Point = [0, 0];

  /** `grid` leads to the player and `gridBehind` to a place behind them. */
  constructor(private grid: WalkingGrid, private gridBehind: WalkingGrid) {}

  aimAt(player: Point, ahead: THREE.Vector3) {
    this.grid.aimAt(player);
    const back = ahead.clone().setY(0).normalize().multiplyScalar(-5);
    this.behind = this.gridBehind.nearestPlace([player[0] + back.x, player[1] + back.z])!;
    this.gridBehind.aimAt(this.behind);
  }

  /** Walks one on. Returns true when it is close enough to strike. */
  chase(m: Mannequin, others: Mannequin[], seconds: number, player: Point, ahead: THREE.Vector3): boolean {
    const far = levelDistance(m.place, player);
    if (far < reach) return true;
    const before = m.place;
    const dodge = m.kind.clever ? this.dodge(m, seconds, player, ahead) : 0;
    // The last few metres are straight at the player, from wherever it has got to.
    const goesBehind = m.kind.clever && far > 6 && levelDistance(before, this.behind) > 1.5;
    const after = goesBehind ? this.gridBehind.stepToward(before, this.behind, m.speed * seconds) : this.grid.stepToward(before, player, m.speed * seconds);
    let [east, south] = [-ahead.z * dodge * 4.5 * seconds, ahead.x * dodge * 4.5 * seconds];
    const push = 0.6 * m.speed * seconds;
    for (const other of others) {
      const apart = levelDistance(before, other.place);
      if (other === m || apart > 0.7 || apart === 0) continue;
      east += (push * (before[0] - other.place[0])) / apart;
      south += (push * (before[1] - other.place[1])) / apart;
    }
    m.walk(seconds, after === before ? player : after);
    m.moveTo(this.grid.move(after, east, south));
    return false;
  }

  /** Which way it is jumping aside: 1 to the player's right, -1 to the left, 0 when it is not. */
  private dodge(m: Mannequin, seconds: number, player: Point, ahead: THREE.Vector3): number {
    m.dodgeSeconds -= seconds;
    if (m.dodgeSeconds > 0) return m.dodgeSide;
    const toward = new THREE.Vector3(m.place[0] - player[0], 0, m.place[1] - player[1]);
    const isAimedAt = toward.length() > 2.5 && toward.length() < 20 && toward.angleTo(ahead.clone().setY(0)) < Math.atan(0.5 / toward.length());
    // Rests for a moment between two jumps, so that it can be hit.
    if (!isAimedAt || m.dodgeSeconds > -1.1) return 0;
    m.dodgeSeconds = 0.35;
    m.dodgeSide = Math.random() < 0.5 ? 1 : -1;
    return m.dodgeSide;
  }
}
