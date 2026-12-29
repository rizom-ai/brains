import { a2aAgentsContract, type A2APeerTrustRecord } from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";

/**
 * The teams whose brain this one trusts, by domain, under the name the brain
 * has in this one's agent directory.
 */
export async function trustedTeams(
  auth: { listA2APeerTrust(): Promise<A2APeerTrustRecord[]> },
  runtime: Pick<ServiceRuntime, "messaging">,
  /** What a brain that is not in the directory says it is called. */
  introduced: (domain: string) => Promise<string | undefined>,
): Promise<ReadonlyMap<string, string>> {
  const trusted = (await auth.listA2APeerTrust()).filter(
    ({ grantedLevel }) => grantedLevel === "trusted",
  );
  if (trusted.length === 0) return new Map();
  const directory = await runtime.messaging.request(a2aAgentsContract, {
    userPermissionLevel: "admin",
  });
  const agents = directory.status === "answered" ? directory.data.agents : [];
  return new Map(
    await Promise.all(
      trusted.map(async ({ domain }): Promise<[string, string]> => {
        const label = agents.find(({ id }) => id === domain)?.label;
        const known = label === domain ? undefined : label;
        return [domain, known ?? (await introduced(domain)) ?? domain];
      }),
    ),
  );
}

const cardSchema = z.object({
  capabilities: z.object({
    extensions: z.array(
      z.object({
        uri: z.string(),
        params: z.object({ name: z.string().optional() }).optional(),
      }),
    ),
  }),
});
const ANCHOR_PROFILE = "https://rizom.ai/ext/anchor-profile/v1";
const CARD_MS = 5_000;

/** Asks each brain once who it is of, and again only while it is silent. */
export function introductions(
  fetch: (url: string, init: RequestInit) => Promise<Response>,
): (domain: string) => Promise<string | undefined> {
  const known = new Map<string, string>();
  return async (domain) => {
    const told = known.get(domain);
    if (told) return told;
    try {
      const response = await fetch(
        `https://${domain}/.well-known/agent-card.json`,
        { redirect: "error", signal: AbortSignal.timeout(CARD_MS) },
      );
      if (!response.ok) return undefined;
      const card = cardSchema.parse(await response.json());
      const name = card.capabilities.extensions
        .find(({ uri }) => uri === ANCHOR_PROFILE)
        ?.params?.name?.replace(/\s+/g, " ")
        .trim()
        .slice(0, 100);
      if (name) known.set(domain, name);
      return name === "" ? undefined : name;
    } catch {
      // Away, or a brain without a card: its address says who it is.
      return undefined;
    }
  };
}
