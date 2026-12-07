import {
  connectedBrainsContract,
  type ConnectedBrains,
} from "@brains/contracts";
import {
  permissionToVisibilityScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { ContactApprovals } from "./contact-approvals";

type PermissionLevel = "admin" | "trusted" | "public";

/**
 * The brains this brain is connected with, as a person may see them: the
 * approved agents it keeps and has not archived, each by its domain and the
 * name this brain shows it under.
 */
export async function connectedBrains(
  runtime: Pick<ServiceRuntime, "entityReads">,
  approvals: Pick<ContactApprovals, "isApproved">,
  userPermissionLevel: PermissionLevel,
): Promise<ConnectedBrains["brains"]> {
  if (!runtime.entityReads.hasEntityType("agent")) return [];
  const agents = await runtime.entityReads.listEntities({
    entityType: "agent",
    options: {
      filter: {
        visibilityScope: permissionToVisibilityScope(userPermissionLevel),
      },
    },
  });
  const kept = agents.filter(
    (agent) => agent.metadata["status"] !== "archived",
  );
  const approved = await Promise.all(
    kept.map((agent) => approvals.isApproved(agent.id)),
  );
  return kept
    .filter((_, index) => approved[index])
    .map((agent) => {
      const { shownAs, name } = agent.metadata;
      const shown =
        typeof shownAs === "string" && shownAs !== ""
          ? shownAs
          : typeof name === "string" && name !== ""
            ? name
            : agent.id;
      return { domain: agent.id, name: shown };
    })
    .sort((a, b) => a.domain.localeCompare(b.domain));
}

/** The brains a person may link to, answered for the drive and anything else that asks. */
export function registerConnectedBrains(
  runtime: Pick<ServiceRuntime, "answer" | "entityReads">,
  approvals: Pick<ContactApprovals, "isApproved">,
): void {
  runtime.answer(connectedBrainsContract, async ({ request }) => ({
    brains: await connectedBrains(
      runtime,
      approvals,
      request.userPermissionLevel,
    ),
  }));
}
