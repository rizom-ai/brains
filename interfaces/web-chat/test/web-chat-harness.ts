import type { AuthPrincipal } from "@brains/contracts";
import { coerceConversationMetadata } from "@brains/plugins";
import type {
  IAgentService,
  IConversationService,
  WebRouteDefinition,
  WebRouteMethod,
} from "@brains/plugins";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { join } from "path";
import { mkdir, writeFile } from "fs/promises";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";

type ChatContext = Parameters<IAgentService["chat"]>[2];
export type AgentResponse = Awaited<ReturnType<IAgentService["chat"]>>;
export type Conversation = NonNullable<
  Awaited<ReturnType<IConversationService["getConversation"]>>
>;
export type Message = Awaited<
  ReturnType<IConversationService["getMessages"]>
>[number];
export type JobStatus = Awaited<
  ReturnType<ReturnType<PluginTestHarness["getMockShell"]>["jobs"]["getStatus"]>
>;

/** Conversation ids as the clients make them: Studio's Chat, a remote agent. */
export const CHAT_ID = "web-7d9f4c1e-2b6a-4e8d-9c3f-5a1b8e7d6c4f";
export const REMOTE_CHAT_ID = "4b8e1d2c-9f3a-4c7b-8a5d-6e2f1c0b9d8a";

interface AgentChatCall {
  message: string;
  conversationId: string;
  context: ChatContext | undefined;
}

interface AgentConfirmCall {
  conversationId: string;
  confirmed: boolean;
  approvalId: string | undefined;
  context: ChatContext;
}

export function makeJobStatus(
  jobId: string,
  status: "pending" | "processing" | "completed" | "failed",
  lastError: string | null = null,
): NonNullable<JobStatus> {
  return {
    id: jobId,
    type: "document_generate",
    data: "{}",
    status,
    source: "test",
    priority: 0,
    retryCount: 0,
    maxRetries: 3,
    lastError,
    lastErrorPublic:
      lastError === null
        ? null
        : { code: "handler_failed", message: "The operation failed" },
    createdAt: Date.now(),
    scheduledFor: Date.now(),
    startedAt: status === "pending" ? null : Date.now(),
    completedAt:
      status === "completed" || status === "failed" ? Date.now() : null,
    attemptId: status === "pending" ? null : `attempt-${jobId}`,
    workerSlotId: status === "pending" ? null : "worker-a",
    workerSessionId: status === "pending" ? null : "session-a",
    leaseExpiresAt: status === "pending" ? null : Date.now() + 30_000,
    attemptHeartbeatAt: status === "pending" ? null : Date.now(),
    runtimeUpdatedAt: status === "pending" ? null : Date.now(),
    progress: null,
    metadata: {
      operationType: "content_operations",
      rootJobId: jobId,
    },
    result: null,
  };
}

export function createSpyAgentService(
  chatResponse: AgentResponse = {
    text: "Mock agent response",
    usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
  },
  confirmResponse: AgentResponse = {
    text: "Action confirmed.",
    usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
  },
): IAgentService & {
  readonly chatCalls: ReadonlyArray<AgentChatCall>;
  readonly confirmCalls: ReadonlyArray<AgentConfirmCall>;
} {
  const calls: AgentChatCall[] = [];
  const confirmCalls: AgentConfirmCall[] = [];
  return {
    get chatCalls(): ReadonlyArray<AgentChatCall> {
      return calls;
    },
    get confirmCalls(): ReadonlyArray<AgentConfirmCall> {
      return confirmCalls;
    },
    chat: async (
      message: string,
      conversationId: string,
      context?: ChatContext,
    ): Promise<AgentResponse> => {
      calls.push({ message, conversationId, context });
      return chatResponse;
    },
    confirmPendingAction: async (
      conversationId: string,
      confirmed: boolean,
      approvalId: string,
      context: ChatContext,
    ): Promise<AgentResponse> => {
      confirmCalls.push({ conversationId, confirmed, approvalId, context });
      return confirmResponse;
    },
    invalidateAgent: (): void => {},
  };
}

export function makeConversation(
  id: string,
  interfaceType: string,
  overrides: Partial<Conversation> = {},
): Conversation {
  return {
    id,
    sessionId: id,
    interfaceType,
    channelId: id,
    personId: null,
    started: "2026-05-24T00:00:00.000Z",
    lastActive: "2026-05-24T00:01:00.000Z",
    created: "2026-05-24T00:00:00.000Z",
    updated: "2026-05-24T00:01:00.000Z",
    metadata: JSON.stringify({ channelName: "Web Chat" }),
    ...overrides,
  };
}

export function makeMessage(
  id: string,
  conversationId: string,
  role: Message["role"],
  content: string,
  metadata: Message["metadata"] = null,
): Message {
  return {
    id,
    conversationId,
    role,
    content,
    timestamp: "2026-05-24T00:00:30.000Z",
    metadata,
  };
}

export function makeFixedConversationService(input: {
  conversations: Conversation[];
  messagesByConversation: Record<string, Message[]>;
  startConversation?: IConversationService["startConversation"];
  addMessage?: IConversationService["addMessage"];
  updateConversationMetadata?: (request: {
    conversationId: string;
    metadata: Record<string, unknown>;
  }) => Promise<boolean>;
  deleteConversation?: (conversationId: string) => Promise<boolean>;
}): IConversationService {
  return {
    startConversation:
      input.startConversation ?? (async (): Promise<string> => "web-session"),
    addMessage: input.addMessage ?? (async (): Promise<void> => {}),
    getConversation: async (conversationId: string) =>
      input.conversations.find((c) => c.id === conversationId) ?? null,
    listConversations: async (options) =>
      input.conversations
        .filter((c) => {
          const metadata = coerceConversationMetadata(c.metadata);
          const query = options?.query?.toLowerCase() ?? "";
          return (
            (options?.interfaceType === undefined ||
              c.interfaceType === options.interfaceType) &&
            (options?.personId === undefined ||
              c.personId === options.personId) &&
            (options?.reader === undefined ||
              (c.personId === null
                ? options.reader.unowned
                : c.personId === options.reader.personId)) &&
            (options?.archived === undefined ||
              (typeof metadata["archivedAt"] === "string") ===
                options.archived) &&
            (!query ||
              String(metadata["title"] ?? "")
                .toLowerCase()
                .includes(query) ||
              (input.messagesByConversation[c.id] ?? []).some((message) =>
                message.content.toLowerCase().includes(query),
              ))
          );
        })
        .slice(
          options?.offset ?? 0,
          (options?.offset ?? 0) +
            (options?.limit ?? input.conversations.length),
        ),
    searchConversations: async () => [],
    getMessages: async (conversationId: string) =>
      input.messagesByConversation[conversationId] ?? [],
    countMessages: async (conversationId: string) =>
      (input.messagesByConversation[conversationId] ?? []).length,
    updateConversationMetadata:
      input.updateConversationMetadata ?? (async (): Promise<boolean> => true),
    forgetMessages: async (): Promise<number> => 0,
    deleteConversation:
      input.deleteConversation ?? (async (): Promise<boolean> => true),
    deleteExpiredGuestConversations: async (): Promise<number> => 0,
    close: (): void => {},
  };
}

export function adminPlugin(): WebChatPlugin {
  return createWebChatPlugin({}, { resolveAuthSession: async () => true });
}

export function trustedPlugin(): WebChatPlugin {
  return createWebChatPlugin(
    {},
    { resolvePermissionLevel: async () => "trusted" },
  );
}

export function trustedPrincipal(
  overrides: Partial<AuthPrincipal> = {},
): AuthPrincipal {
  return {
    userId: "usr_collaborator",
    personId: "prsn_collaborator",
    displayName: "Collaborator",
    role: "trusted",
    status: "active",
    permissionLevel: "trusted",
    canonicalId: "user:collaborator",
    isAnchor: false,
    ...overrides,
  };
}

export function trustedAuthPlugin(): WebChatPlugin {
  return createWebChatPlugin(
    {},
    { resolveAuthPrincipal: async () => trustedPrincipal() },
  );
}

export function textDataUrl(content: string): string {
  return `data:text/plain;base64,${Buffer.from(content, "utf8").toString("base64")}`;
}

export function pngBytes(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(8));
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

/** A stored upload as the shared store keeps it, written without its policy. */
export async function seedStoredUpload(input: {
  filename: string;
  mediaType: string;
  content: Uint8Array;
}): Promise<string> {
  const id = `upload-${crypto.randomUUID()}`;
  const dir = join("/tmp/mock-shell-test-data", "upload", "uploads", id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "content"), input.content);
  await writeFile(
    join(dir, "metadata.json"),
    JSON.stringify({
      id,
      ref: { kind: "upload", id },
      filename: input.filename,
      mediaType: input.mediaType,
      sizeBytes: input.content.byteLength,
      createdAt: new Date().toISOString(),
    }),
  );
  return id;
}

export function pngDataUrl(
  bytes: Uint8Array<ArrayBuffer> = pngBytes(),
): string {
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

export function getRoute(
  plugin: WebChatPlugin,
  path: string,
  method: WebRouteMethod,
): WebRouteDefinition | undefined {
  const route = plugin
    .getWebRoutes()
    .find(
      (candidate) => candidate.path === path && candidate.method === method,
    );
  if (!route) {
    throw new Error(`Missing ${method} ${path} route`);
  }
  return route;
}

export function requireRoute(
  plugin: WebChatPlugin,
  path: string,
  method: WebRouteMethod,
): WebRouteDefinition {
  const route = getRoute(plugin, path, method);
  if (!route) throw new Error(`Missing ${method} ${path} route`);
  return route;
}

export function createWebChatHarness(): PluginTestHarness<WebChatPlugin> {
  const harness = createPluginHarness<WebChatPlugin>();
  const conversations: Conversation[] = [];
  harness.getMockShell().setConversationService(
    makeFixedConversationService({
      conversations,
      messagesByConversation: {},
      startConversation: async (request): Promise<string> => {
        if (!conversations.some((item) => item.id === request.sessionId)) {
          conversations.push(
            makeConversation(request.sessionId, request.interfaceType, {
              channelId: request.channelId,
              personId: request.personId ?? null,
              metadata: JSON.stringify(request.metadata),
            }),
          );
        }
        return request.sessionId;
      },
    }),
  );
  return harness;
}
