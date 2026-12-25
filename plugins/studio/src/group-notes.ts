import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { StudioRequestAccess } from "./editor-contracts";
import type { StudioContext } from "./studio-context";

/**
 * The editor's field for the group a record is kept for, by the group's
 * name. It is Studio's own, like visibility: never a field of the type.
 */
export const GROUP_FIELD = "forGroup";

type Group = Awaited<
  ReturnType<ReturnType<StudioContext["entitySharing"]>["groups"]>
>[number];

/** The groups this person can keep a record of this type for. */
export async function keepingGroups(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
): Promise<Group[]> {
  if (
    context.entityService.getEntityTypeConfig(entityType).fixedVisibility !==
    undefined
  )
    return [];
  const sharing = context.entitySharing();
  return sharing.readable(entityType) ? sharing.groups(access.principal) : [];
}

/** An entry as the editor works on it, and how this person comes to it. */
export interface WorkEntity {
  entity: BaseEntity;
  /** The groups it is kept for that this person can name. */
  keptFor: Group[];
  /** Their role does not read it: they work on it as the group's member. */
  viaGroup: boolean;
}

/**
 * The entry by the person's role, or else as a member of a group it is kept
 * for. Nothing for anyone else: an entry they cannot work on does not exist.
 */
export async function readWorkEntity(
  context: StudioContext,
  access: StudioRequestAccess,
  address: Pick<BaseEntity, "entityType" | "id">,
): Promise<WorkEntity | null> {
  const byRole = await context.entityService.getEntityRaw({
    ...address,
    visibilityScope: access.visibilityScope,
    source: true,
  });
  if (byRole && byRole.visibility !== "restricted")
    return { entity: byRole, keptFor: [], viaGroup: false };
  if (access.permissionLevel === "public") return null;
  const kept = await context.entitySharing().kept(access.principal, address);
  if (byRole)
    return { entity: byRole, keptFor: kept?.groups ?? [], viaGroup: false };
  return kept && { entity: kept.entity, keptFor: kept.groups, viaGroup: true };
}

/**
 * The group the editor shows for an entry. A member working on it as the
 * group's sees that group, and no level to choose; kept for several, neither.
 * Someone whose role reads it anyway sees no group and sets its level as
 * before: the Share panel is where an Admin manages its groups.
 */
export function groupOf({
  keptFor,
  viaGroup,
}: Pick<WorkEntity, "keptFor" | "viaGroup">): string | undefined {
  if (!viaGroup) return "";
  return keptFor.length === 1 ? keptFor[0]?.name : undefined;
}

/** What the editor sent for the group: a name, none chosen, or no say. */
export function requestedGroup(
  frontmatter: Record<string, unknown>,
): string | undefined {
  const value = frontmatter[GROUP_FIELD];
  return typeof value === "string" ? value.trim() : undefined;
}
