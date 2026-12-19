import type {
  EntityReadGrantOperation as Operation,
  EntitySharingTarget as Target,
} from "@brains/contracts";
import { digestJson, sha256Hex } from "@brains/utils/hash";
import { createPrefixedId } from "@brains/utils/id";
import { z } from "@brains/utils/zod";
import { and, eq, type SQL } from "drizzle-orm";
import { AuthAuditStore } from "./audit-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authUsers,
  entityGrantReceipts,
  entityReadGrants,
} from "./runtime-schema";

type Grant = typeof entityReadGrants.$inferSelect;

const targetSchema = z.strictObject({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  sharingKey: z.uuid(),
});
const operationSchema: z.ZodType<Operation> = z.discriminatedUnion("action", [
  targetSchema.extend({
    action: z.literal("grant"),
    operationId: z.string().min(1),
    personId: z.string().min(1),
  }),
  targetSchema.extend({
    action: z.literal("revoke"),
    operationId: z.string().min(1),
    grantId: z.string().min(1),
  }),
]);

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
    return this.db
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
  }

  async audience(
    input: Target,
    visibility: "shared" | "restricted",
  ): Promise<string | null> {
    const grants = await this.db
      .select({ id: entityReadGrants.id, role: authUsers.role })
      .from(entityReadGrants)
      .innerJoin(authUsers, eq(authUsers.personId, entityReadGrants.personId))
      .where(
        and(
          matchingTarget(targetSchema.parse(input)),
          eq(authUsers.status, "active"),
        ),
      )
      .orderBy(entityReadGrants.id);
    const extra = grants.filter(
      ({ role }) =>
        role === "public" ||
        (role === "trusted" && visibility === "restricted"),
    );
    return extra.length ? digestJson(extra.map(({ id }) => id)) : null;
  }

  async readers(
    actorUserId: string,
    input: Target,
  ): Promise<Pick<Grant, "id" | "personId">[]> {
    const target = targetSchema.parse(input);
    return this.db.transaction(async (tx) => {
      await requireAdmin(tx, actorUserId);
      return tx
        .select({
          id: entityReadGrants.id,
          personId: entityReadGrants.personId,
        })
        .from(entityReadGrants)
        .where(matchingTarget(target));
    });
  }

  async apply(actorUserId: string, input: Operation): Promise<Outcome> {
    const operation = operationSchema.parse(input);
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
      if (operation.action === "grant") {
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
        changed = deleted.length > 0;
      }
      await tx
        .insert(entityGrantReceipts)
        .values({ operationId, requestHash, grantId, changed, createdAt: now });
      if (changed) {
        await new AuthAuditStore(tx).append({
          actorUserId,
          action:
            action === "grant"
              ? "auth.entity_read.granted"
              : "auth.entity_read.revoked",
          targetType: "entity_read_grant",
          targetId: grantId,
        });
      }
      return { grantId, changed, replayed: false };
    });
  }
}
