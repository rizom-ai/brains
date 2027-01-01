import { z } from "@brains/utils/zod";
import type { GuestExecutionPolicy } from "@brains/contracts/chat";

type Strict<Shape extends z.ZodRawShape> = z.ZodObject<Shape, z.core.$strict>;
const integer = z.number().int().nonnegative();
const digest = z.string().regex(/^[a-f0-9]{64}$/);

const outcomeSchema: z.ZodEnum<{
  completed: "completed";
  failed: "failed";
  interrupted: "interrupted";
}> = z.enum(["completed", "failed", "interrupted"]);
export type GuestTurnOutcome = z.output<typeof outcomeSchema>;

const receiptSchema: Strict<{
  id: z.ZodString;
  visitor: z.ZodString;
  network: z.ZodOptional<z.ZodString>;
  conversation: z.ZodString;
  fingerprint: z.ZodString;
  createdAt: z.ZodNumber;
  settledAt: z.ZodOptional<z.ZodNumber>;
  retainUntil: z.ZodNumber;
  deadline: z.ZodNumber;
  spendLeaseId: z.ZodOptional<z.ZodString>;
  reservedMicroUsd: z.ZodNumber;
  state: z.ZodUnion<readonly [z.ZodLiteral<"active">, typeof outcomeSchema]>;
}> = z
  .strictObject({
    id: z.string().uuid(),
    visitor: digest,
    /** The visitor's network, never the address; absent where it has no limit, and on older receipts. */
    network: digest.optional(),
    conversation: digest,
    fingerprint: digest,
    createdAt: integer,
    settledAt: integer.optional(),
    retainUntil: integer,
    deadline: integer,
    /** The quote while active; the measured cost once settled with one. */
    /** The brain budget's hold for this answer, released when it settles. */
    spendLeaseId: z.string().min(1).max(128).optional(),
    reservedMicroUsd: integer,
    state: z.union([z.literal("active"), outcomeSchema]),
  })
  .refine(
    (receipt) =>
      receipt.state === "active"
        ? receipt.settledAt === undefined
        : receipt.settledAt !== undefined &&
          receipt.settledAt >= receipt.createdAt &&
          receipt.retainUntil >= receipt.settledAt,
    "Guest receipt settlement must match its terminal state",
  );
export type GuestAdmissionReceipt = z.output<typeof receiptSchema>;

// Retired lifetime trial: still parsed so maintenance can sweep an old
// ledger, never read for admission and never written.
const lifetimeUsageSchema: Strict<{
  requests: z.ZodNumber;
  reservedMicroUsd: z.ZodNumber;
}> = z.strictObject({ requests: integer, reservedMicroUsd: integer });

const authorizationSchema: Strict<{
  origin: z.ZodString;
  requests: z.ZodNumber;
  maxCostMicroUsd: z.ZodNumber;
}> = z.strictObject({
  origin: z.string().url(),
  requests: z.number().int().positive(),
  maxCostMicroUsd: z.number().int().positive(),
});

/**
 * Guest chat's budget record from earlier releases. It spends from the
 * brain's one budget; a monthly amount here is one set before that budget
 * existed, handed over to it once and then dropped. Its origin, once the
 * owner's switch, is no longer read.
 */
const budgetSchema: Strict<{
  origin: z.ZodString;
  monthlyMicroUsd: z.ZodOptional<z.ZodNumber>;
}> = z.strictObject({
  origin: z.string().url(),
  monthlyMicroUsd: z.number().int().positive().optional(),
});

/** What a month charged before the brain's budget: read once to hand it over. */
const monthSchema: Strict<{
  key: z.ZodString;
  chargedMicroUsd: z.ZodNumber;
}> = z.strictObject({
  key: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  chargedMicroUsd: integer,
});

export const guestAdmissionStateSchema: Strict<{
  version: z.ZodLiteral<1>;
  revision: z.ZodNumber;
  policy: z.ZodString;
  enabled: z.ZodBoolean;
  lastSeenAt: z.ZodNumber;
  receipts: z.ZodRecord<z.ZodString, typeof receiptSchema>;
  lifetime: z.ZodOptional<typeof lifetimeUsageSchema>;
  authorization: z.ZodOptional<typeof authorizationSchema>;
  budget: z.ZodOptional<typeof budgetSchema>;
  month: z.ZodOptional<typeof monthSchema>;
}> = z.strictObject({
  version: z.literal(1),
  revision: integer,
  policy: digest,
  enabled: z.boolean(),
  lastSeenAt: integer,
  receipts: z.record(digest, receiptSchema),
  lifetime: lifetimeUsageSchema.optional(),
  authorization: authorizationSchema.optional(),
  budget: budgetSchema.optional(),
  month: monthSchema.optional(),
});
export type GuestAdmissionState = z.output<typeof guestAdmissionStateSchema>;
export const guestAdmissionNamespace = "web-chat.guest-admission";

/** Timeout, credential expiry and disconnection never prove remote completion. */
export function retainedGuestReceipts(
  state: GuestAdmissionState,
  now: number,
): GuestAdmissionState["receipts"] {
  return Object.fromEntries(
    Object.entries(state.receipts).filter(
      ([, receipt]) => receipt.state === "active" || now < receipt.retainUntil,
    ),
  );
}

/** Active work past its deadline: still reserved, but an operator must reconcile it. */
export function countUncertainGuestReceipts(
  state: GuestAdmissionState,
  now: number,
): number {
  return Object.values(state.receipts).filter(
    (receipt) => receipt.state === "active" && now >= receipt.deadline,
  ).length;
}

export interface GuestExecutionLease {
  key: string;
  id: string;
  execution: GuestExecutionPolicy;
}

export const guestAdmissionDenialSchema: z.ZodEnum<{
  unavailable: "unavailable";
  "invalid-input": "invalid-input";
  "conversation-unavailable": "conversation-unavailable";
  "submission-conflict": "submission-conflict";
  "visitor-busy": "visitor-busy";
  "deployment-busy": "deployment-busy";
  "network-busy": "network-busy";
  "visitor-rate-limit": "visitor-rate-limit";
  "network-rate-limit": "network-rate-limit";
  "deployment-rate-limit": "deployment-rate-limit";
  "conversation-limit": "conversation-limit";
  "budget-exhausted": "budget-exhausted";
}> = z.enum([
  "unavailable",
  "invalid-input",
  "conversation-unavailable",
  "submission-conflict",
  "visitor-busy",
  "deployment-busy",
  "network-busy",
  "visitor-rate-limit",
  "network-rate-limit",
  "deployment-rate-limit",
  "conversation-limit",
  "budget-exhausted",
]);
export type GuestAdmissionDenial = z.output<typeof guestAdmissionDenialSchema>;

export type GuestAdmissionResult =
  | { kind: "reserved"; lease: GuestExecutionLease }
  | { kind: "duplicate"; state: GuestAdmissionReceipt["state"] | "uncertain" }
  | {
      kind: "denied";
      reason: GuestAdmissionDenial;
      /**
       * Whole seconds until the refusal must have ended by itself: a running
       * answer's deadline, or a rolling window reopening. Absent where no
       * such time is known.
       */
      retryAfterSeconds?: number;
    };
