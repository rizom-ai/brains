import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";

/**
 * What each paid call costs the brain, in millionths of a dollar, rounded up.
 * Measured 2026-12-10 from real calls with the brain's own prompts and
 * settings, priced at the provider's published rates:
 *
 * - piece: gpt-image-2, 1024x1024, medium quality: 1,756 image output tokens
 *   at $30 per 1M ($0.053, as OpenAI's per-image table lists) plus ~170
 *   prompt tokens.
 * - strip: gpt-image-2, 1536x1024, medium: 1,372 image output tokens
 *   ($0.041) plus ~210 prompt tokens.
 *   (https://developers.openai.com/api/docs/guides/image-generation, read
 *   2026-12-10.)
 * - outline: gpt-6-luna, ~1,800 input and ~3,400 output tokens (2,100 of
 *   them reasoning) at $0.10 / $0.125 cache write / $0.50 per 1M: $0.002 a
 *   call, written at most twice; counted with room for a full set list.
 * - answer: gpt-6-luna, ~1,060 input and ~200 output tokens: $0.0002, plus
 *   the search.
 *   (https://developers.openai.com/api/docs/models/gpt-6-luna, as priced in
 *   the AI service's own table.)
 */
export const PAID_CALL_COST_MICRO_USD = {
  piece: 55_000,
  strip: 45_000,
  outline: 5_000,
  answer: 1_000,
} as const;
export type PaidCall = keyof typeof PAID_CALL_COST_MICRO_USD;

/** What the brain spends on paid paperstage calls in a day, unless its owner sets otherwise. */
export const DEFAULT_DAILY_SPEND_CAP_USD = 5;

const MICRO = 1_000_000;
const DAY = 86_400_000;

const spendSchema = z.object({
  revision: z.number().int(),
  /** The UTC day, as days since 1970. */
  day: z.number().int(),
  spentMicroUsd: z.number().int(),
  /** The cap in force today, as the brain's owner set it. */
  capMicroUsd: z.number().int(),
});
type Spend = z.output<typeof spendSchema>;

/**
 * The brain's daily spend on paid paperstage calls, kept in its runtime state
 * so a restart remembers it and every process shares it. A call is charged
 * before it is made; once the day's cap would be passed, it is refused. The
 * day is the UTC day.
 */
export class SpendBudget {
  private readonly store: IRuntimeStateStore<Spend, Spend>;
  private readonly now: () => number;
  private readonly cap: number | undefined;

  /** `capUsd` is the owner's; a caller without one holds to the cap set today. */
  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    now: () => number,
    capUsd?: number,
  ) {
    this.store = state.scoped({
      namespace: "paperstage-spend",
      schema: spendSchema,
    });
    this.now = now;
    this.cap = capUsd === undefined ? undefined : Math.round(capUsd * MICRO);
  }

  /** The cap this budget holds to when nothing is recorded for today. */
  capMicroUsd(): number {
    return this.cap ?? DEFAULT_DAILY_SPEND_CAP_USD * MICRO;
  }

  /** Whether the day's cap still has room for `call`, without charging it. */
  async has(call: PaidCall): Promise<boolean> {
    const today = this.today(await this.store.get("spend"));
    return (
      today.spentMicroUsd + PAID_CALL_COST_MICRO_USD[call] <= today.capMicroUsd
    );
  }

  /** Charge `call` to the day, if the cap allows. */
  async charge(
    call: PaidCall,
    attempts = 8,
  ): Promise<"allowed" | "over" | "busy"> {
    if (attempts === 0) return "busy";
    const current = await this.store.get("spend");
    const today = this.today(current);
    const spent = today.spentMicroUsd + PAID_CALL_COST_MICRO_USD[call];
    if (spent > today.capMicroUsd) return "over";
    const next: Spend = {
      ...today,
      revision: (current?.revision ?? 0) + 1,
      spentMicroUsd: spent,
    };
    const written = current
      ? await this.store.compareAndSet("spend", current, next)
      : await this.store.setIfNotExists("spend", next);
    return written ? "allowed" : this.charge(call, attempts - 1);
  }

  /** Today's record: a new day starts from nothing, under this budget's cap. */
  private today(current: Spend | null): Spend {
    const day = Math.floor(this.now() / DAY);
    if (current?.day === day)
      return { ...current, capMicroUsd: this.cap ?? current.capMicroUsd };
    return {
      revision: current?.revision ?? 0,
      day,
      spentMicroUsd: 0,
      capMicroUsd: this.capMicroUsd(),
    };
  }
}
