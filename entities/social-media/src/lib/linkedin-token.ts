import {
  linkedInPublishingTokenContract,
  publishRefusal,
  type BusResult,
  type LinkedInPublishingToken,
} from "@brains/contracts";

/** The one request the token needs from the plugin's messaging. */
export interface TokenMessaging {
  request(
    contract: typeof linkedInPublishingTokenContract,
    payload: Record<string, never>,
  ): Promise<BusResult<LinkedInPublishingToken>>;
}

/** What one publish goes out with: the token, and the organization it posts as. */
export interface LinkedInCredential {
  accessToken: string;
  /** Without it, the post is the member's own. */
  organizationId?: string | undefined;
}

const WHERE = "in Studio, under Settings → Connections → LinkedIn";

/**
 * The token a LinkedIn publish uses: the Anchor's publishing connection,
 * asked for at each publish so a new connection applies without a restart.
 * Without one it refuses with what the Anchor can do about it.
 */
export function linkedInConnectionToken(
  messaging: TokenMessaging,
): () => Promise<LinkedInCredential> {
  return async (): Promise<LinkedInCredential> => {
    const asked = await messaging.request(linkedInPublishingTokenContract, {});
    if (asked.status === "unavailable") {
      throw publishRefusal(
        "LinkedIn is not connected: add linkedin-publishing with the brain's LinkedIn app",
      );
    }
    if (asked.status === "failed") {
      throw publishRefusal("LinkedIn connection could not be read");
    }
    const answer = asked.data;
    if (answer.status === "connected") {
      const { accessToken, organizationId } = answer;
      return { accessToken, organizationId };
    }
    if (answer.status === "expired") {
      throw publishRefusal(`LinkedIn connection expired: reconnect ${WHERE}`);
    }
    throw publishRefusal(`LinkedIn is not connected: connect it ${WHERE}`);
  };
}
