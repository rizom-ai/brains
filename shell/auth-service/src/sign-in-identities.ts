import type {
  AttachAuthIdentityInput,
  OAuthClientIdentityClaim,
} from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type { RuntimeOAuthClientStore } from "./client-store";
import { eq } from "drizzle-orm";
import {
  hashIdentityKey,
  normalizeIdentityKey,
  revokeIdentityClaims,
  type AuthIdentityStore,
} from "./identity-store";
import { authIdentities } from "./runtime-schema";
import type { AuthUserStore } from "./user-store";

export interface SignInIdentitiesOptions {
  clientStore: RuntimeOAuthClientStore;
  /** Undefined until the runtime has first started. */
  getIdentityStore: () => AuthIdentityStore | undefined;
  getUserStore: () => AuthUserStore;
  isChannelTypeRegistered: ((channelType: string) => boolean) | undefined;
  logger: Logger | undefined;
}

/** The identities people prove by signing in to clients of this brain. */
export class SignInIdentities {
  private readonly options: SignInIdentitiesOptions;

  constructor(options: SignInIdentitiesOptions) {
    this.options = options;
  }

  /**
   * A sign-in through a client that declares the identity it proves, such as
   * a homeserver keyed on the person's username, records that identity as a
   * verified claim on the person. The sign-in succeeds either way: a claim
   * of a channel this brain does not run is skipped.
   */
  async recordSignInIdentity(input: {
    clientId: string;
    subject: string;
  }): Promise<void> {
    const claim = await this.options.clientStore.getIdentityClaim(
      input.clientId,
    );
    const identityStore = this.options.getIdentityStore();
    if (!claim || !identityStore) return;
    if (
      this.options.isChannelTypeRegistered &&
      !this.options.isChannelTypeRegistered(claim.type)
    ) {
      return;
    }
    const user = await this.options
      .getUserStore()
      .ensureUsername(input.subject);
    if (!user?.username) return;
    try {
      await identityStore.attachIdentity(
        provenIdentity(
          { clientId: input.clientId, userId: user.id },
          claim,
          accountNamed(claim, user.username),
        ),
      );
    } catch (error) {
      // Recording is a side effect of the sign-in, which already succeeded.
      this.options.logger?.warn(
        "Could not record the identity a sign-in proved",
        {
          error,
          clientId: input.clientId,
        },
      );
    }
  }

  /**
   * The account a client signed a person in to, as the client names it. It is
   * the one their username names, unless somebody had that account before
   * them: then they go by the account they got, and the other one no longer
   * counts as theirs.
   */
  async recordSignInAccount(input: {
    clientId: string;
    userId: string;
    account: string;
  }): Promise<void> {
    const { clientId, account } = input;
    const claim = await this.options.clientStore.getIdentityClaim(clientId);
    const identityStore = this.options.getIdentityStore();
    const username = claim && usernameIn(claim, account);
    if (!identityStore || !username) return;
    const users = this.options.getUserStore();
    const user = await users.ensureUsername(input.userId);
    if (!user?.username || user.username === username) return;
    const others = hashIdentityKey(
      normalizeIdentityKey({
        type: claim.type,
        subject: accountNamed(claim, user.username),
      }),
    );
    // One that an admin gave them as well stays theirs.
    const mistaken = (await identityStore.listIdentities(user.id)).find(
      ({ identityKeyHash, revokedAt, evidence }) =>
        identityKeyHash === others &&
        revokedAt === null &&
        evidence.every(({ sourceId }) => sourceId === clientId),
    );
    await users.adoptUsername(user.id, username, async (tx) => {
      if (mistaken)
        await revokeIdentityClaims(tx, eq(authIdentities.id, mistaken.id));
      await identityStore.attachIdentityIn(
        tx,
        provenIdentity({ clientId, userId: user.id }, claim, account),
      );
    });
  }

  /**
   * The person's account on this brain's own homeserver: one a sign-in through
   * the homeserver's client proved, never one made up from their username.
   */
  async ownMatrixAccount(userId: string): Promise<string | undefined> {
    const identityStore = this.options.getIdentityStore();
    if (!identityStore || !this.options.isChannelTypeRegistered?.("matrix")) {
      return undefined;
    }
    for (const identity of await identityStore.listIdentities(userId)) {
      const { label } = identity;
      if (
        identity.type !== "matrix" ||
        identity.revokedAt !== null ||
        !label ||
        // The label is what it reads as; the key is what was proved.
        hashIdentityKey(
          normalizeIdentityKey({ type: "matrix", subject: label }),
        ) !== identity.identityKeyHash
      ) {
        continue;
      }
      for (const item of identity.evidence) {
        if (
          item.sourceKind !== "provider" ||
          item.sourceId === null ||
          item.assurance !== "verified"
        ) {
          continue;
        }
        const claim = await this.options.clientStore.getIdentityClaim(
          item.sourceId,
        );
        if (claim?.type === "matrix" && label.endsWith(claim.subjectSuffix)) {
          return label;
        }
      }
    }
    return undefined;
  }
}

/** The account with a client that a username names. */
function accountNamed(
  { subjectPrefix, subjectSuffix }: OAuthClientIdentityClaim,
  username: string,
): string {
  return `${subjectPrefix}${username}${subjectSuffix}`;
}

/** The username in the name of an account with a client, if it is one. */
function usernameIn(
  { subjectPrefix, subjectSuffix }: OAuthClientIdentityClaim,
  account: string,
): string | undefined {
  return account.startsWith(subjectPrefix) &&
    account.endsWith(subjectSuffix) &&
    account.length > subjectPrefix.length + subjectSuffix.length
    ? account.slice(subjectPrefix.length, account.length - subjectSuffix.length)
    : undefined;
}

/** An account as a claim of the person's that the client proved. */
function provenIdentity(
  proof: { clientId: string; userId: string },
  { type }: OAuthClientIdentityClaim,
  account: string,
): AttachAuthIdentityInput {
  return {
    userId: proof.userId,
    type,
    subject: account,
    label: account,
    verifiedAt: Date.now(),
    source: { kind: "provider", id: proof.clientId },
  };
}
