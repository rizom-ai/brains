import {
  internalFullScope,
  permissionToVisibilityScope,
} from "@brains/entity-service";
import type { ContentVisibility } from "@brains/entity-service";
import type {
  InboxActor,
  InboxItem,
  InboxItemDetail,
  InboxSource,
} from "../inbox-registry";
import type { EntityPluginContext } from "./context";
import type {
  AnyEntityDefinition,
  DataSourceListOptions,
  EntityInboxActionContext,
  EntityInboxChange,
  EntityInboxDeclaration,
  EntityInboxEdits,
  EntityOf,
  EntityReader,
  EntityRecordReader,
} from "./entity-definition-contract";
import { createEntityReader } from "./entity-reader";

/** What a declared Inbox is built with from the entity type that declares it. */
export interface DeclaredInboxRuntime {
  readonly definition: AnyEntityDefinition;
  readonly context: EntityPluginContext;
  /** Reads as the package: its own types at every visibility, others at its grant. */
  readonly packageReader: () => EntityReader;
}

/** Reads of the declaring type alone, up to one visibility. */
function typeRecords(
  context: EntityPluginContext,
  definition: AnyEntityDefinition,
  visibilityScope: ContentVisibility,
): EntityRecordReader<EntityOf<AnyEntityDefinition>> {
  const reader = createEntityReader(context.entityService, visibilityScope);
  return Object.freeze({
    get: (id: string): Promise<EntityOf<AnyEntityDefinition> | null> =>
      reader.get(definition, id),
    list: (
      options?: DataSourceListOptions,
    ): Promise<readonly EntityOf<AnyEntityDefinition>[]> =>
      reader.list(definition, options),
  });
}

/**
 * The declared Inbox in the shape the Inbox reads. Listing reads as the
 * package; opening and acting are refused below admin, read as the actor,
 * and acting writes only through edits the actor is allowed.
 */
export function declaredInboxSource(
  declared: EntityInboxDeclaration,
  runtime: DeclaredInboxRuntime,
): InboxSource {
  const { context, definition } = runtime;
  // The declaring type is the package's own, so it lists at every visibility.
  const full = internalFullScope("the declared Inbox lists as its package");
  const asActor = (
    actor: InboxActor,
  ): Omit<EntityInboxActionContext<AnyEntityDefinition>, "edits"> => {
    const scope = permissionToVisibilityScope(actor.permissionLevel);
    return {
      actor,
      records: typeRecords(context, definition, scope),
      entities: createEntityReader(context.entityService, scope),
    };
  };
  const resolveDetail = declared.resolveDetail?.bind(declared);
  return {
    sourceId: declared.sourceId,
    watchedEntityType: definition.type,
    displayName: declared.displayName,
    ...(declared.facets ? { facets: [...declared.facets] } : {}),
    // The listing is gathered for every operator at once, with no viewer
    // behind it, so it reads as the package: its own types at every
    // visibility, other types at its grant.
    list: async (): Promise<InboxItem[]> => [
      ...(await declared.list(
        Object.freeze({
          records: typeRecords(context, definition, full),
          entities: runtime.packageReader(),
        }),
      )),
    ],
    ...(resolveDetail && {
      resolveDetail: (
        itemId: string,
        actor: InboxActor,
        signal: AbortSignal,
      ): Promise<InboxItemDetail> => {
        return resolveDetail(
          itemId,
          Object.freeze({ ...asActor(actor), signal }),
        );
      },
    }),
    act: async (
      itemId: string,
      actionId: string,
      actor: InboxActor,
    ): Promise<void> => {
      return declared.act(
        itemId,
        actionId,
        Object.freeze({
          ...asActor(actor),
          edits: inboxEdits(context, definition, actor),
        }),
      );
    },
  };
}

function inboxEdits(
  context: EntityPluginContext,
  definition: AnyEntityDefinition,
  actor: InboxActor,
): EntityInboxEdits<AnyEntityDefinition> {
  const entityType = definition.type;
  const allow = (action: "update" | "publish" | "delete"): void =>
    context.permissions.assertEntityActionAllowed(entityType, action, {
      userPermissionLevel: actor.permissionLevel,
    });
  const own = (record: EntityOf<AnyEntityDefinition>): void => {
    if (record.entityType !== entityType) {
      throw new Error(
        `An Inbox action on ${entityType} cannot write ${record.entityType}`,
      );
    }
  };
  const changed = (): Error =>
    new Error(`The ${entityType} changed meanwhile; try again`);
  const write = async (
    record: EntityOf<AnyEntityDefinition>,
    change: EntityInboxChange<AnyEntityDefinition>,
    action: "update" | "publish",
  ): Promise<void> => {
    allow(action);
    own(record);
    const result = await context.entityService.updateEntity({
      entity: {
        ...record,
        content: change.content ?? record.content,
        metadata: definition.metadata.parse(change.metadata ?? record.metadata),
      },
      // An action is asked for by its id alone: it settles the record from
      // what the record holds, and no word of the turn that asked reaches it.
      options: {
        expectedContentHash: record.contentHash,
        carriesNoReadContent: true,
      },
    });
    if (!result.skipped) return;
    // Skipped is either an identical write or a stale one; only the
    // second means the operator acted on something they did not see.
    const current = await context.entityService.getEntity({
      entityType,
      id: record.id,
      visibilityScope: internalFullScope("an Inbox write checks its read"),
    });
    if (current?.contentHash !== record.contentHash) throw changed();
  };
  return Object.freeze({
    update: (
      record: EntityOf<AnyEntityDefinition>,
      change: EntityInboxChange<AnyEntityDefinition>,
    ): Promise<void> => write(record, change, "update"),
    publish: (
      record: EntityOf<AnyEntityDefinition>,
      change: EntityInboxChange<AnyEntityDefinition>,
    ): Promise<void> => write(record, change, "publish"),
    delete: async (record: EntityOf<AnyEntityDefinition>): Promise<void> => {
      allow("delete");
      own(record);
      const deleted = await context.entityService.deleteEntity({
        entityType,
        id: record.id,
        options: { expectedContentHash: record.contentHash },
      });
      if (!deleted) throw changed();
    },
  });
}
