import type { Point, Rectangle } from '../building-dimensions';

const cell = 0.5;

/** The parts of one floor that a walker of the given radius can stand on, and the way from anywhere to a target. */
export class WalkingGrid {
  readonly columns: number;
  readonly rows: number;
  private blocked: Uint8Array;
  private steps: Int32Array;

  constructor(private extent: Rectangle, private obstacles: Rectangle[], private radius: number) {
    this.columns = Math.floor((extent.east - extent.west) / cell);
    this.rows = Math.floor((extent.south - extent.north) / cell);
    this.blocked = new Uint8Array(this.columns * this.rows);
    this.steps = new Int32Array(this.columns * this.rows).fill(-1);
    for (let i = 0; i < this.blocked.length; i++) this.blocked[i] = this.canStand(...this.centre(i)) ? 0 : 1;
  }

  canStand(east: number, south: number): boolean {
    const { extent: e, radius: r } = this;
    if (east < e.west + r || east > e.east - r || south < e.north + r || south > e.south - r) return false;
    return !this.obstacles.some((o) => east > o.west - r && east < o.east + r && south > o.north - r && south < o.south + r);
  }

  /** Lets walkers through where one of the obstacles stood. */
  open(gone: Rectangle) {
    this.obstacles = this.obstacles.filter((o) => o !== gone);
    for (let i = 0; i < this.blocked.length; i++) if (this.blocked[i] && this.canStand(...this.centre(i))) this.blocked[i] = 0;
  }

  /** Slides along whatever is in the way. */
  move([east, south]: Point, eastBy: number, southBy: number): Point {
    const nextEast = this.canStand(east + eastBy, south) ? east + eastBy : east;
    return [nextEast, this.canStand(nextEast, south + southBy) ? south + southBy : south];
  }

  /** Counts the steps from every place to the target. */
  aimAt(target: Point) {
    this.steps.fill(-1);
    const start = this.nearestOpen(target);
    if (start === null) return;
    const queue = [start];
    this.steps[start] = 0;
    for (let head = 0; head < queue.length; head++) for (const next of this.neighbours(queue[head])) {
      if (this.steps[next] !== -1) continue;
      this.steps[next] = this.steps[queue[head]] + 1;
      queue.push(next);
    }
  }

  /** Walking distance in metres to the target last aimed at, or infinity when there is no way. */
  distance(from: Point): number {
    const at = this.nearestOpen(from);
    return at === null || this.steps[at] < 0 ? Infinity : this.steps[at] * cell;
  }

  /** The middle of the neighbouring cell nearest the target. */
  next(from: Point): Point | null {
    const at = this.nearestOpen(from);
    if (at === null || this.steps[at] <= 0) return null;
    return this.centre(this.neighbours(at).reduce((best, i) => (this.steps[i] >= 0 && this.steps[i] < this.steps[best] ? i : best), at));
  }

  /** Walks up to `length` metres along the way to the target last aimed at. */
  stepToward(from: Point, target: Point, length: number): Point {
    const at = this.nearestOpen(from);
    if (at === null) return from;
    const near = Math.hypot(target[0] - from[0], target[1] - from[1]) < 2;
    const straight = [near ? target : null, this.next(from)].find((goal) => goal && this.isClear(from, goal));
    // When a corner is in the way, first back to the middle of the aisle: the way between two middles is always clear.
    const goal = straight ?? this.centre(at);
    const [east, south] = [goal[0] - from[0], goal[1] - from[1]];
    const share = Math.min(1, length / (Math.hypot(east, south) || 1));
    return straight ? [from[0] + east * share, from[1] + south * share] : this.move(from, east * share, south * share);
  }

  /** Whether a walker can go in a straight line from one place it can stand on to another. */
  private isClear(from: Point, to: Point): boolean {
    const r = this.radius;
    return this.canStand(...from) && this.canStand(...to) && !this.obstacles.some((o) => {
      let [enters, leaves] = [0, 1];
      for (const [start, end, low, high] of [[from[0], to[0], o.west - r, o.east + r], [from[1], to[1], o.north - r, o.south + r]]) {
        if (start === end) {
          if (start <= low || start >= high) return false;
          continue;
        }
        const [a, b] = [(low - start) / (end - start), (high - start) / (end - start)];
        enters = Math.max(enters, Math.min(a, b));
        leaves = Math.min(leaves, Math.max(a, b));
      }
      return enters < leaves;
    });
  }

  /** The open place nearest to a point, however far that is. */
  nearestPlace(from: Point): Point | null {
    const away = ([east, south]: Point) => Math.hypot(east - from[0], south - from[1]);
    return this.openPlaces().reduce<Point | null>((best, at) => (best && away(best) <= away(at) ? best : at), null);
  }

  openPlaces(): Point[] {
    return Array.from(this.blocked.keys()).filter((i) => !this.blocked[i]).map((i) => this.centre(i));
  }

  private centre(i: number): Point {
    return [this.extent.west + ((i % this.columns) + 0.5) * cell, this.extent.north + (Math.floor(i / this.columns) + 0.5) * cell];
  }

  private neighbours(i: number): number[] {
    const [column, row] = [i % this.columns, Math.floor(i / this.columns)];
    const around: number[] = [];
    if (column > 0) around.push(i - 1);
    if (column < this.columns - 1) around.push(i + 1);
    if (row > 0) around.push(i - this.columns);
    if (row < this.rows - 1) around.push(i + this.columns);
    return around.filter((n) => !this.blocked[n]);
  }

  private nearestOpen([east, south]: Point): number | null {
    const column = Math.min(this.columns - 1, Math.max(0, Math.floor((east - this.extent.west) / cell)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor((south - this.extent.north) / cell)));
    let best: number | null = null;
    let nearest = Infinity;
    for (let r = Math.max(0, row - 2); r <= Math.min(this.rows - 1, row + 2); r++) for (let c = Math.max(0, column - 2); c <= Math.min(this.columns - 1, column + 2); c++) {
      const i = r * this.columns + c;
      const away = Math.hypot(this.centre(i)[0] - east, this.centre(i)[1] - south);
      if (!this.blocked[i] && away < nearest) [best, nearest] = [i, away];
    }
    return best;
  }
}
