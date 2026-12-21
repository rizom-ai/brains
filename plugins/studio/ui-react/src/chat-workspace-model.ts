import {
  chatMessageSchema,
  type ChatCard,
  type ChatHistoryMessage,
  type ChatMessage,
  type ChatProgressEvent,
  type ChatProtocolEvent,
} from "@brains/contracts/chat";
import { isRecord } from "@brains/utils/is-record";

interface StudioChatToolInput {
  toolCallId: string;
  toolName: string;
  input: unknown;
  title?: string | undefined;
}

export interface StudioChatApproval {
  approvalId: string;
  playbookLabel?: string | undefined;
  forPlaybook?: boolean;
  toolCallId: string;
  toolName: string;
  input?: Record<string, unknown> | undefined;
  title?: string | undefined;
}

export type ChatActivityEvent = Extract<
  ChatProtocolEvent,
  { type: "data-status" | "data-progress" }
>;

export interface StudioChatStreamState {
  messageId: string;
  text: string;
  cards: ChatCard[];
  approvals: StudioChatApproval[];
  progress: ChatProgressEvent[];
  activity: ChatActivityEvent[];
  toolInputs: Readonly<Record<string, StudioChatToolInput>>;
  finished: boolean;
  error: string | null;
}

/** A provider may reuse a call id. A receipt closes earlier requests for
 * that tool, never a later proposal that happens to have the same id. */
export function resolvedApprovalRequests(
  messages: readonly ChatHistoryMessage[],
): ReadonlySet<ChatCard> {
  const receipts = new Set<string>();
  const resolved = new Set<ChatCard>();
  for (let i = messages.length - 1; i >= 0; i--) {
    const cards = messages[i]?.cards;
    if (!cards) continue;
    for (let j = cards.length - 1; j >= 0; j--) {
      const card = cards[j];
      if (card?.kind !== "tool-approval") continue;
      const key = JSON.stringify([card.toolName, card.id]);
      if (card.state.startsWith("output-")) receipts.add(key);
      else if (card.state === "approval-requested" && receipts.has(key))
        resolved.add(card);
    }
  }
  return resolved;
}

export function pendingApprovalCount(
  messages: readonly ChatHistoryMessage[],
  resolved: ReadonlySet<ChatCard> = resolvedApprovalRequests(messages),
): number {
  let count = 0;
  for (const message of messages) {
    for (const card of message.cards ?? []) {
      if (
        card.kind === "tool-approval" &&
        card.state === "approval-requested" &&
        !resolved.has(card)
      )
        count++;
    }
  }
  return count;
}

export function createStudioChatStreamState(): StudioChatStreamState {
  return {
    messageId: "assistant-stream",
    text: "",
    cards: [],
    approvals: [],
    progress: [],
    activity: [],
    toolInputs: {},
    finished: false,
    error: null,
  };
}

/** Studio-owned assembly of raw server protocol facts into one visible turn. */
export function reduceStudioChatStream(
  state: StudioChatStreamState,
  event: ChatProtocolEvent,
): StudioChatStreamState {
  switch (event.type) {
    case "start":
      return event.messageId ? { ...state, messageId: event.messageId } : state;
    case "text-delta":
      return { ...state, text: `${state.text}${event.delta}` };
    case "tool-input-available":
      return {
        ...state,
        toolInputs: {
          ...state.toolInputs,
          [event.toolCallId]: {
            toolCallId: event.toolCallId,
            toolName: event.toolName,
            input: event.input,
            ...(event.title ? { title: event.title } : {}),
          },
        },
      };
    case "tool-approval-request": {
      const tool = state.toolInputs[event.toolCallId];
      const approval: StudioChatApproval = {
        approvalId: event.approvalId,
        ...(event.playbookLabel ? { playbookLabel: event.playbookLabel } : {}),
        toolCallId: event.toolCallId,
        toolName: tool?.toolName ?? "tool",
        ...(isRecord(tool?.input) ? { input: tool.input } : {}),
        ...(tool?.title ? { title: tool.title } : {}),
      };
      return {
        ...state,
        approvals: [
          ...state.approvals.filter(
            (item) => item.approvalId !== event.approvalId,
          ),
          approval,
        ],
      };
    }
    case "tool-output-available":
    case "tool-output-error":
    case "tool-output-denied":
      return {
        ...state,
        approvals: state.approvals.filter(
          (approval) => approval.toolCallId !== event.toolCallId,
        ),
      };
    case "data-progress":
    case "data-status":
      return {
        ...state,
        activity: [...state.activity, event],
        progress:
          event.type === "data-progress"
            ? [...state.progress, event.data]
            : state.progress,
      };
    case "data-actions":
    case "data-sources":
    case "data-attachment":
      return { ...state, cards: [...state.cards, event.data] };
    case "finish":
      return { ...state, finished: true };
    case "abort":
      return {
        ...state,
        finished: true,
        error: event.reason ?? "Response stopped",
      };
    case "error":
      return { ...state, finished: true, error: event.errorText };
    default:
      return state;
  }
}

export function streamAssistantMessage(
  state: StudioChatStreamState,
): ChatHistoryMessage {
  return {
    id: state.messageId,
    role: "assistant",
    content: state.text,
    ...(state.cards.length > 0 ? { cards: state.cards } : {}),
  };
}

export function approvalResponseMessage(
  approval: StudioChatApproval,
  approved: boolean,
): ChatMessage {
  const response = {
    id: approval.approvalId,
    approved,
    ...(approved && approval.forPlaybook ? { forPlaybook: true } : {}),
    toolCallId: approval.toolCallId,
    toolName: approval.toolName,
    ...(approval.input ? { input: approval.input } : {}),
    ...(approval.title ? { title: approval.title } : {}),
  };
  return chatMessageSchema.parse({
    role: "assistant",
    parts: [
      {
        state: "approval-responded",
        toolCallId: approval.toolCallId,
        toolName: approval.toolName,
        ...(approval.input ? { input: approval.input } : {}),
        ...(approval.title ? { title: approval.title } : {}),
        approval: response,
      },
    ],
  });
}
