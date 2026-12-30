import type { ClassRuntimeStateStore } from "@brains/sdk/internal/service-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import type { AgentContext } from "./agent-context";

const CARD_UNAVAILABLE_FAILURE_THRESHOLD = 3;

export const CARD_REFRESH_STATE_NAMESPACE = "agent-discovery.card-refresh";

/** The refresh loop's record for one agent. Nothing else reads it, so it stays out of the entity. */
export const cardRefreshStateSchema: z.ZodObject<{
  cid: z.ZodOptional<z.ZodString>;
  lastError: z.ZodOptional<z.ZodString>;
  failureCount: z.ZodOptional<z.ZodNumber>;
  unavailableAt: z.ZodOptional<z.ZodString>;
  staleAfter: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** The card snapshot last applied to the agent. */
  cid: z.string().optional(),
  lastError: z.string().optional(),
  failureCount: z.number().int().nonnegative().optional(),
  unavailableAt: z.string().optional(),
  /** When a never-approved unavailable candidate may be archived. */
  staleAfter: z.string().optional(),
});

export type CardRefreshState = z.output<typeof cardRefreshStateSchema>;

export type CardRefreshStore = ClassRuntimeStateStore<CardRefreshState>;

export type CardState =
  "unchecked" | "fresh" | "failing" | "unavailable" | "stale";

/**
 * An agent's card as the refresh loop knows it. A card that could not be
 * read a few times, or was deleted, is unavailable; one given a deadline is
 * stale past it, when a contact nobody approved expires. Reading and
 * applying it makes it fresh from any state.
 */
export const cardMachine: StateMachine<
  CardState,
  "apply" | "fail" | "lose" | "expire"
> = defineStateMachine({
  name: "agent card",
  initial: ["unchecked"],
  states: ["unchecked", "fresh", "failing", "unavailable", "stale"],
  steps: {
    apply: {
      from: ["unchecked", "fresh", "failing", "unavailable", "stale"],
      to: "fresh",
    },
    fail: { from: ["unchecked", "fresh", "failing"], to: "failing" },
    lose: {
      from: ["unchecked", "fresh", "failing", "unavailable", "stale"],
      to: "unavailable",
    },
    expire: { from: ["unavailable"], to: "stale" },
  },
});

/** Where a card stands, by its record; none yet means it was never checked. */
export function cardState(record: CardRefreshState, now: string): CardState {
  if (
    record.staleAfter !== undefined &&
    Date.parse(record.staleAfter) <= Date.parse(now)
  )
    return "stale";
  if (record.unavailableAt) return "unavailable";
  if (record.lastError || record.failureCount !== undefined) return "failing";
  return record.cid === undefined ? "unchecked" : "fresh";
}

export function cardRefreshStore(
  context: Pick<AgentContext, "runtimeState">,
): CardRefreshStore {
  return context.runtimeState.scoped({
    namespace: CARD_REFRESH_STATE_NAMESPACE,
    schema: cardRefreshStateSchema,
  });
}

/** Change an agent's record as it now is, or the empty one it starts from. */
async function changeRecord(
  store: CardRefreshStore,
  agentId: string,
  change: (record: CardRefreshState) => CardRefreshState,
): Promise<void> {
  const { outcome } = await writeStored(store, agentId, change);
  if (outcome !== "gone") return;
  if (await store.setIfNotExists(agentId, change({}))) return;
  await writeStored(store, agentId, change);
}

/** A snapshot was applied to the agent; any failure on record is over. */
export function recordApplied(
  store: CardRefreshStore,
  agentId: string,
  cid: string,
  now: string,
): Promise<void> {
  return changeRecord(store, agentId, (record) =>
    cardMachine.can(cardState(record, now), "apply") ? { cid } : record,
  );
}

/** A check could not read or apply the card; the last good snapshot stays. */
export function recordFailure(
  store: CardRefreshStore,
  agentId: string,
  error: string,
  now: string,
): Promise<void> {
  return changeRecord(store, agentId, (record) => {
    const failureCount = (record.failureCount ?? 0) + 1;
    const step =
      failureCount >= CARD_UNAVAILABLE_FAILURE_THRESHOLD ? "lose" : "fail";
    const to = cardMachine.next(cardState(record, now), step);
    // A card that is unavailable already stays so, since when it was.
    return {
      ...record,
      lastError: error,
      failureCount,
      ...(to === "unavailable" && {
        unavailableAt: record.unavailableAt ?? now,
      }),
    };
  });
}

/** The card is gone, as its owner's repo or the discovery feed says. */
export function recordUnavailable(
  store: CardRefreshStore,
  agentId: string,
  input: { observedAt: string; error: string; staleAfter?: string | undefined },
): Promise<void> {
  return changeRecord(store, agentId, (record) => {
    const from = cardState(record, input.observedAt);
    if (!cardMachine.can(from, "lose")) return record;
    // An event without a stale deadline keeps the one already recorded.
    const staleAfter = input.staleAfter ?? record.staleAfter;
    return {
      ...record,
      lastError: input.error,
      failureCount: record.failureCount ?? 0,
      unavailableAt: input.observedAt,
      ...(staleAfter && { staleAfter }),
    };
  });
}
