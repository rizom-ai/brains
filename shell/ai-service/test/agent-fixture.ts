import { createMockMCPService } from "@brains/mcp-service/test";
import { expect, mock, type Mock } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";
import { AgentService } from "../src/agent-service";
import type { AgentResponse } from "../src";
import { createSilentLogger } from "@brains/test-utils";
import type { IMCPService } from "@brains/mcp-service";
import type {
  IBrainCharacterService,
  IAnchorProfileService,
  AnchorProfile,
} from "@brains/identity-service";
import type { IConversationService } from "@brains/conversation-service";
import type {
  AgentConfig,
  BrainAgent,
  BrainAgentResult,
  ChatAttachment,
} from "../src/agent-types";
import type { BrainAgentConfig, BrainCallOptions } from "../src/brain-agent";
import type { ModelMessage } from "ai";

export function delay(ms: number): Promise<void> {
  return Bun.sleep(ms);
}

/** The `conversationActorIdleTtlMs` every eviction test below configures. */
export const IDLE_ACTOR_TTL_MS = 5;

/**
 * Sleeps well past the idle TTL so an eviction sweep would have run if it were
 * going to. Only for asserting an actor is *still* there: there is no event to
 * wait for when the expected outcome is that nothing happens.
 */
export function pastIdleActorTtl(): Promise<void> {
  return delay(IDLE_ACTOR_TTL_MS * 5);
}

/**
 * Gives every already-scheduled continuation room to run, then lets the caller
 * assert it did not run. Same reason as above — this is the one case `waitUntil`
 * cannot express, so it stays a sleep but says so.
 */
export function withoutStartingQueuedWork(): Promise<void> {
  return delay(10);
}

export function expectNoSystemMessages(messages: ModelMessage[]): void {
  expect(messages.some((message) => message.role === "system")).toBe(false);
}

export function createUploadAttachmentResolver(
  records: Record<string, { filename: string; mediaType: string }>,
): (
  source: NonNullable<ChatAttachment["source"]>,
) => Promise<ChatAttachment | null> {
  return mock(async (source) => {
    const record = records[source.id];
    if (!record) return null;
    return {
      kind: "file" as const,
      filename: record.filename,
      mediaType: record.mediaType,
      data: new Uint8Array([1, 2, 3, 4]),
      sizeBytes: 4,
      source,
    };
  });
}

export function getConversationActorCount(service: AgentService): number {
  return service.getConversationActors().size;
}

export function getConversationActorAttachments(
  service: AgentService,
  conversationId: string,
): unknown {
  const actor = service.getConversationActors().peek(conversationId);
  if (!actor) {
    throw new Error(`Expected actor for conversation ${conversationId}`);
  }
  return actor.getSnapshot().context.attachments;
}

// Mock BrainCharacterService
const createMockCharacterService = (): IBrainCharacterService => ({
  getCharacter: mock(() => ({
    name: "Test Brain",
    role: "Test assistant",
    purpose: "Help with testing",
    values: ["accuracy", "helpfulness"],
  })),
});

// Mock ConversationService
const createMockConversationService = (): IConversationService => ({
  startConversation: mock(() => Promise.resolve("test-conversation-id")),
  addMessage: mock(() => Promise.resolve()),
  getMessages: mock(() => Promise.resolve([])),
  countMessages: mock(() => Promise.resolve(0)),
  getConversation: mock(() => Promise.resolve(null)),
  listConversations: mock(() => Promise.resolve([])),
  searchConversations: mock(() => Promise.resolve([])),
  updateConversationMetadata: mock(() => Promise.resolve(false)),
  forgetMessages: mock(() => Promise.resolve(0)),
  deleteConversation: mock(() => Promise.resolve(false)),
  deleteExpiredGuestConversations: mock(() => Promise.resolve(0)),
  close: mock(() => {}),
});

export function approvalIdOf(response: AgentResponse, index = 0): string {
  return expectDefined(
    response.pendingConfirmations?.[index],
    "pending approval",
  ).id;
}

export const adminConfirmationContext = {
  userPermissionLevel: "admin",
  interfaceType: "evaluation",
} as const;

/** A fresh model, tool registry and conversation store for each test. */
export class AgentFixture {
  readonly logger: ReturnType<typeof createSilentLogger> = createSilentLogger();
  readonly mcp: IMCPService = createMockMCPService();
  readonly conversations: IConversationService =
    createMockConversationService();
  readonly character: IBrainCharacterService = createMockCharacterService();
  readonly profile: IAnchorProfileService = {
    getProfile: (): AnchorProfile => ({
      name: "Test Anchor",
      description: "Test",
    }),
  };
  result: BrainAgentResult = {
    text: "I found some results for you.",
    steps: [],
    usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
  };
  readonly generate: Mock<
    (params: {
      messages: ModelMessage[];
      options: BrainCallOptions;
      abortSignal?: AbortSignal;
    }) => Promise<BrainAgentResult>
  > = mock(async () => this.result);
  private readonly agent: BrainAgent = { generate: this.generate };
  readonly factory: Mock<(config: BrainAgentConfig) => BrainAgent> = mock(
    (_config: BrainAgentConfig): BrainAgent => this.agent,
  );

  create(config: Omit<AgentConfig, "agentFactory"> = {}): AgentService {
    return AgentService.createFresh(
      this.mcp,
      this.conversations,
      this.character,
      this.profile,
      this.logger,
      { agentFactory: this.factory, ...config },
    );
  }

  proposeDeletion(
    text = "Are you sure you want to delete this note?",
    summary = "Delete note 'Meeting Notes'?",
    preview?: string,
  ): void {
    this.result = {
      text,
      steps: [
        {
          toolCalls: [
            {
              toolCallId: "call-1",
              toolName: "delete_note",
              input: { noteId: "123" },
            },
          ],
          toolResults: [
            {
              toolCallId: "call-1",
              toolName: "delete_note",
              output: {
                needsConfirmation: true,
                toolName: "delete_note",
                summary,
                ...(preview !== undefined ? { preview } : {}),
                args: { noteId: "123" },
              },
            },
          ],
        },
      ],
      usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
    };
  }
}
