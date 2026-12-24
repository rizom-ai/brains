import { a2aAgentsContract, type A2APeerTrustRecord } from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/**
 * The teams whose brain this one trusts, by domain, under the name the brain
 * has in this one's agent directory.
 */
export async function trustedTeams(
  auth: { listA2APeerTrust(): Promise<A2APeerTrustRecord[]> },
  runtime: Pick<ServiceRuntime, "messaging">,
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
    trusted.map(({ domain }) => [
      domain,
      agents.find(({ id }) => id === domain)?.label ?? domain,
    ]),
  );
}
