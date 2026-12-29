import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import { escapeRegExp } from "@brains/utils/string-utils";

/** The ledger's ceiling: submissions whose write or alert has not settled. */
const MAX_IN_FLIGHT = 1000;
export type DeliveryClaim =
  | { status: "send"; attempt: number; sendBefore: number }
  | { status: "skipped" | "busy" | "sent" | "failed" };

const integer = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
/** The largest record one submission may become, in bytes: a pasted document
 * fits; the in-flight ledger keeps only its size. */
export const MAX_RECORD_BYTES = 262144;
const deliveryStatusSchema: z.ZodEnum<{
  pending: "pending";
  sent: "sent";
  failed: "failed";
}> = z.enum(["pending", "sent", "failed"]);
export type FormDeliveryStatus = z.output<typeof deliveryStatusSchema>;
const storedSlotSchema: z.ZodObject<
  {
    receivedAt: z.ZodNumber;
    expiresAt: z.ZodOptional<z.ZodNumber>;
    bytes: z.ZodNumber;
    phase: z.ZodEnum<{ writing: "writing"; stored: "stored" }>;
    delivery: z.ZodObject<
      {
        attempts: z.ZodNumber;
        firstAttemptAt: z.ZodNullable<z.ZodNumber>;
        leaseUntil: z.ZodNumber;
        status: typeof deliveryStatusSchema;
        failure: z.ZodOptional<z.ZodString>;
      },
      z.core.$strict
    >;
  },
  z.core.$strict
> = z.strictObject({
  receivedAt: integer,
  // Written while submissions expired; read, never written.
  expiresAt: integer.optional(),
  bytes: integer.max(MAX_RECORD_BYTES),
  phase: z.enum(["writing", "stored"]),
  delivery: z.strictObject({
    attempts: integer.max(5),
    firstAttemptAt: integer.nullable(),
    leaseUntil: integer,
    status: deliveryStatusSchema,
    /** Why the latest attempt failed: a short code, never message content. */
    failure: z
      .string()
      .regex(/^[a-z0-9_:.-]{1,80}$/)
      .optional(),
  }),
});
type StoredSlot = z.output<typeof storedSlotSchema>;
const slotSchema: z.ZodPipe<
  typeof storedSlotSchema,
  z.ZodTransform<Omit<StoredSlot, "expiresAt">, StoredSlot>
> = storedSlotSchema.transform(({ expiresAt: _expiresAt, ...slot }) => slot);
export type FormStorageSlot = z.output<typeof slotSchema>;

type FormSlotState =
  /** Its submission is being stored; a delayed write may still commit. */
  | "writing"
  /** Stored, its alert still to be sent. */
  | "waiting"
  /** Its alert is being sent. */
  | "leased"
  | "sent"
  | "failed"
  | "released";

/** One submission's way through: written, then its alert sent or given up. */
export const formSlotMachine: StateMachine<
  FormSlotState,
  "store" | "lease" | "send" | "retry" | "giveUp" | "release" | "forget"
> = defineStateMachine({
  name: "form submission",
  initial: ["writing"],
  states: ["writing", "waiting", "leased", "sent", "failed", "released"],
  steps: {
    store: { from: ["writing"], to: "waiting" },
    lease: { from: ["waiting"], to: "leased" },
    /** Sent counts whenever it is learned, also from an attempt given up on. */
    send: { from: ["waiting", "leased", "failed"], to: "sent" },
    retry: { from: ["waiting", "leased"], to: "waiting" },
    giveUp: { from: ["waiting", "leased"], to: "failed" },
    release: { from: ["sent", "failed"], to: "released" },
    forget: { from: ["waiting", "leased", "sent", "failed"], to: "released" },
  },
});

/** Where a submission is, by its slot; one released has none. */
export function formSlotState(
  slot: FormStorageSlot | undefined,
  now: number,
): FormSlotState {
  if (!slot) return "released";
  if (slot.phase === "writing") return "writing";
  const { status, leaseUntil } = slot.delivery;
  if (status !== "pending") return status;
  return now < leaseUntil ? "leased" : "waiting";
}

type SlotStateSchema = z.ZodObject<
  {
    revision: z.ZodNumber;
    lastNow: z.ZodNumber;
    slots: z.ZodRecord<z.ZodString, typeof slotSchema>;
  },
  z.core.$strict
>;
type SlotState = z.output<SlotStateSchema>;
function stateSchemaFor(
  idPrefix: string,
  separator: "-" | ":",
): SlotStateSchema {
  const escaped = escapeRegExp(idPrefix);
  return z.strictObject({
    revision: integer,
    lastNow: integer,
    slots: z
      .record(
        z.string().regex(new RegExp(`^${escaped}${separator}[a-f0-9]{64}$`)),
        slotSchema,
      )
      .refine((slots) => Object.keys(slots).length <= MAX_IN_FLIGHT),
  });
}
/** Where a form's slot ledger lives and how its records are named. */
export interface FormStorageOptions {
  namespace: string;
  idPrefix: string;
  /** What joins the prefix and the key; `-` by default. */
  separator?: "-" | ":" | undefined;
  /** Fewer than the ledger's ceiling, for tests. */
  maxInFlight?: number | undefined;
}
export type SlotClaim =
  { kind: "new" | "existing"; slot: FormStorageSlot } | { kind: "capacity" };

/** Submissions are kept until their owner deletes them; a slot covers only the
 * work still in flight for one: its write, then its alert. Never prune an
 * uncertain writer merely because time passed: a delayed create may still
 * commit.
 */
export class FormStorageSlots {
  private readonly store: IRuntimeStateStore<SlotState>;
  private readonly maxInFlight: number;
  private readonly now: () => number;
  constructor(
    state: IRuntimeStateNamespace,
    options: FormStorageOptions,
    now: () => number,
  ) {
    this.maxInFlight = Math.min(
      options.maxInFlight ?? MAX_IN_FLIGHT,
      MAX_IN_FLIGHT,
    );
    this.now = now;
    this.store = state.scoped({
      namespace: options.namespace,
      schema: stateSchemaFor(options.idPrefix, options.separator ?? "-"),
    });
  }

  claim(id: string, receivedAt: number, bytes: number): Promise<SlotClaim> {
    return this.mutate<SlotClaim>((state) => {
      const existing = state.slots[id];
      if (existing) return { result: { kind: "existing", slot: existing } };
      if (
        Object.keys(state.slots).length >= this.maxInFlight ||
        bytes > MAX_RECORD_BYTES
      )
        return { result: { kind: "capacity" } };
      const slot: FormStorageSlot = {
        receivedAt,
        bytes,
        phase: "writing",
        delivery: {
          attempts: 0,
          firstAttemptAt: null,
          leaseUntil: 0,
          status: "pending",
        },
      };
      return {
        result: { kind: "new", slot },
        next: { ...state, slots: { ...state.slots, [id]: slot } },
      };
    });
  }

  async list(): Promise<Array<[string, FormStorageSlot]>> {
    return Object.entries((await this.store.get("slots"))?.slots ?? {});
  }

  async assertWritable(id: string): Promise<void> {
    const slot = (await this.store.get("slots"))?.slots[id];
    const now = this.now();
    if (
      !slot ||
      !formSlotMachine.can(formSlotState(slot, now), "store") ||
      now < slot.receivedAt
    )
      throw new Error("Form write unavailable");
  }

  stored(id: string): Promise<boolean> {
    return this.mutate((state, now) => {
      const slot = state.slots[id];
      if (!slot) return { result: false };
      if (!formSlotMachine.can(formSlotState(slot, now), "store"))
        return { result: true };
      return {
        result: true,
        next: {
          ...state,
          slots: { ...state.slots, [id]: { ...slot, phase: "stored" } },
        },
      };
    });
  }

  /** Reserve before external I/O. Attempts and the first-send horizon never reset
   * across queue retries, duplicate jobs, restarts, or an ambiguous provider result.
   */
  beginDelivery(
    id: string,
    maxAttempts: number,
    retryWindowSeconds: number,
  ): Promise<DeliveryClaim> {
    return this.mutate<DeliveryClaim>((state, now) => {
      const slot = state.slots[id];
      const at = formSlotState(slot, now);
      if (!slot || at === "writing" || at === "released")
        return { result: { status: "skipped" } };
      if (at === "sent" || at === "failed") return { result: { status: at } };
      const delivery = slot.delivery;
      const expired =
        delivery.firstAttemptAt !== null &&
        now >= delivery.firstAttemptAt + retryWindowSeconds * 1000;
      if (expired || (delivery.attempts >= maxAttempts && at === "waiting")) {
        return {
          result: { status: "failed" },
          next: {
            ...state,
            slots: {
              ...state.slots,
              [id]: {
                ...slot,
                delivery: { ...delivery, status: "failed", leaseUntil: 0 },
              },
            },
          },
        };
      }
      if (!formSlotMachine.can(at, "lease"))
        return { result: { status: "busy" } };
      const attempt = delivery.attempts + 1;
      return {
        result: {
          status: "send",
          attempt,
          sendBefore: Math.min(
            now + 65_000,
            (delivery.firstAttemptAt ?? now) + retryWindowSeconds * 1000,
          ),
        },
        next: {
          ...state,
          slots: {
            ...state.slots,
            [id]: {
              ...slot,
              delivery: {
                status: "pending",
                attempts: attempt,
                firstAttemptAt: delivery.firstAttemptAt ?? now,
                // Longer than the job deadline. Reclaims still use the same provider key.
                leaseUntil: now + 65_000,
              },
            },
          },
        },
      };
    });
  }

  settleDelivery(
    id: string,
    attempt: number,
    sent: boolean,
    maxAttempts: number,
    failure?: string,
  ): Promise<FormDeliveryStatus | null> {
    return this.mutate<FormDeliveryStatus | null>((state, now) => {
      const slot = state.slots[id];
      if (!slot) return { result: null }; // A released slot is never recreated.
      const delivery = slot.delivery;
      const step = sent
        ? "send"
        : delivery.attempts >= maxAttempts
          ? "giveUp"
          : "retry";
      const to = formSlotMachine.next(formSlotState(slot, now), step);
      if (to === undefined || (!sent && delivery.attempts !== attempt))
        return { result: delivery.status };
      const status = to === "sent" || to === "failed" ? to : "pending";
      return {
        result: status,
        next: {
          ...state,
          slots: {
            ...state.slots,
            [id]: {
              ...slot,
              delivery: {
                ...delivery,
                status,
                leaseUntil: 0,
                ...(!sent && failure ? { failure } : {}),
              },
            },
          },
        },
      };
    });
  }

  /** Call once the settled alert is recorded on the stored submission. A
   * pending alert or an uncertain write keeps its slot. */
  release(id: string): Promise<boolean> {
    return this.remove(id, "release");
  }

  /** Call only after observing that nothing is left to alert about a stored
   * submission: its owner deleted it, or its form sends no alert. */
  forget(id: string): Promise<boolean> {
    return this.remove(id, "forget");
  }

  private remove(id: string, step: "release" | "forget"): Promise<boolean> {
    return this.mutate((state, now) => {
      const at = formSlotState(state.slots[id], now);
      if (at === "released") return { result: true };
      if (!formSlotMachine.can(at, step)) return { result: false };
      const slots = { ...state.slots };
      delete slots[id];
      return { result: true, next: { ...state, slots } };
    });
  }

  private async mutate<T>(
    change: (state: SlotState, now: number) => { result: T; next?: SlotState },
  ): Promise<T> {
    const now = this.now();
    if (!Number.isSafeInteger(now) || now < 0)
      throw new Error("Form storage unavailable");
    return this.attempt(change, now, 16);
  }

  /** One compare-and-set round; losing a race tries again, a bounded number
   * of times. */
  private async attempt<T>(
    change: (state: SlotState, now: number) => { result: T; next?: SlotState },
    now: number,
    attempts: number,
  ): Promise<T> {
    if (attempts === 0) throw new Error("Form storage unavailable");
    const state = await this.store.get("slots");
    if (!state) {
      await this.store.setIfNotExists("slots", {
        revision: 0,
        lastNow: now,
        slots: {},
      });
      return this.attempt(change, now, attempts - 1);
    }
    if (now < state.lastNow || state.revision === Number.MAX_SAFE_INTEGER)
      throw new Error("Form storage unavailable");
    const changed = change(state, now);
    if (!changed.next) return changed.result;
    const written = await this.store.compareAndSet("slots", state, {
      ...changed.next,
      revision: state.revision + 1,
      lastNow: now,
    });
    return written ? changed.result : this.attempt(change, now, attempts - 1);
  }
}
