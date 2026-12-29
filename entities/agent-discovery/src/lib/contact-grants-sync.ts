import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { agentEntitySchema, type AgentEntity } from "../schemas/agent";
import type { AgentContext } from "./agent-context";
import { AGENT_ENTITY_TYPE } from "./constants";
import type { ContactApprovals } from "./contact-approvals";
import { normalizeAgentLookup } from "./extract-domain";
import type { InboundTrust } from "./inbound-trust";

type SyncContext = Pick<AgentContext, "entityService" | "auth">;

/** What an admin grants a contact, each ending with it. */
interface ContactGrants {
  /** The peer's trusted way in. */
  readonly trust: InboundTrust;
  /** This brain's approval to contact the peer. */
  readonly approvals: ContactApprovals;
}

/** The domain an agent's metadata names, as a trust grant is keyed. */
function domainOf(
  metadata: Record<string, unknown> | undefined,
): string | undefined {
  const url = metadata?.["url"];
  return typeof url === "string" ? normalizeAgentLookup(url) : undefined;
}

/** The contacts this brain keeps: saved, at any visibility, and not archived. */
async function keptContacts(context: SyncContext): Promise<AgentEntity[]> {
  const agents = await context.entityService.listEntities(
    {
      entityType: AGENT_ENTITY_TYPE,
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "what a contact is granted stands for one saved at any visibility",
          ),
        },
      },
    },
    agentEntitySchema,
  );
  return agents.filter(({ metadata }) => metadata.status !== "archived");
}

/** What a change puts in question: a trusted domain, an approved contact id. */
interface InQuestion {
  trusted(domain: string): boolean;
  approved(id: string): boolean;
  /** Whether an approval may stand for a contact its entry says is discovered. */
  readonly discoveredKeepsApproval: boolean;
}

/**
 * Take back what is granted to a peer in question without a contact to grant
 * it for: its trusted inbound access, held by the contact's domain, and this
 * brain's approval to contact it, held by the contact's id. The approval ends
 * with the entry's `approved` too, so this brain contacts no one its
 * directory says is still to be approved.
 */
async function endGrantsWithoutContact(
  context: SyncContext,
  grants: ContactGrants,
  inQuestion: InQuestion,
): Promise<void> {
  const trusts = (await context.auth.get()?.listA2APeerTrust()) ?? [];
  const trusted = trusts
    .map(({ domain }) => domain)
    .filter((domain) => inQuestion.trusted(domain));
  const approved = (await grants.approvals.list()).filter((id) =>
    inQuestion.approved(id),
  );
  if (trusted.length === 0 && approved.length === 0) return;
  const kept = await keptContacts(context);
  const domains = new Set(
    kept.map(({ metadata }) => normalizeAgentLookup(metadata.url)),
  );
  const ids = new Set(
    kept
      .filter(
        ({ metadata }) =>
          metadata.status === "approved" || inQuestion.discoveredKeepsApproval,
      )
      .map(({ id }) => id.toLowerCase()),
  );
  for (const domain of trusted) {
    if (!domains.has(domain)) await grants.trust.revoke(domain);
  }
  for (const id of approved) {
    if (!ids.has(id)) await grants.approvals.revoke(id);
  }
}

/**
 * End what a peer was granted with its contact, whoever deletes, archives,
 * readdresses it or sets it back to discovered: a tool, a file edit, an
 * expired card. Whatever went while the brain was not listening is caught up
 * once startup content is in place.
 *
 * A change is judged for the peers it names alone, since the startup import
 * may still have to bring the others' contacts back.
 */
export function registerContactGrantsSync(
  runtime: Pick<ServiceRuntime, "listen">,
  context: SyncContext,
  grants: ContactGrants,
): void {
  runtime.listen(SYSTEM_CHANNELS.startupContentSettled, () =>
    endGrantsWithoutContact(context, grants, {
      trusted: () => true,
      approved: () => true,
      discoveredKeepsApproval: false,
    }),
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
        const changed = payload.entityId.toLowerCase();
        await endGrantsWithoutContact(context, grants, {
          trusted: (domain) => named.has(domain),
          approved: (id) => id === changed,
          // An approval is given just before its entry shows it, so only an
          // entry that said approved and no longer does ends one.
          discoveredKeepsApproval:
            payload.previousMetadata?.["status"] !== "approved",
        });
      },
      { mode: "observe" },
    );
  }
}
