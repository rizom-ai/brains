import {
  notificationRecipientSchema,
  type NotificationRecipient,
} from "@brains/contracts";
import type { ChannelDeliveryProvider } from "@brains/plugins";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { hashIdentityKey, normalizeIdentityKey } from "./identity-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authIdentities,
  authIdentityEvidence,
  authUsers,
  entityReadGrants,
} from "./runtime-schema";

/** Read the grant, account and delivery evidence together. An identity label,
 * an asserted address or a delivery address different from the verified claim
 * is never a destination. Matrix room IDs are not private recipients. */
async function recipients(
  db: AuthRuntimeDB,
  grantId: string,
): Promise<NotificationRecipient[]> {
  const claims = await db
    .select({
      type: authIdentities.type,
      address: authIdentities.deliverySubject,
      hash: authIdentities.identityKeyHash,
    })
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
    .where(
      and(
        eq(entityReadGrants.id, grantId),
        eq(authUsers.status, "active"),
        isNull(authIdentities.revokedAt),
        eq(authIdentityEvidence.assurance, "verified"),
        isNotNull(authIdentityEvidence.verifiedAt),
      ),
    )
    .orderBy(authIdentities.createdAt, authIdentities.id);
  const destinations: NotificationRecipient[] = [];
  for (const { type, address, hash } of claims) {
    const recipient = notificationRecipientSchema.safeParse({ type, address });
    if (
      recipient.success &&
      hashIdentityKey(
        normalizeIdentityKey({ type, subject: recipient.data.address }),
      ) === hash
    ) {
      destinations.push(recipient.data);
    }
  }
  return destinations;
}

/** Only called for the transaction that inserted the grant. No default
 * recipient, no retry on ambiguous acceptance, no record details in transit. */
export async function sendGrantNotice(
  db: AuthRuntimeDB,
  grantId: string,
  href: string,
  providerFor: (channel: string) => ChannelDeliveryProvider | undefined,
  stillCurrent: () => Promise<boolean>,
): Promise<boolean> {
  for (const { type, address } of await recipients(db, grantId)) {
    const provider = providerFor(type);
    if (provider?.channelType !== type || !(await provider.isAvailable()))
      continue;
    if (!(await stillCurrent())) return false;
    const current = await recipients(db, grantId);
    if (!current.some((item) => item.type === type && item.address === address))
      return false;
    const result = await provider.send({
      recipient: address,
      subject: "Something was shared with you",
      text: `Sign in to view Library → Shared with me:\n${href}`,
      idempotencyKey: grantId,
      sensitivity: "secret",
    });
    return result.status === "sent";
  }
  return false;
}
