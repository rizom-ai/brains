import { randomUUID } from "node:crypto";
import { guestExecutionLimitsSchema } from "@brains/contracts/chat";
import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import { attempt, retry } from "./cas-retry";
import { canAccessGuestConversation, type GuestVisitor } from "./guest-access";
import type { WebChatConversation } from "./conversation-access";
import { guestPolicySchema, type EnabledGuestPolicy } from "./guest-policy";
import {
  guestAdmissionStateSchema,
  guestAdmissionNamespace,
  countUncertainGuestReceipts,
  retainedGuestReceipts,
  type GuestAdmissionState,
  type GuestAdmissionReceipt,
  type GuestAdmissionResult,
  type GuestAdmissionDenial,
  type GuestExecutionLease,
  type GuestTurnOutcome,
} from "./guest-admission-state";
import { digest } from "./guest-digest";
import { guestReceiptMachine } from "./guest-turn-machine";
import type { GuestSpend } from "./guest-spend";

const minuteMs = 60_000;
const hourMs = 60 * minuteMs;
const dayMs = 86_400_000;
const maxAttempts = 32;
const settledBy = {
  completed: "complete",
  failed: "fail",
  interrupted: "interrupt",
} as const;
const microUsd = 1_000_000;
/** How long past an answer's timeout the brain's budget holds its cap. */
const holdGraceMs = minuteMs;

function denied(
  reason: GuestAdmissionDenial,
  /** When the refusal ends by itself, in epoch milliseconds, if known. */
  until?: { at: number; now: number },
): GuestAdmissionResult {
  return {
    kind: "denied",
    reason,
    // A time already past says nothing about when the refusal ends.
    ...(until && until.at > until.now
      ? { retryAfterSeconds: Math.ceil((until.at - until.now) / 1000) }
      : {}),
  };
}

/**
 * When enough requests leave a full window or release a concurrency slot.
 * Zero while there is room. A policy change can leave more than `limit`.
 * Each request counts for one, or for what `weight` says.
 */
function reopensAt(
  requests: GuestAdmissionReceipt[],
  limit: number,
  end: (receipt: GuestAdmissionReceipt) => number,
  weight: (receipt: GuestAdmissionReceipt) => number = (): number => 1,
): number {
  // From the last to end: the one that fills the limit has to end first.
  return requests
    .map((receipt) => ({ at: end(receipt), weight: weight(receipt) }))
    .sort((a, b) => b.at - a.at)
    .reduce(
      (found, request) => {
        const used = found.used + request.weight;
        return {
          used,
          at: found.used < limit && used >= limit ? request.at : found.at,
        };
      },
      { used: 0, at: 0 },
    ).at;
}

/** The UTC calendar month a budget covers, as `YYYY-MM`. */
function monthOf(now: number): string {
  return new Date(now).toISOString().slice(0, 7);
}

/** The owner's view of guest chat on the brain's budget. */
export interface GuestBudgetStatus {
  /** The brain's budget is set and not used up. */
  enabled: boolean;
  month: string;
  /** The brain's monthly budget; 0 while none is set. */
  budgetMicroUsd: number;
  /** What the brain has spent for others this month, guest chat included. */
  chargedMicroUsd: number;
  /** The most one answer can cost: charged when its cost is unknown. */
  answerCapMicroUsd: number;
}

/** What holds a budgeted answer's money, and the budget it comes from. */
interface BudgetHold {
  leaseId: string;
  monthlyMicroUsd: number;
}

/** One submitted question, keyed for the ledger. */
interface Question {
  key: string;
  fingerprint: string;
  visitor: GuestVisitor;
  conversation: WebChatConversation;
  visitorKey: string;
  /** Absent where no limit is one network's: see `reserve`. */
  networkKey: string | undefined;
  conversationKey: string;
  id: string;
}

interface Transition<T> {
  result: T;
  next?: GuestAdmissionState;
}

/**
 * One CAS ledger reserves every applicable limit together. ALL deployment
 * instances must use the SAME transactional backing database; separate local
 * databases do not provide deployment-wide quotas. No process-local fallback.
 *
 * A lease authorizes one execution only after ownership and runtime cost bounds
 * are checked by the caller. Each turn reserves its worst-case quote; settling
 * with a measured cost returns the rest, and unknown cost keeps the whole
 * quote. Never settle merely because an SSE client left.
 *
 * A budgeted policy spends from the brain's one budget: each answer holds its
 * cap there before it runs and settles its measured cost after, and it is open
 * exactly while that budget has money left. A configured one is limited by its
 * own daily budget and switch.
 *
 * A browser that forgets its cookie is a new visitor, so a visitor's limits
 * stop nobody who means to go on. A network's do: how often it asks, how many
 * answers it has running, and what share of the budget it spends. Answers
 * running at once can take it past that share by their own cost, no further.
 */
export class GuestAdmission {
  private readonly store: ClassRuntimeStateStore<GuestAdmissionState>;
  private readonly policy: EnabledGuestPolicy;
  private readonly key: string;
  private readonly policyFingerprint: string;
  private readonly now: () => number;
  private readonly isEnabled: () => boolean;
  private readonly turnCost: number;
  private readonly dailyBudget: number;
  private readonly spend: GuestSpend | undefined;

  constructor(
    runtimeState: ClassRuntimeState,
    policy: EnabledGuestPolicy,
    options: {
      now?: () => number;
      isEnabled?: () => boolean;
      /** The brain's budget. Without it a budgeted policy admits nothing. */
      spend?: GuestSpend;
    } = {},
  ) {
    const parsed = guestPolicySchema.parse(policy);
    if (!parsed.enabled) throw new Error("Guest admission unavailable");
    this.policy = parsed;
    this.store = runtimeState.scoped({
      namespace: guestAdmissionNamespace,
      schema: guestAdmissionStateSchema,
    });
    // A budgeted ledger belongs to the deployment, not a replaceable origin name.
    this.key = digest(parsed.budgeted ? "guest-budget" : parsed.origin);
    this.policyFingerprint = digest(JSON.stringify(parsed));
    this.now = options.now ?? Date.now;
    this.isEnabled = options.isEnabled ?? ((): boolean => true);
    this.spend = options.spend;
    // Round reservations up and the available budget down. No floating-point credit.
    this.turnCost = Math.ceil(parsed.budget.maxTurnUsd * microUsd);
    this.dailyBudget = Math.floor(parsed.budget.dailyUsd * microUsd);
    if (
      !Number.isSafeInteger(this.turnCost) ||
      !Number.isSafeInteger(this.dailyBudget) ||
      this.turnCost <= 0 ||
      this.dailyBudget < this.turnCost
    ) {
      throw new Error("Guest budget is not representable safely");
    }
  }

  /** Never creates, refreshes, cleans up or settles a receipt. Caller must own the conversation. */
  async status(
    visitor: GuestVisitor,
    conversation: WebChatConversation,
    submissionId: string,
  ): Promise<GuestAdmissionReceipt["state"] | undefined> {
    if (!submissionId.trim() || submissionId.length > 256) return undefined;
    const now = this.now();
    if (
      !Number.isSafeInteger(now) ||
      !canAccessGuestConversation(conversation, visitor, this.policy, now)
    )
      return undefined;
    const state = await this.store.get(this.key);
    if (!state || now < state.lastSeenAt) return undefined;
    return state.receipts[
      digest(this.policy.origin, visitor.id, conversation.id, submissionId)
    ]?.state;
  }

  /**
   * Visitor must come from a server-owned credential read. Conversation must be
   * an owned history read or a server-minted, unpublished creation candidate.
   * Persist a candidate only after a fresh reservation; never execute against an
   * unpersisted candidate or use a duplicate receipt to recreate deleted history.
   * The network is the host's to name, never the visitor's. Without one, as
   * behind a proxy that does not name its visitors, only the limits of the
   * visitor and the site hold.
   */
  async reserve(
    visitor: GuestVisitor,
    conversation: WebChatConversation,
    submissionId: string,
    message: string,
    network?: string,
  ): Promise<GuestAdmissionResult> {
    if (!this.isEnabled()) return denied("unavailable");
    if (
      !submissionId.trim() ||
      submissionId.length > 256 ||
      !message.trim() ||
      message.length > this.policy.limits.messageCharacters
    )
      return denied("invalid-input");
    const key = digest(
      this.policy.origin,
      visitor.id,
      conversation.id,
      submissionId,
    );
    const fingerprint = digest(
      this.policy.origin,
      visitor.id,
      conversation.id,
      submissionId,
      message,
    );
    const question: Question = {
      key,
      fingerprint,
      visitor,
      conversation,
      visitorKey: digest(this.policy.origin, "visitor", visitor.id),
      networkKey:
        network === undefined ? undefined : digest("network", network),
      conversationKey: digest(
        this.policy.origin,
        "conversation",
        conversation.id,
      ),
      id: randomUUID(),
    };

    if (!this.policy.budgeted) return this.admit(question);
    // Unreadable state is a closed door, never a grant.
    const ledger = await this.store.get(this.key).then(
      (stored) => ({ state: stored }),
      () => undefined,
    );
    if (!this.spend || !ledger) return denied("unavailable");
    const { state } = ledger;
    // A retried submission answers from its receipt, never a new hold.
    if (state?.receipts[key]) return this.admit(question);
    const budget = await this.spend.status();
    // One network's share is measured against the budget as it is now.
    const monthlyMicroUsd = budget?.budget?.monthlyMicroUsd;
    // A question that will be turned away takes no hold: enough of them at
    // once would tie up all that is left for everyone else.
    const now = this.now();
    const limited =
      state && !budget?.refusing
        ? this.limited(
            this.expireOverdue(state, now),
            question,
            now,
            monthlyMicroUsd,
          )
        : undefined;
    if (limited) return limited;
    // The brain's budget is the door: its hold refuses when none is left.
    const hold = await this.spend.reserve(
      this.turnCost,
      this.policy.limits.requestTimeoutSeconds * 1000 + holdGraceMs,
    );
    if (hold.kind === "refused")
      return denied(
        hold.reason === "month-used" || hold.reason === "day-used"
          ? "budget-exhausted"
          : "unavailable",
      );
    const result =
      monthlyMicroUsd === undefined
        ? denied("unavailable")
        : await this.admit(question, {
            leaseId: hold.leaseId,
            monthlyMicroUsd,
          });
    // Nothing runs without a receipt, so a turned-away question costs nothing.
    if (result.kind !== "reserved") await this.spend.settle(hold.leaseId, 0);
    return result;
  }

  /**
   * Why a new question cannot be asked now, by how much was asked and spent
   * lately; undefined while there is room. Read only: `admit` decides again.
   */
  private limited(
    state: GuestAdmissionState,
    { visitorKey, networkKey }: Question,
    now: number,
    monthlyMicroUsd: number | undefined,
  ): GuestAdmissionResult | undefined {
    const receipts = Object.values(state.receipts);
    const active = receipts.filter((receipt) => receipt.state === "active");
    const own = active.filter((receipt) => receipt.visitor === visitorKey);
    const day = receipts.filter((receipt) => now - receipt.createdAt < dayMs);
    const minute = day.filter((receipt) => now - receipt.createdAt < minuteMs);
    const limits = this.policy.limits;
    const ownDay = day.filter((receipt) => receipt.visitor === visitorKey);
    const ownMinute = minute.filter(
      (receipt) => receipt.visitor === visitorKey,
    );
    const fromNetwork = (receipt: GuestAdmissionReceipt): boolean =>
      networkKey !== undefined && receipt.network === networkKey;
    const networkDay = day.filter(fromNetwork);
    const networkHour = networkDay.filter(
      (receipt) => now - receipt.createdAt < hourMs,
    );
    const networkActive = active.filter(fromNetwork);
    // Preserve the first refusal reason, but wait out all known limits.
    const hourEnd = (r: GuestAdmissionReceipt): number => r.createdAt + hourMs;
    const dayEnd = (r: GuestAdmissionReceipt): number => r.createdAt + dayMs;
    const minuteEnd = (r: GuestAdmissionReceipt): number =>
      r.createdAt + minuteMs;
    const deadline = (r: GuestAdmissionReceipt): number => r.deadline;
    const visitorAt = Math.max(
      reopensAt(ownDay, limits.requestsPerDay, dayEnd),
      reopensAt(ownMinute, limits.requestsPerMinute, minuteEnd),
    );
    // A budgeted receipt is charged once it settles, and for nothing before.
    const charge = (r: GuestAdmissionReceipt): number => r.reservedMicroUsd;
    const { networkHourlyShare, networkDailyShare } = this.policy.budget;
    const networkAt = Math.max(
      reopensAt(networkDay, limits.networkRequestsPerDay, dayEnd),
      reopensAt(networkHour, limits.networkRequestsPerHour, hourEnd),
      ...(monthlyMicroUsd !== undefined
        ? [
            reopensAt(
              networkDay,
              monthlyMicroUsd * networkDailyShare,
              dayEnd,
              charge,
            ),
            reopensAt(
              networkHour,
              monthlyMicroUsd * networkHourlyShare,
              hourEnd,
              charge,
            ),
          ]
        : []),
    );
    const until = {
      now,
      at: Math.max(
        visitorAt,
        networkAt,
        reopensAt(networkActive, limits.networkConcurrency, deadline),
        reopensAt(day, limits.globalRequestsPerDay, dayEnd),
        reopensAt(minute, limits.globalRequestsPerMinute, minuteEnd),
        reopensAt(own, 1, deadline),
        reopensAt(active, limits.globalConcurrency, deadline),
      ),
    };
    if (own.length > 0) return denied("visitor-busy", until);
    if (networkActive.length >= limits.networkConcurrency)
      return denied("network-busy", until);
    if (active.length >= limits.globalConcurrency)
      return denied("deployment-busy", until);
    if (visitorAt > now) return denied("visitor-rate-limit", until);
    if (networkAt > now) return denied("network-rate-limit", until);
    if (until.at > now) return denied("deployment-rate-limit", until);
    return undefined;
  }

  private admit(
    question: Question,
    hold?: BudgetHold,
  ): Promise<GuestAdmissionResult> {
    const {
      key,
      fingerprint,
      visitor,
      conversation,
      visitorKey,
      networkKey,
      conversationKey,
      id,
    } = question;
    return this.transact<GuestAdmissionResult>((stored, now) => {
      const state = this.expireOverdue(stored, now);
      if (
        !this.isEnabled() ||
        // A configured policy is switched and adopted explicitly; a budgeted
        // one follows the brain's budget, whatever its current limits. A
        // switch stored by earlier releases is ignored.
        (!this.policy.budgeted &&
          (!state.enabled || state.policy !== this.policyFingerprint))
      )
        return { result: denied("unavailable") };
      if (
        !canAccessGuestConversation(conversation, visitor, this.policy, now)
      ) {
        return { result: denied("conversation-unavailable") };
      }
      const previous = state.receipts[key];
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          return { result: denied("submission-conflict") };
        return {
          result: {
            kind: "duplicate",
            state:
              previous.state === "active" && now >= previous.deadline
                ? "uncertain"
                : previous.state,
          },
        };
      }
      // A budgeted answer runs only on a hold from the brain's budget.
      if (this.policy.budgeted && hold === undefined)
        return { result: denied("unavailable") };
      const limited = this.limited(state, question, now, hold?.monthlyMicroUsd);
      if (limited) return { result: limited };
      const receipts = Object.values(state.receipts);
      const { limits } = this.policy;
      if (
        receipts.filter((receipt) => receipt.conversation === conversationKey)
          .length >= limits.userTurns
      ) {
        return { result: denied("conversation-limit") };
      }
      // A configured policy's daily budget: every active reservation stays
      // funded, and settled work stays charged for a day after it ends.
      const spent = receipts
        .filter(
          (receipt) =>
            receipt.state === "active" ||
            (receipt.settledAt !== undefined &&
              now - receipt.settledAt < dayMs),
        )
        .reduce((sum, receipt) => sum + receipt.reservedMicroUsd, 0);
      if (!Number.isSafeInteger(spent))
        return { result: denied("unavailable") };
      if (!this.policy.budgeted && spent > this.dailyBudget - this.turnCost)
        return { result: denied("budget-exhausted") };
      const receipt: GuestAdmissionReceipt = {
        id,
        visitor: visitorKey,
        ...(networkKey ? { network: networkKey } : {}),
        conversation: conversationKey,
        fingerprint,
        createdAt: now,
        retainUntil: Math.max(
          now + dayMs,
          Date.parse(conversation.startedAt) +
            this.policy.retention.maxAgeSeconds * 1000,
        ),
        deadline: now + this.policy.limits.requestTimeoutSeconds * 1000,
        // Budgeted work is held on the brain's budget, not here.
        reservedMicroUsd: this.policy.budgeted ? 0 : this.turnCost,
        ...(hold ? { spendLeaseId: hold.leaseId } : {}),
        state: "active",
      };
      return {
        result: {
          kind: "reserved",
          lease: {
            key,
            id,
            execution: {
              limits: guestExecutionLimitsSchema
                .strip()
                .parse(this.policy.limits),
              maxCostMicroUsd: this.turnCost,
            },
          },
        },
        next: {
          ...state,
          receipts: { ...retainedGuestReceipts(state, now), [key]: receipt },
        },
      };
    }, denied("unavailable"));
  }

  /**
   * Budgeted work still active past its deadline has stopped holding its
   * place: it settles as interrupted, so a process that died mid-answer never
   * blocks admission. Its hold on the brain's budget lapses a minute later
   * and is charged in full there.
   */
  private expireOverdue(
    state: GuestAdmissionState,
    now: number,
  ): GuestAdmissionState {
    if (!this.policy.budgeted) return state;
    const overdue = Object.entries(state.receipts).filter(
      ([, receipt]) =>
        guestReceiptMachine.can(receipt.state, "interrupt") &&
        now >= receipt.deadline,
    );
    if (overdue.length === 0) return state;
    return {
      ...state,
      receipts: {
        ...state.receipts,
        ...Object.fromEntries(
          overdue.map(([key, receipt]) => [
            key,
            {
              ...receipt,
              state: guestReceiptMachine.take(receipt.state, "interrupt"),
              settledAt: now,
              retainUntil: Math.max(receipt.retainUntil, now + dayMs),
              reservedMicroUsd: this.turnCost,
            },
          ]),
        ),
      },
    };
  }

  /**
   * Read-only control state of a budgeted ledger, with the brain's budget.
   * An unreachable budget is closed, never a grant.
   */
  async accessStatus(): Promise<GuestBudgetStatus | null> {
    if (!this.policy.budgeted || !this.spend) return null;
    try {
      const [state, spend] = await Promise.all([
        this.store.get(this.key),
        this.spend.status(),
      ]);
      const now = this.now();
      if (
        !spend ||
        !Number.isSafeInteger(now) ||
        now < 0 ||
        (state && now < state.lastSeenAt)
      )
        return null;
      return {
        enabled: spend.budget !== undefined && spend.refusing === undefined,
        month: spend.month.key,
        budgetMicroUsd: spend.budget?.monthlyMicroUsd ?? 0,
        chargedMicroUsd: spend.month.chargedMicroUsd,
        answerCapMicroUsd: this.turnCost,
      };
    } catch {
      // Control reads must not reveal storage/accounting details or imply credit.
      return null;
    }
  }

  /**
   * Hand a monthly budget set before the brain had one to the brain, with
   * what this month charged against it, then drop it. Claimed first, so two
   * processes never carry the charge twice; put back if the brain's budget
   * cannot be reached.
   */
  async adoptLegacyBudget(): Promise<void> {
    if (!this.policy.budgeted || !this.spend) return;
    const legacy = await this.transact<
      { monthly: number; charged: number; month: string } | undefined
    >((state, now) => {
      const monthly = state.budget?.monthlyMicroUsd;
      if (!state.budget || monthly === undefined) return { result: undefined };
      return {
        result: {
          monthly,
          charged:
            state.month?.key === monthOf(now) ? state.month.chargedMicroUsd : 0,
          month: monthOf(now),
        },
        next: withoutLegacyBudget(state, { origin: state.budget.origin }),
      };
    }, undefined);
    if (!legacy) return;
    if ((await this.spend.adopt(legacy.monthly, legacy.charged)) !== undefined)
      return;
    await this.transact<boolean>(
      (state) => ({
        result: true,
        next: {
          ...withoutLegacyBudget(state, {
            origin: state.budget?.origin ?? this.policy.origin,
            monthlyMicroUsd: legacy.monthly,
          }),
          month: { key: legacy.month, chargedMicroUsd: legacy.charged },
        },
      }),
      false,
    );
  }

  /** Operator-only action for a configured policy: adopt it and its switch without resetting usage.
   * Never call automatically on restart or expose it through guest admission.
   */
  async applyPolicy(enabled: boolean): Promise<boolean> {
    return this.transact<boolean>(
      (state) => ({
        result: true,
        next: { ...state, enabled, policy: this.policyFingerprint },
      }),
      false,
    );
  }

  /**
   * Call only after the runtime has genuinely finished or acknowledged
   * cancellation. Budgeted work is charged to the brain's budget at its
   * measured cost, from the usage the provider reported, or the answer cap
   * when that is unknown. A configured policy's reservation settles to the
   * measured cost.
   */
  async settle(
    lease: GuestExecutionLease,
    outcome: GuestTurnOutcome,
    measuredMicroUsd?: number,
  ): Promise<boolean> {
    const measured =
      measuredMicroUsd !== undefined &&
      Number.isSafeInteger(measuredMicroUsd) &&
      measuredMicroUsd >= 0
        ? measuredMicroUsd
        : undefined;
    const settled = await this.transact<{
      ok: boolean;
      spendLeaseId?: string;
    }>(
      (ledger, now) => {
        const receipt = ledger.receipts[lease.key];
        if (receipt?.id !== lease.id) return { result: { ok: false } };
        const state = guestReceiptMachine.next(
          receipt.state,
          settledBy[outcome],
        );
        // Settled already: it was this outcome, or another one stands.
        if (!state) return { result: { ok: receipt.state === outcome } };
        const charge = this.policy.budgeted
          ? (measured ?? this.turnCost)
          : Math.min(
              measured ?? receipt.reservedMicroUsd,
              receipt.reservedMicroUsd,
            );
        return {
          result: {
            ok: true,
            ...(receipt.spendLeaseId
              ? { spendLeaseId: receipt.spendLeaseId }
              : {}),
          },
          next: {
            ...ledger,
            receipts: {
              ...retainedGuestReceipts(ledger, now),
              [lease.key]: {
                ...receipt,
                state,
                settledAt: now,
                retainUntil: Math.max(receipt.retainUntil, now + dayMs),
                reservedMicroUsd: charge,
              },
            },
          },
        };
      },
      { ok: false },
    );
    // Settled here once; a hold the brain cannot settle lapses at its cap.
    if (settled.spendLeaseId && this.spend)
      await this.spend.settle(settled.spendLeaseId, measured ?? "unknown");
    return settled.ok;
  }

  /** Bounded references outlive content only as required for quotas/deduplication.
   * Active work past its deadline is never released here; it is counted so an
   * operator can reconcile it before it exhausts concurrency or budget.
   */
  async cleanup(): Promise<{ removed: number; uncertain: number } | null> {
    return this.transact<{ removed: number; uncertain: number } | null>(
      (state, now) => {
        const receipts = retainedGuestReceipts(state, now);
        const removed =
          Object.keys(state.receipts).length - Object.keys(receipts).length;
        return {
          result: {
            removed,
            uncertain: countUncertainGuestReceipts(state, now),
          },
          ...(removed > 0 ? { next: { ...state, receipts } } : {}),
        };
      },
      null,
    );
  }

  private async transact<T>(
    transition: (state: GuestAdmissionState, now: number) => Transition<T>,
    unavailable: T,
  ): Promise<T> {
    try {
      return await attempt<T>(
        maxAttempts,
        async () => {
          const stored = await this.store.get(this.key);
          const now = this.now();
          if (
            !Number.isSafeInteger(now) ||
            now < 0 ||
            (stored && now < stored.lastSeenAt)
          )
            return unavailable;
          const state: GuestAdmissionState = stored ?? {
            version: 1,
            revision: 0,
            policy: this.policyFingerprint,
            enabled: true,
            lastSeenAt: now,
            receipts: {},
          };
          const change = transition(state, now);
          if (!change.next) return change.result;
          const next: GuestAdmissionState = {
            ...change.next,
            revision: state.revision + 1,
            lastSeenAt: now,
          };
          const committed = stored
            ? await this.store.compareAndSet(this.key, stored, next)
            : await this.store.setIfNotExists(this.key, next);
          return committed ? change.result : retry;
        },
        () => unavailable,
      );
    } catch {
      // No confirmed reservation means no execution. An ambiguous write may have
      // committed: leave its lease held, never guess a rollback or log raw state.
      return unavailable;
    }
  }
}

/** The state with its pre-ledger month dropped and this budget record. */
function withoutLegacyBudget(
  state: GuestAdmissionState,
  budget: NonNullable<GuestAdmissionState["budget"]>,
): GuestAdmissionState {
  return {
    version: state.version,
    revision: state.revision,
    policy: state.policy,
    enabled: state.enabled,
    lastSeenAt: state.lastSeenAt,
    receipts: state.receipts,
    ...(state.lifetime ? { lifetime: state.lifetime } : {}),
    ...(state.authorization ? { authorization: state.authorization } : {}),
    budget,
  };
}
