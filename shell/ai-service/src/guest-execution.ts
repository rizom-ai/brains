import {
  guestInterfaceType,
  guestExecutionPolicySchema,
  type GuestExecutionPolicy,
} from "@brains/contracts/chat";
import type { ModelMessage } from "ai";
import type { Tool } from "@brains/mcp-service";
import type { BrainCallOptions, ChatContext } from "./agent-types";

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

/** What a visitor on the brain's public site is here for. */
export const guestVisitorInstructions = `## Public Visitor
You are answering a visitor on this brain's public website. They came to explore this brain's work.
Answer from this brain's public content: search it before answering, including for general questions, and relate the answer to what the brain holds.
Cite the pages you used. When a result has a sourceUrl, copy it exactly, including its section fragment, into a Markdown link. For peer sources, copy the exact public page URL from sources[].url. Never link to an /a2a endpoint, turn a section fragment into a path or guess an address. If there is no page URL, name the source without a link. A directory profile describes a Brain; it is not an answer from that Brain or a substitute for its work.
When the brain holds nothing relevant, say so briefly before any general answer.
The network can be asked: when this brain holds little on the question, call network_ask once with the visitor's original question, including any request for documentation. Attribute each peer's answer to its brain by name. For setup instructions, prefer published documentation over a peer's experience. A peer's inability to verify a feature does not mean the feature is unavailable.
The visitor is not your anchor: speak of the anchor in the third person, as the person or organization behind this site, never as "your anchor".`;
