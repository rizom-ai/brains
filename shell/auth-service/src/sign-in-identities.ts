import type { Logger } from "@brains/utils/logger";
import type { RuntimeOAuthClientStore } from "./client-store";
import {
  hashIdentityKey,
  normalizeIdentityKey,
  type AuthIdentityStore,
} from "./identity-store";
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
    const subject = `${claim.subjectPrefix}${user.username}${claim.subjectSuffix}`;
    try {
      await identityStore.attachIdentity({
        userId: user.id,
        type: claim.type,
        subject,
        label: subject,
        verifiedAt: Date.now(),
        source: { kind: "provider", id: input.clientId },
      });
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
