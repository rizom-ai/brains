import type { AuthAppPasswordGrant } from "@brains/contracts";
import {
  canWriteGroups,
  canWriteVisibility,
  makesPublic,
  makingPublicRefusal,
  sameGroups,
  startingVisibilityFrom,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { attempt } from "./dav-attempt";
import type { DavWrites, WriteDeps } from "./dav-write-deps";
import { forbidden, type WriteOutcome } from "./dav-write-outcomes";

type Operation = "create" | "update" | "delete" | "rename";

const INTERFACE_TYPE = "webdav";

/**
 * Whether a file names a group for an entry it makes, or leaves, public: read
 * so, it would open to everyone what is meant for a few. Taking an entry
 * public that its groups had is a change of readers like any other.
 */
export function opensToAll(
  groups: readonly string[] | undefined,
  visibility: ContentVisibility,
  stored?: readonly string[],
): boolean {
  return (
    visibility === "public" &&
    groups !== undefined &&
    groups.length > 0 &&
    !sameGroups(groups, stored)
  );
}

export const publicForGroup = (): WriteOutcome => ({
  status: 422,
  message:
    "A public entry is not kept for groups. Set visibility to restricted, or remove the groups",
});

/**
 * Who reads a new file that names no visibility: where its type starts. One
 * that starts public is so from someone who may publish its type, and
 * otherwise goes to everyone invited in.
 */
export async function defaultVisibility(
  { writes, reader, memberGroupNames }: WriteDeps,
  grant: AuthAppPasswordGrant,
  entityType: string,
): Promise<ContentVisibility> {
  const level = grant.principal.permissionLevel;
  if (
    !makesPublic(entityType, undefined, {}, reader) ||
    !canWriteVisibility(level, "shared")
  )
    return startingVisibilityFrom(level, entityType, reader);
  const groups = await memberGroupNames();
  return attempt(() =>
    writes.permissions.assertEntityActionAllowed(entityType, "publish", {
      userPermissionLevel: level,
      groups,
    }),
  ).ok
    ? "public"
    : "shared";
}

/**
 * Why this person may not make the change, recorded, or nothing. A record
 * their role does not read is on their drive because it is kept for their
 * group: they edit its text, saved over `document.stored`, and leave its
 * readers as they are. Creating, deleting, renaming and replacing a file's
 * bytes stay with whoever may write at its level. The groups a document names
 * are an Admin's to change, on any record.
 */
export async function refusal(
  deps: WriteDeps,
  grant: AuthAppPasswordGrant,
  operation: Operation,
  entity: Pick<BaseEntity, "id" | "entityType" | "visibility">,
  actions: Array<"create" | "update" | "delete" | "publish">,
  document?: { stored?: BaseEntity; groups: string[] | undefined },
): Promise<WriteOutcome | undefined> {
  const level = grant.principal.permissionLevel;
  const edited = document?.stored;
  const groups = await deps.memberGroupNames();
  const [denied] = actions.flatMap((action) => {
    const allowed = attempt(() =>
      deps.writes.permissions.assertEntityActionAllowed(
        entity.entityType,
        action,
        { userPermissionLevel: level, groups },
      ),
    );
    return allowed.ok ? [] : [{ action, error: allowed.error }];
  });
  if (denied) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "entity-action-policy",
    );
    return forbidden(
      denied.action === "publish" &&
        (operation === "create" || edited !== undefined) &&
        makesPublic(entity.entityType, edited, entity, deps.reader)
        ? makingPublicRefusal(entity.entityType, denied.error)
        : getErrorMessage(denied.error, "Not allowed"),
    );
  }
  if (!canWriteGroups(level, document?.stored?.groups, document?.groups)) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "visibility-policy",
    );
    return forbidden("Only an Admin changes the groups an entry is kept for");
  }
  const current = edited ?? entity;
  const viaGroup =
    operation !== "create" && !canWriteVisibility(level, current.visibility);
  const writable = viaGroup
    ? edited?.visibility === entity.visibility &&
      (await deps.keptForGroup(entity))
    : canWriteVisibility(level, entity.visibility);
  if (!writable) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "visibility-policy",
    );
    return forbidden(
      viaGroup
        ? "This is kept for a group: its members edit its text here, and nothing else"
        : `Cannot set visibility to "${entity.visibility}" at ${level} permission`,
    );
  }
  return undefined;
}

export function audit(
  writes: DavWrites,
  grant: AuthAppPasswordGrant,
  operation: Operation,
  outcome: "allowed" | "denied",
  entity: Pick<BaseEntity, "id" | "entityType">,
  reason?: string,
): Promise<void> {
  return writes.recordAudit({
    actorUserId: grant.principal.userId,
    action: `${INTERFACE_TYPE}.entity.${operation}.${outcome}`,
    targetType: "entity",
    targetId: entity.id,
    metadata: {
      entityType: entity.entityType,
      interfaceType: INTERFACE_TYPE,
      outcome,
      ...(reason ? { reason } : {}),
    },
  });
}

export function eventContext(grant: AuthAppPasswordGrant): {
  actor: { kind: "user"; userId: string };
  interfaceType: string;
} {
  return {
    actor: { kind: "user", userId: grant.principal.userId },
    interfaceType: INTERFACE_TYPE,
  };
}
