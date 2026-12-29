import { and, eq, sql } from "drizzle-orm";
import { createPrefixedId } from "@brains/utils/id";
import { z } from "@brains/utils/zod";
import { authInvitations } from "./invitation-schema";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authPeople,
  authUsers,
  personExternalPeers,
  type AuthPerson,
  type AuthUser,
  type PersonExternalPeer,
} from "./runtime-schema";

const peerRole: z.ZodEnum<{ admin: "admin"; trusted: "trusted" }> = z.enum([
  "admin",
  "trusted",
]);

export interface InviteExternalPeerPersonInput {
  peerId: string;
  displayName: string;
  role: z.output<typeof peerRole>;
  createdByUserId: string;
}

export interface InvitedExternalPeerPerson {
  person: AuthPerson;
  user: AuthUser;
  peer: PersonExternalPeer;
}

export interface LinkExternalPeerInput {
  peerId: string;
  personId: string;
  createdByUserId: string;
}

export interface UnlinkExternalPeerInput {
  peerId: string;
  personId: string;
  actorUserId: string;
}

/** Stores access-neutral associations between local people and external peers. */
export class PersonExternalPeerStore {
  private readonly db: AuthRuntimeDB;

  constructor(db: AuthRuntimeDB) {
    this.db = db;
  }

  /**
   * Creates the person an external peer speaks for, as invited. Someone
   * invited this way before who has not come in yet is found again, so they
   * can be sent another link: no invitation stands for them to resend.
   */
  async invitePeerPerson(
    input: InviteExternalPeerPersonInput,
  ): Promise<InvitedExternalPeerPerson> {
    const role = peerRole.parse(input.role);
    const peerId = normalizePeerId(input.peerId);
    return this.db.transaction(async (tx) => {
      await requireActiveAdmin(tx, input.createdByUserId);
      const [existing] = await tx
        .select({
          peer: personExternalPeers,
          person: authPeople,
          user: authUsers,
          invitationId: authInvitations.id,
        })
        .from(personExternalPeers)
        .innerJoin(authPeople, eq(authPeople.id, personExternalPeers.personId))
        .leftJoin(
          authUsers,
          eq(authUsers.personId, personExternalPeers.personId),
        )
        .leftJoin(authInvitations, eq(authInvitations.userId, authUsers.id))
        .where(eq(personExternalPeers.peerId, peerId))
        .limit(1);
      if (existing) {
        const { peer, person, user, invitationId } = existing;
        if (user?.status !== "invited" || user.role !== role || invitationId) {
          throw new Error("External peer is already linked");
        }
        return { person, user, peer };
      }

      const now = Date.now();
      const person = {
        id: createPrefixedId("prsn"),
        displayName: input.displayName,
        profileEntityId: null,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof authPeople.$inferInsert;
      const userId = createPrefixedId("usr");
      const user = {
        id: userId,
        personId: person.id,
        displayName: input.displayName,
        role,
        status: "invited",
        canonicalId: `user:${userId.slice("usr_".length)}`,
        username: null,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof authUsers.$inferInsert;
      const peer = {
        peerId,
        personId: person.id,
        verificationStatus: "unverified",
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof personExternalPeers.$inferInsert;

      await tx.insert(authPeople).values(person);
      await tx.insert(authUsers).values(user);
      await tx.insert(personExternalPeers).values(peer);
      return { person, user, peer };
    });
  }

  async linkPeer(input: LinkExternalPeerInput): Promise<PersonExternalPeer> {
    const peerId = normalizePeerId(input.peerId);
    return this.db.transaction(async (tx) => {
      await requireActiveAdmin(tx, input.createdByUserId);

      const [existing] = await tx
        .select()
        .from(personExternalPeers)
        .where(eq(personExternalPeers.peerId, peerId))
        .limit(1);
      if (existing) {
        if (existing.personId !== input.personId) {
          throw new Error("External peer is already linked to another person");
        }
        return existing;
      }

      const [person] = await tx
        .select({ id: authPeople.id })
        .from(authPeople)
        .where(eq(authPeople.id, input.personId))
        .limit(1);
      if (!person) {
        throw new Error(`Auth person not found: ${input.personId}`);
      }

      const now = Date.now();
      const peer = {
        peerId,
        personId: person.id,
        verificationStatus: "unverified",
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof personExternalPeers.$inferInsert;
      await tx.insert(personExternalPeers).values(peer);
      return peer;
    });
  }

  async unlinkPeer(
    input: UnlinkExternalPeerInput,
  ): Promise<PersonExternalPeer> {
    const peerId = normalizePeerId(input.peerId);
    return this.db.transaction(async (tx) => {
      await requireActiveAdmin(tx, input.actorUserId);
      const [peer] = await tx
        .select()
        .from(personExternalPeers)
        .where(
          and(
            eq(personExternalPeers.peerId, peerId),
            eq(personExternalPeers.personId, input.personId),
          ),
        )
        .limit(1);
      if (!peer) throw new Error("External peer link was not found");
      await tx
        .delete(personExternalPeers)
        .where(
          and(
            eq(personExternalPeers.peerId, peerId),
            eq(personExternalPeers.personId, input.personId),
          ),
        );
      return peer;
    });
  }

  async getByPeerId(peerId: string): Promise<PersonExternalPeer | undefined> {
    const [peer] = await this.db
      .select()
      .from(personExternalPeers)
      .where(eq(personExternalPeers.peerId, normalizePeerId(peerId)))
      .limit(1);
    return peer;
  }

  async listByPersonId(personId: string): Promise<PersonExternalPeer[]> {
    return this.db
      .select()
      .from(personExternalPeers)
      .where(eq(personExternalPeers.personId, personId))
      .orderBy(personExternalPeers.createdAt, sql`rowid`);
  }

  async listAll(): Promise<PersonExternalPeer[]> {
    return this.db
      .select()
      .from(personExternalPeers)
      .orderBy(personExternalPeers.createdAt, sql`rowid`);
  }
}

function normalizePeerId(peerId: string): string {
  const normalized = peerId.trim();
  if (!normalized) throw new Error("External peer id is required");
  return normalized;
}

async function requireActiveAdmin(
  db: Pick<AuthRuntimeDB, "select">,
  userId: string,
): Promise<AuthUser> {
  const [user] = await db
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, userId))
    .limit(1);
  if (user?.role !== "admin" || user.status !== "active") {
    throw new Error("An active Admin is required to link an external peer");
  }
  return user;
}
