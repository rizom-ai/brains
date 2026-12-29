import { a2aPeerTrustChangedChannel } from "@brains/contracts";
import type { AgentContext } from "./agent-context";

type TrustContext = Pick<AgentContext, "auth" | "messaging">;

/**
 * A peer's trusted inbound A2A access, as archiving its contact ends it.
 * Archiving revokes it; approving or restoring a contact never grants it.
 */
export interface InboundTrust {
  /** Whether the peer holds trusted inbound access. */
  isTrusted(domain: string): Promise<boolean>;
  /** End the peer's trusted inbound access; whether it held any. */
  revoke(domain: string, actorUserId?: string): Promise<boolean>;
}

/** Inbound trust through the brain's auth service; none without one. */
export function inboundTrustOf(context: TrustContext): InboundTrust {
  const grantOf = async (
    domain: string,
  ): Promise<{ revoke: (actorUserId?: string) => Promise<void> } | null> => {
    const auth = context.auth.get();
    if (!auth || !(await auth.getA2APeerTrust(domain))) return null;
    return {
      revoke: (actorUserId): Promise<void> =>
        auth.revokeA2APeerTrust(domain, actorUserId ? { actorUserId } : {}),
    };
  };
  return {
    isTrusted: async (domain): Promise<boolean> =>
      (await grantOf(domain)) !== null,
    revoke: async (domain, actorUserId): Promise<boolean> => {
      const grant = await grantOf(domain);
      if (!grant) return false;
      await grant.revoke(actorUserId);
      await context.messaging.broadcast(a2aPeerTrustChangedChannel, {
        domain,
        level: "public",
      });
      return true;
    },
  };
}

/**
 * The inbound trust of a brain whose runtime arrives once its packages are
 * set up: the agent type's Inbox is declared before then. Until bound no
 * peer is trusted and nothing is revoked.
 */
export class BoundInboundTrust implements InboundTrust {
  private trust: InboundTrust | undefined;

  bind(context: TrustContext): void {
    this.trust = inboundTrustOf(context);
  }

  async isTrusted(domain: string): Promise<boolean> {
    return (await this.trust?.isTrusted(domain)) ?? false;
  }

  async revoke(domain: string, actorUserId?: string): Promise<boolean> {
    return (await this.trust?.revoke(domain, actorUserId)) ?? false;
  }
}
