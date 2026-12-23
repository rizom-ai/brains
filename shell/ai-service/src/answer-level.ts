import type { AgentContextItem } from "@brains/contracts";
import { heldMessageIds, type Message } from "@brains/conversation-service";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import type { BrainAgentResult } from "./agent-types";
import type { ChatAttachment } from "./chat-context";

const teamReadable = z.looseObject({
  visibility: z.enum(["public", "shared"]),
});

/**
 * What the reading tools hand back when every record in it is one the team
 * may read. Strict, so a result that says anything besides, such as a count
 * of weaker matches, is not taken for one.
 */
const teamReadableResults = new Map<string, z.ZodType>([
  [
    "system_search",
    z.strictObject({
      results: z.array(z.looseObject({ entity: teamReadable })),
    }),
  ],
  ["system_get", z.strictObject({ entity: teamReadable })],
  [
    "system_list",
    z.strictObject({ entities: z.array(teamReadable), count: z.number() }),
  ],
]);

const readSchema = z.looseObject({
  success: z.literal(true),
  data: z.unknown(),
});

function isTeamReadableResult(toolName: string, output: unknown): boolean {
  const expected = teamReadableResults.get(toolName);
  const read = readSchema.safeParse(output);
  return (
    expected !== undefined &&
    read.success &&
    expected.safeParse(read.data.data).success
  );
}

/**
 * The lowest level that may read everything an admin's private answer was
 * made from. It is the team's only when that is known of each part: anything
 * else a tool did, or an earlier answer that is not the team's, leaves it
 * with admins.
 */
export function answerLevelOf(made: {
  steps: BrainAgentResult["steps"];
  contextItems: AgentContextItem[] | undefined;
  history: Message[];
  attachments: readonly ChatAttachment[];
}): Exclude<UserPermissionLevel, "public"> {
  const isTeamReadable =
    made.steps.every(
      (step) =>
        step.toolCalls.length === step.toolResults.length &&
        step.toolResults.every(({ toolName, output }) =>
          isTeamReadableResult(toolName, output),
        ),
    ) &&
    (made.contextItems ?? []).every(
      ({ provenance }) => teamReadable.safeParse(provenance).success,
    ) &&
    heldMessageIds(made.history).size === 0 &&
    !made.attachments.some(
      (attachment) => attachment.kind === "text" && attachment.adminsOnly,
    );
  return isTeamReadable ? "trusted" : "admin";
}
