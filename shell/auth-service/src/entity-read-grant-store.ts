import {
  entityReadGrantOperationSchema,
  entitySharingTargetSchema,
  peopleGroupNameKey,
  type EntityReadGrantOperation as Operation,
  type EntityReadGrantReader as Reader,
  type EntitySharingTarget as Target,
} from "@brains/contracts";
import { digestJson, sha256Hex } from "@brains/utils/hash";
import { createPrefixedId } from "@brains/utils/id";
import { and, eq, type SQL } from "drizzle-orm";
import { AuthAuditStore } from "./audit-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authPeopleGroupMembers,
  authPeopleGroups,
  authUsers,
  entityGrantReceipts,
  entityGroupReadGrants,
  entityReadGrants,
} from "./runtime-schema";

interface Outcome {
  grantId: string;
  changed: boolean;
  replayed: boolean;
}

function matchingTarget(target: Target): SQL | undefined {
  return and(
    eq(entityReadGrants.entityType, target.entityType),
    eq(entityReadGrants.entityId, target.entityId),
    eq(entityReadGrants.sharingKey, target.sharingKey),
  );
}

function matchingGroupTarget(target: Target): SQL | undefined {
  return and(
    eq(entityGroupReadGrants.entityType, target.entityType),
    eq(entityGroupReadGrants.entityId, target.entityId),
    eq(entityGroupReadGrants.sharingKey, target.sharingKey),
  );
}

/** A role that reads the record anyway adds no one to its audience. */
function addsReader(
  role: (typeof authUsers.$inferSelect)["role"],
  visibility: "shared" | "restricted",
): boolean {
  return (
    role === "public" || (role === "trusted" && visibility === "restricted")
  );
}

async function requireAdmin(
  db: Pick<AuthRuntimeDB, "select">,
  actorUserId: string,
): Promise<void> {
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
  if (!admin)
    throw new Error("An active Admin is required to manage read grants");
}

/** Private auth storage. The shell supplies the authenticated actor and the
 * entity store's confirmed target. A stored grant is only a candidate until
 * the entity query matches the current sharing key. */
export class EntityReadGrantStore {
  private readonly db: AuthRuntimeDB;

  constructor(db: AuthRuntimeDB) {
    this.db = db;
  }

  async forPerson(personId: string): Promise<(Target & { grantId: string })[]> {
    const own = await this.db
      .select({
        grantId: entityReadGrants.id,
        entityType: entityReadGrants.entityType,
        entityId: entityReadGrants.entityId,
        sharingKey: entityReadGrants.sharingKey,
      })
      .from(entityReadGrants)
      .innerJoin(authUsers, eq(authUsers.personId, entityReadGrants.personId))
      .where(
        and(
          eq(entityReadGrants.personId, personId),
          eq(authUsers.status, "active"),
        ),
      );
    // Membership is read now, never copied: joining or leaving a group
    // changes what its records reach from the next read on.
    const memberships = await this.db
      .select({
        grantId: entityGroupReadGrants.id,
        membershipId: authPeopleGroupMembers.id,
        entityType: entityGroupReadGrants.entityType,
        entityId: entityGroupReadGrants.entityId,
        sharingKey: entityGroupReadGrants.sharingKey,
      })
      .from(entityGroupReadGrants)
      .innerJoin(
        authPeopleGroupMembers,
        eq(authPeopleGroupMembers.groupId, entityGroupReadGrants.groupId),
      )
      .innerJoin(
        authUsers,
        eq(authUsers.personId, authPeopleGroupMembers.personId),
      )
      .where(
        and(
          eq(authPeopleGroupMembers.personId, personId),
          eq(authUsers.status, "active"),
        ),
      )
      .orderBy(entityGroupReadGrants.id);
    // What a member holds is named by this stay in the group. Rejoining is a
    // new ID, so nothing derived under the earlier one comes back with it.
    const viaGroups = memberships.map(
      ({ grantId, membershipId, ...record }) => ({
        ...record,
        grantId: `${grantId}.${membershipId}`,
      }),
    );
    // One entry per record: the person's own grant, else their first group's.
    const byRecord = new Map<string, Target & { grantId: string }>();
    for (const grant of [...own, ...viaGroups]) {
      const record = JSON.stringify([
        grant.entityType,
        grant.entityId,
        grant.sharingKey,
      ]);
      if (!byRecord.has(record)) byRecord.set(record, grant);
    }
    return [...byRecord.values()];
  }

  async forGroup(groupId: string): Promise<(Target & { grantId: string })[]> {
    return this.db
      .select({
        grantId: entityGroupReadGrants.id,
        entityType: entityGroupReadGrants.entityType,
        entityId: entityGroupReadGrants.entityId,
        sharingKey: entityGroupReadGrants.sharingKey,
      })
      .from(entityGroupReadGrants)
      .where(eq(entityGroupReadGrants.groupId, groupId))
      .orderBy(entityGroupReadGrants.id);
  }

  /** What a record's group grants are, whichever instance they are for. */
  private async groupGrantsOf(
    db: Pick<AuthRuntimeDB, "select">,
    { entityType, entityId }: Omit<Target, "sharingKey">,
  ): Promise<{ id: string; groupId: string; sharingKey: string }[]> {
    return db
      .select({
        id: entityGroupReadGrants.id,
        groupId: entityGroupReadGrants.groupId,
        sharingKey: entityGroupReadGrants.sharingKey,
      })
      .from(entityGroupReadGrants)
      .where(
        and(
          eq(entityGroupReadGrants.entityType, entityType),
          eq(entityGroupReadGrants.entityId, entityId),
        ),
      );
  }

  async settleGroups(
    serviceId: string,
    record: Omit<Target, "sharingKey"> & { sharingKey: string | null },
    groupNames: readonly string[],
  ): Promise<void> {
    const { entityType, entityId, sharingKey } = record;
    // Every write of every record asks: most name no group and have no grant.
    if (
      groupNames.length === 0 &&
      (await this.groupGrantsOf(this.db, record)).length === 0
    )
      return;
    await this.db.transaction(async (tx) => {
      const named = new Set(groupNames.map(peopleGroupNameKey));
      const groups = named.size
        ? await tx
            .select({ id: authPeopleGroups.id, name: authPeopleGroups.name })
            .from(authPeopleGroups)
        : [];
      const wanted = new Set(
        groups.flatMap(({ id, name }) =>
          sharingKey !== null && named.has(peopleGroupNameKey(name))
            ? [id]
            : [],
        ),
      );
      const held = await this.groupGrantsOf(tx, record);
      const audit = new AuthAuditStore(tx);
      const entry = async (
        action: string,
        targetId: string,
        groupId: string,
      ): Promise<void> => {
        await audit.append({
          action,
          targetType: "entity_read_grant",
          targetId,
          metadata: { groupId, serviceId },
        });
      };
      for (const grant of held) {
        if (grant.sharingKey === sharingKey && wanted.delete(grant.groupId))
          continue;
        await tx
          .delete(entityGroupReadGrants)
          .where(eq(entityGroupReadGrants.id, grant.id));
        await entry("auth.entity_read.revoked", grant.id, grant.groupId);
      }
      if (sharingKey === null) return;
      for (const groupId of wanted) {
        const id = createPrefixedId("ergg");
        await tx.insert(entityGroupReadGrants).values({
          id,
          groupId,
          entityType,
          entityId,
          sharingKey,
          grantedBy: serviceId,
          createdAt: Date.now(),
        });
        await entry("auth.entity_read.granted", id, groupId);
      }
    });
  }

  /**
   * A record one of the group's own members made for it, or an Admin did.
   * The actor is checked in the write itself: being let in by a route is
   * not being a member now.
   */
  async keepForGroup(
    actorUserId: string,
    groupId: string,
    input: Target,
  ): Promise<void> {
    const target = entitySharingTargetSchema.parse(input);
    await this.db.transaction(async (tx) => {
      const [actor] = await tx
        .select({ role: authUsers.role, personId: authUsers.personId })
        .from(authUsers)
        .where(
          and(eq(authUsers.id, actorUserId), eq(authUsers.status, "active")),
        );
      const [member] = actor
        ? await tx
            .select({ id: authPeopleGroupMembers.id })
            .from(authPeopleGroupMembers)
            .where(
              and(
                eq(authPeopleGroupMembers.groupId, groupId),
                eq(authPeopleGroupMembers.personId, actor.personId),
              ),
            )
        : [];
      const [group] = await tx
        .select({ id: authPeopleGroups.id })
        .from(authPeopleGroups)
        .where(eq(authPeopleGroups.id, groupId));
      if (!group || !actor || (actor.role !== "admin" && !member))
        throw new Error(
          "Only an active member of the group, or an Admin, keeps a record for it",
        );
      const [grant] = await tx
        .insert(entityGroupReadGrants)
        .values({
          id: createPrefixedId("ergg"),
          groupId,
          entityType: target.entityType,
          entityId: target.entityId,
          sharingKey: target.sharingKey,
          grantedBy: actorUserId,
          createdAt: Date.now(),
        })
        .onConflictDoNothing()
        .returning({ id: entityGroupReadGrants.id });
      if (!grant) return;
      await new AuthAuditStore(tx).append({
        actorUserId,
        action: "auth.entity_read.granted",
        targetType: "entity_read_grant",
        targetId: grant.id,
        metadata: { groupId },
      });
    });
  }

  async audience(
    input: Target,
    visibility: "shared" | "restricted",
  ): Promise<string | null> {
    const target = entitySharingTargetSchema.parse(input);
    const grants = await this.db
      .select({ id: entityReadGrants.id, role: authUsers.role })
      .from(entityReadGrants)
      .innerJoin(authUsers, eq(authUsers.personId, entityReadGrants.personId))
      .where(and(matchingTarget(target), eq(authUsers.status, "active")))
      .orderBy(entityReadGrants.id);
    const members = await this.db
      .select({
        id: entityGroupReadGrants.id,
        personId: authPeopleGroupMembers.personId,
        role: authUsers.role,
      })
      .from(entityGroupReadGrants)
      .innerJoin(
        authPeopleGroupMembers,
        eq(authPeopleGroupMembers.groupId, entityGroupReadGrants.groupId),
      )
      .innerJoin(
        authUsers,
        eq(authUsers.personId, authPeopleGroupMembers.personId),
      )
      .where(and(matchingGroupTarget(target), eq(authUsers.status, "active")))
      .orderBy(entityGroupReadGrants.id, authPeopleGroupMembers.personId);
    const extra = grants
      .filter(({ role }) => addsReader(role, visibility))
      .map(({ id }) => id);
    // A group's audience is its members: a new one asks the editor again.
    const viaGroups = members
      .filter(({ role }) => addsReader(role, visibility))
      .map(({ id, personId }) => [id, personId]);
    if (!viaGroups.length) return extra.length ? digestJson(extra) : null;
    return digestJson([extra, viaGroups]);
  }

  async readers(actorUserId: string, input: Target): Promise<Reader[]> {
    const target = entitySharingTargetSchema.parse(input);
    return this.db.transaction(async (tx) => {
      await requireAdmin(tx, actorUserId);
      const people = await tx
        .select({
          id: entityReadGrants.id,
          personId: entityReadGrants.personId,
        })
        .from(entityReadGrants)
        .where(matchingTarget(target));
      const groups = await tx
        .select({
          id: entityGroupReadGrants.id,
          groupId: entityGroupReadGrants.groupId,
        })
        .from(entityGroupReadGrants)
        .where(matchingGroupTarget(target));
      return [...people, ...groups];
    });
  }

  async apply(actorUserId: string, input: Operation): Promise<Outcome> {
    const operation = entityReadGrantOperationSchema.parse(input);
    const { operationId, action } = operation;
    // Stored in receipts and compared on retry: keep this encoding. The
    // parsed operation's keys follow its schema, so the order is stable.
    const requestHash = sha256Hex(JSON.stringify([actorUserId, operation]));
    return this.db.transaction(async (tx) => {
      await requireAdmin(tx, actorUserId);
      const [receipt] = await tx
        .select()
        .from(entityGrantReceipts)
        .where(eq(entityGrantReceipts.operationId, operationId));
      if (receipt) {
        if (receipt.requestHash !== requestHash)
          throw new Error(
            "Read grant operation ID already used for another request",
          );
        return {
          grantId: receipt.grantId,
          changed: receipt.changed,
          replayed: true,
        };
      }

      const now = Date.now();
      let grantId: string;
      let changed: boolean;
      let groupId: string | undefined;
      if (operation.action === "grant-group") {
        const { entityType, entityId, sharingKey } = operation;
        groupId = operation.groupId;
        const [group] = await tx
          .select({ id: authPeopleGroups.id })
          .from(authPeopleGroups)
          .where(eq(authPeopleGroups.id, groupId));
        if (!group) throw new Error("Group not found");
        const [existing] = await tx
          .select({ id: entityGroupReadGrants.id })
          .from(entityGroupReadGrants)
          .where(
            and(
              eq(entityGroupReadGrants.groupId, groupId),
              matchingGroupTarget(operation),
            ),
          );
        grantId = existing?.id ?? createPrefixedId("ergg");
        changed = !existing;
        if (changed) {
          await tx.insert(entityGroupReadGrants).values({
            id: grantId,
            groupId,
            entityType,
            entityId,
            sharingKey,
            grantedBy: actorUserId,
            createdAt: now,
          });
        }
      } else if (operation.action === "grant") {
        const { personId, entityType, entityId, sharingKey } = operation;
        const [recipient] = await tx
          .select({ status: authUsers.status })
          .from(authUsers)
          .where(eq(authUsers.personId, personId));
        if (recipient?.status !== "active")
          throw new Error("Read grants require an active recipient");
        const [existing] = await tx
          .select({ id: entityReadGrants.id })
          .from(entityReadGrants)
          .where(
            and(
              eq(entityReadGrants.personId, personId),
              matchingTarget(operation),
            ),
          );
        grantId = existing?.id ?? createPrefixedId("erg");
        changed = !existing;
        if (changed) {
          await tx.insert(entityReadGrants).values({
            id: grantId,
            personId,
            entityType,
            entityId,
            sharingKey,
            grantedBy: actorUserId,
            createdAt: now,
          });
        }
      } else {
        // Never revoke a subsequent re-share at the same address.
        grantId = operation.grantId;
        const deleted = await tx
          .delete(entityReadGrants)
          .where(
            and(eq(entityReadGrants.id, grantId), matchingTarget(operation)),
          )
          .returning({ id: entityReadGrants.id });
        // A grant ID names one person's grant or one group's, never both.
        const [ended] = deleted.length
          ? []
          : await tx
              .delete(entityGroupReadGrants)
              .where(
                and(
                  eq(entityGroupReadGrants.id, grantId),
                  matchingGroupTarget(operation),
                ),
              )
              .returning({ groupId: entityGroupReadGrants.groupId });
        groupId = ended?.groupId;
        changed = deleted.length > 0 || ended !== undefined;
      }
      await tx
        .insert(entityGrantReceipts)
        .values({ operationId, requestHash, grantId, changed, createdAt: now });
      if (changed) {
        await new AuthAuditStore(tx).append({
          actorUserId,
          action:
            action === "revoke"
              ? "auth.entity_read.revoked"
              : "auth.entity_read.granted",
          targetType: "entity_read_grant",
          targetId: grantId,
          ...(groupId && { metadata: { groupId } }),
        });
      }
      return { grantId, changed, replayed: false };
    });
  }
}
