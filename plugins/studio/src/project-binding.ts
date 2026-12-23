import {
  DEFAULT_PROJECT_GROUPING,
  projectGroupingContract,
} from "@brains/contracts";
import type { StudioContext } from "./studio-context";

/** An installed but unavailable Board must never select another grouping. */
export async function configuredProjectGrouping(
  context: Pick<StudioContext, "hasPlugin" | "messaging">,
): Promise<string | null> {
  if (!context.hasPlugin("action-board")) return DEFAULT_PROJECT_GROUPING;
  const reply = await context.messaging.request(projectGroupingContract, {});
  return reply.status === "answered" ? reply.data : null;
}
