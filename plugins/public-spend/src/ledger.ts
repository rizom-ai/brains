import { randomUUID } from "node:crypto";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import {
  spendFeatureSchema,
  type SpendFeature,
  type SpendRefusal,
  type SpendReservation,
  type SpendStatus,
} from "@brains/contracts";

const MICRO = 1_000_000;
/** The largest monthly budget an owner can set: $10,000. */
export const MAX_MONTHLY_USD: number = 10_000;
/** How long a reservation holds its quote when its caller names no deadline. */
export const DEFAULT_LEASE_MS: number = 10 * 60_000;
const ATTEMPTS = 16;

const microUsd = z.number().int().nonnegative();

const periodSchema = z.object({
  key: z.string(),
  chargedMicroUsd: microUsd,
  features: z.record(
    z.string(),
    z.object({ label: z.string(), chargedMicroUsd: microUsd }),
  ),
});
type Period = z.output<typeof periodSchema>;

const ledgerSchema = z.object({
  revision: z.number().int(),
  budget: z
    .object({
      monthlyMicroUsd: microUsd,
      dailyMicroUsd: microUsd.optional(),
    })
    .optional(),
  month: periodSchema,
  day: periodSchema,
  leases: z.record(
    z.string(),
    z.object({
      feature: spendFeatureSchema,
      quoteMicroUsd: microUsd,
      deadline: z.number(),
    }),
  ),
});
type Ledger = z.output<typeof ledgerSchema>;

type SpendPeriodStatus = SpendStatus["month"];

const monthKey = (now: number): string =>
  new Date(now).toISOString().slice(0, 7);
const dayKey = (now: number): string =>
  new Date(now).toISOString().slice(0, 10);

/**
 * The brain's one budget for model calls it makes for other people: guests
 * in public Ask, visitors in the Paperstage editor. The owner sets a monthly
 * budget and, optionally, a daily ceiling. Each paid call reserves its
 * worst-case quote first and is refused when the month or the day has no
 * room; it settles to its measured cost after, or keeps the whole quote when
 * the cost is unknown or it never settles. Kept in the brain's runtime state,
 * so every process shares it and a restart remembers it.
 */
export class SpendLedger {
  private readonly store: IRuntimeStateStore<Ledger, Ledger>;
  private readonly now: () => number;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    now: () => number = Date.now,
  ) {
    this.store = state.scoped({
      namespace: "public-spend",
      schema: ledgerSchema,
    });
    this.now = now;
  }

  /** Set the monthly budget and the daily ceiling; none removes the ceiling. */
  async setBudget(budget: {
    monthlyUsd: number;
    dailyUsd?: number | undefined;
  }): Promise<boolean> {
    const monthly = Math.floor(budget.monthlyUsd * MICRO);
    const daily =
      budget.dailyUsd === undefined
        ? undefined
        : Math.floor(budget.dailyUsd * MICRO);
    if (
      !Number.isSafeInteger(monthly) ||
      monthly <= 0 ||
      monthly > MAX_MONTHLY_USD * MICRO ||
      (daily !== undefined &&
        (!Number.isSafeInteger(daily) || daily <= 0 || daily > monthly))
    )
      return false;
    const written = await this.transact((ledger) => ({
      result: true,
      next: {
        ...ledger,
        budget: {
          monthlyMicroUsd: monthly,
          ...(daily === undefined ? {} : { dailyMicroUsd: daily }),
        },
      },
    }));
    return written === true;
  }

  /**
   * Take a monthly budget a feature kept before this ledger existed: it
   * becomes the brain's only when none is set (true then). The charge it
   * recorded this month is carried over under the feature either way.
   */
  async adoptBudget(
    feature: SpendFeature,
    monthlyMicroUsd: number,
    chargedMicroUsd: number,
  ): Promise<boolean> {
    const parsed = spendFeatureSchema.parse(feature);
    if (
      !Number.isSafeInteger(monthlyMicroUsd) ||
      monthlyMicroUsd <= 0 ||
      monthlyMicroUsd > MAX_MONTHLY_USD * MICRO ||
      !Number.isSafeInteger(chargedMicroUsd) ||
      chargedMicroUsd < 0
    )
      return false;
    const adopted = await this.transact((ledger) => {
      const carried =
        chargedMicroUsd > 0 ? charged(ledger, parsed, chargedMicroUsd) : ledger;
      return {
        result: ledger.budget === undefined,
        next: {
          ...carried,
          budget: ledger.budget ?? { monthlyMicroUsd },
        },
      };
    });
    return adopted === true;
  }

  /** Hold room for one call of `feature`, quoted at its worst-case cost. */
  async reserve(
    feature: SpendFeature,
    quoteMicroUsd: number,
    leaseMs: number = DEFAULT_LEASE_MS,
  ): Promise<SpendReservation> {
    const parsed = spendFeatureSchema.parse(feature);
    if (!Number.isSafeInteger(quoteMicroUsd) || quoteMicroUsd < 0)
      throw new Error("A quote is a whole, non-negative number of micro-USD");
    const leaseId = randomUUID();
    const result = await this.transact<SpendReservation>((ledger, now) => {
      const refusal = refusalFor(ledger, quoteMicroUsd);
      if (refusal) return { result: { kind: "refused", reason: refusal } };
      return {
        result: { kind: "reserved", leaseId },
        next: {
          ...ledger,
          leases: {
            ...ledger.leases,
            [leaseId]: {
              feature: parsed,
              quoteMicroUsd,
              deadline: now + leaseMs,
            },
          },
        },
      };
    });
    return result ?? { kind: "refused", reason: "busy" };
  }

  /**
   * Settle a reservation: charge its measured cost, or its whole quote when
   * the cost is `unknown`. False when the lease is gone (settled, or charged
   * its quote once overdue).
   */
  async settle(leaseId: string, cost: number | "unknown"): Promise<boolean> {
    if (cost !== "unknown" && (!Number.isSafeInteger(cost) || cost < 0))
      throw new Error("A cost is a whole, non-negative number of micro-USD");
    const result = await this.transact((ledger) => {
      const lease = ledger.leases[leaseId];
      if (!lease) return { result: false };
      const { [leaseId]: _settled, ...leases } = ledger.leases;
      const charge = cost === "unknown" ? lease.quoteMicroUsd : cost;
      return {
        result: true,
        next: { ...charged(ledger, lease.feature, charge), leases },
      };
    });
    return result === true;
  }

  /** The owner's view: budget, this month and today, and what refuses now. */
  async status(): Promise<SpendStatus> {
    const now = this.now();
    const ledger = current(await this.store.get("ledger"), now);
    return {
      budget: ledger.budget,
      month: periodStatus(ledger.month),
      day: periodStatus(ledger.day),
      heldMicroUsd: held(ledger),
      refusing: refusalFor(ledger, 0, true),
    };
  }

  /**
   * Read, bring up to date (new month, new day, overdue leases charged their
   * quote) and write back with compare-and-set; undefined when the write
   * kept losing to other processes.
   */
  private async transact<T>(
    step: (ledger: Ledger, now: number) => { result: T; next?: Ledger },
    attempts = ATTEMPTS,
  ): Promise<T | undefined> {
    if (attempts === 0) return undefined;
    const now = this.now();
    const stored = await this.store.get("ledger");
    const ledger = current(stored, now);
    const { result, next } = step(ledger, now);
    const changed = next ?? ledger;
    if (stored && !next && changed === ledger && sameAs(stored, ledger))
      return result;
    const written = stored
      ? await this.store.compareAndSet("ledger", stored, {
          ...changed,
          revision: stored.revision + 1,
        })
      : await this.store.setIfNotExists("ledger", changed);
    return written ? result : this.transact(step, attempts - 1);
  }
}

/** A ledger brought up to `now`: periods rolled over, overdue leases charged. */
function current(stored: Ledger | null, now: number): Ledger {
  const base: Ledger = stored ?? {
    revision: 0,
    month: emptyPeriod(monthKey(now)),
    day: emptyPeriod(dayKey(now)),
    leases: {},
  };
  const rolled: Ledger = {
    ...base,
    month:
      base.month.key === monthKey(now)
        ? base.month
        : emptyPeriod(monthKey(now)),
    day: base.day.key === dayKey(now) ? base.day : emptyPeriod(dayKey(now)),
  };
  const overdue = Object.entries(rolled.leases).filter(
    ([, lease]) => now >= lease.deadline,
  );
  return overdue.reduce<Ledger>((ledger, [id, lease]) => {
    const { [id]: _overdue, ...leases } = ledger.leases;
    return {
      ...charged(ledger, lease.feature, lease.quoteMicroUsd),
      leases,
    };
  }, rolled);
}

function emptyPeriod(key: string): Period {
  return { key, chargedMicroUsd: 0, features: {} };
}

function charged(
  ledger: Ledger,
  feature: SpendFeature,
  amount: number,
): Ledger {
  const add = (period: Period): Period => ({
    ...period,
    chargedMicroUsd: period.chargedMicroUsd + amount,
    features: {
      ...period.features,
      [feature.id]: {
        label: feature.label,
        chargedMicroUsd:
          (period.features[feature.id]?.chargedMicroUsd ?? 0) + amount,
      },
    },
  });
  return { ...ledger, month: add(ledger.month), day: add(ledger.day) };
}

function held(ledger: Ledger): number {
  return Object.values(ledger.leases).reduce(
    (sum, lease) => sum + lease.quoteMicroUsd,
    0,
  );
}

/**
 * Why a call quoted at `quote` is refused, if it is. With `atAll`, whether
 * any call is refused now: the period is used up, not merely too full for
 * this quote.
 */
function refusalFor(
  ledger: Ledger,
  quote: number,
  atAll = false,
): Exclude<SpendRefusal, "busy"> | undefined {
  const budget = ledger.budget;
  if (!budget) return "no-budget";
  const committed = held(ledger);
  const full = (charged: number, cap: number): boolean =>
    atAll ? charged + committed >= cap : charged + committed + quote > cap;
  if (full(ledger.month.chargedMicroUsd, budget.monthlyMicroUsd))
    return "month-used";
  if (
    budget.dailyMicroUsd !== undefined &&
    full(ledger.day.chargedMicroUsd, budget.dailyMicroUsd)
  )
    return "day-used";
  return undefined;
}

function periodStatus(period: Period): SpendPeriodStatus {
  return {
    key: period.key,
    chargedMicroUsd: period.chargedMicroUsd,
    features: Object.entries(period.features).map(([id, feature]) => ({
      id,
      label: feature.label,
      chargedMicroUsd: feature.chargedMicroUsd,
    })),
  };
}

function sameAs(stored: Ledger, ledger: Ledger): boolean {
  return JSON.stringify(stored) === JSON.stringify(ledger);
}
