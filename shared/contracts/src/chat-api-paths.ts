export const CHAT_API_VERSION = 1 as const;
export const DEFAULT_CHAT_API_PATH = "/api/chat" as const;

export interface ChatApiPaths {
  stream: string;
  actions: string;
  sessions: string;
  continuity: string;
  sessionArchive: string;
  sessionSharing: string;
  messages: string;
  uploads: string;
  contextSessions: string;
  documentAttachments: string;
  imageAttachments: string;
  videoAttachments: string;
  jobStatus: string;
}

export function createChatApiPaths(
  apiPath: string = DEFAULT_CHAT_API_PATH,
): ChatApiPaths {
  const normalized = normalizeChatApiPath(apiPath);
  return {
    stream: normalized,
    actions: `${normalized}/actions`,
    sessions: `${normalized}/sessions`,
    continuity: `${normalized}/continuity`,
    sessionArchive: `${normalized}/sessions/archive`,
    sessionSharing: `${normalized}/sessions/sharing`,
    messages: `${normalized}/messages`,
    uploads: `${normalized}/uploads`,
    contextSessions: `${normalized}/context-sessions`,
    documentAttachments: `${normalized}/attachments/document`,
    imageAttachments: `${normalized}/attachments/image`,
    videoAttachments: `${normalized}/attachments/video`,
    jobStatus: `${normalized}/jobs/status`,
  };
}

function normalizeChatApiPath(apiPath: string): string {
  const trimmed = apiPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.length > 512 ||
    /[\s"'<>\\]/u.test(trimmed) ||
    trimmed.includes("?") ||
    trimmed.includes("#")
  ) {
    throw new Error(
      "Chat API path must be a same-origin absolute path without query or fragment",
    );
  }
  const normalized = trimmed.replace(/\/+$/, "");
  if (normalized.length === 0) {
    throw new Error("Chat API path must not be the site root");
  }
  return normalized;
}
