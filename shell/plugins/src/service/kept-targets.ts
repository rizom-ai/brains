import type {
  AuthPrincipal,
  EntitySharingTarget,
  PeopleGroup,
} from "@brains/contracts";
import type { AuthBackend } from "../contracts/auth";
import { readableType, type GrantedRecordsDeps } from "./granted-records";

/** Who is asked about: an active account's person and level. */
export type GroupMember = Pick<AuthPrincipal, "personId" | "permissionLevel">;

/** A people group, as its members name it. */
export interface HoldingGroup {
  id: string;
  name: string;
}

/** A record kept for groups of one member, with those groups. */
export interface KeptForMember {
  target: EntitySharingTarget;
  groups: HoldingGroup[];
}

type GroupStore = Pick<AuthBackend, "peopleGroups">;

/** The groups a person is a member of, an Admin's as anyone's; none for Public. */
export async function membershipsOf(
  auth: GroupStore | undefined,
  { personId, permissionLevel }: GroupMember,
): Promise<PeopleGroup[]> {
  if (!auth || !personId || permissionLevel === "public") return [];
  return (await auth.peopleGroups.list()).filter(({ memberPersonIds }) =>
    memberPersonIds.includes(personId),
  );
}

/** A person's own groups; every group for an Admin; none for Public. */
export async function groupsOfMember(
  auth: GroupStore | undefined,
  member: GroupMember,
): Promise<PeopleGroup[]> {
  return auth && member.personId && member.permissionLevel === "admin"
    ? auth.peopleGroups.list()
    : membershipsOf(auth, member);
}

/**
 * What an active Trusted member's groups are given now, one per record, of
 * types that may reach a reader. None for an Admin, who reads by role.
 */
export async function keptForMember(
  auth: (GroupStore & Pick<AuthBackend, "entityReadGrants">) | undefined,
  granted: GrantedRecordsDeps,
  member: GroupMember,
  entityType?: string,
): Promise<KeptForMember[]> {
  if (!auth || member.permissionLevel !== "trusted") return [];
  const holding: { group: HoldingGroup; targets: EntitySharingTarget[] }[] = [];
  for (const { id, name } of await groupsOfMember(auth, member))
    holding.push({
      group: { id, name },
      targets: await auth.entityReadGrants.forGroup(id),
    });
  if (!holding.length) return [];
  // Leaving a group, or its deletion, during the reads ends it at once.
  const still = new Set(
    (await groupsOfMember(auth, member)).map((group) => group.id),
  );
  const byRecord = new Map<string, KeptForMember>();
  for (const { group, targets } of holding) {
    if (!still.has(group.id)) continue;
    for (const target of targets) {
      if (entityType !== undefined && target.entityType !== entityType)
        continue;
      if (!readableType(granted, target.entityType)) continue;
      // The binding alone: a grant's ID is no part of a read.
      const { entityId, sharingKey } = target;
      const key = JSON.stringify([target.entityType, entityId, sharingKey]);
      const kept = byRecord.get(key);
      if (kept) kept.groups.push(group);
      else
        byRecord.set(key, {
          target: { entityType: target.entityType, entityId, sharingKey },
          groups: [group],
        });
    }
  }
  return [...byRecord.values()];
}
