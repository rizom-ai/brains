import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";

/**
 * Being asked is bounded. A public A2A caller (any brain, signed or not) gets
 * a daily allowance of questions and of answer tokens, per caller and for the
 * brain as a whole, with a switch to stop answering at all. Tokens, not money:
 * every answer reports its tokens, while the price of an arbitrary provider's
 * model is not known here.
 *
 * An answer's tokens are known only once it is given, so an admitted question
 * holds `tokensPerAsk` of both allowances while it is answered, and its
 * answer settles the hold to the tokens it used. Questions asked together
 * therefore cannot run past the day's tokens: once what is used and held
 * reaches an allowance, the next question waits.
 *
 * Questions and settled tokens are kept in runtime state; holds are kept in
 * the memory of the process that admitted them, the one web process that
 * serves `/a2a`. A hold means an answer is being given here, so it cannot
 * outlive this process: a restart with answers in flight frees what they
 * held.
 */

type PublicAsksConfigSchema = z.ZodObject<{
  enabled: z.ZodDefault<z.ZodBoolean>;
  perCallerPerDay: z.ZodDefault<z.ZodNumber>;
  perDay: z.ZodDefault<z.ZodNumber>;
  tokensPerCallerPerDay: z.ZodDefault<z.ZodNumber>;
  tokensPerDay: z.ZodDefault<z.ZodNumber>;
  tokensPerAsk: z.ZodDefault<z.ZodNumber>;
}>;

export const publicAsksConfigSchema: PublicAsksConfigSchema = z.object({
  /** The kill switch: off refuses every public question with a message. */
  enabled: z.boolean().default(true),
  /** Questions one caller may ask per UTC day. */
  perCallerPerDay: z.number().int().positive().default(60),
  /** Questions all public callers together may ask per UTC day. */
  perDay: z.number().int().positive().default(600),
  /** Answer tokens one caller may use per UTC day. */
  tokensPerCallerPerDay: z.number().int().positive().default(300_000),
  /** Answer tokens all public callers together may use per UTC day. */
  tokensPerDay: z.number().int().positive().default(3_000_000),
  /** Answer tokens a question holds while it is answered: the most one answer is expected to use. */
  tokensPerAsk: z.number().int().positive().default(150_000),
});

export type PublicAsksConfig = z.output<typeof publicAsksConfigSchema>;

/** An admitted question's hold on the allowance, until its answer settles it. */
export interface PublicAskHold {
  readonly day: string;
  readonly caller: string;
  readonly tokens: number;
}

export type PublicAskAdmission =
  { ok: true; hold: PublicAskHold } | { ok: false; reason: string };

export type PublicAskCount = { ok: true } | { ok: false; reason: string };

/** What the handlers need: a yes or a reason before the turn, the tokens after. */
export interface PublicAskAllowance {
  /** Admit one question, holding answer tokens until it is settled. */
  admit(caller: string | null): Promise<PublicAskAdmission>;
  /**
   * Count one question that spends no answer tokens, such as a search: it
   * holds none, so it does not wait on answers still being given.
   */
  count(caller: string | null): Promise<PublicAskCount>;
  /**
   * Settle a hold to the tokens its answer used: 0 releases it, for a turn
   * that failed, or that its caller canceled or left, without an answer. A
   * turn stopped for running out of time counts at least the whole hold,
   * since what it used is not known.
   */
  settle(hold: PublicAskHold, tokens: number): Promise<void>;
}

const tallySchema = z.object({
  messages: z.number().int().nonnegative(),
  tokens: z.number().int().nonnegative(),
});

const dayStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  total: tallySchema,
  callers: z.record(z.string(), tallySchema),
});

type Tally = z.output<typeof tallySchema>;
type DayState = z.output<typeof dayStateSchema>;
/** A tally as admission weighs it: what is kept, and what is held here. */
type Standing = Tally & { held: number };

const EMPTY_TALLY: Tally = { messages: 0, tokens: 0 };
const EMPTY_DAY: DayState = { revision: 0, total: EMPTY_TALLY, callers: {} };
/** Concurrent public callers race on one day's record; a lost write is retried. */
const MAX_WRITE_ATTEMPTS = 16;
/** Unsigned callers cannot be told apart, so they share one allowance. */
const ANONYMOUS = "anonymous";
/** Where the brain-wide hold of a day is kept: no caller domain is named so. */
const TOTAL = "*";

export const PUBLIC_ASKS_OFF_REASON =
  "This brain is not answering public questions over A2A at the moment.";

function dayOf(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function callerKey(caller: string | null): string {
  return caller ?? ANONYMOUS;
}

function refusal(
  config: PublicAsksConfig,
  callerName: string,
  total: Standing,
  own: Standing,
): string | undefined {
  if (!config.enabled) return PUBLIC_ASKS_OFF_REASON;
  if (total.messages >= config.perDay)
    return "This brain has reached today's allowance of public questions; ask again tomorrow.";
  if (total.tokens >= config.tokensPerDay)
    return "This brain has used today's allowance of answer tokens for public questions; ask again tomorrow.";
  if (total.tokens + total.held >= config.tokensPerDay)
    return "This brain is answering as many public questions as today's allowance of answer tokens holds; ask again shortly.";
  if (own.messages >= config.perCallerPerDay)
    return `${callerName} has reached today's allowance of ${config.perCallerPerDay} public ${config.perCallerPerDay === 1 ? "question" : "questions"} on this brain.`;
  if (own.tokens >= config.tokensPerCallerPerDay)
    return `${callerName} has used today's allowance of answer tokens on this brain.`;
  if (own.tokens + own.held >= config.tokensPerCallerPerDay)
    return `${callerName} is waiting on answers that may use the rest of today's allowance of answer tokens on this brain; ask again once they are answered.`;
  return undefined;
}

function add(tally: Tally, messages: number, tokens: number): Tally {
  return { messages: tally.messages + messages, tokens: tally.tokens + tokens };
}

/**
 * The tokens held by answers this process is giving, per day and caller and
 * for the day as a whole. Changed synchronously, so a check and the hold it
 * allows cannot be split by another question.
 */
class Holds {
  private readonly days = new Map<string, Map<string, number>>();

  of(day: string, key: string): number {
    return this.days.get(day)?.get(key) ?? 0;
  }

  change(day: string, caller: string, tokens: number): void {
    const held = this.days.get(day) ?? new Map<string, number>();
    [caller, TOTAL].forEach((key) => {
      const next = (held.get(key) ?? 0) + tokens;
      if (next > 0) held.set(key, next);
      else held.delete(key);
    });
    if (held.size > 0) this.days.set(day, held);
    else this.days.delete(day);
  }
}

/** The allowance kept in runtime state, one record per UTC day. */
export class RuntimePublicAskAllowance implements PublicAskAllowance {
  private readonly config: PublicAsksConfig;
  private readonly store: ClassRuntimeStateStore<DayState>;
  private readonly now: () => number;
  private readonly holds = new Holds();

  constructor(
    config: PublicAsksConfig,
    runtimeState: ClassRuntimeState,
    options: { now?: () => number } = {},
  ) {
    this.config = config;
    this.store = runtimeState.scoped({
      namespace: "a2a.public-asks",
      schema: dayStateSchema,
    });
    this.now = options.now ?? Date.now;
  }

  async admit(caller: string | null): Promise<PublicAskAdmission> {
    const hold: PublicAskHold = {
      day: dayOf(this.now()),
      caller: callerKey(caller),
      tokens: this.config.tokensPerAsk,
    };
    const reason = await this.ask(hold.day, hold.caller, hold.tokens);
    return reason === undefined ? { ok: true, hold } : { ok: false, reason };
  }

  async count(caller: string | null): Promise<PublicAskCount> {
    const reason = await this.ask(dayOf(this.now()), callerKey(caller), 0);
    return reason === undefined ? { ok: true } : { ok: false, reason };
  }

  async settle(hold: PublicAskHold, tokens: number): Promise<void> {
    const used = Math.max(0, Math.floor(tokens));
    try {
      if (used > 0)
        // Settled into the day the question was admitted on.
        await this.update(hold.day, hold.caller, (_state, own) => ({
          next: add(own, 0, used),
          reason: undefined,
        }));
    } finally {
      // Freed once what was used is kept, so used and held never dip below it.
      this.holds.change(hold.day, hold.caller, -hold.tokens);
    }
  }

  /**
   * Count one question and hold `held` tokens for it, or say why not. A
   * question that holds nothing is not kept waiting by what others hold. The
   * hold is taken with the check, and given back when the count is not
   * written.
   */
  private async ask(
    day: string,
    key: string,
    held: number,
  ): Promise<string | undefined> {
    if (!this.config.enabled) return PUBLIC_ASKS_OFF_REASON;
    const standing = (tally: Tally, holder: string): Standing => ({
      ...tally,
      held: held > 0 ? this.holds.of(day, holder) : 0,
    });
    const taken = { tokens: 0 };
    const giveBack = (): void => {
      this.holds.change(day, key, -taken.tokens);
      taken.tokens = 0;
    };
    try {
      return await this.update(day, key, (state, own) => {
        giveBack();
        const reason = refusal(
          this.config,
          key,
          standing(state.total, TOTAL),
          standing(own, key),
        );
        if (reason !== undefined) return { next: undefined, reason };
        this.holds.change(day, key, held);
        taken.tokens = held;
        return { next: add(own, 1, 0), reason: undefined };
      });
    } catch (error) {
      giveBack();
      throw error;
    }
  }

  /**
   * Apply one caller's change to a day's record under compare-and-set. The
   * decision's `reason` is returned unchanged; `undefined` means the change
   * was written.
   */
  private async update(
    day: string,
    key: string,
    decide: (
      state: DayState,
      own: Tally,
    ) => { next: Tally | undefined; reason: string | undefined },
    attempt = 1,
  ): Promise<string | undefined> {
    const current = (await this.store.get(day)) ?? EMPTY_DAY;
    const own = current.callers[key] ?? EMPTY_TALLY;
    const decision = decide(current, own);
    if (decision.next === undefined) return decision.reason;
    const next: DayState = {
      revision: current.revision + 1,
      total: add(
        current.total,
        decision.next.messages - own.messages,
        decision.next.tokens - own.tokens,
      ),
      callers: { ...current.callers, [key]: decision.next },
    };
    const written =
      current.revision === 0 && !(await this.store.has(day))
        ? await this.store.setIfNotExists(day, next)
        : await this.store.compareAndSet(day, current, next);
    if (written) return undefined;
    if (attempt >= MAX_WRITE_ATTEMPTS)
      throw new Error("Public ask allowance could not be recorded");
    return this.update(day, key, decide, attempt + 1);
  }
}
