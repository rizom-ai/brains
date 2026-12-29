import {
  notificationRecipientSchema,
  type NotificationRecipient,
} from "@brains/contracts";
import type { ChannelDeliveryProvider } from "@brains/plugins";
import { and, eq, isNull, type SQL } from "drizzle-orm";
import { ownsDeliveryAddress, verifiedEvidence } from "./identity-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authIdentities,
  authIdentityEvidence,
  authPeopleGroupMembers,
  authUsers,
  entityGroupReadGrants,
  entityReadGrants,
} from "./runtime-schema";

/** Where one of a grant's readers may be told about it. */
type Destination = NotificationRecipient & {
  personId: string;
  /** A group's grant is one ID for all its members; a notice is per person. */
  idempotencyKey: string;
};

const claim = {
  personId: authUsers.personId,
  type: authIdentities.type,
  address: authIdentities.deliverySubject,
  hash: authIdentities.identityKeyHash,
};

function deliverable(): SQL | undefined {
  return and(
    eq(authUsers.status, "active"),
    isNull(authIdentities.revokedAt),
    verifiedEvidence(),
  );
}

/** Read the grant, account and delivery evidence together. An identity label,
 * an asserted address or a delivery address different from the verified claim
 * is never a destination. Matrix room IDs are not private recipients. A grant
 * to a group reaches the people in it at this moment. */
async function recipients(
  db: AuthRuntimeDB,
  grantId: string,
): Promise<Destination[]> {
  const own = await db
    .select(claim)
    .from(entityReadGrants)
    .innerJoin(authUsers, eq(authUsers.personId, entityReadGrants.personId))
    .innerJoin(
      authIdentities,
      eq(authIdentities.personId, entityReadGrants.personId),
    )
    .innerJoin(
      authIdentityEvidence,
      eq(authIdentityEvidence.claimId, authIdentities.id),
    )
    .where(and(eq(entityReadGrants.id, grantId), deliverable()))
    .orderBy(authIdentities.createdAt, authIdentities.id);
  const members = await db
    .select(claim)
    .from(entityGroupReadGrants)
    .innerJoin(
      authPeopleGroupMembers,
      eq(authPeopleGroupMembers.groupId, entityGroupReadGrants.groupId),
    )
    .innerJoin(
      authUsers,
      eq(authUsers.personId, authPeopleGroupMembers.personId),
    )
    .innerJoin(
      authIdentities,
      eq(authIdentities.personId, authPeopleGroupMembers.personId),
    )
    .innerJoin(
      authIdentityEvidence,
      eq(authIdentityEvidence.claimId, authIdentities.id),
    )
    .where(and(eq(entityGroupReadGrants.id, grantId), deliverable()))
    .orderBy(
      authPeopleGroupMembers.createdAt,
      authPeopleGroupMembers.personId,
      authIdentities.createdAt,
      authIdentities.id,
    );
  const destinations: Destination[] = [];
  for (const { personId, type, address, hash } of [...own, ...members]) {
    const recipient = notificationRecipientSchema.safeParse({ type, address });
    if (
      recipient.success &&
      ownsDeliveryAddress({
        type,
        deliverySubject: recipient.data.address,
        identityKeyHash: hash,
      })
    ) {
      destinations.push({
        ...recipient.data,
        personId,
        idempotencyKey: own.length ? grantId : `${grantId}:${personId}`,
      });
    }
  }
  return destinations;
}

/** Only called for the transaction that inserted the grant. No default
 * recipient, no retry on ambiguous acceptance, no record details in transit.
 * Each reader is told once, on the first of their channels that is available;
 * the result says whether anyone was. */
export async function sendGrantNotice(
  db: AuthRuntimeDB,
  grantId: string,
  href: string,
  providerFor: (channel: string) => ChannelDeliveryProvider | undefined,
  stillCurrent: () => Promise<boolean>,
): Promise<boolean> {
  const tried = new Set<string>();
  let sent = false;
  for (const destination of await recipients(db, grantId)) {
    const { personId, type, address, idempotencyKey } = destination;
    if (tried.has(personId)) continue;
    const provider = providerFor(type);
    if (provider?.channelType !== type || !(await provider.isAvailable()))
      continue;
    tried.add(personId);
    if (!(await stillCurrent())) return sent;
    const current = await recipients(db, grantId);
    if (
      !current.some(
        (item) =>
          item.personId === personId &&
          item.type === type &&
          item.address === address,
      )
    )
      continue;
    const result = await provider.send({
      recipient: address,
      subject: "Something was shared with you",
      text: `Sign in to view Library → Shared with me:\n${href}`,
      idempotencyKey,
      sensitivity: "secret",
    });
    sent ||= result.status === "sent";
  }
  return sent;
}
