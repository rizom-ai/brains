import {
  SYSTEM_PUBLISH_AUTH_CONTEXT,
  type PublishAuthContext,
} from "./types/messages";

/**
 * QueueManager - Manages publish queues per entity type
 *
 * Implements Component Interface Standardization pattern.
 * Each entity type (blog-post, deck, social-post) has its own queue.
 */

export interface QueueEntry {
  entityId: string;
  entityType: string;
  position: number;
  queuedAt: string;
  authContext: PublishAuthContext;
  /** When to publish it, if a person chose a time; until then it waits. */
  publishAt?: string;
}

export class QueueManager {
  // Map of entityType -> the in-memory execution projection. Durable queue
  // intent lives on entities and recoverable ordering lives in runtimeState;
  // PublicationQueueService reconciles both into this map at startup.
  private queues: Map<string, QueueEntry[]> = new Map();

  public static createFresh(): QueueManager {
    return new QueueManager();
  }

  /**
   * Private constructor to enforce factory methods
   */
  private constructor() {}

  /**
   * Add an entity to the publish queue
   * Returns the position in queue
   */
  public async add(
    entityType: string,
    entityId: string,
    authContext: PublishAuthContext = SYSTEM_PUBLISH_AUTH_CONTEXT,
    publishAt?: string,
  ): Promise<{ position: number }> {
    const queue = this.getOrCreateQueue(entityType);

    // Check if already in queue
    const existing = queue.find((entry) => entry.entityId === entityId);
    if (existing) {
      return { position: existing.position };
    }

    const position = queue.length + 1;
    const entry: QueueEntry = {
      entityId,
      entityType,
      position,
      queuedAt: new Date().toISOString(),
      authContext: { ...authContext },
      ...(publishAt && { publishAt }),
    };

    queue.push(entry);
    return { position };
  }

  /**
   * Remove an entity from the queue
   */
  public async remove(entityType: string, entityId: string): Promise<void> {
    const queue = this.queues.get(entityType);
    if (!queue) return;

    const index = queue.findIndex((entry) => entry.entityId === entityId);
    if (index === -1) return;

    queue.splice(index, 1);

    // Recalculate positions
    this.recalculatePositions(queue);
  }

  /**
   * Reorder an entity to a new position
   */
  public async reorder(
    entityType: string,
    entityId: string,
    newPosition: number,
  ): Promise<void> {
    const queue = this.queues.get(entityType);
    if (!queue) return;

    const currentIndex = queue.findIndex(
      (entry) => entry.entityId === entityId,
    );
    if (currentIndex === -1) return;

    // Remove from current position
    const [entry] = queue.splice(currentIndex, 1);
    if (!entry) return;

    // Clamp new position to valid range (1-based to 0-based index)
    const targetIndex = Math.max(0, Math.min(newPosition - 1, queue.length));

    // Insert at new position
    queue.splice(targetIndex, 0, entry);

    // Recalculate positions
    this.recalculatePositions(queue);
  }

  /**
   * List all entries in a queue
   */
  public async list(entityType: string): Promise<QueueEntry[]> {
    const queue = this.queues.get(entityType);
    if (!queue) return [];
    return [...queue];
  }

  /**
   * Get the next entry in queue (without removing)
   */
  public async getNext(
    entityType: string,
    now: Date = new Date(),
  ): Promise<QueueEntry | null> {
    const queue = this.queues.get(entityType);
    if (!queue) return null;
    // An entry with a time of its own waits for it; until then the type's
    // turn passes it over.
    return (
      queue.find(
        (entry) =>
          entry.publishAt === undefined ||
          Date.parse(entry.publishAt) <= now.getTime(),
      ) ?? null
    );
  }

  /** Entries whose chosen time has come, earliest first. */
  public async due(now: Date = new Date()): Promise<QueueEntry[]> {
    return [...this.queues.values()]
      .flat()
      .filter(
        (entry) =>
          entry.publishAt !== undefined &&
          Date.parse(entry.publishAt) <= now.getTime(),
      )
      .sort((a, b) => (a.publishAt ?? "").localeCompare(b.publishAt ?? ""));
  }

  /** Give a queued entry a time to publish at, or take it away. */
  public setPublishAt(
    entityType: string,
    entityId: string,
    publishAt: string | undefined,
  ): void {
    const queue = this.queues.get(entityType) ?? [];
    const at = queue.findIndex((entry) => entry.entityId === entityId);
    const entry = queue[at];
    if (!entry) return;
    const { publishAt: _old, ...rest } = entry;
    queue[at] = publishAt === undefined ? rest : { ...rest, publishAt };
  }

  /**
   * Get the next entry across all queues (oldest queuedAt first)
   */
  public async getNextAcrossTypes(): Promise<QueueEntry | null> {
    let oldest: QueueEntry | null = null;

    for (const queue of this.queues.values()) {
      const first = queue[0];
      if (!first) continue;

      if (!oldest || first.queuedAt < oldest.queuedAt) {
        oldest = first;
      }
    }

    return oldest;
  }

  /**
   * Pop the next entry from queue (get and remove)
   */
  public async popNext(entityType: string): Promise<QueueEntry | null> {
    const queue = this.queues.get(entityType);
    if (!queue || queue.length === 0) return null;

    const entry = queue.shift() ?? null;
    if (entry) {
      this.recalculatePositions(queue);
    }
    return entry;
  }

  /** Replace the in-memory execution projection from durable queue records. */
  public replace(entries: QueueEntry[]): void {
    this.queues.clear();
    const sorted = [...entries].sort(
      (left, right) =>
        left.entityType.localeCompare(right.entityType) ||
        left.position - right.position,
    );
    for (const entry of sorted) {
      const queue = this.getOrCreateQueue(entry.entityType);
      queue.push({ ...entry, authContext: { ...entry.authContext } });
    }
    for (const queue of this.queues.values()) {
      this.recalculatePositions(queue);
    }
  }

  /**
   * Get all registered entity types
   */
  public getRegisteredTypes(): string[] {
    return Array.from(this.queues.keys());
  }

  /**
   * Get entity types that have items in queue
   */
  public async getQueuedEntityTypes(): Promise<string[]> {
    const types: string[] = [];
    for (const [entityType, queue] of this.queues.entries()) {
      if (queue.length > 0) {
        types.push(entityType);
      }
    }
    return types;
  }

  /**
   * Get or create a queue for an entity type
   */
  private getOrCreateQueue(entityType: string): QueueEntry[] {
    let queue = this.queues.get(entityType);
    if (!queue) {
      queue = [];
      this.queues.set(entityType, queue);
    }
    return queue;
  }

  /**
   * Recalculate positions after queue modification
   */
  private recalculatePositions(queue: QueueEntry[]): void {
    queue.forEach((entry, index) => {
      entry.position = index + 1;
    });
  }
}
