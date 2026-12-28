import { z } from "@brains/utils/zod";
import {
  chatActionRequestSchema,
  chatActionResponseSchema,
  type ChatActionRequest,
  type ChatActionResponse,
} from "./chat-actions";
import {
  CHAT_API_VERSION,
  createChatApiPaths,
  type ChatApiPaths,
} from "./chat-api-paths";
import {
  chatCanvasRequestSchema,
  chatCanvasResponseSchema,
  chatContinuityRequestSchema,
  chatContinuitySchema,
  type ChatCanvasRequest,
  type ChatCanvasResponse,
  type ChatContinuity,
  type ChatContinuityRequest,
} from "./chat-continuity";
import { chatIdSchema } from "./chat-field-schemas";
import {
  guestChatHistoryResponseSchema,
  guestChatRefusalSchema,
  guestChatSessionResponseSchema,
  guestChatSubmissionIdSchema,
  guestChatSubmissionStatusSchema,
  type GuestChatHistoryResponse,
  type GuestChatRefusal,
  type GuestChatSessionResponse,
  type GuestChatSubmissionStatus,
} from "./chat-guest";
import {
  chatMessagesResponseSchema,
  type ChatHistoryMessage,
  type ChatMessagesResponse,
} from "./chat-history";
import {
  chatMessageRequestSchema,
  chatUploadResponseSchema,
  type ChatMessageRequest,
  type ChatUploadResponse,
} from "./chat-messages";
import {
  chatJobStatusSchema,
  chatProtocolEventSchema,
  type ChatJobStatus,
  type ChatProtocolEvent,
} from "./chat-protocol-events";
import {
  archiveChatSessionResponseSchema,
  chatReadersSchema,
  shareChatRequestSchema,
  branchChatSessionRequestSchema,
  chatContextHandoffRequestSchema,
  chatContextHandoffResponseSchema,
  chatSessionListQuerySchema,
  chatSessionsResponseSchema,
  deleteChatSessionResponseSchema,
  renameChatSessionRequestSchema,
  renameChatSessionResponseSchema,
  type ArchiveChatSessionResponse,
  type ChatContextHandoffRequest,
  type ChatContextHandoffResponse,
  type ChatReaders,
  type ChatSession,
  type ChatSharing,
  type ChatSessionListQuery,
  type DeleteChatSessionResponse,
  type RenameChatSessionResponse,
} from "./chat-sessions";

export type ChatFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface ChatClientOptions {
  apiPath?: string | undefined;
  fetch?: ChatFetch | undefined;
  credentials?: RequestCredentials | undefined;
}

export interface ChatClient {
  getThread(conversationId: string): Promise<ChatMessagesResponse>;
  readonly version: typeof CHAT_API_VERSION;
  readonly paths: ChatApiPaths;
  /** Use a guest API base path. Establishes a credential, not a conversation. */
  openGuestSession(): Promise<GuestChatSessionResponse>;
  streamMessages(
    request: ChatMessageRequest,
    options?: { signal?: AbortSignal | undefined },
  ): Promise<Response>;
  listSessions(
    query?: ChatSessionListQuery,
    onOmitted?: (count: number) => void,
  ): Promise<ChatSession[]>;
  syncChat(input: ChatContinuityRequest): Promise<ChatContinuity>;
  syncCanvas(input: ChatCanvasRequest): Promise<ChatCanvasResponse>;
  getMessages(conversationId: string): Promise<ChatHistoryMessage[]>;
  getGuestHistory(
    conversationId: string,
    submissionId: string,
  ): Promise<GuestChatHistoryResponse>;
  renameSession(
    conversationId: string,
    title: string,
  ): Promise<RenameChatSessionResponse>;
  branchSession(
    conversationId: string,
    messageId: string,
  ): Promise<ChatContextHandoffResponse>;
  archiveSession(conversationId: string): Promise<ArchiveChatSessionResponse>;
  getReaders(conversationId: string): Promise<ChatReaders>;
  /** Null keeps the chat to its owner again. */
  shareSession(
    conversationId: string,
    sharing: ChatSharing | null,
  ): Promise<ChatReaders>;
  deleteSession(conversationId: string): Promise<DeleteChatSessionResponse>;
  getJobStatus(jobId: string): Promise<ChatJobStatus>;
  openContextSession(
    request: ChatContextHandoffRequest,
  ): Promise<ChatContextHandoffResponse>;
  runAction(request: ChatActionRequest): Promise<ChatActionResponse>;
  upload(file: Blob, filename: string): Promise<ChatUploadResponse>;
  getUploadUrl(uploadId: string, download?: boolean): string;
  getDocumentAttachmentUrl(documentId: string, download?: boolean): string;
  getImageAttachmentUrl(imageId: string, download?: boolean): string;
}

export type ChatApiErrorKind = "http" | "invalid-response";

export class ChatApiError extends Error {
  public readonly operation: string;
  public readonly status: number;
  public readonly kind: ChatApiErrorKind;
  /** Validated duplicate-send status, so a lost first response can recover its locator. */
  public readonly guestSubmission: GuestChatSubmissionStatus | undefined;
  /** Validated reason a guest question was turned away, and when that ends if the brain said. */
  public readonly guestRefusal: GuestChatRefusal | undefined;

  public constructor(
    operation: string,
    status: number,
    kind: ChatApiErrorKind = "http",
    guestSubmission?: GuestChatSubmissionStatus,
    guestRefusal?: GuestChatRefusal,
  ) {
    super(`Chat API could not ${operation} (${status})`);
    this.name = "ChatApiError";
    this.operation = operation;
    this.status = status;
    this.kind = kind;
    this.guestRefusal = guestRefusal;
    // Recovery data is not routine error telemetry; keep its locator out of
    // ordinary error serialization while allowing explicit client recovery.
    Object.defineProperty(this, "guestSubmission", {
      value: guestSubmission,
      enumerable: false,
      writable: false,
    });
  }
}

function parseChatProtocolLine(line: string): ChatProtocolEvent | undefined {
  const normalized = line.endsWith("\r") ? line.slice(0, -1) : line;
  if (!normalized.startsWith("data:")) return undefined;
  const payload = normalized.slice(5).trimStart();
  if (payload.length === 0 || payload === "[DONE]") return undefined;

  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }
  const parsed = chatProtocolEventSchema.safeParse(value);
  if (!parsed.success) {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }
  return parsed.data;
}

/** Decode the versioned SSE protocol without assembling host-owned UI state. */
export async function* readChatProtocolEvents(
  response: Response,
): AsyncGenerator<ChatProtocolEvent> {
  if (!response.ok) {
    throw new ChatApiError("read stream", response.status);
  }
  if (!response.body) {
    throw new ChatApiError("read stream", 502, "invalid-response");
  }

  // Read through the reader rather than iterating the body: this contract also
  // runs in browsers that do not async-iterate a ReadableStream.
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let finished = false;
  try {
    while (!finished) {
      const { value, done } = await reader.read();
      finished = done;
      buffered += decoder.decode(value, { stream: !done });
      // Everything before the last newline is a complete line; the tail is not.
      const lines = buffered.split("\n");
      buffered = lines.pop() ?? "";
      for (const line of lines) {
        const event = parseChatProtocolLine(line);
        if (event) yield event;
      }
    }
    if (buffered.length > 0) {
      const event = parseChatProtocolLine(buffered);
      if (event) yield event;
    }
  } finally {
    reader.releaseLock();
  }
}

export function createChatClient(options: ChatClientOptions = {}): ChatClient {
  const paths = createChatApiPaths(options.apiPath);
  const fetchFn = options.fetch ?? globalThis.fetch;
  const credentials = options.credentials ?? "include";

  async function requestJson<T>(
    operation: string,
    url: string,
    schema: z.ZodType<T>,
    init?: RequestInit,
    onHeaders?: (headers: Headers) => void,
  ): Promise<T> {
    const response = await fetchFn(url, {
      ...init,
      credentials,
    });
    if (!response.ok) {
      throw new ChatApiError(operation, response.status);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ChatApiError(operation, 502, "invalid-response");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new ChatApiError(operation, 502, "invalid-response");
    }
    onHeaders?.(response.headers);
    return parsed.data;
  }

  function withId(path: string, id: string): string {
    const parsedId = chatIdSchema.parse(id);
    return `${path}?id=${encodeURIComponent(parsedId)}`;
  }

  function withDownload(path: string, id: string, download: boolean): string {
    const base = withId(path, id);
    return download ? `${base}&download=1` : base;
  }

  function getThread(conversationId: string): Promise<ChatMessagesResponse> {
    return requestJson(
      "load messages",
      withId(paths.messages, conversationId),
      chatMessagesResponseSchema,
    );
  }

  return {
    version: CHAT_API_VERSION,
    paths,
    getThread,
    async openGuestSession(): Promise<GuestChatSessionResponse> {
      return requestJson(
        "open guest session",
        `${paths.stream}/session`,
        guestChatSessionResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
      );
    },
    async streamMessages(
      request: ChatMessageRequest,
      streamOptions: { signal?: AbortSignal | undefined } = {},
    ): Promise<Response> {
      const body = chatMessageRequestSchema.parse(request);
      const response = await fetchFn(paths.stream, {
        method: "POST",
        credentials,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        ...(streamOptions.signal ? { signal: streamOptions.signal } : {}),
      });
      if (!response.ok) {
        if (
          body.viewing?.pageVersion &&
          response.status === 409 &&
          response.headers.get("X-Studio-Page") === "changed"
        ) {
          const error = new ChatApiError("send messages", 409);
          error.message =
            "The page changed. Refresh it and check the order before asking again. No action was taken.";
          throw error;
        }
        let submission: GuestChatSubmissionStatus | undefined;
        let refusal: GuestChatRefusal | undefined;
        if ([409, 429, 503].includes(response.status)) {
          try {
            const body: unknown = await response.json();
            const status = guestChatSubmissionStatusSchema.safeParse(body);
            const refused = guestChatRefusalSchema.safeParse(body);
            if (response.status === 409 && status.success)
              submission = status.data;
            if (response.status !== 409 && refused.success)
              refusal = refused.data;
          } catch {
            // Non-JSON refusals remain ordinary HTTP errors; never expose raw bodies.
          }
        }
        throw new ChatApiError(
          "send messages",
          response.status,
          "http",
          submission,
          refusal,
        );
      }
      return response;
    },
    async listSessions(
      options: ChatSessionListQuery = {},
      onOmitted?: (count: number) => void,
    ): Promise<ChatSession[]> {
      const query = chatSessionListQuerySchema.parse(options);
      const params = new URLSearchParams();
      if (query.query) params.set("q", query.query);
      if (query.archived) params.set("archived", "true");
      if (query.offset) params.set("offset", String(query.offset));
      if (query.limit !== 25) params.set("limit", String(query.limit));
      const suffix = params.size ? `?${params.toString()}` : "";
      const response = await requestJson(
        "list sessions",
        `${paths.sessions}${suffix}`,
        chatSessionsResponseSchema,
        undefined,
        (headers) => {
          const omitted = Number(headers.get("X-Chat-Omitted"));
          if (
            Number.isInteger(omitted) &&
            omitted > 0 &&
            omitted <= query.limit
          )
            onOmitted?.(omitted);
        },
      );
      return response.sessions;
    },
    async getMessages(conversationId: string): Promise<ChatHistoryMessage[]> {
      return (await getThread(conversationId)).messages;
    },
    async getGuestHistory(
      conversationId: string,
      submissionId: string,
    ): Promise<GuestChatHistoryResponse> {
      return requestJson(
        "check guest history",
        `${withId(paths.messages, conversationId)}&submissionId=${encodeURIComponent(guestChatSubmissionIdSchema.parse(submissionId))}`,
        guestChatHistoryResponseSchema,
      );
    },
    async renameSession(
      conversationId: string,
      title: string,
    ): Promise<RenameChatSessionResponse> {
      const body = renameChatSessionRequestSchema.parse({ title });
      return requestJson(
        "rename session",
        withId(paths.sessions, conversationId),
        renameChatSessionResponseSchema,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    },
    syncCanvas(input: ChatCanvasRequest): Promise<ChatCanvasResponse> {
      const body = JSON.stringify(chatCanvasRequestSchema.parse(input));
      return requestJson(
        "sync canvas",
        paths.continuity,
        chatCanvasResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive:
            input.canvas !== null &&
            new TextEncoder().encode(body).length < 60000,
        },
      );
    },
    syncChat(input: ChatContinuityRequest): Promise<ChatContinuity> {
      return requestJson("sync chat", paths.continuity, chatContinuitySchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatContinuityRequestSchema.parse(input)),
      });
    },
    async branchSession(
      conversationId: string,
      messageId: string,
    ): Promise<ChatContextHandoffResponse> {
      return requestJson(
        "branch session",
        withId(paths.sessions, conversationId),
        chatContextHandoffResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            branchChatSessionRequestSchema.parse({ messageId }),
          ),
        },
      );
    },
    async archiveSession(
      conversationId: string,
    ): Promise<ArchiveChatSessionResponse> {
      return requestJson(
        "archive session",
        withId(paths.sessionArchive, conversationId),
        archiveChatSessionResponseSchema,
        { method: "PUT" },
      );
    },
    getReaders(conversationId: string): Promise<ChatReaders> {
      return requestJson(
        "load who reads this chat",
        withId(paths.sessionSharing, conversationId),
        chatReadersSchema,
      );
    },
    shareSession(
      conversationId: string,
      sharing: ChatSharing | null,
    ): Promise<ChatReaders> {
      return requestJson(
        "share session",
        withId(paths.sessionSharing, conversationId),
        chatReadersSchema,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(shareChatRequestSchema.parse({ sharing })),
        },
      );
    },
    async deleteSession(
      conversationId: string,
    ): Promise<DeleteChatSessionResponse> {
      return requestJson(
        "delete session",
        withId(paths.sessions, conversationId),
        deleteChatSessionResponseSchema,
        { method: "DELETE" },
      );
    },
    getJobStatus(jobId: string): Promise<ChatJobStatus> {
      return requestJson(
        "load job status",
        withId(paths.jobStatus, jobId),
        chatJobStatusSchema,
      );
    },
    openContextSession(
      request: ChatContextHandoffRequest,
    ): Promise<ChatContextHandoffResponse> {
      return requestJson(
        "open context session",
        paths.contextSessions,
        chatContextHandoffResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(chatContextHandoffRequestSchema.parse(request)),
        },
      );
    },
    runAction(request: ChatActionRequest): Promise<ChatActionResponse> {
      const body = chatActionRequestSchema.parse(request);
      return requestJson(
        "run action",
        paths.actions,
        chatActionResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
    },
    async upload(file: Blob, filename: string): Promise<ChatUploadResponse> {
      const normalizedFilename = z
        .string()
        .trim()
        .min(1)
        .max(255)
        .parse(filename);
      const form = new FormData();
      form.set("file", file, normalizedFilename);
      return requestJson(
        "upload file",
        paths.uploads,
        chatUploadResponseSchema,
        {
          method: "POST",
          body: form,
        },
      );
    },
    getUploadUrl(uploadId: string, download = false): string {
      return withDownload(paths.uploads, uploadId, download);
    },
    getDocumentAttachmentUrl(documentId: string, download = false): string {
      return withDownload(paths.documentAttachments, documentId, download);
    },
    getImageAttachmentUrl(imageId: string, download = false): string {
      return withDownload(paths.imageAttachments, imageId, download);
    },
  };
}
