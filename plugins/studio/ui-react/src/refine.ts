import type { EntitySummary } from "./api";
import type { RefineProgress } from "./refine-machine";
import { entityPublicationState, sentenceLabel } from "./ui-utils";

/**
 * Refining from the library: picking entries in a collection whose entries
 * another type's generation supersedes, and what Studio says once the refine
 * was confirmed. The words are the ones chat uses for the same thing.
 */

/** A confirmed refine: what was picked, and the entry the brain is writing. */
export interface RefineOutcome {
  /** The collection the entries were picked in. */
  sourceType: string;
  /** What one of its entries is called, e.g. "Note". */
  entryLabel: string;
  /** What the collection is called, e.g. "Notes". */
  sourceLabel: string;
  count: number;
  /** The collection the refined entry lands in, and what one is called. */
  targetType: string;
  targetLabel: string;
  /** The placeholder the generation fills. */
  entityId: string;
}

export interface RefineNotice {
  state: "writing" | "done" | "failed";
  tone: "info" | "success" | "error";
  text: string;
}

/** The picks with this entry added, or dropped when it was picked. */
export function togglePick(picked: readonly string[], id: string): string[] {
  return picked.includes(id)
    ? picked.filter((candidate) => candidate !== id)
    : [...picked, id];
}

/** The picked ids the list still shows, in the order it shows them. */
export function pickedInListOrder(
  picked: readonly string[],
  entities: readonly EntitySummary[],
): string[] {
  return entities.flatMap(({ id }) => (picked.includes(id) ? [id] : []));
}

/** The head's line while entries are picked. */
export function pickedLine(count: number, total: number): string {
  return `${count} picked of ${total}`;
}

/** "note" for one, "3 notes" for several, as a sentence reads them. */
function counted(count: number, entryLabel: string, plural: string): string {
  return count === 1
    ? sentenceLabel(entryLabel)
    : `${count} ${sentenceLabel(plural)}`;
}

/** The page's one action while entries are picked. */
export function refineActionLabel(
  count: number,
  entryLabel: string,
  collectionLabel: string,
): string {
  return `Refine ${counted(count, entryLabel, collectionLabel)}`;
}

/** The dialog's question. */
export function refineQuestion(
  count: number,
  entryLabel: string,
  collectionLabel: string,
): string {
  return count === 1
    ? `Refine this ${sentenceLabel(entryLabel)}?`
    : `Refine ${count} ${sentenceLabel(collectionLabel)} into one?`;
}

/**
 * What Studio says in the collection a refine lands in: that the brain is
 * writing, what it wrote and where the originals remain, or that it
 * could not write and they are kept. Nothing in any other collection.
 */
export function refineNotice(
  progress: RefineProgress,
  entityType: string | null,
): RefineNotice | null {
  if (progress.kind === "none") return null;
  const { outcome } = progress;
  if (outcome.targetType !== entityType) return null;
  const { count, entryLabel, sourceLabel } = outcome;
  const one = count === 1;
  const entry = sentenceLabel(one ? entryLabel : sourceLabel);
  // One entry is that entry; several are a number of them.
  const numbered = one ? entry : `${count} ${entry}`;
  const target = sentenceLabel(outcome.targetLabel);
  const kept = `Your ${numbered} ${one ? "is" : "are"} still in ${sourceLabel}.`;
  if (progress.kind === "writing") {
    return {
      state: "writing",
      tone: "info",
      text: one
        ? `Refining the ${entry}. The original will stay in ${sourceLabel}.`
        : `Refining ${numbered} into one. The originals will stay in ${sourceLabel}.`,
    };
  }
  if (progress.kind === "gone") {
    return {
      state: "failed",
      tone: "error",
      text: `The ${target} was deleted before the brain had written it. ${kept}`,
    };
  }
  if (progress.kind === "failed") {
    const why = progress.why ? `: ${progress.why}` : "";
    return {
      state: "failed",
      tone: "error",
      text: `The brain could not write the ${target}${why}. ${kept}`,
    };
  }
  return {
    state: "done",
    tone: "success",
    text: `Refined ${one ? `the ${entry}` : numbered} into “${progress.title}”. The ${one ? "original is" : "originals are"} still in ${sourceLabel}.`,
  };
}

/**
 * Keeping history does not withdraw published entries.
 */
export function refineSiteWarning(
  picked: readonly EntitySummary[],
): string | null {
  const live = picked.filter(
    (entity) => entityPublicationState(entity) === "published",
  ).length;
  if (live === 0) return null;
  if (picked.length === 1) return "The original will stay on the site.";
  return live === 1
    ? "1 original will stay on the site."
    : `${live} originals will stay on the site.`;
}
