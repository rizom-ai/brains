import type {
  BaseEntity,
  EntityContentForm,
} from "@brains/sdk/internal/entity-runtime";
import {
  OPPORTUNITY_ENTITY_TYPE,
  opportunityMetadataSchema,
  suggestionOf,
  type OpportunityStatus,
} from "@brains/opportunity-pipeline";
import { suggestionBasis } from "./suggestion-basis";

/** The most records of each kind one start-up queues; the rest wait for the next. */
export const BACKFILL_LIMIT = 50;

/** What the suggestion listener reads and queues through. */
export interface SuggestionListenerDeps {
  /** An opportunity as stored; none when it is gone. */
  readonly readStored: (id: string) => Promise<BaseEntity | null>;
  /** The opportunities in one status, as stored. */
  readonly listByStatus: (status: OpportunityStatus) => Promise<BaseEntity[]>;
  /** What a read of an opportunity hands back in content: a body or a document. */
  readonly readForm: () => EntityContentForm;
  /** Queue a suggestion for a watch record; one waits per record. */
  readonly enqueuePrepare: (id: string) => Promise<unknown>;
  /** Queue a theme for a passed record; one waits per record. */
  readonly enqueueTheme: (id: string) => Promise<unknown>;
}

/** An entity change, as the entity events carry it. */
export interface OpportunityChangeEvent {
  readonly entityType: string;
  readonly entityId: string;
  /** The record as written; a projection's write names only its id. */
  readonly entity?: BaseEntity | undefined;
}

type Work = "prepare" | "theme";

/**
 * What a record asks for: a suggestion while it is watched and has none
 * prepared from what it says now, a theme once it is passed without one.
 */
export function workFor(
  stored: BaseEntity,
  form: EntityContentForm,
): Work | undefined {
  const metadata = opportunityMetadataSchema.safeParse(stored.metadata);
  if (!metadata.success) return undefined;
  const { status, passedTheme } = metadata.data;
  if (status === "watch") {
    const basis = suggestionBasis(
      { content: stored.content, metadata: metadata.data },
      form,
    );
    return suggestionOf(metadata.data)?.suggestionBasis === basis
      ? undefined
      : "prepare";
  }
  if (status === "passed" && passedTheme === undefined) return "theme";
  return undefined;
}

function enqueue(
  deps: SuggestionListenerDeps,
  work: Work,
  id: string,
): Promise<unknown> {
  return work === "prepare" ? deps.enqueuePrepare(id) : deps.enqueueTheme(id);
}

/**
 * A record created or changed: queue its suggestion or its theme when it
 * asks for one. Writing a suggestion leaves its basis as it was, so the
 * job's own write asks for nothing.
 */
export async function handleOpportunityChange(
  deps: SuggestionListenerDeps,
  change: OpportunityChangeEvent,
): Promise<void> {
  if (change.entityType !== OPPORTUNITY_ENTITY_TYPE) return;
  // An event carries the record as written, which is its document; a read
  // hands it back in its type's read form.
  const work = change.entity
    ? workFor(change.entity, "document")
    : await deps
        .readStored(change.entityId)
        .then((stored) => stored && workFor(stored, deps.readForm()));
  if (work) await enqueue(deps, work, change.entityId);
}

/**
 * At start-up: queue the watch records with no current suggestion and the
 * passed records with no theme, at most BACKFILL_LIMIT of each, one after
 * another. A record already done asks for nothing, so a second start
 * queues only what is still missing.
 */
export async function queueSuggestionBackfill(
  deps: SuggestionListenerDeps,
): Promise<void> {
  const [watch, passed] = await Promise.all([
    deps.listByStatus("watch"),
    deps.listByStatus("passed"),
  ]);
  const pending = (records: readonly BaseEntity[]): [Work, string][] =>
    records
      .flatMap((stored): [Work, string][] => {
        const work = workFor(stored, deps.readForm());
        return work ? [[work, stored.id]] : [];
      })
      .slice(0, BACKFILL_LIMIT);
  await [...pending(watch), ...pending(passed)].reduce(
    async (previous, [work, id]) => {
      await previous;
      await enqueue(deps, work, id);
    },
    Promise.resolve(),
  );
}
