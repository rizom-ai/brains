import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { agentEntitySchema } from "../schemas/agent";
import type { AgentContext } from "./agent-context";
import { AGENT_ENTITY_TYPE } from "./constants";
import { normalizeAgentLookup } from "./extract-domain";
import type { InboundTrust } from "./inbound-trust";

type SyncContext = Pick<AgentContext, "entityService" | "auth">;

/** The domain an agent's metadata names, as a trust grant is keyed. */
function domainOf(
  metadata: Record<string, unknown> | undefined,
): string | undefined {
  const url = metadata?.["url"];
  return typeof url === "string" ? normalizeAgentLookup(url) : undefined;
}

/** The domains of the contacts this brain keeps: saved and not archived. */
async function keptDomains(context: SyncContext): Promise<Set<string>> {
  const agents = await context.entityService.listEntities(
    {
      entityType: AGENT_ENTITY_TYPE,
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "inbound trust stands for contacts saved at any visibility",
          ),
        },
      },
    },
    agentEntitySchema,
  );
  return new Set(
    agents
      .filter(({ metadata }) => metadata.status !== "archived")
      .map(({ metadata }) => normalizeAgentLookup(metadata.url)),
  );
}

/** Revoke the trust a peer in question holds without a contact to hold it for. */
async function revokeWithoutContact(
  context: SyncContext,
  trust: InboundTrust,
  inQuestion: (domain: string) => boolean,
): Promise<void> {
  const grants = (await context.auth.get()?.listA2APeerTrust()) ?? [];
  const trusted = grants.map(({ domain }) => domain).filter(inQuestion);
  if (trusted.length === 0) return;
  const kept = await keptDomains(context);
  for (const domain of trusted) {
    if (!kept.has(domain)) await trust.revoke(domain);
  }
}

/**
 * End a peer's trusted inbound access with its contact, whoever deletes,
 * archives or readdresses it: a tool, a file edit, an expired card. Whatever
 * went while the brain was not listening is caught up once startup content
 * is in place.
 *
 * A change is judged for the peers it names alone, since the startup import
 * may still have to bring the others' contacts back.
 */
export function registerInboundTrustSync(
  runtime: Pick<ServiceRuntime, "listen">,
  context: SyncContext,
  trust: InboundTrust,
): void {
  runtime.listen(SYSTEM_CHANNELS.startupContentSettled, () =>
    revokeWithoutContact(context, trust, () => true),
  );

  for (const channel of [
    entityCreatedChannel,
    entityUpdatedChannel,
    entityDeletedChannel,
  ]) {
    // Every process writes agents; the main one follows what any wrote.
    runtime.listen(
      channel,
      async ({ payload }) => {
        if (payload.entityType !== AGENT_ENTITY_TYPE) return;
        const named = new Set([
          domainOf(payload.entity?.metadata),
          domainOf(payload.previousMetadata),
        ]);
        await revokeWithoutContact(context, trust, (domain) =>
          named.has(domain),
        );
      },
      { mode: "observe" },
    );
  }
}
