import type { DiscussionObservation } from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
import {
  writeOnCurrent,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";
import { discussionMachine, discussionState } from "./discussion-machine";
import {
  DISCUSSION_ENTITY_TYPE,
  discussionIdOf,
  type DiscussionEntity,
  type DiscussionMetadata,
} from "./entity/schema";

/** Where discussions are kept: the brain's entities, or a test's map. */
export interface DiscussionStore {
  get(id: string): Promise<DiscussionEntity | undefined>;
  listUndismissed(): Promise<DiscussionEntity[]>;
  /** False when a discussion with this id is there already. */
  create(entity: DiscussionEntity): Promise<boolean>;
  /** Write only over the version with this hash. */
  update(
    entity: DiscussionEntity,
    expectedContentHash: string,
  ): Promise<{ skipReason?: "content-conflict" | undefined }>;
}

export interface DiscussionKeeperDeps {
  readonly store: DiscussionStore;
  readonly now?: () => string;
}

/** What a source observed, as the thread's fields. */
function observedFields(
  observation: DiscussionObservation,
): Omit<DiscussionMetadata, "seenCommentCount" | "dismissed"> {
  return {
    title: observation.title,
    source: observation.source,
    sourceName: observation.sourceName,
    externalId: observation.externalId,
    url: observation.url,
    matchedUrl: observation.matchedUrl,
    ...(observation.author !== undefined && { author: observation.author }),
    createdAt: observation.createdAt,
    ...(observation.points !== undefined && { points: observation.points }),
    commentCount: observation.commentCount,
    ...(observation.latestCommentAt !== undefined && {
      latestCommentAt: observation.latestCommentAt,
    }),
  };
}

/** Fields in one order, so two readings of the same thread compare equal. */
function sameFields(a: DiscussionMetadata, b: DiscussionMetadata): boolean {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return keys.every(
    (key) =>
      Reflect.get(a, key) === Reflect.get(b, key) ||
      (Reflect.get(a, key) === undefined && Reflect.get(b, key) === undefined),
  );
}

/**
 * Keeps the threads sources observe: a new one unseen and not dismissed,
 * a known one updated with what its source sees now, while what the
 * Anchor saw of it and whether they dismissed it stay as they were.
 */
export class DiscussionKeeper {
  private readonly deps: DiscussionKeeperDeps;

  constructor(deps: DiscussionKeeperDeps) {
    this.deps = deps;
  }

  get(id: string): Promise<DiscussionEntity | undefined> {
    return this.deps.store.get(id);
  }

  listUndismissed(): Promise<DiscussionEntity[]> {
    return this.deps.store.listUndismissed();
  }

  async observe(observation: DiscussionObservation): Promise<void> {
    const id = discussionIdOf(observation.source, observation.externalId);
    const observed = observedFields(observation);
    const outcome = await this.change(id, (stored) => {
      const { seenCommentCount, dismissed } = stored;
      const metadata: DiscussionMetadata = {
        ...observed,
        ...(seenCommentCount !== undefined && { seenCommentCount }),
        dismissed,
      };
      return sameFields(stored, metadata) ? undefined : metadata;
    });
    if (outcome !== "gone") return;
    const now = this.now();
    const created = await this.deps.store.create({
      id,
      entityType: DISCUSSION_ENTITY_TYPE,
      content: "",
      contentHash: computeContentHash(""),
      created: now,
      updated: now,
      visibility: "restricted",
      metadata: { ...observed, dismissed: false },
    });
    if (created) return;
    // Another reading made it meanwhile: this one is its next. One that is
    // there and cannot be read stays so, however often this tries.
    if (!(await this.deps.store.get(id)))
      throw new Error(`The stored discussion ${id} cannot be read`);
    await this.observe(observation);
  }

  /** The Anchor has seen every comment the thread has now. */
  markSeen(id: string): Promise<void> {
    return this.mark(id, "see", ({ commentCount }) => ({
      seenCommentCount: commentCount,
    }));
  }

  /** The Anchor never wants to hear about the thread again. */
  dismiss(id: string): Promise<void> {
    return this.mark(id, "dismiss", () => ({ dismissed: true }));
  }

  private async mark(
    id: string,
    step: "see" | "dismiss",
    fields: (stored: DiscussionMetadata) => Partial<DiscussionMetadata>,
  ): Promise<void> {
    const outcome = await this.change(id, (stored) =>
      discussionMachine.can(discussionState(stored), step)
        ? { ...stored, ...fields(stored) }
        : undefined,
    );
    if (outcome === "gone") throw new Error("Discussion unavailable");
  }

  /** Change a thread's fields, over the version they were changed from. */
  private change(
    id: string,
    next: (stored: DiscussionMetadata) => DiscussionMetadata | undefined,
  ): Promise<WriteOnCurrentOutcome> {
    const { store } = this.deps;
    return writeOnCurrent<DiscussionEntity>({
      read: async () => (await store.get(id)) ?? null,
      change: (stored) => {
        const metadata = next(stored.metadata);
        return metadata && { ...stored, updated: this.now(), metadata };
      },
      write: (entity, expectedContentHash) =>
        store.update(entity, expectedContentHash),
    });
  }

  private now(): string {
    return this.deps.now?.() ?? new Date().toISOString();
  }
}
