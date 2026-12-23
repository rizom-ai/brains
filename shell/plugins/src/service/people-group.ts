import { internalFullScope } from "@brains/entity-service";
import type { ServicePluginContext } from "./context";

/** A people group as a package that keeps something for it alone sees it. */
export interface ServicePeopleGroup {
  /** The accounts in it that are active now. */
  readonly userIds: ReadonlySet<string>;
  /** Let the group read a record; again does nothing. */
  share(record: { entityType: string; id: string }): Promise<void>;
}

/** The group, or none once it is deleted or without an auth backend. */
export async function peopleGroupOf(
  context: Pick<ServicePluginContext, "auth" | "entityService">,
  serviceId: string,
  groupId: string,
): Promise<ServicePeopleGroup | undefined> {
  const auth = context.auth.get();
  if (!auth) return undefined;
  const group = (await auth.peopleGroups.list()).find(
    ({ id }) => id === groupId,
  );
  if (!group) return undefined;
  const members = new Set(group.memberPersonIds);
  const users = await auth.listUsers();
  return {
    userIds: new Set(
      users.flatMap(({ personId, userId, status }) =>
        status === "active" && members.has(personId) ? [userId] : [],
      ),
    ),
    async share({ entityType, id }): Promise<void> {
      const record = await context.entityService.getEntity({
        entityType,
        id,
        visibilityScope: internalFullScope("sharing a record with its group"),
      });
      // Taken back in the meantime, or everyone's anyway.
      if (!record || record.visibility === "public") return;
      const target = await context.entityService.sharingTarget(record, true);
      if (!target) throw new Error(`Could not share ${entityType} "${id}"`);
      await auth.entityReadGrants.shareWithGroup(serviceId, groupId, target);
    },
  };
}
