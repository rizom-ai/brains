import { and, eq } from "drizzle-orm";
import {
  groupsAtVisibility,
  namedBrains,
  sameBrains,
  SdkError,
  SHARED_COPY_ENTITY_TYPE,
  StaysHereRefusal,
} from "@brains/contracts";
import { peerContentAsk, peerContentRead } from "@brains/operation-context";
import { createId } from "@brains/utils/id";
import { RefusedTextError } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import type { Logger } from "@brains/utils/logger";
import { computeContentHash } from "@brains/utils/hash";
import type { EntityDB } from "./db";
import {
  brainsBeside,
  followedEntry,
  heldToEntry,
  type FollowedEntry,
} from "./entity-dependents";
import type { EntityMutationReceiptEntry } from "./entity-mutation-receipt";
import type { EntityQueries } from "./entity-queries";
import type { EntitySerializer } from "./entity-serializer";
import { extractFromBrainsFromMarkdown } from "./frontmatter";
import { entityRevision, stableJson } from "./entity-revision";
import {
  entityWriteConditionSchema,
  EntityWriteConflictError,
} from "./entity-write-contracts";
import type { EntityWritePrecondition } from "./entity-write-state";
import { withheldFields, withStoredFields } from "./frontmatter-extensions";
import { takenOver, writesUngenerated } from "./generation-take-over";
import { startingVisibility } from "./publish-policy";
import { sameBodyText } from "./unkept-body-text";
import {
  EntityValidationError,
  isSchemaPhaseValidationError,
  toEntityValidationError,
} from "./errors";
import { entities } from "./schema/entities";
import type {
  SqliteAssetRepository,
  StagedUpload,
} from "./sqlite-asset-repository";
import type {
  BaseEntity,
  CreateEntityOptions,
  CreateEntityRequest,
  EntityRegistry,
  UpdateEntityOptions,
  UpdateEntityRequest,
} from "./types";

/** Shared by ordinary mutations and atomic projection upserts. */
export async function validatePersist(
  registry: EntityRegistry,
  entity: BaseEntity,
  operation: "create" | "update",
): Promise<void> {
  try {
    assertFixedVisibility(registry, entity);
    await registry.getPersistValidator(entity.entityType)?.(entity, {
      operation,
    });
  } catch (error) {
    // A validator that finds the content itself invalid says so with a
    // schema-phase error, which sync quarantines; any other refusal is a live
    // policy, which sync retries.
    if (isSchemaPhaseValidationError(error)) throw error;
    throw toEntityValidationError(entity.entityType, error, "persist") ?? error;
  }
}

/** A type with a fixed visibility stores its records at that one only. */
function assertFixedVisibility(
  registry: EntityRegistry,
  entity: BaseEntity,
): void {
  const fixed = registry.getEntityTypeConfig(entity.entityType).fixedVisibility;
  if (fixed === undefined || entity.visibility === fixed) return;
  throw new z.ZodError([
    {
      code: "custom",
      path: ["visibility"],
      input: entity.visibility,
      message: `Visibility for ${entity.entityType} entries is always ${fixed}. It cannot be set to ${entity.visibility}.`,
    },
  ]);
}

/** The entity kept for these groups, or for none when it is public. */
function keptFor(
  entity: BaseEntity,
  groups: readonly string[] | undefined,
): BaseEntity {
  const { groups: _requested, ...rest } = entity;
  const named = groupsAtVisibility(groups, entity.visibility);
  return named.length > 0 ? { ...rest, groups: named } : rest;
}

/** The brains the stored row names, and those only for the entry it quotes. */
interface StoredBrains {
  fromBrains?: readonly string[] | null | undefined;
  quotedBrains?: readonly string[] | null | undefined;
}

/**
 * The entity with the brains it was written from: the one place this is
 * settled, whatever writes. A write adds each brain whose shared content was
 * read for it to those the entry and its document name, so no writer has to
 * know the rule, or can clear it by leaving the field out. Only a write that
 * states them, a file's import or an owner's decision, may drop one. A copy
 * is that brain's own entry, not one written from it, and what the brain says
 * of itself is never one: a file that says so is not believed.
 *
 * The rule for the brains read: a write names them when what was read can be
 * in the text or the fields it stores. One that only sets a link, a flag, a
 * status or bookkeeping says that it carries none (`carriesNoReadContent`).
 * `quoted` are those behind the entry an entity quotes, whoever writes it.
 *
 * Of the brains named, `quotedBrains` are those the entity has only from the
 * entry it quotes. It gives them up when that entry does, and keeps those its
 * own text was written from. A caller hands back the whole list it read, so a
 * brain already held for the quoted entry alone does not become its own by it.
 */
function writtenFrom(
  registry: EntityRegistry,
  entity: BaseEntity,
  options:
    | Pick<UpdateEntityOptions, "statesFromBrains" | "carriesNoReadContent">
    | undefined,
  stored: StoredBrains,
  quoted: readonly string[],
): { entity: BaseEntity; quotedBrains: string[] } {
  const { fromBrains = [], ...rest } = entity;
  const none = { entity: rest, quotedBrains: [] };
  if (entity.entityType === SHARED_COPY_ENTITY_TYPE) return none;
  if (
    options?.statesFromBrains &&
    registry.getEntityTypeConfig(entity.entityType).ownWordsOnly
  )
    return none;
  const read = options?.carriesNoReadContent ? [] : peerContentRead();
  const states = options?.statesFromBrains === true;
  const named = [
    ...fromBrains,
    ...(states
      ? []
      : [
          ...(stored.fromBrains ?? []),
          ...extractFromBrainsFromMarkdown(entity.content),
        ]),
  ];
  const own = [
    ...named.filter((brain) => !stored.quotedBrains?.includes(brain)),
    ...(states ? [] : read),
  ];
  const { fromBrains: brains, quotedBrains } = brainsBeside(own, quoted);
  return {
    entity: brains.length > 0 ? { ...rest, fromBrains: brains } : rest,
    quotedBrains,
  };
}

/**
 * Why a write from other brains' words may not happen, whoever agrees. What
 * the brain says of itself is told to anyone, so it takes none.
 */
export function ownWordsRefusal(
  registry: Pick<EntityRegistry, "getEntityTypeConfig">,
  entity: Pick<BaseEntity, "entityType">,
  brains: readonly string[],
): string | undefined {
  return brains.length > 0 &&
    registry.getEntityTypeConfig(entity.entityType).ownWordsOnly
    ? `This is what the brain says of itself to anyone, so it cannot be written from what ${namedBrains(brains)} shared with this brain only. Make the change in Studio, or in a conversation that did not use their content.`
    : undefined;
}

function assertOwnWords(registry: EntityRegistry, entity: BaseEntity): void {
  const refusal = ownWordsRefusal(registry, entity, entity.fromBrains ?? []);
  if (refusal) throw new SdkError("invalid_input", { publicMessage: refusal });
}

/**
 * A new public entry that would be kept here takes nothing off the site, but
 * a person who can be asked is told before it is made, never after. An
 * update is held to more, whoever makes it: see `assertStaysOnTheSite`.
 */
function assertToldOfNew(entity: BaseEntity): void {
  const { fromBrains = [] } = entity;
  if (
    fromBrains.length > 0 &&
    entity.visibility === "public" &&
    peerContentAsk()
  )
    throw StaysHereRefusal.of(entity, fromBrains);
}

/** The brains an entity has for what it quotes; a version has its own. */
function quotedFrom(entry: FollowedEntry | undefined): readonly string[] {
  return entry?.as === "quote" ? (entry.stored?.brains ?? []) : [];
}

/** The options of a write whose file, if it says something else than what is stored, is written back. */
function exportedIf<T extends UpdateEntityOptions>(
  differs: boolean,
  options: T | undefined,
): T | undefined {
  return options && differs
    ? { ...options, persistenceOrigin: "ordinary" }
    : options;
}

/** The options of a write held to the entry it follows. */
function exportedAsHeld<T extends UpdateEntityOptions>(
  options: T | undefined,
  requested: BaseEntity,
  held: BaseEntity,
): T | undefined {
  return exportedIf(
    held.visibility !== requested.visibility ||
      !sameBrains(held.fromBrains, requested.fromBrains),
    options,
  );
}

export interface FoldRemoval {
  condition: EntityWritePrecondition & { expectedRevision: string };
  prior: BaseEntity;
}

/** What the final in-transaction checks see of an entity about to be written. */
export interface EntityWriteGuard {
  /** Carries the final ID. */
  entity: BaseEntity;
  markdown: string;
  metadata: Record<string, unknown>;
  contentHash: string;
  /** The brains it names only for the entry it quotes. */
  quotedBrains: string[];
  /** The entry it follows, as it was held to it. */
  followed: FollowedEntry | undefined;
  stagedUpload: StagedUpload | undefined;
  options: Pick<UpdateEntityOptions, "signal" | "beforeWrite"> | undefined;
  assertGroupingsCurrent: () => Promise<void>;
}

/** A validated, serialized create; its entity carries the final ID. */
export interface EntityCreatePlan extends EntityWriteGuard {
  options: CreateEntityOptions | undefined;
  precondition: EntityWritePrecondition | undefined;
  receipt: EntityMutationReceiptEntry | undefined;
}

/** A validated, serialized update and the stored row it replaces. */
export interface EntityUpdatePlan extends EntityWriteGuard {
  options: UpdateEntityOptions | undefined;
  precondition: EntityWritePrecondition | undefined;
  fold: FoldRemoval | undefined;
  receipt: EntityMutationReceiptEntry | undefined;
  previousMetadata: BaseEntity["metadata"];
  /** Only an explicit generation failure can transition a tracked placeholder. */
  generationRevision?: string;
  /** Every persisted field already matches the stored row. */
  unchanged: boolean;
}

export type PreparedEntityUpdate =
  { stale: true; entityId: string } | { stale: false; plan: EntityUpdatePlan };

export interface EntityWritePlannerDeps {
  db: EntityDB;
  entityRegistry: EntityRegistry;
  entitySerializer: EntitySerializer;
  entityQueries: EntityQueries;
  assetRepository: SqliteAssetRepository;
  logger: Logger;
}

/**
 * Turns a create or update request into a write plan before any transaction
 * opens: fills, validates and serializes the entity, resolves its final ID
 * and staged asset, and settles every check that can refuse or skip it.
 */
export class EntityWritePlanner {
  private readonly db: EntityDB;
  private readonly entityRegistry: EntityRegistry;
  private readonly entitySerializer: EntitySerializer;
  private readonly entityQueries: EntityQueries;
  private readonly assetRepository: SqliteAssetRepository;
  private readonly logger: Logger;

  constructor(deps: EntityWritePlannerDeps) {
    this.db = deps.db;
    this.entityRegistry = deps.entityRegistry;
    this.entitySerializer = deps.entitySerializer;
    this.entityQueries = deps.entityQueries;
    this.assetRepository = deps.assetRepository;
    this.logger = deps.logger;
  }

  /** Fill, validate and serialize a create, and resolve its final ID. */
  public async prepareCreate<T extends BaseEntity>(
    request: CreateEntityRequest<T>,
    receipt: EntityMutationReceiptEntry | undefined,
  ): Promise<EntityCreatePlan> {
    const { entity, options, stagedAsset } = request;
    options?.signal?.throwIfAborted();
    const condition =
      options?.conditionalWrite &&
      entityWriteConditionSchema.parse(options.conditionalWrite);
    if (
      condition &&
      (condition.expectedRevision !== null ||
        options.deduplicateId ||
        !entity.id)
    ) {
      throw new Error(
        "Conditional creation requires an explicit ID, an absent precondition, and no deduplication",
      );
    }
    const precondition: EntityWritePrecondition | undefined = condition
      ? {
          ...condition,
          entityType: entity.entityType,
          entityId: entity.id ?? "",
        }
      : undefined;
    this.logger.debug(`Creating entity of type: ${entity["entityType"]}`);

    const assertGroupingsCurrent =
      this.entityRegistry.captureGroupingWriteGuard(entity.entityType);
    // A missing ID, timestamp or visibility is filled; the content hash is
    // always recomputed.
    const now = new Date().toISOString();
    // The document is framed first: a body is never read for a header, so
    // a retired key is dropped from a header the writer stated, never from
    // a block of fields its body opens with.
    const current = withStoredFields(
      this.entitySerializer.withoutRetiredFields(
        this.entitySerializer.asDocument(entity, options?.contentForm),
      ),
      this.withheldFields(entity.entityType, options),
    );
    const entityWithDefaults = {
      ...current,
      id: entity.id ?? createId(),
      created: entity.created ?? now,
      updated: entity.updated ?? now,
      visibility:
        entity.visibility ??
        startingVisibility(entity.entityType, this.entityRegistry),
      contentHash: computeContentHash(current.content),
    };

    const requested = this.entityRegistry.validateEntity(
      entity["entityType"],
      entityWithDefaults,
    );
    const followed = await this.followedBy(requested);
    const held = heldToEntry(this.entityRegistry, requested, followed);
    const { entity: validatedEntity, quotedBrains } = writtenFrom(
      this.entityRegistry,
      keptFor(held, held.groups),
      options,
      {},
      quotedFrom(followed),
    );
    assertOwnWords(this.entityRegistry, validatedEntity);
    assertToldOfNew(validatedEntity);

    await validatePersist(this.entityRegistry, validatedEntity, "create");
    options?.signal?.throwIfAborted();

    const { markdown, metadata } =
      this.entitySerializer.prepareEntityForStorage(
        validatedEntity,
        validatedEntity.entityType,
      );

    await this.assertKeepsText(current, markdown);

    const contentHash = computeContentHash(markdown);
    const stagedUpload = this.resolveStagedUpload(
      validatedEntity.entityType,
      validatedEntity.content,
      markdown,
      stagedAsset,
    );

    const finalId = options?.deduplicateId
      ? await this.resolveUniqueId(
          validatedEntity.id,
          validatedEntity.entityType,
        )
      : validatedEntity.id;

    return {
      entity: { ...validatedEntity, id: finalId },
      options: exportedAsHeld(options, requested, held),
      precondition,
      receipt,
      followed,
      assertGroupingsCurrent,
      markdown,
      metadata,
      contentHash,
      quotedBrains,
      stagedUpload,
    };
  }

  /**
   * A write is never answered as done while its document loses words that
   * were handed in: text its type has no place for refuses it, whoever
   * writes, and the refusal says where the text stands. An update that hands
   * the stored text back, `before`, writes no text: it changes fields, and
   * replaces the words the body states them in.
   */
  private async assertKeepsText(
    { entityType, content }: Pick<BaseEntity, "entityType" | "content">,
    markdown: string,
    before?: () => Promise<string | undefined>,
  ): Promise<void> {
    const unkept = this.entitySerializer.unkeptText(
      content,
      markdown,
      entityType,
    );
    if (unkept.length === 0) return;
    const replaced = await before?.();
    if (replaced !== undefined && sameBodyText(replaced, content)) return;
    throw new EntityValidationError(entityType, new RefusedTextError(unkept));
  }

  /** The guarded fields of a type this write has no leave to set. */
  private withheldFields(
    entityType: string,
    options: CreateEntityOptions | UpdateEntityOptions | undefined,
  ): readonly string[] {
    return withheldFields(
      this.entityRegistry.getEntityTypeConfig(entityType),
      options,
    );
  }

  /** The entry a version or a quoting entity follows, as it is stored now. */
  private followedBy(entity: BaseEntity): Promise<FollowedEntry | undefined> {
    return followedEntry(this.entityRegistry, entity, this.db);
  }

  /** The markdown an update replaces, when it is stored. */
  private async storedContent(entity: BaseEntity): Promise<string | undefined> {
    return (await this.storedText(entity))?.content;
  }

  /** The markdown and metadata an update replaces, when they are stored. */
  private async storedText(
    entity: BaseEntity,
  ): Promise<Pick<BaseEntity, "content" | "metadata"> | undefined> {
    const rows = await this.db
      .select({ content: entities.content, metadata: entities.metadata })
      .from(entities)
      .where(
        and(
          eq(entities.id, entity.id),
          eq(entities.entityType, entity.entityType),
        ),
      )
      .limit(1);
    return rows.at(0);
  }

  /** An update as it is stored: its writer's own, once text of theirs is in it. */
  private async asTheirOwn<T extends BaseEntity>(
    entity: T,
    options: UpdateEntityOptions | undefined,
  ): Promise<T> {
    if (options?.generationFailure || !writesUngenerated(entity)) return entity;
    const stored = await this.storedText(entity);
    return stored ? takenOver(this.entityRegistry, entity, stored) : entity;
  }

  /** Who the stored row is kept for and written from, when it is stored. */
  private async storedPolicy(
    entity: BaseEntity,
  ): Promise<Pick<BaseEntity, "groups"> & StoredBrains> {
    const rows = await this.db
      .select({
        groups: entities.groups,
        fromBrains: entities.fromBrains,
        quotedBrains: entities.quotedBrains,
      })
      .from(entities)
      .where(
        and(
          eq(entities.id, entity.id),
          eq(entities.entityType, entity.entityType),
        ),
      )
      .limit(1);
    const [row] = rows;
    return {
      ...(row?.groups && { groups: row.groups }),
      fromBrains: row?.fromBrains,
      quotedBrains: row?.quotedBrains,
    };
  }

  /**
   * Validate and serialize an update, read the row it replaces, and settle
   * every check that can refuse or skip it before a transaction opens.
   */
  public async prepareUpdate<T extends BaseEntity>(
    request: UpdateEntityRequest<T>,
    fold: FoldRemoval | undefined,
    receipt: EntityMutationReceiptEntry | undefined,
  ): Promise<PreparedEntityUpdate> {
    const { entity, options, stagedAsset } = request;
    options?.signal?.throwIfAborted();
    const condition =
      options?.conditionalWrite &&
      entityWriteConditionSchema.parse(options.conditionalWrite);
    if (
      condition &&
      (condition.expectedRevision === null ||
        options.expectedContentHash !== undefined)
    ) {
      throw new Error(
        "Conditional replacement requires a revision and cannot combine preconditions",
      );
    }
    const precondition: EntityWritePrecondition | undefined = condition
      ? { ...condition, entityType: entity.entityType, entityId: entity.id }
      : undefined;
    this.logger.debug(
      `Updating entity: ${entity.entityType} with ID ${entity.id}`,
    );

    const assertGroupingsCurrent =
      this.entityRegistry.captureGroupingWriteGuard(entity.entityType);
    // Validate and serialize first to compute the new content hash
    const form = options?.contentForm;
    // Framed first, as a create is: a body is never read for a header.
    const withheld = this.withheldFields(entity.entityType, options);
    const written = withStoredFields(
      this.entitySerializer.withoutRetiredFields(
        this.entitySerializer.asDocument(entity, form),
      ),
      withheld,
      withheld.length > 0 ? await this.storedText(entity) : undefined,
    );
    const current = this.entitySerializer.withFrontmatterWrites(
      written,
      this.entitySerializer.carriesFrontmatter(written, form)
        ? await this.storedContent(entity)
        : undefined,
    );
    const own = await this.asTheirOwn(current, options);
    const updatedEntity = {
      ...own,
      updated: new Date().toISOString(),
      contentHash: computeContentHash(own.content),
    };

    const requested = this.entityRegistry.validateEntity(
      entity.entityType,
      updatedEntity,
    );
    // A write that says nothing about groups keeps the stored ones.
    const policy = await this.storedPolicy(requested);
    const followed = await this.followedBy(requested);
    const held = heldToEntry(this.entityRegistry, requested, followed);
    const { entity: validatedEntity, quotedBrains } = writtenFrom(
      this.entityRegistry,
      keptFor(held, held.groups ?? policy.groups),
      options,
      policy,
      quotedFrom(followed),
    );

    const stored = this.entitySerializer.keepsStoredFrontmatter(
      validatedEntity,
      form,
    )
      ? await this.storedContent(validatedEntity)
      : undefined;
    const { markdown, metadata } =
      this.entitySerializer.prepareEntityForStorage(
        validatedEntity,
        validatedEntity.entityType,
        stored,
      );
    await this.assertKeepsText(current, markdown, () =>
      this.storedContent(entity),
    );

    // Checked as it is stored: a body sent back alone keeps the stored
    // header, so what that header states, such as a membership, is there.
    await validatePersist(
      this.entityRegistry,
      stored === undefined
        ? validatedEntity
        : { ...validatedEntity, content: markdown },
      "update",
    );
    options?.signal?.throwIfAborted();

    const contentHash = computeContentHash(markdown);

    // Skip update only when all persisted fields are unchanged. Metadata-only
    // updates can leave serialized markdown/contentHash unchanged for adapters
    // that preserve frontmatter from content, but those DB metadata changes must
    // still persist for filtering/projections.
    const existing = await this.db
      .select({
        contentHash: entities.contentHash,
        visibility: entities.visibility,
        groups: entities.groups,
        fromBrains: entities.fromBrains,
        metadata: entities.metadata,
      })
      .from(entities)
      .where(
        and(
          eq(entities.id, validatedEntity.id),
          eq(entities.entityType, validatedEntity.entityType),
        ),
      )
      .limit(1);

    const existingEntity = existing.at(0);

    if (!existingEntity) {
      if (precondition)
        throw new EntityWriteConflictError(
          precondition.entityType,
          precondition.entityId,
        );
      throw new Error(
        `Entity not found: ${validatedEntity.entityType}:${validatedEntity.id}`,
      );
    }

    if (
      options?.expectedContentHash !== undefined &&
      existingEntity.contentHash !== options.expectedContentHash
    ) {
      this.logger.debug(
        `Skipping stale update for ${validatedEntity.entityType}:${validatedEntity.id}`,
      );
      return { stale: true, entityId: validatedEntity.id };
    }

    assertOwnWords(this.entityRegistry, validatedEntity);

    if (
      fold &&
      (validatedEntity.visibility !== fold.prior.visibility ||
        existingEntity.visibility !== fold.prior.visibility)
    ) {
      throw new EntityWriteConflictError(
        validatedEntity.entityType,
        validatedEntity.id,
      );
    }
    const stagedUpload = this.resolveStagedUpload(
      validatedEntity.entityType,
      validatedEntity.content,
      markdown,
      stagedAsset,
    );

    return {
      stale: false,
      plan: {
        entity: validatedEntity,
        options: exportedAsHeld(
          // Its file still says that nothing could be written.
          exportedIf(own !== current, options),
          requested,
          held,
        ),
        precondition,
        fold,
        receipt,
        followed,
        assertGroupingsCurrent,
        markdown,
        metadata,
        contentHash,
        quotedBrains,
        stagedUpload,
        previousMetadata: existingEntity.metadata,
        ...(options?.generationFailure &&
          !options.replaceInstance &&
          !fold && { generationRevision: entityRevision(existingEntity) }),
        unchanged:
          !options?.replaceInstance &&
          !precondition &&
          !receipt &&
          existingEntity.contentHash === contentHash &&
          existingEntity.visibility === validatedEntity.visibility &&
          stableJson(existingEntity.groups ?? []) ===
            stableJson(validatedEntity.groups ?? []) &&
          sameBrains(
            existingEntity.fromBrains ?? [],
            validatedEntity.fromBrains,
          ) &&
          sameBrains(policy.quotedBrains ?? [], quotedBrains) &&
          stableJson(existingEntity.metadata) === stableJson(metadata),
      },
    };
  }

  private resolveStagedUpload(
    entityType: string,
    entityContent: string,
    storedContent: string,
    stagedAsset: CreateEntityRequest<BaseEntity>["stagedAsset"],
  ): StagedUpload | undefined {
    const assetBacked =
      this.entityRegistry.getEntityTypeConfig(entityType).binaryStorage ===
      "asset";
    if (!stagedAsset) return undefined;
    if (!assetBacked) {
      throw new Error(
        `Entity type ${entityType} is not registered for asset-backed storage`,
      );
    }
    if (
      entityContent !== stagedAsset.ref ||
      storedContent !== stagedAsset.ref
    ) {
      throw new Error(
        `Staged asset ${stagedAsset.ref} does not match canonical ${entityType} content`,
      );
    }
    return this.assetRepository.claimedUpload(stagedAsset);
  }

  /**
   * Find a unique ID by appending -2, -3, etc. if the base ID already exists.
   */
  private async resolveUniqueId(
    baseId: string,
    entityType: string,
  ): Promise<string> {
    const exists = await this.entityQueries.entityExists(entityType, baseId);

    if (!exists) {
      return baseId;
    }

    // Try suffixes -2, -3, ... up to a reasonable limit
    for (let suffix = 2; suffix <= 100; suffix++) {
      const candidateId = `${baseId}-${suffix}`;
      const taken = await this.entityQueries.entityExists(
        entityType,
        candidateId,
      );

      if (!taken) {
        this.logger.debug(`Deduplicated entity ID: ${baseId} → ${candidateId}`);
        return candidateId;
      }
    }

    // Extremely unlikely fallback: append random suffix
    const fallbackId = `${baseId}-${createId().slice(0, 8)}`;
    this.logger.warn(
      `Could not deduplicate entity ID after 100 attempts, using random suffix: ${fallbackId}`,
    );
    return fallbackId;
  }
}
