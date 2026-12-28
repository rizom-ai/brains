import type { OperatorCaller } from "@brains/sdk/services";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { ACTION_ITEM_ENTITY_TYPE } from "@brains/action-items";
import type { EntitySharingTarget } from "@brains/contracts";
import {
  classEntityServiceOf,
  permissionToVisibilityScope,
  type ContentVisibility,
  type ServiceClassEntityService,
  type ServiceEntityReads,
  type ServiceGroupingReads,
  type ServiceRuntime,
  type ServiceStudio,
} from "@brains/sdk/internal/service-runtime";

/**
 * The entity service the board reads and writes cards through, as its class
 * did through context.entityService, and the types the brain holds.
 */
type EntityNextStep = NonNullable<
  ReturnType<ServiceEntityReads["getEntityTypeConfig"]>["nextStep"]
>;

export type BoardEntityService = Pick<
  ServiceClassEntityService,
  | "getEntity"
  | "listEntities"
  | "countEntities"
  | "createEntity"
  | "updateEntity"
  | "deleteEntity"
> &
  Pick<ServiceEntityReads, "getEntityTypes">;

/** Which cards a read finds; spread into it. */
export interface CardView {
  readonly visibilityScope: ContentVisibility;
  readonly keptTargets?: readonly EntitySharingTarget[];
}

/** The cards one person reads and changes on the Board's page. */
export interface CardReach {
  /** Their level's, and those of their groups. */
  readonly view: CardView;
  /** Those of their groups only while they may update cards. */
  readonly changes: CardView;
  readonly canUpdate: boolean;
  /** What they read of another type: their level's, and their groups'. */
  viewOf(entityType: string): CardView;
}

/** What a caller's level alone reads: all there is where others read along. */
export function levelView(
  caller: Pick<OperatorCaller, "permission"> | null,
): CardView {
  return { visibilityScope: permissionToVisibilityScope(caller?.permission) };
}

/** What the board, its Inbox source and its tools reach. */
export interface BoardContext {
  /**
   * What a caller reaches now, as Studio decides it for the same person's
   * pages. Ask once per request: they may leave a group at any time.
   */
  cardReach(caller: OperatorCaller): Promise<CardReach>;
  readonly entityService: BoardEntityService;
  /** What the Board needs of entries that are not cards. */
  readonly entries: {
    nextStepOf(entityType: string): EntityNextStep | undefined;
    titleOf(entity: BaseEntity): string | undefined;
  };
  readonly inbox: Pick<ServiceRuntime["inbox"], "getSource">;
  readonly groupings: ServiceGroupingReads;
  readonly studio: ServiceStudio;
}

async function cardReachOf(
  runtime: ServiceRuntime,
  caller: OperatorCaller,
): Promise<CardReach> {
  // In a conversation others may read along: there it is their level alone.
  const person = caller.conversation
    ? undefined
    : (await runtime.auth()?.listUsers())?.find(
        ({ userId }) => userId === caller.actor.id,
      );
  const records = runtime.groupRecords();
  const kept = person ? await records.keptTargets(person) : [];
  const groups = person ? await records.memberGroupNames(person) : [];
  const canUpdate = allowed(() =>
    runtime.permissions.assertEntityActionAllowed(
      ACTION_ITEM_ENTITY_TYPE,
      "update",
      {
        userPermissionLevel: caller.actingPermission ?? caller.permission,
        groups,
      },
    ),
  );
  const level = levelView(caller);
  const viewOf = (entityType: string): CardView => {
    const keptTargets = kept.filter(
      (target) => target.entityType === entityType,
    );
    return { ...level, ...(keptTargets.length > 0 && { keptTargets }) };
  };
  const view = viewOf(ACTION_ITEM_ENTITY_TYPE);
  return { view, changes: canUpdate ? view : level, canUpdate, viewOf };
}

/** The policy refuses by throwing; anything unexpected is a refusal too. */
function allowed(check: () => void): boolean {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}

/** The board's context over the package's runtime. */
export function boardContextOf(runtime: ServiceRuntime): BoardContext {
  return Object.freeze({
    cardReach: (caller: OperatorCaller) => cardReachOf(runtime, caller),
    entityService: Object.freeze({
      ...classEntityServiceOf(runtime),
      getEntityTypes: () => runtime.entityReads.getEntityTypes(),
    } satisfies BoardEntityService),
    entries: Object.freeze({
      nextStepOf: (entityType) =>
        runtime.entityReads.getEntityTypeConfig(entityType).nextStep,
      titleOf: (entity) => runtime.entityShapes.displayTitle(entity),
    } satisfies BoardContext["entries"]),
    inbox: runtime.inbox,
    groupings: runtime.groupingReads,
    studio: runtime.studio,
  });
}
