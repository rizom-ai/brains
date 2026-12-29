import { queueTurnMachine, type QueueTurn } from "./queue-turn-machine";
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

/** An entry whose failure its entity does not say yet. */
export interface UnrecordedFailure {
  entityType: string;
  entityId: string;
  error: string;
}

/** An entry's place in its queue, and where it is with its turn. */
interface QueuePlace {
  entry: QueueEntry;
  turn: QueueTurn;
}

export class QueueManager {
  // Map of entityType -> the in-memory execution projection. Durable queue
  // intent lives on entities and recoverable ordering lives in runtimeState;
  // PublicationQueueService reconciles both into this map at startup.
  private queues: Map<string, QueuePlace[]> = new Map();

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
    const existing = this.placeOf(entityType, entityId);
    if (existing) {
      return { position: existing.entry.position };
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

    queue.push({ entry, turn: { state: "waiting" } });
    return { position };
  }

  /**
   * Remove an entity from the queue
   */
  public async remove(entityType: string, entityId: string): Promise<void> {
    const queue = this.queues.get(entityType);
    if (!queue) return;

    const index = queue.findIndex(({ entry }) => entry.entityId === entityId);
    if (index === -1) return;

    queue.splice(index, 1);

    // Recalculate positions
    this.recalculatePositions(queue);
  }

  /** Whether the entry is in the queue with its turn still to come. */
  public isWaiting(entityType: string, entityId: string): boolean {
    return this.placeOf(entityType, entityId)?.turn.state === "waiting";
  }

  /**
   * Start an entry's turn, which keeps its place. The turn's id, or none
   * when the entry is not waiting for one.
   */
  public takeTurn(entityType: string, entityId: string): symbol | undefined {
    const place = this.placeOf(entityType, entityId);
    if (!place || !queueTurnMachine.can(place.turn.state, "take"))
      return undefined;
    const id = Symbol(entityId);
    place.turn = { state: "publishing", id };
    return id;
  }

  /** The turn did not come to publishing: the entry waits for another. */
  public giveTurnBack(entityType: string, entityId: string, id: symbol): void {
    const place = this.placeInTurn(entityType, entityId, id);
    if (place && queueTurnMachine.can(place.turn.state, "giveBack"))
      place.turn = { state: "waiting" };
  }

  /**
   * The turn is over, and its entry leaves the queue. One queued anew since
   * the turn began stays, as does one whose failure is still to be recorded.
   */
  public async endTurn(
    entityType: string,
    entityId: string,
    id: symbol,
  ): Promise<void> {
    if (this.placeInTurn(entityType, entityId, id))
      await this.remove(entityType, entityId);
  }

  /** The entry failed and its entity could not be marked so. */
  public failTurn(entityType: string, entityId: string, error: string): void {
    const place = this.placeOf(entityType, entityId);
    if (place && queueTurnMachine.can(place.turn.state, "fail"))
      place.turn = { state: "failed", error };
  }

  /** The entries that failed and are not marked so yet. */
  public unrecordedFailures(): UnrecordedFailure[] {
    return [...this.queues.values()].flat().flatMap(({ entry, turn }) =>
      turn.state === "failed"
        ? [
            {
              entityType: entry.entityType,
              entityId: entry.entityId,
              error: turn.error,
            },
          ]
        : [],
    );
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
      ({ entry }) => entry.entityId === entityId,
    );
    if (currentIndex === -1) return;

    // Remove from current position
    const [place] = queue.splice(currentIndex, 1);
    if (!place) return;

    // Clamp new position to valid range (1-based to 0-based index)
    const targetIndex = Math.max(0, Math.min(newPosition - 1, queue.length));

    // Insert at new position
    queue.splice(targetIndex, 0, place);

    // Recalculate positions
    this.recalculatePositions(queue);
  }

  /**
   * List all entries in a queue
   */
  public async list(entityType: string): Promise<QueueEntry[]> {
    return (this.queues.get(entityType) ?? []).map(({ entry }) => entry);
  }

  /**
   * Get the next entry in queue (without removing)
   */
  public async getNext(
    entityType: string,
    now: Date = new Date(),
  ): Promise<QueueEntry | null> {
    return this.ready(entityType, now)[0] ?? null;
  }

  /** The entries of a type that may have their turn now, in queue order. */
  public ready(entityType: string, now: Date = new Date()): QueueEntry[] {
    // An entry with a time of its own waits for it; until then the type's
    // turn passes it over.
    return waiting(this.queues.get(entityType) ?? []).filter(
      (entry) =>
        entry.publishAt === undefined ||
        Date.parse(entry.publishAt) <= now.getTime(),
    );
  }

  /** Entries whose chosen time has come, earliest first. */
  public async due(now: Date = new Date()): Promise<QueueEntry[]> {
    return waiting([...this.queues.values()].flat())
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
    const place = this.placeOf(entityType, entityId);
    if (!place) return;
    const { publishAt: _old, ...rest } = place.entry;
    place.entry = publishAt === undefined ? rest : { ...rest, publishAt };
  }

  /**
   * Get the next entry across all queues (oldest queuedAt first)
   */
  public async getNextAcrossTypes(): Promise<QueueEntry | null> {
    let oldest: QueueEntry | null = null;

    for (const queue of this.queues.values()) {
      const first = queue[0]?.entry;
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

    const place = queue.shift();
    if (place) {
      this.recalculatePositions(queue);
    }
    return place?.entry ?? null;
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
      queue.push({
        entry: { ...entry, authContext: { ...entry.authContext } },
        turn: { state: "waiting" },
      });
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
  private getOrCreateQueue(entityType: string): QueuePlace[] {
    let queue = this.queues.get(entityType);
    if (!queue) {
      queue = [];
      this.queues.set(entityType, queue);
    }
    return queue;
  }

  private placeOf(
    entityType: string,
    entityId: string,
  ): QueuePlace | undefined {
    return this.queues
      .get(entityType)
      ?.find(({ entry }) => entry.entityId === entityId);
  }

  /** The entry's place, while the turn `id` names is the one under way. */
  private placeInTurn(
    entityType: string,
    entityId: string,
    id: symbol,
  ): QueuePlace | undefined {
    const place = this.placeOf(entityType, entityId);
    return place?.turn.state === "publishing" && place.turn.id === id
      ? place
      : undefined;
  }

  /**
   * Recalculate positions after queue modification
   */
  private recalculatePositions(queue: QueuePlace[]): void {
    queue.forEach(({ entry }, index) => {
      entry.position = index + 1;
    });
  }
}

/** The entries of these places whose turn may come. */
function waiting(places: QueuePlace[]): QueueEntry[] {
  return places
    .filter(({ turn }) => queueTurnMachine.can(turn.state, "take"))
    .map(({ entry }) => entry);
}
