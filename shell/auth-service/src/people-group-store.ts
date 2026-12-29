import {
  peopleGroupOperationSchema,
  type PeopleGroup,
  type PeopleGroupOperation,
} from "@brains/contracts";
import { createPrefixedId } from "@brains/utils/id";
import { and, eq, sql } from "drizzle-orm";
import { AuthAuditStore } from "./audit-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authPeopleGroupMembers,
  authPeopleGroups,
  authUsers,
} from "./runtime-schema";

type Reader = Pick<AuthRuntimeDB, "select">;

async function requireAdmin(db: Reader, actorUserId: string): Promise<void> {
  const [admin] = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(
      and(
        eq(authUsers.id, actorUserId),
        eq(authUsers.role, "admin"),
        eq(authUsers.status, "active"),
      ),
    );
  if (!admin) throw new Error("An active Admin is required to manage groups");
}

async function groupsOf(db: Reader, groupId?: string): Promise<PeopleGroup[]> {
  const rows = await db
    .select({
      id: authPeopleGroups.id,
      name: authPeopleGroups.name,
      hasRoom: authPeopleGroups.hasRoom,
      personId: authPeopleGroupMembers.personId,
    })
    .from(authPeopleGroups)
    .leftJoin(
      authPeopleGroupMembers,
      eq(authPeopleGroupMembers.groupId, authPeopleGroups.id),
    )
    .where(groupId === undefined ? undefined : eq(authPeopleGroups.id, groupId))
    .orderBy(
      sql`lower(${authPeopleGroups.name})`,
      authPeopleGroupMembers.createdAt,
      authPeopleGroupMembers.personId,
    );
  const groups = new Map<string, PeopleGroup>();
  for (const { id, name, hasRoom, personId } of rows) {
    const group = groups.get(id) ?? {
      id,
      name,
      memberPersonIds: [],
      hasRoom,
    };
    if (personId) group.memberPersonIds.push(personId);
    groups.set(id, group);
  }
  return [...groups.values()];
}

/**
 * Private auth storage for named sets of people. A group grants nothing by
 * itself: a record is shared with it in the read grant store, and whoever is
 * a member at the time of a read is who reads.
 */
export class PeopleGroupStore {
  private readonly db: AuthRuntimeDB;

  constructor(db: AuthRuntimeDB) {
    this.db = db;
  }

  list(): Promise<PeopleGroup[]> {
    return groupsOf(this.db);
  }

  async apply(
    actorUserId: string,
    input: PeopleGroupOperation,
  ): Promise<PeopleGroup> {
    const operation = peopleGroupOperationSchema.parse(input);
    return this.db.transaction(async (tx) => {
      await requireAdmin(tx, actorUserId);
      const audit = new AuthAuditStore(tx);
      const now = Date.now();
      if (operation.action === "create") {
        const [taken] = await tx
          .select({ id: authPeopleGroups.id })
          .from(authPeopleGroups)
          .where(
            eq(
              sql`lower(${authPeopleGroups.name})`,
              operation.name.toLowerCase(),
            ),
          );
        if (taken)
          throw new Error(`There is already a group named ${operation.name}`);
        const id = createPrefixedId("grp");
        await tx.insert(authPeopleGroups).values({
          id,
          name: operation.name,
          createdBy: actorUserId,
          createdAt: now,
        });
        await audit.append({
          actorUserId,
          action: "auth.people_group.created",
          targetType: "people_group",
          targetId: id,
          metadata: { name: operation.name },
        });
        return {
          id,
          name: operation.name,
          memberPersonIds: [],
          hasRoom: false,
        };
      }

      const { groupId } = operation;
      const [group] = await groupsOf(tx, groupId);
      if (!group) throw new Error("Group not found");
      if (operation.action === "delete") {
        // Its members and the records shared with it go in the same step.
        await tx
          .delete(authPeopleGroups)
          .where(eq(authPeopleGroups.id, groupId));
        await audit.append({
          actorUserId,
          action: "auth.people_group.deleted",
          targetType: "people_group",
          targetId: groupId,
          metadata: { name: group.name },
        });
        return group;
      }

      if (operation.action === "set-room") {
        const { hasRoom } = operation;
        if (group.hasRoom === hasRoom) return group;
        await tx
          .update(authPeopleGroups)
          .set({ hasRoom })
          .where(eq(authPeopleGroups.id, groupId));
        await audit.append({
          actorUserId,
          action: hasRoom
            ? "auth.people_group.room_given"
            : "auth.people_group.room_released",
          targetType: "people_group",
          targetId: groupId,
          metadata: { name: group.name },
        });
        return { ...group, hasRoom };
      }

      const { personId } = operation;
      const member = group.memberPersonIds.includes(personId);
      if (operation.action === "add-member") {
        if (member) return group;
        const [account] = await tx
          .select({ status: authUsers.status })
          .from(authUsers)
          .where(eq(authUsers.personId, personId));
        if (account?.status !== "active")
          throw new Error("Group members need an active account");
        await tx.insert(authPeopleGroupMembers).values({
          id: createPrefixedId("gm"),
          groupId,
          personId,
          addedBy: actorUserId,
          createdAt: now,
        });
      } else {
        if (!member) return group;
        await tx
          .delete(authPeopleGroupMembers)
          .where(
            and(
              eq(authPeopleGroupMembers.groupId, groupId),
              eq(authPeopleGroupMembers.personId, personId),
            ),
          );
      }
      await audit.append({
        actorUserId,
        action:
          operation.action === "add-member"
            ? "auth.people_group.member_added"
            : "auth.people_group.member_removed",
        targetType: "people_group",
        targetId: groupId,
        metadata: { personId },
      });
      const [changed] = await groupsOf(tx, groupId);
      if (!changed) throw new Error("Group not found");
      return changed;
    });
  }
}
