import { countedNetwork } from "@brains/utils/network";

export interface AttemptLimits {
  /** Attempts one network may make in a window. */
  perNetwork: number;
  /** Attempts all networks may make in a window together. */
  overall: number;
  /**
   * Of those, the ones for networks that made one in the window already, and
   * for visitors it cannot tell apart: none of them can be known to be new.
   * The rest is kept for first attempts, so a few networks cannot take it all.
   * Without it, nothing is kept.
   */
  again?: number;
  windowSeconds: number;
}

/** What visitors the host resolved no address for count under together. */
const UNKNOWN = { name: "unknown", limited: true };

/**
 * Bounds what anyone may ask of the brain without an account, in memory. The
 * overall limit also bounds how many networks are remembered.
 */
export class AttemptLimiter {
  readonly limits: AttemptLimits;
  private readonly now: () => number;
  private readonly byNetwork = new Map<
    string,
    { limited: boolean; attempts: number[] }
  >();

  constructor(limits: AttemptLimits, now: () => number = Date.now) {
    this.limits = limits;
    this.now = now;
  }

  /**
   * Counts an attempt by the visitor at the address the host resolved; false,
   * and not counted, past any limit. A local address has none of its own: it
   * may stand for every visitor.
   */
  admit(visitorAddress: string | undefined): boolean {
    const { name, limited } = countedNetwork(visitorAddress) ?? UNKNOWN;
    const now = this.now();
    const since = now - this.limits.windowSeconds * 1000;
    for (const [known, { limited, attempts }] of this.byNetwork) {
      const active = attempts.filter((attemptedAt) => attemptedAt > since);
      if (active.length === 0) this.byNetwork.delete(known);
      else this.byNetwork.set(known, { limited, attempts: active });
    }
    const counted = [...this.byNetwork.values()];
    const overall = counted.reduce(
      (total, { attempts }) => total + attempts.length,
      0,
    );
    const attempts = this.byNetwork.get(name)?.attempts ?? [];
    if (
      overall >= this.limits.overall ||
      (limited && attempts.length >= this.limits.perNetwork)
    ) {
      return false;
    }
    const { again = this.limits.overall } = this.limits;
    const first = limited && attempts.length === 0;
    // Each network with limits of its own has one first attempt among these.
    const firsts = counted.filter((network) => network.limited).length;
    if (!first && overall - firsts >= again) return false;
    this.byNetwork.set(name, { limited, attempts: [...attempts, now] });
    return true;
  }
}
