const slowest = 0.14;
/** Seconds of the player's own time: how long the store stays at its slowest, and how long it takes to come back to speed. */
const lasts = 1.5;
const speedsUp = 0.9;

/** Slows everything in the store down for a moment, except how fast the player can look around. */
export class SlowMotion {
  private left = 0;

  start() { this.left = lasts + speedsUp; }
  stop() { this.left = 0; }

  /** How much time passes in the store while `seconds` pass for the player. */
  secondsInStore(seconds: number): number {
    if (this.left <= 0) return seconds;
    this.left -= seconds;
    const back = Math.min(1, Math.max(0, 1 - this.left / speedsUp));
    return seconds * (slowest + (1 - slowest) * back * back);
  }
}
