import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { AgentEntity, AgentStatus } from "../schemas/agent";
import { parseAgentEntity, rewriteAgentContent } from "./agent-content";

export type StandingStep = "approve" | "archive" | "expire" | "withdraw";

/**
 * A contact's standing. Its entry's `status` shows it; the approval in
 * runtime state is what lets this brain contact the peer, and only an admin's
 * `approve` gives one. Every other step can only take contact away: archived
 * by an admin, expired when a card nobody approved stays away, or withdrawn
 * to discovered by an edit, or when an entry claims an approval nobody gave.
 */
export const standingMachine: StateMachine<AgentStatus, StandingStep> =
  defineStateMachine({
    name: "contact",
    initial: ["discovered", "approved"],
    states: ["discovered", "approved", "archived"],
    steps: {
      approve: { from: ["discovered", "archived"], to: "approved" },
      archive: { from: ["discovered", "approved"], to: "archived" },
      expire: { from: ["discovered"], to: "archived" },
      withdraw: { from: ["approved", "archived"], to: "discovered" },
    },
  });

/**
 * What an agent's entry says after a step; undefined when it may not be
 * taken. An approved agent is no longer the sighting a peer introduced.
 */
export function standingAfter(
  agent: Pick<AgentEntity, "content" | "metadata">,
  step: StandingStep,
): Pick<AgentEntity, "content" | "metadata"> | undefined {
  const status = standingMachine.next(agent.metadata.status, step);
  if (status === undefined) return undefined;
  return {
    content: rewriteAgentContent(parseAgentEntity(agent), {
      status,
      ...(status === "approved" && {
        introducedBy: undefined,
        hops: undefined,
      }),
    }),
    metadata: { ...agent.metadata, status },
  };
}
