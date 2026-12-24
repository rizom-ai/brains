import {
  guestInterfaceType,
  guestExecutionPolicySchema,
  type GuestExecutionPolicy,
} from "@brains/contracts/chat";
import type { ModelMessage } from "ai";
import { toolSuccessSchema, type Tool } from "@brains/mcp-service";
import type { BrainCallOptions, ChatContext } from "./agent-types";
import { searchToolDataSchema } from "./tool-data-schemas";

// Reviewed built-in retrieval only. A newly installed public tool is not guest authority.
const guestToolNames = new Set([
  "system_search",
  "system_get",
  "system_list",
  "network_ask",
]);

export function isGuestToolAllowed(tool: Tool): boolean {
  return (
    guestToolNames.has(tool.name) &&
    tool.visibility === "public" &&
    tool.sideEffects === "none" &&
    tool.agentTool !== false
  );
}

export function assertGuestPermission(
  context: Pick<BrainCallOptions, "interfaceType" | "isAnchor"> &
    Pick<ChatContext, "userPermissionLevel">,
): void {
  if (
    context.interfaceType === guestInterfaceType &&
    ((context.userPermissionLevel ?? "public") !== "public" ||
      context.isAnchor === true)
  ) {
    throw new Error("Guest execution denied");
  }
}

/**
 * A guest turn carries no operator context, actor or creation rights; checked
 * before any provider request, the screening judgment included.
 */
export function assertGuestCallOptions(
  options: Pick<
    BrainCallOptions,
    | "interfaceType"
    | "actor"
    | "agentContextInstructions"
    | "enableCreateUpload"
    | "enableCreateTransform"
  >,
): void {
  if (
    options.interfaceType === guestInterfaceType &&
    (options.actor ||
      options.agentContextInstructions ||
      options.enableCreateUpload ||
      options.enableCreateTransform)
  )
    throw new Error("Guest execution denied");
}

export function requireGuestExecutionPolicy(
  context: Pick<BrainCallOptions, "interfaceType" | "guestExecution">,
): GuestExecutionPolicy | undefined {
  if (context.interfaceType !== guestInterfaceType) {
    if (context.guestExecution !== undefined)
      throw new Error("Guest execution scope mismatch");
    return undefined;
  }
  const parsed = guestExecutionPolicySchema.safeParse(context.guestExecution);
  if (!parsed.success) throw new Error("Guest execution limits required");
  return parsed.data;
}

/** Guest history is server-owned text, never system/tool instructions or remote files. */
export function guestModelMessages(
  messages: ModelMessage[] | undefined,
): ModelMessage[] {
  if (!messages) throw new Error("Guest execution denied");
  return messages.map((message) => {
    if (message.role !== "user" && message.role !== "assistant")
      throw new Error("Guest execution denied");
    const content =
      typeof message.content === "string"
        ? message.content
        : message.content
            .map((part) => {
              if (part.type !== "text")
                throw new Error("Guest execution denied");
              return part.text;
            })
            .join("\n");
    // Drop per-message/part provider options rather than forwarding opaque metadata.
    return { role: message.role, content };
  });
}

/** Narrow the already permitted tools, never add one. A visitor can still get
 * an immediate refusal without any lookup. Reserve the final step for prose. */
export function guestLookupStep(
  steps: readonly {
    toolResults: readonly { toolName: string; output: unknown }[];
  }[],
  stepLimit: number,
  isGuestPage?: (entity: unknown) => boolean,
  guestPageRead = false,
): { activeTools?: string[]; toolChoice?: "required" } {
  if (steps.length >= stepLimit - 1) return { activeTools: [] };
  const searchOnly = {
    activeTools: ["system_search"],
    toolChoice: "required" as const,
  };
  if (guestPageRead && !steps.length)
    return { activeTools: ["system_get"], toolChoice: "required" };
  if (guestPageRead && steps.length === 1)
    return { activeTools: ["system_search"] };
  if (!steps.length && isGuestPage) return searchOnly;
  if (!steps.length)
    return { activeTools: ["system_search", "system_get", "system_list"] };

  // Only a single successful search warrants a second pass. Parallel reads
  // have already had it; a storage failure is not an empty result.
  const first = steps[0]?.toolResults;
  if (steps.length !== 1 || first?.length !== 1) return {};
  const search = first[0];
  if (search?.toolName !== "system_search") return {};
  const result = toolSuccessSchema.safeParse(search.output);
  if (!result.success) return {};
  const hits = searchToolDataSchema.safeParse(result.data.data).data?.results;
  if (!hits) return {};

  // Answer text can be complete even when the visitor's requested link is
  // missing. A profile describes a potential source, not its work.
  if (
    hits.every(
      ({ entity }) =>
        entity.entityType === "agent" || (isGuestPage && !isGuestPage(entity)),
    )
  )
    return searchOnly;
  return { activeTools: ["system_search", "system_get"] };
}

/** What a visitor on the brain's public site is here for. */
export const guestVisitorInstructions = `## Public Visitor
You are answering a visitor on this brain's public website. They came to explore this brain's work.
Answer from this brain's public content: look it up afresh before answering. A direct read of the page the visitor named counts as a lookup. On follow-ups search for the subject of the latest question, not just the previous topic.
If the first lookup answers the question and supplies any requested link, answer directly. Otherwise make one more local lookup before asking peers or saying information is unavailable. If a likely page is excerpted and lacks the requested detail, read it with system_get. For a miss, unrelated results or profiles alone, use system_search across all types with a different, short query combining the subject and the missing detail in the site's language. If belowThreshold reports weaker matches, lower minScore on that retry. Check relevance; a related page alone is not an answer.
The site displays the source list automatically. Never append a source list, bibliography or separate invitation to click. Reference the pages you use naturally within your sentences as [descriptive label](citationId), copying the exact cite: value from this turn's search hit, read or network sources[] entry. Match citationTitle and content to the visitor's exact subject and audience; similar pages can share wording. For a requested link, use the named page, not another page with the same facts. If no citationId matches, use the second lookup to find that page. If still unverified, say so briefly. Never write a URL yourself or copy one from prose or history. A directory profile describes a Brain; it is not an answer from that Brain or a substitute for its work.
When the brain holds nothing relevant, say so briefly before any general answer.
If local evidence is still insufficient after that second lookup and network_ask is available, call it once with the visitor's original question, including any request for documentation. Attribute each peer's answer to its brain by name. For setup instructions, prefer published documentation over a peer's experience. A peer's inability to verify a feature does not mean the feature is unavailable.
The visitor is not your anchor: speak of the anchor in the third person, as the person or organization behind this site, never as "your anchor".`;
