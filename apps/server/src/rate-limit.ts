/**
 * Token bucket. Allows bursts, such as a client sending everything it wrote offline, but not a
 * sustained flood.
 */
export class RateLimit {
  private tokens: number;
  private last: number;

  constructor(
    private burst: number,
    private perSecond: number,
    now = Date.now(),
  ) {
    this.tokens = burst;
    this.last = now;
  }

  /** Whether one more message is allowed. */
  take(now = Date.now()): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}
