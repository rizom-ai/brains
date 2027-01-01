import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import {
  keptEntries,
  storedEntrySchema,
  toStoredEntry,
  unreadEntrySchema,
  type CalendarEntry,
  type UnreadEntry,
} from "./model";

type SnapshotSchema = z.ZodObject<{
  checkedAt: z.ZodString;
  error: z.ZodOptional<z.ZodString>;
  entries: z.ZodArray<typeof storedEntrySchema>;
  unread: z.ZodOptional<z.ZodArray<typeof unreadEntrySchema>>;
}>;
/** What another calendar held when it was last read. */
export const snapshotSchema: SnapshotSchema = z.object({
  checkedAt: z.string(),
  error: z.string().optional(),
  entries: z.array(storedEntrySchema),
  /** The events it held that could not be read. */
  unread: z.array(unreadEntrySchema).optional(),
});
export type Snapshot = z.output<SnapshotSchema>;

export type SnapshotState = "absent" | "fetched" | "stale";

/** What the brain holds of another calendar. A stale one failed its last read. */
export const snapshotMachine: StateMachine<
  SnapshotState,
  "fetch" | "fail" | "drop"
> = defineStateMachine({
  name: "calendar snapshot",
  initial: ["absent"],
  states: ["absent", "fetched", "stale"],
  steps: {
    fetch: { from: ["absent", "fetched", "stale"], to: "fetched" },
    /** Keeps what the last good read found. */
    fail: { from: ["absent", "fetched", "stale"], to: "stale" },
    /** The calendar is no longer followed, or another one is. */
    drop: { from: ["absent", "fetched", "stale"], to: "absent" },
  },
});

export function snapshotState(snapshot: Snapshot | null): SnapshotState {
  if (!snapshot) return "absent";
  return snapshot.error === undefined ? "fetched" : "stale";
}

/** How many events that could not be read are kept to be named. */
const KEPT_UNREAD = 500;

/** How a read of the calendar ended. */
export type ReadOutcome =
  | {
      readonly step: "fetch";
      readonly entries: readonly CalendarEntry[];
      readonly unread?: readonly UnreadEntry[];
    }
  | { readonly step: "fail"; readonly error: string };

/** The snapshot after a read, from the one before it. */
export function nextSnapshot(
  previous: Snapshot | null,
  outcome: ReadOutcome,
  now: Date,
): Snapshot {
  snapshotMachine.take(snapshotState(previous), outcome.step);
  const checkedAt = now.toISOString();
  return outcome.step === "fetch"
    ? {
        checkedAt,
        entries: keptEntries(outcome.entries, now).map(toStoredEntry),
        ...(outcome.unread?.length
          ? { unread: outcome.unread.slice(0, KEPT_UNREAD) }
          : {}),
      }
    : {
        checkedAt,
        error: outcome.error,
        entries: previous?.entries ?? [],
        ...(previous?.unread ? { unread: previous.unread } : {}),
      };
}
