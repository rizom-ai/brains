import type { AgentResponse } from "../contracts/agent";
import { getPendingApprovalCards } from "./approval-cards";
import type { ToolActivityEvent } from "./tool-event-handler";

export type ToolStatusState =
  "running" | "completed" | "awaiting-approval" | "failed";

export interface ToolStatusUpdate {
  state: ToolStatusState;
  toolName: string;
  conversationId: string;
  interfaceType: string;
  channelId?: string;
  channelName?: string;
  /** Which call of the tool it is, where the model's provider names one. */
  toolCallId?: string;
  error?: string;
}

export interface ToolStatusDisplay {
  key: string;
  label: string;
  title: string;
  fallbackPrefix: string;
  fallback: string;
}

export function toToolStatusUpdate(
  event: ToolActivityEvent,
  state: ToolStatusState,
): ToolStatusUpdate {
  return {
    state,
    toolName: event.toolName,
    conversationId: event.conversationId,
    interfaceType: event.interfaceType,
    ...(event.channelId !== undefined && { channelId: event.channelId }),
    ...(event.channelName !== undefined && { channelName: event.channelName }),
    ...(event.toolCallId !== undefined && { toolCallId: event.toolCallId }),
    ...(event.error !== undefined && { error: event.error }),
  };
}

/** One call of a tool. Not every model's provider gives its calls an id. */
interface ToolCall {
  toolName: string;
  toolCallId?: string | undefined;
}

/** One key per call: a turn may call the same tool more than once. */
export function getToolStatusKey(
  call: ToolCall & { conversationId: string },
): string {
  const { conversationId, toolName, toolCallId } = call;
  return [conversationId, toolName, ...(toolCallId ? [toolCallId] : [])].join(
    ":",
  );
}

export function formatToolStatusLabel(toolName: string): string {
  if (toolName.startsWith("playbook_")) return "playbook";
  const withoutSystemPrefix = toolName.startsWith("system_")
    ? toolName.slice("system_".length)
    : toolName;
  return withoutSystemPrefix
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
}

export function getToolStatusTitle(state: ToolStatusState): string {
  switch (state) {
    case "running":
      return "Tool running";
    case "completed":
      return "Tool completed";
    case "awaiting-approval":
      return "Approval required";
    case "failed":
      return "Tool failed";
  }
}

export function getToolStatusFallbackPrefix(state: ToolStatusState): string {
  switch (state) {
    case "running":
      return "Tool running";
    case "completed":
      return "Tool completed";
    case "awaiting-approval":
      return "Tool awaiting approval";
    case "failed":
      return "Tool failed";
  }
}

export function getToolStatusDisplay(
  update: ToolStatusUpdate,
): ToolStatusDisplay {
  const key = getToolStatusKey(update);
  const label = formatToolStatusLabel(update.toolName);
  const title = getToolStatusTitle(update.state);
  const fallbackPrefix = getToolStatusFallbackPrefix(update.state);
  const baseFallback = `${fallbackPrefix}: ${label}`;
  return {
    key,
    label,
    title,
    fallbackPrefix,
    fallback: update.error ? `${baseFallback}: ${update.error}` : baseFallback,
  };
}

/**
 * Whether an ended call waits for an approval. An approval that names one of
 * the calls is about that one; one that names none of them may be about any
 * call of its tool.
 */
export function isAwaitingApproval(
  response: Pick<AgentResponse, "cards" | "pendingConfirmations">,
  call: ToolCall,
  calls: readonly ToolCall[],
): boolean {
  const asked: ToolCall[] = [
    ...(response.pendingConfirmations ?? []),
    ...getPendingApprovalCards(response.cards),
  ].filter(({ toolName }) => toolName === call.toolName);
  return asked.some(
    ({ toolCallId }) =>
      toolCallId === call.toolCallId ||
      !calls.some((other) => other.toolCallId === toolCallId),
  );
}
