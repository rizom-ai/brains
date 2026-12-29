import { and, asc, eq, or } from "drizzle-orm";
import { createId } from "@brains/utils/id";
import type { EntityDB } from "./db";
import { entityExportIntents } from "./schema/entity-export-state";
import type {
  EntityExportAcknowledgement,
  EntityExportIntent,
} from "./entity-export-types";

export type EntityExportTransaction = Parameters<
  Parameters<EntityDB["transaction"]>[0]
>[0];

export interface RecordEntityExportInput {
  entityType: string;
  entityId: string;
  operation: "upsert" | "delete";
  markedAt?: number;
}

/** Intents named per delete statement, well inside SQLite's expression depth. */
const ACKNOWLEDGE_BATCH_SIZE = 200;

/** Durable outbox shared by ordinary and projection-owned entity mutations. */
export class EntityExportStore {
  private readonly db: EntityDB;
  private readonly now: () => number;
  private readonly inContentRepo: (entityType: string) => boolean;

  constructor(
    db: EntityDB,
    now: () => number = Date.now,
    /** Whether a type's records are written to the content repo as files. */
    inContentRepo: (entityType: string) => boolean = (): boolean => true,
  ) {
    this.db = db;
    this.now = now;
    this.inContentRepo = inContentRepo;
  }

  /** Queue a file write or removal; a type kept out of the repo has none. */
  public async record(
    transaction: EntityExportTransaction,
    input: RecordEntityExportInput,
  ): Promise<void> {
    if (!this.inContentRepo(input.entityType)) return;
    await this.upsert(transaction, input);
  }

  public async clear(
    transaction: EntityExportTransaction,
    target: { entityType: string; entityId: string },
  ): Promise<void> {
    await transaction
      .delete(entityExportIntents)
      .where(
        and(
          eq(entityExportIntents.entityType, target.entityType),
          eq(entityExportIntents.entityId, target.entityId),
        ),
      );
  }

  public list(): Promise<EntityExportIntent[]> {
    return this.db
      .select()
      .from(entityExportIntents)
      .orderBy(
        asc(entityExportIntents.markedAt),
        asc(entityExportIntents.entityType),
        asc(entityExportIntents.entityId),
      );
  }

  public async hasPending(): Promise<boolean> {
    const rows = await this.db
      .select({ entityId: entityExportIntents.entityId })
      .from(entityExportIntents)
      .limit(1);
    return rows.length > 0;
  }

  public async acknowledge(
    acknowledgements: readonly EntityExportAcknowledgement[],
  ): Promise<number> {
    if (acknowledgements.length === 0) return 0;
    // One condition per intent nests one level deeper in SQLite's expression
    // tree, which refuses past 1000: name the intents a batch at a time.
    const batches = Array.from(
      { length: Math.ceil(acknowledgements.length / ACKNOWLEDGE_BATCH_SIZE) },
      (_, index) =>
        acknowledgements.slice(
          index * ACKNOWLEDGE_BATCH_SIZE,
          (index + 1) * ACKNOWLEDGE_BATCH_SIZE,
        ),
    );
    // Acquire the write lock before these statements: retrying a refused implicit
    // write on libSQL can retain a stale read snapshot after another writer commits.
    return this.db.transaction(async (transaction) =>
      batches.reduce<Promise<number>>(async (previous, batch) => {
        // One statement at a time on the transaction's connection.
        const total = await previous;
        const result = await transaction
          .delete(entityExportIntents)
          .where(
            or(
              ...batch.map((intent) =>
                and(
                  eq(entityExportIntents.entityType, intent.entityType),
                  eq(entityExportIntents.entityId, intent.entityId),
                  eq(entityExportIntents.revision, intent.revision),
                ),
              ),
            ),
          );
        return total + Number(result.rowsAffected);
      }, Promise.resolve(0)),
    );
  }

  private async upsert(
    database: Pick<EntityDB, "insert"> | EntityExportTransaction,
    input: RecordEntityExportInput,
  ): Promise<void> {
    const value = {
      entityType: input.entityType,
      entityId: input.entityId,
      operation: input.operation,
      revision: createId(),
      markedAt: input.markedAt ?? this.now(),
    };
    await database
      .insert(entityExportIntents)
      .values(value)
      .onConflictDoUpdate({
        target: [entityExportIntents.entityType, entityExportIntents.entityId],
        set: {
          operation: value.operation,
          revision: value.revision,
          markedAt: value.markedAt,
        },
      });
  }
}
