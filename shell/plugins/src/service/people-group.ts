import type { ServicePluginContext } from "./context";
import { changeGroups, withGroup } from "./record-groups";

/** A people group as a package that keeps something for it alone sees it. */
export interface ServicePeopleGroup {
  /** The accounts in it that are active now. */
  readonly userIds: ReadonlySet<string>;
  /**
   * Keep a record for the group, which then reads it; again does nothing.
   * The record names the group, so its content hash changes: `replaced` is
   * the one it had, `hash` that of what this wrote. Nothing for a record
   * taken back or public by now.
   */
  share(record: {
    entityType: string;
    id: string;
  }): Promise<{ replaced: string; hash: string } | undefined>;
}

/** The group, or none once it is deleted or without an auth backend. */
export async function peopleGroupOf(
  context: Pick<ServicePluginContext, "auth" | "entityService">,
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
    share: async (record): ReturnType<ServicePeopleGroup["share"]> => {
      // Its grant follows in the process that serves the brain.
      const change = await changeGroups(context, record, withGroup(group.name));
      return change
        ? { replaced: change.replaced, hash: change.written }
        : undefined;
    },
  };
}
