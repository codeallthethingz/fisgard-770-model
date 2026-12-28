import * as THREE from 'three';
import type { Point } from '../building-dimensions';
import type { Mannequin } from './mannequin';
import type { Dodge } from './mannequin-kinds';
import type { WalkingGrid } from './walking-grid';

const reach = 0.95;
const runningSpeed = 5.5;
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

  /** Runs one straight to a place, through the others. Returns false when something is in the way. */
  run(m: Mannequin, to: Point, seconds: number): boolean {
    const [east, south] = [to[0] - m.place[0], to[1] - m.place[1]];
    const share = Math.min(1, (runningSpeed * seconds) / (Math.hypot(east, south) || 1));
    const after = this.grid.move(m.place, east * share, south * share);
    const hasMoved = levelDistance(after, m.place) > 0;
    m.walk(seconds * 2, to);
    m.moveTo(after);
    return hasMoved || seconds === 0;
  }

  /** Walks one on. Returns true when it is close enough to strike. */
  chase(m: Mannequin, others: Mannequin[], seconds: number, player: Point, ahead: THREE.Vector3): boolean {
    const far = levelDistance(m.place, player);
    if (far < reach) return true;
    const before = m.place;
    const dodge = m.kind.dodge ? this.dodge(m, m.kind.dodge, seconds, player, ahead) : 0;
    // The last few metres are straight at the player, from wherever it has got to.
    const goesBehind = m.kind.dodge && far > 6 && levelDistance(before, this.behind) > 1.5;
    const after = goesBehind ? this.gridBehind.stepToward(before, this.behind, m.speed * seconds) : this.grid.stepToward(before, player, m.speed * seconds);
    let [east, south] = [-ahead.z * dodge * seconds, ahead.x * dodge * seconds];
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

  /** How fast it is jumping aside: above 0 to the player's right, below 0 to the left, 0 when it is not. */
  private dodge(m: Mannequin, { metresPerSecond, seconds: lasts, rest, within, aimWithin }: Dodge, seconds: number, player: Point, ahead: THREE.Vector3): number {
    m.dodgeSeconds -= seconds;
    if (m.dodgeSeconds > 0) return m.dodgeSide * metresPerSecond;
    const toward = new THREE.Vector3(m.place[0] - player[0], 0, m.place[1] - player[1]);
    const isAimedAt = toward.length() > 2.5 && toward.length() < within && toward.angleTo(ahead.clone().setY(0)) < Math.atan(aimWithin / toward.length());
    // Rests for a moment between two jumps, so that it can be hit.
    if (!isAimedAt || m.dodgeSeconds > -rest) return 0;
    m.dodgeSeconds = lasts;
    m.dodgeSide = Math.random() < 0.5 ? 1 : -1;
    return m.dodgeSide * metresPerSecond;
  }
}
