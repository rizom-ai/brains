import {
  CONFLICT_ENTITY_TYPE,
  StaysHereRefusal,
  UNNAMED_BRAIN,
  leavesTheSite,
  onlyAdminKeepsHere,
  type RecordConflictRequest,
  type RecordConflictResponse,
  type ResolveConflictResponse,
} from "@brains/contracts";
import {
  canWriteGroups,
  canWriteVisibility,
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  requiredUpdateActions,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  internalFullScope,
  permissionToVisibilityScope,
  type InboxActor,
  type ServiceEntityReads,
  type ServiceEntityWrites,
  type ServicePermissions,
} from "@brains/sdk/internal/service-runtime";
import { withKeptHereConsent } from "@brains/sdk/internal/kept-here-consent";
import { computeContentHash } from "@brains/utils/hash";
import { createTwoFilesPatch } from "diff";
import { conflictId, conflictStamp } from "./conflict-id";
import { conflictVisibility } from "./conflict-visibility";
import { decodeLosingText, encodeLosingText } from "./losing-text";
import { conflictFieldsSchema, type ConflictFields } from "../schemas";

/** The brains a file names in its header; one that cannot be read may name any. */
function brainsNamedBy(text: string): string[] {
  try {
    return extractFromBrainsFromMarkdown(text);
  } catch {
    return text.includes("fromBrains") ? [UNNAMED_BRAIN] : [];
  }
}

export interface ConflictStoreDeps {
  reads: Pick<
    ServiceEntityReads,
    "getEntity" | "listEntities" | "deserializeEntity" | "getEntityTypeConfig"
  >;
  writes: Pick<
    ServiceEntityWrites,
    "createEntity" | "updateEntity" | "deleteEntity"
  >;
  permissions: ServicePermissions;
  now: () => Date;
}

/** A conflict as the Inbox lists it: what it is about, never its text. */
export interface ConflictItem extends ConflictFields {
  /** Short and stable, for an Inbox item id; the conflict's own id can be long. */
  itemId: string;
  conflictId: string;
  /** When the conflict was recorded. */
  created: string;
  /** The brains for whose words applying it takes a public entry off the site. */
  keptHereFor: string[];
}

/** What can be done with a conflict: take the losing version, or leave it. */
export type ConflictAction = "apply" | "keep-current";

/** The most conflicts one listing reads; the Inbox shows the oldest first. */
const LIST_LIMIT = 500;
/** How many conflicts over one entity one second may hold. */
const MAX_SAME_SECOND = 50;
const SYSTEM_SCOPE = internalFullScope(
  "conflicts are kept and resolved by the brain, whatever their visibility",
);

/**
 * The edits that lost, kept as `conflict` entities until someone decides:
 * recorded once per losing text, applied over the target's current version
 * under the target's own rules, or dismissed.
 */
export class ConflictStore {
  private readonly deps: ConflictStoreDeps;

  constructor(deps: ConflictStoreDeps) {
    this.deps = deps;
  }

  /** Keep a losing edit. The same text for the same target is one conflict. */
  async record(
    request: RecordConflictRequest,
  ): Promise<RecordConflictResponse> {
    const edit = computeContentHash(request.text);
    const [held] = await this.deps.reads.listEntities({
      entityType: CONFLICT_ENTITY_TYPE,
      options: {
        filter: {
          metadata: {
            targetType: request.entityType,
            targetId: request.entityId,
            edit,
          },
          visibilityScope: SYSTEM_SCOPE,
        },
        limit: 1,
      },
    });
    if (held) return { conflictId: held.id, created: false };

    const at = this.deps.now();
    const fields: ConflictFields = {
      targetType: request.entityType,
      targetId: request.entityId,
      origin: request.origin,
      ...(request.actor ? { actor: request.actor } : {}),
      ...(request.base ? { base: request.base } : {}),
      current: request.current,
      edit,
    };
    const id = await this.create(request, fields, at, 1);
    return { conflictId: id, created: true };
  }

  /** Create under the first free stamp of this second: `…Z`, `…Z-2`, `…Z-3`. */
  private async create(
    request: RecordConflictRequest,
    fields: ConflictFields,
    at: Date,
    attempt: number,
  ): Promise<string> {
    const stamp = conflictStamp(at);
    const id = conflictId(
      request.entityType,
      request.entityId,
      attempt === 1 ? stamp : `${stamp}-${attempt}`,
    );
    try {
      await this.deps.writes.createEntity({
        entity: {
          id,
          entityType: CONFLICT_ENTITY_TYPE,
          content: encodeLosingText(request.text),
          metadata: fields,
          // The edit's own header; the entry's brains come with its address.
          fromBrains: [
            ...brainsNamedBy(request.text),
            ...(request.fromBrains ?? []),
          ],
          created: at.toISOString(),
          visibility: conflictVisibility(
            request.targetVisibility,
            request.declaredVisibility,
          ),
        },
        // Only if absent: a taken stamp is another conflict, never replaced.
        options: { conditionalWrite: { expectedRevision: null } },
      });
      return id;
    } catch (error) {
      // The store and this package can carry separate copies of the error
      // class: match its stable name, not its constructor.
      if (
        error instanceof Error &&
        error.name === "EntityWriteConflictError" &&
        attempt < MAX_SAME_SECOND
      ) {
        return this.create(request, fields, at, attempt + 1);
      }
      throw error;
    }
  }

  /**
   * A target was renamed: its pending conflicts move with it, so each is
   * still listed, shown and applied over the entry it is about. A conflict's
   * id names its target, so each is written again under the new id, with
   * its stamp, text and visibility, and the old one removed.
   */
  async followRename(
    targetType: string,
    previousId: string,
    newId: string,
  ): Promise<string[]> {
    const conflicts = await this.deps.reads.listEntities({
      entityType: CONFLICT_ENTITY_TYPE,
      options: {
        filter: {
          metadata: { targetType, targetId: previousId },
          visibilityScope: SYSTEM_SCOPE,
        },
        limit: LIST_LIMIT,
      },
    });
    const moved: string[] = [];
    for (const conflict of conflicts) {
      const prefix = conflictId(targetType, previousId, "");
      const stamp = conflict.id.startsWith(prefix)
        ? conflict.id.slice(prefix.length)
        : conflictStamp(new Date(conflict.created));
      const id = conflictId(targetType, newId, stamp);
      const fields = conflictFieldsSchema.parse(conflict.metadata);
      await this.deps.writes.createEntity({
        entity: {
          id,
          entityType: CONFLICT_ENTITY_TYPE,
          content: conflict.content,
          metadata: { ...fields, targetId: newId },
          created: conflict.created,
          visibility: conflict.visibility,
          ...(conflict.fromBrains && { fromBrains: conflict.fromBrains }),
        },
        options: {
          conditionalWrite: { expectedRevision: null },
          carriesNoReadContent: true as const,
        },
      });
      await this.deps.writes.deleteEntity({
        entityType: CONFLICT_ENTITY_TYPE,
        id: conflict.id,
      });
      moved.push(id);
    }
    return moved;
  }

  /** Every conflict, oldest first. */
  async list(): Promise<ConflictItem[]> {
    const conflicts = await this.deps.reads.listEntities({
      entityType: CONFLICT_ENTITY_TYPE,
      options: {
        filter: { visibilityScope: SYSTEM_SCOPE },
        sortFields: [{ field: "created", direction: "asc" }],
        limit: LIST_LIMIT,
      },
    });
    return Promise.all(
      conflicts.map(async (conflict) => {
        const fields = conflictFieldsSchema.parse(conflict.metadata);
        return {
          ...fields,
          itemId: itemIdOf(conflict.id),
          conflictId: conflict.id,
          created: conflict.created,
          keptHereFor: await this.keptHereFor(conflict, fields),
        };
      }),
    );
  }

  /** The brains whose words applying a conflict would keep a public entry here for. */
  private async keptHereFor(
    { fromBrains = [] }: BaseEntity,
    { targetType, targetId }: ConflictFields,
  ): Promise<string[]> {
    if (fromBrains.length === 0) return [];
    const target = await this.deps.reads.getEntity({
      entityType: targetType,
      id: targetId,
      visibilityScope: SYSTEM_SCOPE,
    });
    return target && leavesTheSite(target, fromBrains) ? fromBrains : [];
  }

  /** A line diff from the target's current version to the losing text. */
  async detail(itemId: string, actor: InboxActor): Promise<string> {
    const conflict = await this.require(itemId);
    const target = await this.target(conflict.fields, actor);
    const losing = decodeLosingText(conflict.entity.content);
    if (!target) {
      return `The entry no longer exists. The edit that lost:\n\n${losing}`;
    }
    return createTwoFilesPatch(
      "current",
      "this version",
      target.content,
      losing,
      undefined,
      undefined,
      { context: 2 },
    );
  }

  /**
   * Write the losing text over the target's current version, as the actor
   * and under the target's own rules, then remove the conflict. A target
   * that changes meanwhile keeps both: the write and the conflict's removal
   * only go through over the version read here.
   *
   * Where the losing text holds what another brain shared, a public target
   * leaves the site: an Admin's to do, once `keepHere` says they were told.
   */
  async apply(
    itemId: string,
    actor: InboxActor,
    keepHere = false,
  ): Promise<void> {
    const { reads, writes, permissions } = this.deps;
    const conflict = await this.require(itemId);
    const target = await this.target(conflict.fields, actor);
    if (!target) throw new Error("The entry no longer exists");
    const { fromBrains = [] } = conflict.entity;
    const leaves = leavesTheSite(target, fromBrains);
    if (leaves && actor.permissionLevel !== "admin")
      throw new Error(onlyAdminKeepsHere(fromBrains));
    if (leaves && !keepHere) throw StaysHereRefusal.of(target, fromBrains);

    const text = decodeLosingText(conflict.entity.content);
    const parsed = reads.deserializeEntity(text, target.entityType);
    const groups = extractGroupsFromMarkdown(text);
    const { visibility: _policy, ...metadata } =
      parsed.metadata ?? target.metadata;
    const entity: BaseEntity = {
      ...target,
      ...parsed,
      id: target.id,
      entityType: target.entityType,
      content: text,
      metadata,
      // A text that names no visibility carries no opinion about it.
      visibility: parsed.visibility ?? target.visibility,
      // Nor one that names no groups about those.
      ...(groups && { groups }),
      fromBrains: [...(target.fromBrains ?? []), ...fromBrains],
    };

    // Every action the write needs: publishing is not permission to edit.
    for (const action of requiredUpdateActions(
      target.entityType,
      target,
      entity,
      reads,
    )) {
      permissions.assertEntityActionAllowed(target.entityType, action, {
        userPermissionLevel: actor.permissionLevel,
      });
    }
    if (!canWriteVisibility(actor.permissionLevel, entity.visibility)) {
      throw new Error(
        `Cannot set visibility to "${entity.visibility}" at ${actor.permissionLevel} permission`,
      );
    }
    if (!canWriteGroups(actor.permissionLevel, target.groups, groups))
      throw new Error("Only an Admin changes the groups an entry is kept for");

    const options = {
      expectedContentHash: target.contentHash,
      eventContext: { interfaceType: "inbox" },
      // The losing text is a whole file, as the sync that lost it held it.
      contentForm: "document" as const,
      // It was written before: whoever applies it adds nothing they read.
      carriesNoReadContent: true as const,
    };
    const result = await writes.updateEntity({
      entity,
      options: leaves
        ? withKeptHereConsent(target, fromBrains, options)
        : options,
    });
    if (result.skipReason === "content-conflict") {
      throw new Error(
        "The entry changed while this version was being applied; review the new current version",
      );
    }
    await writes.deleteEntity({
      entityType: CONFLICT_ENTITY_TYPE,
      id: conflict.entity.id,
    });
  }

  /** Keep the current version: the conflict goes, the target is untouched. */
  async dismiss(itemId: string): Promise<void> {
    const conflict = await this.require(itemId);
    await this.deps.writes.deleteEntity({
      entityType: CONFLICT_ENTITY_TYPE,
      id: conflict.entity.id,
    });
  }

  /**
   * Apply or dismiss a conflict by its id, as the person whose edit it holds
   * or as an admin: the way an editor settles a save of their own that lost,
   * without the Inbox. An apply is still held to the target's own rules. One
   * that takes a public entry off the site is not made until `keepHere` says
   * the person was told: it answers with the brains to tell them of.
   */
  async resolve(
    conflictId: string,
    action: ConflictAction,
    actor: InboxActor & { userId: string },
    keepHere = false,
  ): Promise<ResolveConflictResponse> {
    const itemId = itemIdOf(conflictId);
    const { fields } = await this.require(itemId);
    if (actor.permissionLevel !== "admin" && fields.actor !== actor.userId) {
      throw new Error(
        "Only the person whose edit this is, or an admin, can resolve it",
      );
    }
    if (action === "keep-current") {
      await this.dismiss(itemId);
      return { resolved: true };
    }
    if (fields.keptHereFor.length > 0 && !keepHere)
      return { resolved: false, fromBrains: fields.keptHereFor };
    await this.apply(itemId, actor, keepHere);
    return { resolved: true };
  }

  private async require(
    itemId: string,
  ): Promise<{ entity: BaseEntity; fields: ConflictItem }> {
    const item = (await this.list()).find(
      (candidate) => candidate.itemId === itemId,
    );
    const entity = item
      ? await this.deps.reads.getEntity({
          entityType: CONFLICT_ENTITY_TYPE,
          id: item.conflictId,
          visibilityScope: SYSTEM_SCOPE,
        })
      : null;
    if (!item || !entity) throw new Error("The conflict no longer exists");
    return { entity, fields: item };
  }

  /** The conflict's target as the actor may read it, as stored. */
  private target(
    fields: ConflictFields,
    actor: InboxActor,
  ): Promise<BaseEntity | null> {
    return this.deps.reads.getEntity({
      entityType: fields.targetType,
      id: fields.targetId,
      visibilityScope: permissionToVisibilityScope(actor.permissionLevel),
      source: true,
    });
  }
}

function itemIdOf(id: string): string {
  return computeContentHash(id);
}
