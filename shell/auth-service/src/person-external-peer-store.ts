import { and, eq, sql } from "drizzle-orm";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authPeople,
  authUsers,
  personExternalPeers,
  type AuthUser,
  type PersonExternalPeer,
} from "./runtime-schema";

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
