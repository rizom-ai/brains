import {
  messageTextUploadMaxBytes,
  messageUploadMaxBytes,
  messageVideoUploadMaxBytes,
} from "@brains/sdk/internal/message-display";
import { type ChatCard } from "@brains/contracts/chat";

export const CHAT_UPLOAD_GUIDANCE: string = `Text/Markdown up to ${messageTextUploadMaxBytes / 1000} KB; PNG, JPEG, WebP, GIF or PDF up to ${messageUploadMaxBytes / 1000000} MB; MP4 video up to ${messageVideoUploadMaxBytes / 1024 / 1024} MB.`;

/** Cache keys for the session list and a conversation's messages. */
export const studioChatKeys: {
  sessions: readonly ["studio", "chat", "sessions"];
  messages: (
    conversationId: string,
  ) => readonly ["studio", "chat", "messages", string];
  readers: (
    conversationId: string,
  ) => readonly ["studio", "chat", "readers", string];
} = {
  sessions: ["studio", "chat", "sessions"] as const,
  messages: (conversationId: string) =>
    ["studio", "chat", "messages", conversationId] as const,
  readers: (conversationId: string) =>
    ["studio", "chat", "readers", conversationId] as const,
};

type ChatActionCard = Extract<ChatCard, { kind: "actions" }>;

export type ChatSuggestedAction = ChatActionCard["actions"][number] & {
  runId?: string;
};

export interface SessionView {
  focus?: "pending" | "pinned" | "unread" | "bookmarked" | undefined;
  query: string;
  archived: boolean;
  offset: number;
}

export interface ChatUploadAttempt {
  id: string;
  file: File;
  status: "uploading" | "failed";
  error?: string;
}
