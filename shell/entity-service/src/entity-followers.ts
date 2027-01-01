import {
  entityGroupsSchema,
  groupsAtVisibility,
  isVisibleWithinScope,
  sameBrains,
  sameGroups,
} from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { and, asc, eq } from "drizzle-orm";
import type { EntityDB } from "./db";
import { addOrigin, filesFrom } from "./entity-attachments";
import { normalizeEntityRow, type EntityData } from "./entity-data";
import {
  brainsBeside,
  entryPolicy,
  followedEntry,
  quotingOf,
  TRANSLATION_TYPE,
  versionsOf,
  visibilityBeside,
  type EntryPolicy,
  type FollowedEntry,
} from "./entity-dependents";
import type { EmbeddingIndexCoordinator } from "./embedding-index-coordinator";
import { entityUpdatedChannel } from "./entity-event-channels";
import type { EntityEventPublisher } from "./entity-event-publisher";
import type { EntitySerializer } from "./entity-serializer";
import { sharingKeyForUpdate } from "./entity-sharing";
import type { EntityWriteGuard } from "./entity-write-planner";
import type { EntityWriteRecorder } from "./entity-write-recorder";
import type { EntityMutationAdmission } from "./mutation-admission";
import { indexOlderAttachments } from "./older-attachments";
import { brainsBehind } from "./peer-content-reads";
import type {
  MarkProjectionDirtyInput,
  ProjectionStore,
} from "./projection-store";
import type { EntityTransaction } from "./projection-transaction-runner";
import { entities } from "./schema/entities";
import type { ProjectionChangedTarget } from "./schema/projection-state";
import type {
  AddFileOriginRequest,
  BaseEntity,
  EntityRegistry,
  StoredRecordRepair,
} from "./types";

/** What an entity follows changed between the plan of a write and its commit. */
export class FollowedEntryChangedError extends Error {}

/** One entity written because the entry it follows was. */
export interface FollowedWrite {
  entityType: string;
  entityId: string;
  contentHash: string;
  /** As it is stored now; none for a text its type cannot read. */
  entity: BaseEntity | undefined;
  metadata: Record<string, unknown>;
}

/** Who may read an entity: what follows an entry takes from it, and no more. */
type Policy = Pick<EntityData, "visibility"> & {
  fromBrains: string[];
  quotedBrains: string[];
  /** Unset, it is kept for the groups it was. */
  groups?: string[];
};

type StoredFollower = EntityData & { quotedBrains: string[] | null };

type StoredPolicy = Pick<
  StoredFollower,
  "visibility" | "fromBrains" | "quotedBrains"
> & { groups?: string[] | null | undefined };

export interface EntityFollowersDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  mutationAdmission: EntityMutationAdmission | undefined;
  recorder: EntityWriteRecorder;
  projectionNow: () => number;
  projectionStore: ProjectionStore;
  embeddingIndex: EmbeddingIndexCoordinator;
  events: EntityEventPublisher;
  notifyProjectionScheduler: () => Promise<void>;
  logger: Logger;
}

/** The entry a transaction has just written. */
type WrittenEntry = Pick<BaseEntity, "entityType" | "id" | "visibility"> & {
  fromBrains?: readonly string[] | null | undefined;
  groups?: readonly string[] | null | undefined;
  metadata: Record<string, unknown>;
};

/**
 * What follows an entry: its language versions, which say what it says, and
 * the entities that quote it. Nobody may read either who may not read the
 * entry, so both are written in the transaction that writes the entry. Each
 * is read there too, under the write lock, so no save of it is lost.
 *
 * The files that came from an entry are written only to open them with it.
 * That they close with it is settled where they are read: see
 * `readerConditions`.
 *
 * Only who may read it is written. Its text stays, so neither the checks of
 * its type nor a freeze are asked.
 */
export class EntityFollowers {
  private readonly deps: EntityFollowersDeps;

  constructor(deps: EntityFollowersDeps) {
    this.deps = deps;
  }

  /**
   * Refuse a write whose entry changed since the write was planned: it would
   * be held to what that entry was. Whoever wrote plans it again.
   */
  async assertCurrent(
    transaction: EntityTransaction,
    { followed }: EntityWriteGuard,
  ): Promise<void> {
    if (!followed) return;
    const { entityType, id, stored } = followed;
    const now = await entryPolicy(entityType, id, transaction);
    if (
      now?.visibility !== stored?.visibility ||
      !sameBrains(now?.brains, stored?.brains)
    )
      throw new FollowedEntryChangedError();
  }

  /**
   * Bring what follows an entry just written in this transaction to it. A
   * version takes the visibility of an entry that changed, wider or narrower,
   * and a change in its brains: what it names beside those, it was itself
   * written from, and keeps. For an entry that is new, and for what quotes
   * one, who may read it is only ever narrowed; a file that came from it is
   * only ever opened further.
   */
  async follow(
    transaction: EntityTransaction,
    entry: WrittenEntry,
    /** Who could read the entry until now; none for a new entry. */
    previously: EntryPolicy | undefined,
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<FollowedWrite[]> {
    const brains = brainsBehind(entry);
    const versions = await versionsOf(
      this.deps.entityRegistry,
      entry.entityType,
      entry.id,
      transaction,
    );
    const quoting =
      entry.visibility !== "public" ||
      brains.length > 0 ||
      previously?.brains.length
        ? await quotingOf(
            this.deps.entityRegistry,
            entry.entityType,
            entry.id,
            transaction,
          )
        : [];
    const files = previously ? await filesFrom(transaction, entry) : [];
    const followers = [
      ...files.map((file) => ({
        ...file,
        policyOf: (stored: StoredFollower): Policy =>
          openedWith(stored, entry, previously),
      })),
      ...versions.map(({ id }) => ({
        entityType: TRANSLATION_TYPE,
        id,
        policyOf: (stored: StoredFollower): Policy => ({
          visibility:
            previously === undefined
              ? visibilityBeside(
                  this.deps.entityRegistry,
                  TRANSLATION_TYPE,
                  stored.visibility,
                  entry.visibility,
                )
              : entry.visibility,
          ...brainsBeside(
            [
              ...(stored.fromBrains ?? []).filter(
                (brain) => !previously?.brains.includes(brain),
              ),
              ...brains,
            ],
            [],
          ),
        }),
      })),
      ...quoting.map(({ entityType, id }) => ({
        entityType,
        id,
        policyOf: (stored: StoredFollower): Policy => ({
          visibility: visibilityBeside(
            this.deps.entityRegistry,
            entityType,
            stored.visibility,
            entry.visibility,
          ),
          ...brainsBeside(ownBrains(stored), brains),
        }),
      })),
    ];
    return followers.reduce<Promise<FollowedWrite[]>>(
      async (written, { entityType, id, policyOf }) => [
        ...(await written),
        ...(await this.bring(transaction, entityType, id, policyOf, markDirty)),
      ],
      Promise.resolve([]),
    );
  }

  /**
   * Narrow what follows an entry a projection rule wrote in this
   * transaction. The rule reports each among the targets it changed, so
   * rules after it and whoever listens hear of it.
   */
  async followTarget(
    transaction: EntityTransaction,
    { entityType, entityId }: ProjectionChangedTarget,
  ): Promise<ProjectionChangedTarget[]> {
    const written = await this.stored(transaction, entityType, entityId);
    if (!written) return [];
    const followers = await this.follow(
      transaction,
      written,
      undefined,
      () => {},
    );
    return followers.map((follower) => ({
      entityType: follower.entityType,
      entityId: follower.entityId,
      operation: "upsert",
      contentHash: follower.contentHash,
    }));
  }

  /** Say what followed an entry changed, once it has committed with it. */
  async announce(followers: readonly FollowedWrite[]): Promise<void> {
    await followers.reduce<Promise<void>>(async (previous, follower) => {
      await previous;
      const { entityType, entityId, contentHash, entity, metadata } = follower;
      await this.deps.events.changed(entityUpdatedChannel, {
        entityType,
        entityId,
        entity,
        previousMetadata: metadata,
      });
      await this.deps.embeddingIndex.enqueue({
        entityType,
        entityId,
        contentHash,
        operation: "update",
      });
    }, Promise.resolve());
  }

  /** Say that a file came from an entry too; one that came from none stays. */
  addFileOrigin({ file, entry }: AddFileOriginRequest): Promise<void> {
    return this.deps.projectionStore.runTransaction((transaction) =>
      addOrigin(transaction, file, entry),
    );
  }

  /** Find which entries the files stored before this was kept came from. */
  indexAttachments(): Promise<void> {
    return this.deps.projectionStore.runTransaction((transaction) =>
      indexOlderAttachments(transaction, this.deps.entityRegistry),
    );
  }

  /**
   * Hold every stored language version and quoting entity to the entry it
   * follows, for those a stopped write or an earlier release left readable by
   * more people than that entry. It only ever narrows, one at a time; one
   * that cannot be written is logged and does not keep the rest open.
   */
  async holdAll(): Promise<StoredRecordRepair> {
    const wider = await this.widerThanTheirEntry();
    const repair = await wider.reduce<Promise<StoredRecordRepair>>(
      async (previous, address) => {
        const { changed, skipped } = await previous;
        try {
          const written = await this.deps.projectionStore.withDirtyInputs(
            [],
            (transaction, markDirty) =>
              this.hold(transaction, address, markDirty),
          );
          await this.announce(written);
          return { changed: changed + written.length, skipped };
        } catch (error) {
          this.deps.logger.error(
            "A stored entity can still be read by more people than its entry",
            { ...address, error: getErrorMessage(error) },
          );
          return { changed, skipped: skipped + 1 };
        }
      },
      Promise.resolve({ changed: 0, skipped: 0 }),
    );
    if (repair.changed > 0) await this.deps.notifyProjectionScheduler();
    return repair;
  }

  /**
   * Hold one stored entity to the entry it follows, narrower or not at all.
   * One that follows nothing stored is left.
   */
  private async hold(
    transaction: EntityTransaction,
    { entityType, id }: { entityType: string; id: string },
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<FollowedWrite[]> {
    const stored = await this.stored(transaction, entityType, id);
    const entry =
      stored &&
      (await followedEntry(this.deps.entityRegistry, stored, transaction));
    if (!entry?.stored) return [];
    const { as, stored: policy } = entry;
    return this.bring(
      transaction,
      entityType,
      id,
      (current) => this.heldPolicy(current, as, policy),
      markDirty,
    );
  }

  /** The stored entities that more people may read than the entry they follow. */
  private async widerThanTheirEntry(): Promise<
    { entityType: string; id: string }[]
  > {
    const { db, entityRegistry } = this.deps;
    const types = entityRegistry
      .getAllEntityTypes()
      .filter(
        (type) =>
          type === TRANSLATION_TYPE ||
          entityRegistry.getEntityTypeConfig(type).quotesEntry !== undefined,
      );
    const stored = await Promise.all(
      types.map((type) =>
        db
          .select({
            entityType: entities.entityType,
            id: entities.id,
            visibility: entities.visibility,
            fromBrains: entities.fromBrains,
            quotedBrains: entities.quotedBrains,
            metadata: entities.metadata,
          })
          .from(entities)
          .where(eq(entities.entityType, type))
          .orderBy(asc(entities.id)),
      ),
    );
    return stored
      .flat()
      .reduce<Promise<{ entityType: string; id: string }[]>>(
        async (previous, row) => {
          const found = await previous;
          const entry = await followedEntry(entityRegistry, row, db);
          return entry?.stored &&
            !samePolicy(row, this.heldPolicy(row, entry.as, entry.stored))
            ? [...found, { entityType: row.entityType, id: row.id }]
            : found;
        },
        Promise.resolve([]),
      );
  }

  /** A stored entity's policy beside its entry: never wider than it is. */
  private heldPolicy(
    stored: StoredPolicy & Pick<StoredFollower, "entityType">,
    as: FollowedEntry["as"],
    entry: EntryPolicy,
  ): Policy {
    const own = ownBrains(stored);
    return {
      visibility: visibilityBeside(
        this.deps.entityRegistry,
        stored.entityType,
        stored.visibility,
        entry.visibility,
      ),
      ...(as === "version"
        ? brainsBeside([...own, ...entry.brains], [])
        : brainsBeside(own, [...(stored.quotedBrains ?? []), ...entry.brains])),
    };
  }

  private async stored(
    transaction: EntityTransaction,
    entityType: string,
    id: string,
  ): Promise<StoredFollower | undefined> {
    const [row] = await transaction
      .select()
      .from(entities)
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)))
      .limit(1);
    return (
      row && { ...normalizeEntityRow(row), quotedBrains: row.quotedBrains }
    );
  }

  /** Write a follower's policy when it changes, and what follows that in turn. */
  private async bring(
    transaction: EntityTransaction,
    entityType: string,
    id: string,
    policyOf: (stored: StoredFollower) => Policy,
    markDirty: (input: MarkProjectionDirtyInput) => void,
  ): Promise<FollowedWrite[]> {
    const stored = await this.stored(transaction, entityType, id);
    if (!stored) return [];
    const policy = policyOf(stored);
    if (samePolicy(stored, policy)) return [];
    const { entityRegistry, mutationAdmission, projectionNow, recorder } =
      this.deps;
    await mutationAdmission?.assertMutationAdmission({
      operation: "update",
      entityType,
      entityId: id,
    });
    const groups = groupsAtVisibility(
      policy.groups ?? stored.groups ?? undefined,
      policy.visibility,
    );
    const { fromBrains, quotedBrains, visibility } = policy;
    // A file's content is its bytes, which say nothing of who may read them.
    const content = entityRegistry.getEntityTypeConfig(entityType).binaryStorage
      ? stored.content
      : this.restated(stored, { visibility, groups, fromBrains });
    const written: EntityData = {
      ...stored,
      content,
      contentHash: computeContentHash(content),
      visibility,
      groups: groups.length > 0 ? groups : null,
      fromBrains: fromBrains.length > 0 ? fromBrains : null,
      updated: projectionNow(),
    };
    await transaction
      .update(entities)
      .set({
        sharingKey: sharingKeyForUpdate({ visibility }),
        content,
        contentHash: written.contentHash,
        visibility,
        groups: written.groups,
        fromBrains: written.fromBrains,
        quotedBrains: quotedBrains.length > 0 ? quotedBrains : null,
        updated: written.updated,
      })
      .where(and(eq(entities.entityType, entityType), eq(entities.id, id)));
    await recorder.recordEntityUpsert(
      transaction,
      {
        operation: "update",
        entityType,
        entityId: id,
        markdown: content,
        contentHash: written.contentHash,
        metadata: stored.metadata,
      },
      undefined,
      undefined,
    );
    markDirty(
      recorder.dirtyUpsert({
        entity: { entityType, id, visibility, groups, fromBrains },
        contentHash: written.contentHash,
        metadata: stored.metadata,
      }),
    );
    const entity = await this.deps.entitySerializer.convertToEntity(written);
    return [
      {
        entityType,
        entityId: id,
        contentHash: written.contentHash,
        entity: entity ?? undefined,
        metadata: stored.metadata,
      },
      ...(await this.follow(
        transaction,
        written,
        {
          visibility: stored.visibility,
          brains: brainsBehind(stored),
          groups: stored.groups ?? undefined,
        },
        markDirty,
      )),
    ];
  }

  /** The stored document, saying who may read it in its header. */
  private restated(
    stored: EntityData,
    policy: Pick<BaseEntity, "visibility"> & {
      groups: string[];
      fromBrains: string[];
    },
  ): string {
    const { entitySerializer, logger } = this.deps;
    try {
      return entitySerializer.serializeEntity({
        ...entitySerializer.reconstructEntity(stored, true),
        ...policy,
      });
    } catch (error) {
      // A text its type cannot read stays as it is stored. Reads go by the
      // row, which is narrowed all the same.
      logger.warn("A stored text does not say who may read it now", {
        entityType: stored.entityType,
        id: stored.id,
        error: getErrorMessage(error),
      });
      return stored.content;
    }
  }
}

/** The brains an entity's own text was written from, whatever it quotes. */
function ownBrains({ fromBrains, quotedBrains }: StoredPolicy): string[] {
  return (fromBrains ?? []).filter((brain) => !quotedBrains?.includes(brain));
}

/**
 * Who may read a file once an entry it came from has changed. One that
 * everyone who could read the entry could read too opens with it, and for the
 * groups the entry is kept for. One that was kept from some of them stays as
 * it is: an Admin chose that for the file itself.
 */
function openedWith(
  stored: StoredFollower,
  entry: WrittenEntry,
  previously: EntryPolicy | undefined,
): Policy {
  const opens =
    previously !== undefined &&
    isVisibleWithinScope(stored.visibility, previously.visibility) &&
    isVisibleWithinScope(entry.visibility, stored.visibility);
  return {
    visibility: opens ? entry.visibility : stored.visibility,
    fromBrains: stored.fromBrains ?? [],
    quotedBrains: stored.quotedBrains ?? [],
    ...(opens && {
      groups: entityGroupsSchema.parse([
        ...(stored.groups ?? []),
        ...(entry.groups ?? []),
      ]),
    }),
  };
}

function samePolicy(stored: StoredPolicy, policy: Policy): boolean {
  return (
    stored.visibility === policy.visibility &&
    (policy.groups === undefined ||
      sameGroups(stored.groups ?? undefined, policy.groups)) &&
    sameBrains(stored.fromBrains ?? [], policy.fromBrains) &&
    sameBrains(stored.quotedBrains ?? [], policy.quotedBrains)
  );
}
