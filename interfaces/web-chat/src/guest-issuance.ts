import { randomUUID } from "node:crypto";
import { z } from "@brains/utils/zod";
import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import { attempt, retry } from "./cas-retry";
import {
  guestIssuanceLimitsSchema,
  type GuestIssuanceLimits,
} from "./guest-policy";
import { sha256Hex } from "@brains/utils/hash";
import { digest } from "./guest-digest";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

type Strict<S extends z.ZodRawShape> = z.ZodObject<S, z.core.$strict>;
const integer = z.number().int().nonnegative();
const slotSchema: Strict<{
  id: z.ZodString;
  network: z.ZodOptional<z.ZodString>;
  createdAt: z.ZodNumber;
  expiresAt: z.ZodNumber;
  state: z.ZodEnum<{
    pending: "pending";
    issued: "issued";
    deleting: "deleting";
  }>;
}> = z
  .strictObject({
    id: z.string().uuid(),
    /** The network it was given to, never the address; absent where it has no limit, and on older slots. */
    network: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    createdAt: integer,
    expiresAt: integer,
    state: z.enum(["pending", "issued", "deleting"]),
  })
  .refine(
    (slot) => slot.expiresAt > slot.createdAt,
    "Invalid credential lifetime",
  );
export const guestIssuanceStateSchema: Strict<{
  version: z.ZodLiteral<1>;
  revision: z.ZodNumber;
  policy: z.ZodString;
  enabled: z.ZodBoolean;
  lastSeenAt: z.ZodNumber;
  attempts: z.ZodArray<z.ZodNumber>;
  slots: z.ZodRecord<z.ZodString, typeof slotSchema>;
}> = z.strictObject({
  version: z.literal(1),
  revision: integer,
  policy: z.string().regex(/^[a-f0-9]{64}$/),
  enabled: z.boolean(),
  lastSeenAt: integer,
  attempts: z.array(integer),
  slots: z.record(z.string().regex(/^[a-f0-9]{64}$/), slotSchema),
});
export type GuestIssuanceState = z.output<typeof guestIssuanceStateSchema>;
type Slot = z.output<typeof slotSchema>;

/**
 * A visitor credential's slot in the ledger. An expired slot whose write was
 * never acknowledged stays pending: it holds its place, since the write may
 * still land. A slot is removed once its deletion is acknowledged.
 */
export const guestCredentialMachine: StateMachine<
  Slot["state"],
  "issue" | "delete"
> = defineStateMachine({
  name: "guest credential",
  initial: ["pending"],
  states: ["pending", "issued", "deleting"],
  steps: {
    issue: { from: ["pending"], to: "issued" },
    /** Again while deleting: a deletion that failed is tried again. */
    delete: { from: ["issued", "deleting"], to: "deleting" },
  },
});
export type GuestIssuanceTicket = Pick<
  Slot,
  "id" | "createdAt" | "expiresAt"
> & { key: string };
export type GuestIssuanceResult =
  | { kind: "reserved"; ticket: GuestIssuanceTicket }
  /** One network holds all it may until its first credential expires. */
  | { kind: "network-full"; retryAfterSeconds: number }
  | { kind: "unavailable" };
const unavailable: GuestIssuanceResult = { kind: "unavailable" };
const dayMs = 86400000;
const ledgerKey = "deployment";
export const guestIssuanceNamespace = "web-chat.guest-issuance";

/** One shared ledger across origins. Materialization happens once after reserve;
 * pending writes retain capacity until the original producer acknowledges them.
 * Expiry is NOT evidence that an unacknowledged write cannot still commit.
 */
export class GuestIssuance {
  private readonly store: ClassRuntimeStateStore<GuestIssuanceState>;
  private readonly now: () => number;
  constructor(runtime: ClassRuntimeState, now: () => number = Date.now) {
    this.store = runtime.scoped({
      namespace: guestIssuanceNamespace,
      schema: guestIssuanceStateSchema,
    });
    this.now = now;
  }

  async reserve(
    key: string,
    lifetime: Pick<Slot, "createdAt" | "expiresAt">,
    limits: GuestIssuanceLimits,
    isEmpty: () => Promise<boolean>,
    network?: string,
  ): Promise<GuestIssuanceResult> {
    const validatedLimits = guestIssuanceLimitsSchema.parse(limits);
    const policy = this.fingerprint(validatedLimits);
    const id = randomUUID();
    const networkKey =
      network === undefined ? undefined : digest("network", network);
    try {
      return await attempt<GuestIssuanceResult>(
        32,
        async () => {
          const stored = await this.store.get(ledgerKey);
          const now = this.clock(stored);
          if (!stored && !(await isEmpty())) {
            // Another issuer may have initialized the ledger while this read waited.
            if (await this.store.has(ledgerKey)) return retry;
            return unavailable; // Never bootstrap over unaccounted credential records.
          }
          const state: GuestIssuanceState = stored ?? {
            version: 1,
            revision: 0,
            policy,
            enabled: true,
            lastSeenAt: now,
            attempts: [],
            slots: {},
          };
          const attempts = state.attempts.filter((time) => time > now - dayMs);
          if (
            !state.enabled ||
            state.slots[key] ||
            lifetime.createdAt > now ||
            lifetime.expiresAt <= now ||
            attempts.length >= validatedLimits.requestsPerDay ||
            attempts.filter((time) => time > now - 60000).length >=
              validatedLimits.requestsPerMinute ||
            Object.keys(state.slots).length >=
              validatedLimits.maxStoredCredentials
          )
            return unavailable;
          const held = Object.values(state.slots)
            .filter(
              (slot) => networkKey !== undefined && slot.network === networkKey,
            )
            .flatMap(({ expiresAt }) => (expiresAt > now ? [expiresAt] : []));
          if (held.length >= validatedLimits.networkCredentials)
            return {
              kind: "network-full",
              retryAfterSeconds: Math.ceil((Math.min(...held) - now) / 1000),
            };
          const next: GuestIssuanceState = {
            ...state,
            revision: state.revision + 1,
            lastSeenAt: now,
            attempts: [...attempts, now],
            slots: {
              ...state.slots,
              [key]: {
                createdAt: lifetime.createdAt,
                expiresAt: lifetime.expiresAt,
                id,
                ...(networkKey ? { network: networkKey } : {}),
                state: "pending",
              },
            },
          };
          const committed = stored
            ? await this.store.compareAndSet(ledgerKey, stored, next)
            : await this.store.setIfNotExists(ledgerKey, next);
          return committed
            ? {
                kind: "reserved",
                ticket: {
                  key,
                  id,
                  createdAt: lifetime.createdAt,
                  expiresAt: lifetime.expiresAt,
                },
              }
            : retry;
        },
        () => unavailable,
      );
    } catch {
      // Ambiguous reservations remain charged; no guessed refunds or raw errors.
      return unavailable;
    }
  }

  /** Only the original writer calls this, after the credential write resolves. */
  async confirm(ticket: GuestIssuanceTicket): Promise<boolean> {
    return this.mutate((state) => {
      const slot = state.slots[ticket.key];
      if (slot?.id !== ticket.id) return null;
      const issued = guestCredentialMachine.next(slot.state, "issue");
      if (!issued) return null;
      return {
        ...state,
        slots: { ...state.slots, [ticket.key]: { ...slot, state: issued } },
      };
    });
  }

  async isIssued(ticket: GuestIssuanceTicket): Promise<boolean> {
    try {
      const state = await this.store.get(ledgerKey);
      const now = this.clock(state);
      const slot = state?.slots[ticket.key];
      return (
        slot?.id === ticket.id &&
        slot.createdAt === ticket.createdAt &&
        slot.expiresAt === ticket.expiresAt &&
        slot.state === "issued" &&
        slot.createdAt <= now &&
        now < slot.expiresAt
      );
    } catch {
      // Storage/clock failures cannot establish ownership: deny rather than
      // grant a credential using a stale record or expose private state errors.
      return false;
    }
  }

  async beginDeletion(ticket: GuestIssuanceTicket): Promise<boolean> {
    return this.mutate((state) => {
      const slot = state.slots[ticket.key];
      if (
        slot?.id !== ticket.id ||
        slot.createdAt !== ticket.createdAt ||
        slot.expiresAt !== ticket.expiresAt
      )
        return null;
      const deleting = guestCredentialMachine.next(slot.state, "delete");
      if (!deleting) return null;
      return {
        ...state,
        slots: { ...state.slots, [ticket.key]: { ...slot, state: deleting } },
      };
    });
  }

  /** Caller must have an acknowledged delete; a transport error is not enough. */
  async finishDeletion(ticket: GuestIssuanceTicket): Promise<boolean> {
    return this.mutate((state) => {
      const slot = state.slots[ticket.key];
      if (!slot) return state; // Another acknowledged deleter already released it.
      if (slot.id !== ticket.id || slot.state !== "deleting") return null;
      const slots = { ...state.slots };
      delete slots[ticket.key];
      return { ...state, slots };
    });
  }

  async isGone(ticket: GuestIssuanceTicket): Promise<boolean> {
    const state = await this.store.get(ledgerKey);
    this.clock(state);
    return state !== null && state.slots[ticket.key] === undefined;
  }

  async page(
    afterKey: string | undefined,
    limit: number,
  ): Promise<{
    records: Array<GuestIssuanceTicket & Pick<Slot, "state">>;
    uncertain: number;
  }> {
    const stored = await this.store.get(ledgerKey);
    if (stored && !(await this.mutate((state) => state)))
      throw new Error("Guest access unavailable");
    const state = await this.store.get(ledgerKey);
    const now = this.clock(state);
    const slots = state?.slots ?? {};
    const uncertain = Object.values(slots).filter(
      (slot) => slot.state === "pending" && slot.expiresAt <= now,
    ).length;
    const records = Object.entries(slots)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .filter(([key]) => afterKey === undefined || key > afterKey)
      .slice(0, limit)
      .map(([key, slot]) => ({ key, ...slot }));
    return { records, uncertain };
  }

  /**
   * Explicit operator action, not automatic adoption during a restart. With no
   * ledger yet there is nothing to adopt: the first session creates it under
   * the limits it is given.
   */
  async applyPolicy(
    limits: GuestIssuanceLimits,
    enabled: boolean,
  ): Promise<boolean> {
    if (!(await this.store.has(ledgerKey))) return true;
    return this.mutate((state) => ({
      ...state,
      policy: this.fingerprint(limits),
      enabled,
    }));
  }

  private async mutate(
    change: (state: GuestIssuanceState) => GuestIssuanceState | null,
  ): Promise<boolean> {
    try {
      return await attempt<boolean>(
        32,
        async () => {
          const state = await this.store.get(ledgerKey);
          if (!state) return false;
          const now = this.clock(state);
          const changed = change(state);
          if (!changed) return false;
          const next = {
            ...changed,
            revision: state.revision + 1,
            lastSeenAt: now,
            attempts: changed.attempts.filter((time) => time > now - dayMs),
          };
          return (await this.store.compareAndSet(ledgerKey, state, next))
            ? true
            : retry;
        },
        () => false,
      );
    } catch {
      // Keep unknown writes/deletes reserved and report only safe availability.
      return false;
    }
  }

  private clock(state: GuestIssuanceState | null): number {
    const now = this.now();
    if (
      !Number.isSafeInteger(now) ||
      now < 0 ||
      (state && now < state.lastSeenAt)
    )
      throw new Error("Guest access unavailable");
    return now;
  }
  private fingerprint(limits: GuestIssuanceLimits): string {
    return sha256Hex(JSON.stringify(guestIssuanceLimitsSchema.parse(limits)));
  }
}
