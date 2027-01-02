import { deleteEntityFts, insertEntityFts } from "./entity-fts";
import { and, eq } from "drizzle-orm";
import { groupsAtVisibility, isVisibleWithinScope } from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
import { withoutNul } from "./document-keeping-text";
import type { EntityDB } from "./db";
import type { EntityExportStore } from "./entity-export-store";
import type { EntityMutationAdmission } from "./mutation-admission";
import type {
  ProjectionEntityWrite,
  ProjectionWriteIntent,
} from "./projection-contracts";
import { entities } from "./schema/entities";
import { sharingKeyForUpdate } from "./entity-sharing";
import {
  applyFromBrainsToMarkdown,
  applyGroupsToMarkdown,
} from "./frontmatter";
import {
  projectionEntityOwners,
  type ProjectionChangedTarget,
} from "./schema/projection-state";
import type { SqliteAssetRepository } from "./sqlite-asset-repository";

type EntityTransaction = Parameters<Parameters<EntityDB["transaction"]>[0]>[0];

/** Stored row plus timestamps, including schema-normalized owner metadata. */
export interface ProjectionPersistEntity extends Omit<
  ProjectionEntityWrite,
  "metadata"
> {
  metadata: Record<string, unknown>;
  contentHash: string;
  created: string;
  updated: string;
}

export interface ProjectionEntityStoragePolicy {
  assetRepository: SqliteAssetRepository;
  isAssetBacked(entityType: string): boolean;
  isFullTextSearchable(entityType: string): boolean;
  /** Normalize source fields and check read-only persistence constraints
   * inside the admitted transaction, before any upsert effects. */
  prepareEntity?(
    entity: ProjectionPersistEntity,
    operation: "create" | "update",
  ): Promise<ProjectionPersistEntity>;
  /** Keep what a written row says belongs to which entry. */
  attach?(
    transaction: EntityTransaction,
    row: Pick<
      ProjectionPersistEntity,
      "entityType" | "id" | "content" | "metadata"
    >,
  ): Promise<void>;
  /** Forget what a row said belongs to which entry, once it is gone. */
  detach?(
    transaction: EntityTransaction,
    row: Pick<ProjectionPersistEntity, "entityType" | "id">,
  ): Promise<void>;
  /** Bring what follows a written entity to it, in the same transaction. */
  follow?(
    transaction: EntityTransaction,
    target: ProjectionChangedTarget,
  ): Promise<ProjectionChangedTarget[]>;
}

export interface ProjectionWriteIntentOwner {
  ruleId: string;
  ruleVersion: string;
  inputFingerprint: string;
}

export interface ProjectionWriteIntentApplierOptions {
  entityExportStore: EntityExportStore;
  mutationAdmission?: EntityMutationAdmission;
  storagePolicy?: ProjectionEntityStoragePolicy;
}

export function canonicalProjectionJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalProjectionJson(item)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(
        ([key, item]) =>
          `${JSON.stringify(key)}:${canonicalProjectionJson(item)}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * Whether an entry is as a rule last wrote it. Every ordinary write takes it
 * back from the rule, so one no rule owns is somebody's own.
 */
export async function isOwnedByRule(
  db: Pick<EntityDB, "select">,
  entityType: string,
  entityId: string,
): Promise<boolean> {
  const owners = await db
    .select({ entityId: projectionEntityOwners.entityId })
    .from(projectionEntityOwners)
    .where(
      and(
        eq(projectionEntityOwners.entityType, entityType),
        eq(projectionEntityOwners.entityId, entityId),
      ),
    )
    .limit(1);
  return owners.length > 0;
}

export class ProjectionWriteIntentApplier {
  private readonly entityExportStore: EntityExportStore;
  private readonly mutationAdmission: EntityMutationAdmission | undefined;
  private readonly storagePolicy: ProjectionEntityStoragePolicy | undefined;

  public constructor(options: ProjectionWriteIntentApplierOptions) {
    this.entityExportStore = options.entityExportStore;
    this.mutationAdmission = options.mutationAdmission;
    this.storagePolicy = options.storagePolicy;
  }

  /** What follows a target just applied and changed with it. */
  public async follow(
    transaction: EntityTransaction,
    target: ProjectionChangedTarget,
  ): Promise<ProjectionChangedTarget[]> {
    if (target.operation === "delete") return [];
    return (await this.storagePolicy?.follow?.(transaction, target)) ?? [];
  }

  /**
   * Store what a rule derived. An entry no rule owns is left as it is, unless
   * the rule says which version of it it read and that version still stands;
   * and even then it is never shown to more people.
   */
  public async apply(
    transaction: EntityTransaction,
    intent: ProjectionWriteIntent,
    changedAt: number,
    owner: ProjectionWriteIntentOwner,
  ): Promise<ProjectionChangedTarget | null> {
    const entityType =
      intent.operation === "upsert"
        ? intent.entity.entityType
        : intent.entityType;
    const entityId =
      intent.operation === "upsert" ? intent.entity.id : intent.id;
    const existingRows = await transaction
      .select({
        content: entities.content,
        contentHash: entities.contentHash,
        created: entities.created,
        metadata: entities.metadata,
        visibility: entities.visibility,
        groups: entities.groups,
        fromBrains: entities.fromBrains,
      })
      .from(entities)
      .where(
        and(eq(entities.entityType, entityType), eq(entities.id, entityId)),
      )
      .limit(1);
    const existing = existingRows[0];
    const persons = (await isOwnedByRule(transaction, entityType, entityId))
      ? undefined
      : existing;

    if (intent.operation === "delete") {
      if (persons && intent.readContentHash !== persons.contentHash)
        return null;
      await transaction
        .delete(projectionEntityOwners)
        .where(
          and(
            eq(projectionEntityOwners.entityType, entityType),
            eq(projectionEntityOwners.entityId, entityId),
          ),
        );
      if (!existing) return null;
      await this.mutationAdmission?.assertMutationAdmission({
        operation: "delete",
        entityType,
        entityId,
      });
      await transaction
        .delete(entities)
        .where(
          and(eq(entities.entityType, entityType), eq(entities.id, entityId)),
        );
      await deleteEntityFts(transaction, entityType, entityId);
      await this.storagePolicy?.detach?.(transaction, {
        entityType,
        id: entityId,
      });
      await this.entityExportStore.record(transaction, {
        entityType,
        entityId,
        operation: "delete",
        markedAt: changedAt,
      });
      return { entityType, entityId, operation: "delete" };
    }

    // A rule never says whose record it is: the groups it is kept for stay,
    // and so do the brains it was written from. A rule is given no entry that
    // names a brain (see `readForOthers`), so it never adds one.
    const groups = groupsAtVisibility(
      existing?.groups ?? undefined,
      intent.entity.visibility,
    );
    const content = this.storagePolicy?.isAssetBacked(entityType)
      ? intent.entity.content
      : applyFromBrainsToMarkdown(
          applyGroupsToMarkdown(withoutNul(intent.entity.content), groups),
          existing?.fromBrains ?? [],
        );
    const candidate: ProjectionPersistEntity = {
      ...intent.entity,
      content,
      contentHash: computeContentHash(content),
      created: new Date(existing?.created ?? changedAt).toISOString(),
      updated: new Date(changedAt).toISOString(),
    };
    const entity =
      (await this.storagePolicy?.prepareEntity?.(
        candidate,
        existing ? "update" : "create",
      )) ?? candidate;
    if (entity.id !== entityId || entity.entityType !== entityType) {
      throw new Error("Projection validation cannot change entity identity");
    }
    const contentHash = computeContentHash(entity.content);
    const unchanged =
      existing?.contentHash === contentHash &&
      existing.content === entity.content &&
      existing.visibility === entity.visibility &&
      canonicalProjectionJson(existing.metadata) ===
        canonicalProjectionJson(entity.metadata);
    if (persons && !unchanged) {
      const widens = !isVisibleWithinScope(
        persons.visibility,
        entity.visibility,
      );
      if (intent.readContentHash !== persons.contentHash || widens) return null;
    }
    // A rule that worked from a person's entry leaves it theirs. One that
    // would write the very entry there is has written it: it is its own.
    if (!persons || intent.readContentHash === undefined) {
      const claim = {
        ruleId: owner.ruleId,
        ruleVersion: owner.ruleVersion,
        inputFingerprint: owner.inputFingerprint,
        claimedAt: changedAt,
      };
      await transaction
        .insert(projectionEntityOwners)
        .values({ entityType, entityId, ...claim })
        .onConflictDoUpdate({
          target: [
            projectionEntityOwners.entityType,
            projectionEntityOwners.entityId,
          ],
          set: claim,
        });
    }
    if (this.storagePolicy?.isAssetBacked(entityType)) {
      await this.storagePolicy.assetRepository.bindEntityContent(
        transaction,
        entity.content,
      );
    }

    if (unchanged) {
      if (this.storagePolicy?.isFullTextSearchable(entityType) === false) {
        await deleteEntityFts(transaction, entityType, entityId);
      }
      return null;
    }

    await this.mutationAdmission?.assertMutationAdmission({
      operation: existing ? "update" : "create",
      entityType,
      entityId,
    });

    if (existing) {
      await transaction
        .update(entities)
        .set({
          sharingKey: sharingKeyForUpdate({
            visibility: entity.visibility,
            fileHash: this.storagePolicy?.isAssetBacked(entityType)
              ? contentHash
              : undefined,
          }),
          content: entity.content,
          contentHash,
          metadata: entity.metadata,
          visibility: entity.visibility,
          groups: groups.length > 0 ? groups : null,
          updated: changedAt,
        })
        .where(
          and(eq(entities.entityType, entityType), eq(entities.id, entityId)),
        );
    } else {
      await transaction.insert(entities).values({
        id: entityId,
        entityType,
        content: entity.content,
        contentHash,
        metadata: entity.metadata,
        visibility: entity.visibility,
        created: changedAt,
        updated: changedAt,
      });
    }

    await deleteEntityFts(transaction, entityType, entityId);
    if (this.storagePolicy?.isFullTextSearchable(entityType) !== false) {
      await insertEntityFts(transaction, entityType, entityId, entity.content);
    }
    await this.storagePolicy?.attach?.(transaction, entity);
    await this.entityExportStore.record(transaction, {
      entityType,
      entityId,
      operation: "upsert",
      markedAt: changedAt,
    });
    return {
      entityType,
      entityId,
      operation: "upsert",
      contentHash,
    };
  }
}
