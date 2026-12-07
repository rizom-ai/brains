import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { PublicAskAllowance } from "./public-asks";

/**
 * Being searched is bounded by the brain searched. Each caller (any brain,
 * signed or not) may search it so many times an hour, and every search
 * counts against the daily allowance public questions have, so the owner's
 * one switch and one budget hold for both. Past either, the caller is told
 * how long until it may search again.
 */

const HOUR = 3_600_000;
const DAY = 86_400_000;
/** Concurrent callers race on one caller's record; a lost write is retried. */
const MAX_WRITE_ATTEMPTS = 16;
/** Unsigned callers cannot be told apart, so they share one count. */
const ANONYMOUS = "anonymous";

export type SearchAdmission =
  { ok: true } | { ok: false; retryAfterSeconds: number };

/** What the handler needs: a yes, or how long the caller should wait. */
export interface SearchAllowance {
  admit(caller: string | null): Promise<SearchAdmission>;
}

const hourCountSchema = z.object({
  /** The hour counted, as whole hours since the epoch. */
  hour: z.number().int().nonnegative(),
  searches: z.number().int().nonnegative(),
});

type HourCount = z.output<typeof hourCountSchema>;

/** Seconds from `now` to the end of the window `size` milliseconds long. */
function secondsLeft(now: number, size: number): number {
  return Math.ceil((size - (now % size)) / 1_000);
}

/** The allowance kept in runtime state, one record per caller. */
export class RuntimeSearchAllowance implements SearchAllowance {
  private readonly perHour: number;
  private readonly store: ClassRuntimeStateStore<HourCount>;
  private readonly daily: PublicAskAllowance;
  private readonly now: () => number;

  constructor(
    perHour: number,
    runtimeState: ClassRuntimeState,
    daily: PublicAskAllowance,
    options: { now?: () => number } = {},
  ) {
    this.perHour = perHour;
    this.store = runtimeState.scoped({
      namespace: "a2a.search-hours",
      schema: hourCountSchema,
    });
    this.daily = daily;
    this.now = options.now ?? Date.now;
  }

  async admit(caller: string | null): Promise<SearchAdmission> {
    const now = this.now();
    if (!(await this.countHour(caller ?? ANONYMOUS, Math.floor(now / HOUR)))) {
      return { ok: false, retryAfterSeconds: secondsLeft(now, HOUR) };
    }
    const daily = await this.daily.admit(caller);
    return daily.ok
      ? { ok: true }
      : { ok: false, retryAfterSeconds: secondsLeft(now, DAY) };
  }

  /**
   * Count one search in the caller's hour under compare-and-set: false when
   * its hour is full, and nothing is counted.
   */
  private async countHour(
    key: string,
    hour: number,
    attempt = 1,
  ): Promise<boolean> {
    const current = await this.store.get(key);
    const counted = current?.hour === hour ? current : { hour, searches: 0 };
    if (counted.searches >= this.perHour) return false;
    const next: HourCount = { hour, searches: counted.searches + 1 };
    const written = current
      ? await this.store.compareAndSet(key, current, next)
      : await this.store.setIfNotExists(key, next);
    if (written) return true;
    if (attempt >= MAX_WRITE_ATTEMPTS) {
      throw new Error("Search allowance could not be recorded");
    }
    return this.countHour(key, hour, attempt + 1);
  }
}
