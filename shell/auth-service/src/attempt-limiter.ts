export interface AttemptLimits {
  /** Attempts one source may make in a window. */
  perSource: number;
  /** Attempts all sources may make in a window together. */
  overall: number;
  windowSeconds: number;
}

/**
 * Bounds what anyone may ask of the brain without an account, in memory. The
 * overall limit also bounds how many sources are remembered.
 */
export class AttemptLimiter {
  readonly limits: AttemptLimits;
  private readonly now: () => number;
  private readonly bySource = new Map<string, number[]>();

  constructor(limits: AttemptLimits, now: () => number = Date.now) {
    this.limits = limits;
    this.now = now;
  }

  /** Counts an attempt; false, and not counted, past either limit. */
  admit(source: string): boolean {
    const now = this.now();
    const since = now - this.limits.windowSeconds * 1000;
    for (const [known, attempts] of this.bySource) {
      const active = attempts.filter((attemptedAt) => attemptedAt > since);
      if (active.length === 0) this.bySource.delete(known);
      else this.bySource.set(known, active);
    }
    const overall = [...this.bySource.values()].reduce(
      (total, attempts) => total + attempts.length,
      0,
    );
    const attempts = this.bySource.get(source) ?? [];
    if (
      overall >= this.limits.overall ||
      attempts.length >= this.limits.perSource
    ) {
      return false;
    }
    this.bySource.set(source, [...attempts, now]);
    return true;
  }
}
