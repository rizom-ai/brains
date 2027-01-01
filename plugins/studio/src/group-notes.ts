import { permissionToVisibilityScope } from "@brains/contracts";
import {
  isVisibleWithinScope,
  type BaseEntity,
  type GetEntityRequest,
} from "@brains/sdk/internal/entity-runtime";
import type { StudioRequestAccess } from "./editor-contracts";
import type { StudioContext } from "./studio-context";

/**
 * The editor's field for the group a record is kept for, by the group's
 * name. It is Studio's own, like visibility: never a field of the type.
 */
export const GROUP_FIELD = "forGroup";

/**
 * What a read of a person's own view admits: what their role reads, and the
 * records kept for the groups they are in.
 */
export type OwnView = Pick<StudioRequestAccess, "visibilityScope"> &
  Pick<GetEntityRequest, "keptTargets">;

type KeptTargets = ReturnType<
  ReturnType<StudioContext["entitySharing"]>["keptTargets"]
>;

/** By the request's own access: a request is the longest any may be used. */
const requestTargets = new WeakMap<StudioRequestAccess, KeptTargets>();

function keptTargets(
  context: StudioContext,
  access: StudioRequestAccess,
): KeptTargets {
  const known = requestTargets.get(access);
  if (known) return known;
  const asked = context.entitySharing().keptTargets(access.principal);
  requestTargets.set(access, asked);
  return asked;
}

type GroupNames = ReturnType<
  ReturnType<StudioContext["entitySharing"]>["memberGroupNames"]
>;
const requestGroups = new WeakMap<StudioRequestAccess, GroupNames>();

/** The names of the groups this person is in, for what those let them do. */
export function memberGroupNames(
  context: StudioContext,
  access: StudioRequestAccess,
): GroupNames {
  const known = requestGroups.get(access);
  if (known) return known;
  const asked = context.entitySharing().memberGroupNames(access.principal);
  requestGroups.set(access, asked);
  return asked;
}

/**
 * This person's own view, to spread into a read. Never for a read whose
 * result reaches anyone else: a room, another package or the public.
 */
export async function ownView(
  context: StudioContext,
  access: StudioRequestAccess,
): Promise<OwnView> {
  const { visibilityScope, permissionLevel } = access;
  // A view narrower than their role's, as for a public-facing picker, stays so.
  const kept =
    visibilityScope === permissionToVisibilityScope(permissionLevel)
      ? await keptTargets(context, access)
      : [];
  return { visibilityScope, ...(kept.length > 0 && { keptTargets: kept }) };
}

type Group = Awaited<
  ReturnType<ReturnType<StudioContext["entitySharing"]>["groups"]>
>[number];

/** The groups this person can keep a record of this type for. */
export async function keepingGroups(
  context: StudioContext,
  access: StudioRequestAccess,
  entityType: string,
): Promise<Group[]> {
  const { fixedVisibility } =
    context.entityService.getEntityTypeConfig(entityType);
  // What a group keeps is restricted, so an always restricted type has groups.
  if (fixedVisibility !== undefined && fixedVisibility !== "restricted")
    return [];
  const sharing = context.entitySharing();
  return sharing.readable(entityType) ? sharing.groups(access.principal) : [];
}

/** Whether an entry this person read is theirs only as a group's member. */
export function isViaGroup(
  access: StudioRequestAccess,
  { visibility }: Pick<BaseEntity, "visibility">,
): boolean {
  return !isVisibleWithinScope(visibility, access.visibilityScope);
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
 * The entry in the person's own view: by their role, or as a member of a
 * group it is kept for. Nothing for anyone else: an entry they cannot work
 * on does not exist.
 */
export async function readWorkEntity(
  context: StudioContext,
  access: StudioRequestAccess,
  address: Pick<BaseEntity, "entityType" | "id">,
): Promise<WorkEntity | null> {
  const entity = await context.entityService.getEntityRaw({
    ...address,
    ...(await ownView(context, access)),
    source: true,
  });
  if (!entity) return null;
  const viaGroup = isViaGroup(access, entity);
  if (entity.visibility !== "restricted")
    return { entity, keptFor: [], viaGroup };
  const kept = await context.entitySharing().kept(access.principal, address);
  // Someone who has left the group since has nothing here.
  if (viaGroup && !kept) return null;
  return { entity, keptFor: kept?.groups ?? [], viaGroup };
}

/**
 * The group the editor shows for an entry: for a member working on it as the
 * group's, that group; kept for several, none.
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
