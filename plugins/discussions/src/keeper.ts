import type { DiscussionObservation } from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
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
  save(entity: DiscussionEntity): Promise<void>;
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
    const stored = await this.deps.store.get(id);
    const metadata: DiscussionMetadata = {
      ...observedFields(observation),
      ...(stored?.metadata.seenCommentCount !== undefined && {
        seenCommentCount: stored.metadata.seenCommentCount,
      }),
      dismissed: stored?.metadata.dismissed ?? false,
    };
    if (stored && sameFields(stored.metadata, metadata)) return;
    await this.write(id, metadata, stored);
  }

  /** The Anchor has seen every comment the thread has now. */
  async markSeen(id: string): Promise<void> {
    const stored = await this.required(id);
    await this.write(
      id,
      { ...stored.metadata, seenCommentCount: stored.metadata.commentCount },
      stored,
    );
  }

  /** The Anchor never wants to hear about the thread again. */
  async dismiss(id: string): Promise<void> {
    const stored = await this.required(id);
    await this.write(id, { ...stored.metadata, dismissed: true }, stored);
  }

  private async required(id: string): Promise<DiscussionEntity> {
    const stored = await this.deps.store.get(id);
    if (!stored) throw new Error("Discussion unavailable");
    return stored;
  }

  private async write(
    id: string,
    metadata: DiscussionMetadata,
    stored: DiscussionEntity | undefined,
  ): Promise<void> {
    const now = this.deps.now?.() ?? new Date().toISOString();
    const content = stored?.content ?? "";
    await this.deps.store.save({
      id,
      entityType: DISCUSSION_ENTITY_TYPE,
      content,
      contentHash: stored?.contentHash ?? computeContentHash(content),
      created: stored?.created ?? now,
      updated: now,
      visibility: "restricted",
      metadata,
    });
  }
}
