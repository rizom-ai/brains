/**
 * Leading + trailing debounce.
 *
 * - First call fires immediately (leading edge)
 * - Subsequent calls within the delay window are collapsed
 * - After the window settles, fires once more if there were extra calls (trailing edge)
 *
 * Result: N rapid calls within a window → at most 2 executions.
 */
export class LeadingTrailingDebounce {
  private readonly fn: () => void;
  private readonly delayMs: number;
  private timeout: Timer | undefined;

  constructor(fn: () => void, delayMs: number) {
    this.fn = fn;
    this.delayMs = delayMs;
  }

  trigger(): void {
    // Open the window before calling user code so a nested trigger joins it.
    const leading = this.timeout === undefined;
    clearTimeout(this.timeout);
    this.timeout = setTimeout((): void => {
      this.timeout = undefined;
      if (!leading) this.fn();
    }, this.delayMs);
    if (leading) this.fn();
  }

  dispose(): void {
    clearTimeout(this.timeout);
    this.timeout = undefined;
  }
}

/**
 * Trailing-only debounce.
 *
 * Fires once after the triggers go quiet for the delay window; every
 * trigger resets the window. Use this when the work must observe effects
 * that land *after* the trigger (e.g. committing files that an event
 * subscriber is still writing) — a leading edge would run too early.
 */
export class TrailingDebounce {
  private readonly fn: () => void;
  private readonly delayMs: number;
  private timeout: Timer | undefined;

  constructor(fn: () => void, delayMs: number) {
    this.fn = fn;
    this.delayMs = delayMs;
  }

  trigger(): void {
    if (this.timeout) clearTimeout(this.timeout);
    this.timeout = setTimeout((): void => {
      this.timeout = undefined;
      this.fn();
    }, this.delayMs);
  }

  dispose(): void {
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = undefined;
    }
  }
}
