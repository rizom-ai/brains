import { createMockMCPService } from "@brains/mcp-service/test";
import { describe, expect, it, beforeEach, mock, afterEach } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";
import { deferred } from "@brains/utils/deferred";
import { setImmediate as nextTurn } from "node:timers/promises";
import { AgentService } from "../src/agent-service";
import { AIProviderDeclinedError } from "../src/errors";
import type { AgentResponse } from "../src";
import type { AgentConfig, ChatContext } from "../src/agent-types";
import {
  createMockLogger,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import {
  agentTurnFailedMessage,
  approvedActionFailedMessage,
  parseAgentResponse,
  StaysHereRefusal,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { MCPService, type IMCPService, type Tool } from "@brains/mcp-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import type {
  IBrainCharacterService,
  IAnchorProfileService,
  AnchorProfile,
} from "@brains/identity-service";
import type {
  ConversationMessageActor,
  IConversationService,
  Message,
} from "@brains/conversation-service";
import type {
  BrainAgent,
  BrainAgentResult,
  ChatAttachment,
} from "../src/agent-types";
import type { BrainAgentConfig, BrainCallOptions } from "../src/brain-agent";
import type { ModelMessage } from "ai";

// Mock return value for agent.generate
let mockAgentGenerateResult: BrainAgentResult = {
  text: "I found some results for you.",
  steps: [],
  usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
};

// Mock the agent's generate function
const mockGenerate = mock(
  async (_params: {
    messages: ModelMessage[];
    options: BrainCallOptions;
    abortSignal?: AbortSignal;
  }) => mockAgentGenerateResult,
);

// Mock agent factory - returns a mock agent with generate
const mockAgent: BrainAgent = { generate: mockGenerate };
const mockAgentFactory = mock(
  (_config: BrainAgentConfig): BrainAgent => mockAgent,
);

function delay(ms: number): Promise<void> {
  return Bun.sleep(ms);
}

/** The `conversationActorIdleTtlMs` every eviction test below configures. */
const IDLE_ACTOR_TTL_MS = 5;

/**
 * Sleeps well past the idle TTL so an eviction sweep would have run if it were
 * going to. Only for asserting an actor is *still* there: there is no event to
 * wait for when the expected outcome is that nothing happens.
 */
function pastIdleActorTtl(): Promise<void> {
  return delay(IDLE_ACTOR_TTL_MS * 5);
}

/**
 * Gives every already-scheduled continuation room to run, then lets the caller
 * assert it did not run. Same reason as above — this is the one case `waitUntil`
 * cannot express, so it stays a sleep but says so.
 */
function withoutStartingQueuedWork(): Promise<void> {
  return delay(10);
}

function expectNoSystemMessages(messages: ModelMessage[]): void {
  expect(messages.some((message) => message.role === "system")).toBe(false);
}

function createUploadAttachmentResolver(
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

function getConversationActorCount(service: AgentService): number {
  return service.getConversationActors().size;
}

function getConversationActorAttachments(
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

describe("AgentService", () => {
  let logger: ReturnType<typeof createSilentLogger>;
  let mockMCPService: IMCPService;
  let mockCharacterService: IBrainCharacterService;
  let mockProfileService: IAnchorProfileService;
  let mockConversationService: IConversationService;

  beforeEach(async () => {
    logger = createSilentLogger();
    mockMCPService = createMockMCPService();
    mockCharacterService = createMockCharacterService();
    mockProfileService = {
      getProfile: (): AnchorProfile => ({
        name: "Test Anchor",
        description: "Test",
      }),
    };
    mockConversationService = createMockConversationService();

    mockAgentGenerateResult = {
      text: "I found some results for you.",
      steps: [],
      usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
    };
    mockGenerate.mockImplementation(
      async (_params: {
        messages: ModelMessage[];
        options: BrainCallOptions;
        abortSignal?: AbortSignal;
      }) => mockAgentGenerateResult,
    );
    mockGenerate.mockClear();
    mockAgentFactory.mockClear();
  });

  afterEach(async () => {});

  describe("chat", () => {
    it("should send message to agent and return response", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Hello, how are you?",
        "test-conversation",
      );

      expect(response.text).toBe("I found some results for you.");
      expect(response.usage.totalTokens).toBe(150);
      expect(response.pendingConfirmations).toBeUndefined();
      expect(response.cards).toBeUndefined();
      expect(mockGenerate).toHaveBeenCalled();
    });

    it("serializes concurrent messages in the same conversation and returns each caller its own response", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      mockGenerate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
        }
        return {
          text: `response-${turn}`,
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => mockGenerate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");

      await withoutStartingQueuedWork();
      expect(mockGenerate).toHaveBeenCalledTimes(1);

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe("response-1");
      expect(secondResponse.text).toBe("response-2");
      expect(mockGenerate).toHaveBeenCalledTimes(2);
    });

    it("cancels an active turn with the original abort reason", async () => {
      let modelSignal: AbortSignal | undefined;
      mockGenerate.mockImplementation(
        async (params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
          abortSignal?: AbortSignal;
        }) => {
          modelSignal = params.abortSignal;
          return new Promise<BrainAgentResult>((_resolve, reject) => {
            params.abortSignal?.addEventListener(
              "abort",
              () => reject(params.abortSignal?.reason),
              { once: true },
            );
          });
        },
      );
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const controller = new AbortController();
      const abortReason = new Error("caller disconnected");
      const turn = service.chat(
        "hello",
        "test-conversation",
        undefined,
        controller.signal,
      );
      await waitUntil(
        () => modelSignal !== undefined,
        "the model call to expose its abort signal",
      );
      // Captured into a const because narrowing a closure-assigned `let` does
      // not survive the awaits between here and the assertion.
      const capturedSignal = modelSignal;
      if (!capturedSignal) throw new Error("model signal was never captured");

      controller.abort(abortReason);

      let receivedError: unknown;
      try {
        await turn;
      } catch (error) {
        receivedError = error;
      }
      expect(receivedError).toBe(abortReason);
      expect(capturedSignal.aborted).toBe(true);
      await service.shutdown();
    });

    it("removes a cancelled queued turn without releasing serialization early", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      mockGenerate.mockImplementation(async () => {
        await firstTurnGate;
        return mockAgentGenerateResult;
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => mockGenerate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const controller = new AbortController();
      const abortReason = new Error("queued request cancelled");
      const second = service.chat(
        "second",
        "test-conversation",
        undefined,
        controller.signal,
      );

      controller.abort(abortReason);
      let receivedError: unknown;
      try {
        await second;
      } catch (error) {
        receivedError = error;
      }
      expect(receivedError).toBe(abortReason);
      expect(mockGenerate).toHaveBeenCalledTimes(1);

      releaseFirst();
      await first;
      await withoutStartingQueuedWork();
      expect(mockGenerate).toHaveBeenCalledTimes(1);
      await service.shutdown();
    });

    it("terminally cancels active and queued turns during shutdown", async () => {
      let modelSignal: AbortSignal | undefined;
      mockGenerate.mockImplementation(
        async (params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
          abortSignal?: AbortSignal;
        }) => {
          modelSignal = params.abortSignal;
          return new Promise<BrainAgentResult>((_resolve, reject) => {
            params.abortSignal?.addEventListener(
              "abort",
              () => reject(params.abortSignal?.reason),
              { once: true },
            );
          });
        },
      );
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const active = service
        .chat("first", "test-conversation")
        .catch((error: unknown) => error);
      await waitUntil(
        () => modelSignal !== undefined,
        "the model call to expose its abort signal",
      );
      // Captured into a const because narrowing a closure-assigned `let` does
      // not survive the awaits between here and the assertion.
      const capturedSignal = modelSignal;
      if (!capturedSignal) throw new Error("model signal was never captured");
      const queued = service
        .chat("second", "test-conversation")
        .catch((error: unknown) => error);

      const shuttingDown = service.shutdown();
      expect(service.shutdown()).toBe(shuttingDown);
      const activeError = await active;
      const queuedError = await queued;
      await shuttingDown;

      expect(activeError).toBe(queuedError);
      expect(activeError).toEqual(
        new Error("Agent service has been shut down"),
      );
      expect(capturedSignal.aborted).toBe(true);
      expect(mockGenerate).toHaveBeenCalledTimes(1);
      expect(
        await service
          .chat("after", "test-conversation")
          .catch((error: unknown) => error),
      ).toBe(activeError);
    });

    it("drains a cancellation-ignoring model call before shutdown settles", async () => {
      const entered = deferred();
      const release = deferred();
      const addMessage = mock(mockConversationService.addMessage);
      mockConversationService.addMessage = addMessage;
      let modelSignal: AbortSignal | undefined;
      mockGenerate.mockImplementation(async (params) => {
        modelSignal = params.abortSignal;
        entered.resolve();
        await release.promise;
        return mockAgentGenerateResult;
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const turn = service
        .chat("hello", "test-conversation")
        .catch((error: unknown) => error);
      await entered.promise;
      const messagesBeforeShutdown = addMessage.mock.calls.length;
      const shuttingDown = service.shutdown();
      let settled = false;
      const observedShutdown = shuttingDown.then(() => {
        settled = true;
      });
      try {
        expect(service.shutdown()).toBe(shuttingDown);
        const error = await turn;
        expect(error).toEqual(new Error("Agent service has been shut down"));
        await nextTurn();
        expect(modelSignal?.aborted).toBe(true);
        expect(settled).toBe(false);
      } finally {
        release.resolve();
        await Promise.allSettled([turn, observedShutdown]);
      }
      expect(settled).toBe(true);
      expect(addMessage.mock.calls.length).toBe(messagesBeforeShutdown);
    });

    it("rejects messages beyond the bounded per-conversation queue", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      mockGenerate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
        }
        return {
          text: `response-${turn}`,
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const accepted = Array.from({ length: 10 }, (_, index) =>
        service.chat(`message-${index + 1}`, "test-conversation"),
      );
      let overflowError: unknown;
      try {
        await service.chat("overflow", "test-conversation");
      } catch (error) {
        overflowError = error;
      }
      expect(overflowError).toBeInstanceOf(Error);
      if (!(overflowError instanceof Error)) {
        throw new Error("Expected overflow to throw an Error");
      }
      expect(overflowError.message).toContain("Conversation is busy");

      releaseFirst();
      const responses = await Promise.all(accepted);

      expect(responses.map((response) => response.text)).toEqual(
        Array.from({ length: 10 }, (_, index) => `response-${index + 1}`),
      );
      expect(mockGenerate).toHaveBeenCalledTimes(10);
    });

    it("should return a warming response without calling the model when the semantic index is not ready", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          indexReadiness: { isIndexReady: () => false },
        },
      );

      const response = await service.chat(
        "What do you know about me?",
        "test-conversation",
      );

      expect(response.text).toContain("knowledge base ready");
      expect(response.error).toBeUndefined();
      expect(response.usage.totalTokens).toBe(0);
      // Studio keeps the question for another try only when the turn failed.
      const studio = await service.chat("What comes first?", "studio-chat", {
        interfaceType: "web-chat",
      });
      expect(studio.error).toContain("knowledge base ready");
      const peer = await service.chat("Check this claim", "peer-conversation", {
        interfaceType: "a2a",
      });
      expect(peer).toMatchObject({
        text: response.text,
        error: response.text,
        usage: { totalTokens: 0 },
      });
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it("should include user message in messages array", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Search for notes", "test-conversation");

      expect(mockGenerate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            { role: "user", content: "Search for notes" },
          ]),
        }),
      );
    });

    it("should load conversation history from ConversationService", async () => {
      // Mock existing messages in conversation
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg1",
            conversationId: "test-conversation",
            role: "user",
            content: "Previous message",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
          {
            id: "msg2",
            conversationId: "test-conversation",
            role: "assistant",
            content: "Previous response",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
        ]),
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("New message", "test-conversation");

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;

      // The request checks read a short answer beside what it replied to.
      expect(callArgs.options).toMatchObject({
        userText: "New message",
        precedingMessage: "Previous response",
      });

      // Should include history plus new message
      expect(messages.length).toBe(3);
      expect(messages[0]).toEqual(
        expect.objectContaining({ content: "Previous message" }),
      );
      expect(messages[2]).toEqual(
        expect.objectContaining({
          content: expect.stringContaining("New message"),
        }),
      );
    });

    it("filters higher-permission history before a lower-permission model turn", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "admin-user",
            conversationId: "shared-conversation",
            role: "user",
            content: "Show the restricted note",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "admin" }),
          },
          {
            id: "admin-assistant",
            conversationId: "shared-conversation",
            role: "assistant",
            content: "restricted phrase",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "admin" }),
          },
          {
            id: "public-assistant",
            conversationId: "shared-conversation",
            role: "assistant",
            content: "public context",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
        ]),
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("What happened?", "shared-conversation", {
        userPermissionLevel: "public",
        interfaceType: "evaluation",
      });

      const serializedMessages = JSON.stringify(
        mockGenerate.mock.calls[0]?.[0].messages,
      );
      expect(serializedMessages).toContain("public context");
      expect(serializedMessages).not.toContain("restricted phrase");
      expect(serializedMessages).not.toContain("Show the restricted note");
      expect(mockConversationService.addMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          role: "user",
          metadata: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });

    it("injects stored entity memory metadata into the model turn without polluting visible history text", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg1",
            conversationId: "test-conversation",
            role: "assistant",
            content: "Queued image generation.",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              entityMemoryRefs: [
                {
                  entityType: "image",
                  entityId: "wild-robot",
                  operation: "created",
                  status: "generating",
                },
              ],
            }),
          },
        ]),
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Use that image", "test-conversation");

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.messages[0]).toEqual({
        role: "assistant",
        content: [
          {
            type: "text",
            text: "Queued image generation.\n\nInternal entity refs from previous assistant turns for follow-up resolution. These are typed runtime references, not visible user text. Use the canonical entityId when a follow-up refers to the same item (for example “it”, “that”, “that post”, “the draft”, “publish it”, or “a cover image to go with that”). Do not derive or rewrite IDs from titles; copy the exact entityId value from the matching ref. A ref with operation created and status generating/draft is already a valid target for follow-up operations such as cover-image generation; do not ask the user for its slug again.\n- entityType: image; entityId: wild-robot; operation: created; status: generating",
          },
        ],
      });
      expect(JSON.stringify(callArgs.messages[0])).not.toContain(
        "Entities affected this turn",
      );
    });

    it("adds native file attachments to the current model turn without mutating stored user text", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const imageBytes = new Uint8Array([137, 80, 78, 71]);

      await service.chat("Describe this image", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "robot.png",
            mediaType: "image/png",
            data: imageBytes,
            sizeBytes: imageBytes.byteLength,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- robot.png; upload id: "upload-123"; mediaType: image/png',
            ),
          },
          {
            type: "file",
            data: imageBytes,
            mediaType: "image/png",
            filename: "robot.png",
          },
        ],
      });
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "Describe this image",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "robot.png",
                mediaType: "image/png",
                sizeBytes: imageBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("hydrates prior upload refs into native file attachments after the upload-intent card", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "robot.png",
                  mediaType: "image/png",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-123" },
                },
              ],
            }),
          },
          {
            id: "msg-upload-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content: "I got `robot.png`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [
                {
                  kind: "actions",
                  id: "actions:upload-intent",
                  title: "Try next",
                  actions: [],
                },
              ],
            }),
          },
        ]),
      );
      const imageBytes = new Uint8Array([137, 80, 78, 71]);
      const uploadAttachmentResolver = mock(async () => ({
        kind: "file" as const,
        filename: "robot.png",
        mediaType: "image/png",
        data: imageBytes,
        sizeBytes: imageBytes.byteLength,
        source: { kind: "upload", id: "upload-123" },
      }));
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      await service.chat("describe the latest image", "test-conversation");

      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-123",
      });
      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- robot.png; upload id: "upload-123"; mediaType: image/png',
            ),
          },
          {
            type: "file",
            data: imageBytes,
            mediaType: "image/png",
            filename: "robot.png",
          },
        ],
      });
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "user",
          content: "describe the latest image",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "robot.png",
                mediaType: "image/png",
                sizeBytes: imageBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("hydrates a prior PDF upload even when a prior assistant response can be saved", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-image-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "flirty-robot.png",
                  mediaType: "image/png",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-image" },
                },
              ],
            }),
          },
          {
            id: "msg-image-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `flirty-robot.png`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [{ kind: "actions", id: "actions:upload-intent" }],
            }),
          },
          {
            id: "msg-image-description",
            conversationId: "test-conversation",
            role: "assistant",
            content: "It is a retro-futuristic robot illustration.",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
          {
            id: "msg-pdf-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "distributed-systems-primer.pdf",
                  mediaType: "application/pdf",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-pdf" },
                },
              ],
            }),
          },
          {
            id: "msg-pdf-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `distributed-systems-primer.pdf`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [{ kind: "actions", id: "actions:upload-intent" }],
            }),
          },
        ]),
      );
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
      const uploadAttachmentResolver = mock(async (source) => {
        if (source.id !== "upload-pdf") return null;
        return {
          kind: "file" as const,
          filename: "distributed-systems-primer.pdf",
          mediaType: "application/pdf",
          data: pdfBytes,
          sizeBytes: pdfBytes.byteLength,
          source,
        };
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      await service.chat("Summarize the uploaded PDF.", "test-conversation");

      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-pdf",
      });
      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- distributed-systems-primer.pdf; upload id: "upload-pdf"; mediaType: application/pdf',
            ),
          },
          {
            type: "file",
            data: pdfBytes,
            mediaType: "application/pdf",
            filename: "distributed-systems-primer.pdf",
          },
        ],
      });
      expect(JSON.stringify(lastMessage)).toContain("prior-response");
    });

    it("keeps multiple pending prior upload refs model-visible without hydrating bytes", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "alpha.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-alpha" },
                },
                {
                  kind: "file",
                  filename: "beta.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-beta" },
                },
              ],
            }),
          },
          {
            id: "msg-upload-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `alpha.pdf`, `beta.png`. What would you like me to do with these files?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [
                {
                  kind: "actions",
                  id: "actions:upload-intent",
                  title: "Try next",
                  actions: [],
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-alpha": {
          filename: "alpha.pdf",
          mediaType: "application/pdf",
        },
        "upload-beta": {
          filename: "beta.png",
          mediaType: "image/png",
        },
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      await service.chat(
        "Can you generate a preview of the carousel for deck 'distributed-systems-primer'? Use the deck, not the uploaded files.",
        "test-conversation",
      );

      expect(uploadAttachmentResolver).toHaveBeenCalledTimes(2);
      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.content).toContain("Available upload refs");
      expect(lastMessage.content).toContain("upload-alpha");
      expect(lastMessage.content).toContain("upload-beta");
      expect(Array.isArray(lastMessage.content)).toBe(false);
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.not.objectContaining({
          metadata: expect.objectContaining({
            attachments: expect.any(Array),
          }),
        }),
      );
    });

    it("hides stale prior upload refs when runtime upload content is unavailable", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-stale-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "missing.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-missing" },
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({});
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      await service.chat("save it as a document", "test-conversation");

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options.enableCreateUpload).toBeUndefined();
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.content).not.toContain("Available upload refs");
      expect(lastMessage.content).not.toContain("upload-missing");
    });

    it("passes recent upload refs as candidates without service-level clarification", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-pdf-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "file_76007A31-ADF6-408A-93B4-46BCF8860AE1.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-pdf" },
                },
              ],
            }),
          },
          {
            id: "msg-image-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "IMG_8963.jpeg",
                  mediaType: "image/jpeg",
                  source: { kind: "upload", id: "upload-image" },
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-pdf": {
          filename: "file_76007A31-ADF6-408A-93B4-46BCF8860AE1.pdf",
          mediaType: "application/pdf",
        },
        "upload-image": {
          filename: "IMG_8963.jpeg",
          mediaType: "image/jpeg",
        },
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      const response = await service.chat(
        "Can you generate a preview of the innovation deck carousel for me?",
        "test-conversation",
      );

      expect(response.text).not.toContain("Which uploaded file should I use?");
      expect(mockGenerate).toHaveBeenCalledTimes(1);
      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options.enableCreateUpload).toBe(true);
      expect(callArgs.options).not.toHaveProperty(
        "enableCreateSourceAttachment",
      );
      expect(callArgs.options).not.toHaveProperty("disableDocumentGenerate");
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.role).toBe("user");
      expect(lastMessage.content).toContain(
        "Can you generate a preview of the innovation deck carousel for me?",
      );
      expect(lastMessage.content).toContain('id: "upload-pdf"');
      expect(lastMessage.content).toContain('id: "upload-image"');
    });

    it("does not derive tool availability from source wording", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat(
        "Save the distributed systems deck carousel as a PDF document",
        "test-conversation",
      );

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options).not.toHaveProperty(
        "enableCreateSourceAttachment",
      );
      expect(callArgs.options).not.toHaveProperty("disableDocumentGenerate");
    });

    it("lets the agent handle clarification replies instead of rewriting them", async () => {
      mockConversationService.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-first-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "first-robot.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-first" },
                },
              ],
            }),
          },
          {
            id: "msg-second-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "second-robot.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-second" },
                },
              ],
            }),
          },
          {
            id: "msg-request",
            conversationId: "test-conversation",
            role: "user",
            content: "save it as an image",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
          {
            id: "msg-clarify",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "Which uploaded file should I use? `first-robot.png`, `second-robot.png`",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-first": {
          filename: "first-robot.png",
          mediaType: "image/png",
        },
        "upload-second": {
          filename: "second-robot.png",
          mediaType: "image/png",
        },
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      await service.chat("the latest one", "test-conversation");

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.role).toBe("user");
      expect(lastMessage.content).toContain("the latest one");
      expect(lastMessage.content).toContain('id: "upload-first"');
      expect(lastMessage.content).toContain('id: "upload-second"');
    });

    it("asks for intent when the user submits only a native file attachment", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

      const response = await service.chat("", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "brief.pdf",
            mediaType: "application/pdf",
            data: pdfBytes,
            sizeBytes: pdfBytes.byteLength,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const expectedCards = [
        {
          kind: "actions" as const,
          id: "actions:upload-intent",
          title: "Try next",
          defaultOpen: true,
          actions: [
            {
              type: "prompt" as const,
              id: "summarize-pdf",
              label: "Summarize PDF",
              prompt: "Summarize the uploaded PDF.",
            },
            {
              type: "prompt" as const,
              id: "save-document",
              label: "Save document",
              prompt: "Save the uploaded PDF as a document.",
            },
          ],
        },
      ];
      expect(response).toEqual({
        text: "I got `brief.pdf`. What would you like me to do with it?",
        toolResults: [],
        cards: expectedCards,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });
      expect(mockGenerate).not.toHaveBeenCalled();
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "brief.pdf",
                mediaType: "application/pdf",
                sizeBytes: pdfBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          content: "I got `brief.pdf`. What would you like me to do with it?",
          metadata: expect.objectContaining({ cards: expectedCards }),
        }),
      );
    });

    it("offers image-specific actions for image-only uploads", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const imageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

      const response = await service.chat("", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "robot.png",
            mediaType: "image/png",
            data: imageBytes,
            sizeBytes: imageBytes.byteLength,
            source: { kind: "upload", id: "upload-image" },
          },
        ],
      });

      expect(response.cards).toEqual([
        {
          kind: "actions",
          id: "actions:upload-intent",
          title: "Try next",
          defaultOpen: true,
          actions: [
            {
              type: "prompt",
              id: "describe-image",
              label: "Describe image",
              prompt: "Describe the uploaded image.",
            },
            {
              type: "prompt",
              id: "save-image",
              label: "Save image",
              prompt: "Save the uploaded image.",
            },
          ],
        },
      ]);
    });

    it("adds native text attachments to the current model turn without mutating the stored user text", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Summarize this", "test-conversation", {
        attachments: [
          {
            kind: "text",
            filename: "durable-notes.md",
            mediaType: "text/markdown",
            content: "# Durable Notes",
            sizeBytes: 16,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const callArgs = expectDefined(
        mockGenerate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: expect.stringContaining(
          '- durable-notes.md; upload id: "upload-123"; mediaType: text/markdown',
        ),
      });
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "Summarize this",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "text",
                filename: "durable-notes.md",
                mediaType: "text/markdown",
                sizeBytes: 16,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("keeps transient Inbox attachment content out of conversation storage", async () => {
      const persistedMessages: Parameters<
        IConversationService["addMessage"]
      >[0][] = [];
      mockConversationService.addMessage = async (message): Promise<void> => {
        persistedMessages.push(message);
      };
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const sourceText =
        "Original synthetic mailbox body with private-source-marker.";

      await service.chat("Help me assess this", "test-conversation", {
        attachments: [
          {
            kind: "text",
            filename: "inbox-source.txt",
            mediaType: "text/plain",
            content: sourceText,
            sizeBytes: sourceText.length,
          },
        ],
      });

      expect(JSON.stringify(mockGenerate.mock.calls[0]?.[0])).toContain(
        sourceText,
      );
      const persistedUserMessage = persistedMessages[0];
      expect(persistedUserMessage).toEqual(
        expect.objectContaining({
          role: "user",
          content: "Help me assess this",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "text",
                filename: "inbox-source.txt",
                mediaType: "text/plain",
                sizeBytes: sourceText.length,
              },
            ],
          }),
        }),
      );
      expect(JSON.stringify(persistedUserMessage)).not.toContain(sourceText);
    });

    it("should save messages to ConversationService", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello", "test-conversation");

      // Should save user message and assistant response
      expect(mockConversationService.addMessage).toHaveBeenCalledTimes(2);
    });

    it("should persist chat actor and source metadata on conversation messages", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello from Mira", "test-conversation", {
        userPermissionLevel: "trusted",
        interfaceType: "discord",
        channelId: "thread-456",
        channelName: "Ops Guild",
        actor: {
          identity: { kind: "external", externalActorId: "discord:user-789" },
          interfaceType: "discord",
          role: "user",
          displayName: "Mira Ops",
          username: "mira",
        },
        source: {
          messageId: "message-123",
          channelId: "channel-123",
          threadId: "thread-456",
          metadata: {
            guildId: "guild-123",
            guildName: "Ops Guild",
          },
        },
      });

      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "Hello from Mira",
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: {
                kind: "external",
                externalActorId: "discord:user-789",
              },
              displayName: "Mira Ops",
            }),
            source: expect.objectContaining({
              messageId: "message-123",
              threadId: "thread-456",
            }),
          }),
        }),
      );

      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              role: "assistant",
              isBot: true,
            }),
          }),
        }),
      );
    });

    it("enriches user actor metadata with explicit canonical identity links", async () => {
      const enrichActor = mock(
        async (
          actor: ConversationMessageActor,
        ): Promise<ConversationMessageActor> =>
          actor.identity.kind === "external" &&
          actor.identity.externalActorId === "discord:user-789"
            ? {
                ...actor,
                identity: {
                  kind: "user",
                  userId: "usr_mira",
                  canonicalId: "person:mira",
                },
              }
            : actor,
      );
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          canonicalIdentityResolver: { enrichActor },
        },
      );

      await service.chat("Hello from Mira", "test-conversation", {
        interfaceType: "discord",
        actor: {
          identity: { kind: "external", externalActorId: "discord:user-789" },
          interfaceType: "discord",
          role: "user",
          displayName: "Mira Ops",
        },
      });

      expect(enrichActor).toHaveBeenCalledWith(
        expect.objectContaining({
          identity: {
            kind: "external",
            externalActorId: "discord:user-789",
          },
        }),
      );
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: {
                kind: "user",
                userId: "usr_mira",
                canonicalId: "person:mira",
              },
              displayName: "Mira Ops",
            }),
          }),
        }),
      );
      expect(mockGenerate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            actor: {
              kind: "user",
              userId: "usr_mira",
              canonicalId: "person:mira",
            },
            displayName: "Mira Ops",
          }),
        }),
      );
    });

    it("preserves the actor returned by enrichActor when no enrichment applies", async () => {
      const enrichActor = mock(
        async (
          actor: ConversationMessageActor,
        ): Promise<ConversationMessageActor> => actor,
      );
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          canonicalIdentityResolver: { enrichActor },
        },
      );

      await service.chat("Hello", "test-conversation", {
        actor: {
          identity: {
            kind: "user",
            userId: "usr_explicit",
            canonicalId: "person:explicit",
          },
          interfaceType: "discord",
          role: "user",
        },
      });

      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: {
                kind: "user",
                userId: "usr_explicit",
                canonicalId: "person:explicit",
              },
            }),
          }),
        }),
      );
    });

    it("leaves unlinked actors without canonical ids", async () => {
      const enrichActor = mock(
        async (
          actor: ConversationMessageActor,
        ): Promise<ConversationMessageActor> => actor,
      );
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          canonicalIdentityResolver: { enrichActor },
        },
      );

      await service.chat("Hello", "test-conversation", {
        actor: {
          identity: { kind: "external", externalActorId: "discord:user-789" },
          interfaceType: "discord",
          role: "user",
        },
      });

      expect(enrichActor).toHaveBeenCalledWith(
        expect.objectContaining({
          identity: {
            kind: "external",
            externalActorId: "discord:user-789",
          },
        }),
      );
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: {
                kind: "external",
                externalActorId: "discord:user-789",
              },
            }),
          }),
        }),
      );
    });

    it("uses configured brain actor id and character name for assistant metadata", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          assistantAgentId: "brain:relay",
        },
      );

      await service.chat("Hello", "test-conversation");

      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: { kind: "agent", agentId: "brain:relay" },
              interfaceType: "agent",
              role: "assistant",
              displayName: "Test Brain",
              isBot: true,
            }),
          }),
        }),
      );
    });

    it("keeps a stable assistant actor fallback when no brain actor id is configured", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello", "test-conversation");

      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          metadata: expect.objectContaining({
            actor: expect.objectContaining({
              identity: { kind: "agent", agentId: "brain:assistant" },
              displayName: "Test Brain",
            }),
          }),
        }),
      );
    });
  });

  describe("tools integration", () => {
    it("should create agent with MCP tools", async () => {
      const searchTool: Tool = {
        name: "search",
        description: "Search for content",
        inputSchema: { query: z.string() },
        handler: mock(async () => ({
          success: true as const,
          data: { results: [] },
          message: "No results",
        })),
      };

      mockMCPService.listTools = mock(() => [
        { pluginId: "test-plugin", tool: searchTool },
      ]);
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test-plugin", tool: searchTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Search for something", "test-conversation");

      // Verify agentFactory was called with tools
      const createCallArgs = mockAgentFactory.mock.calls[0]?.[0];
      const tools = createCallArgs?.tools ?? [];
      expect(tools.length).toBe(1);
      expect(tools[0]?.name).toBe("search");
    });

    it("does not pass direct-MCP-only tools to the agent factory", async () => {
      const realMCPService = MCPService.createFresh(
        createMockMessageBus(),
        logger,
      );
      realMCPService.registerTool("system", {
        name: "system_search",
        description: "Search for content",
        inputSchema: { query: z.string() },
        visibility: "public",
        handler: mock(async () => ({ success: true as const, data: [] })),
      });
      realMCPService.registerTool("mcp", {
        name: "chat",
        description: "Protocol chat adapter",
        inputSchema: { message: z.string() },
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: mock(async () => ({ success: true as const, data: "ok" })),
      });

      const service = AgentService.createFresh(
        realMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Search for something", "test-conversation");

      const createCallArgs = mockAgentFactory.mock.calls[0]?.[0];
      expect(createCallArgs?.tools.map((tool) => tool.name)).toEqual([
        "system_search",
      ]);
    });
  });

  describe("permission-based tool filtering", () => {
    it("should filter tools based on userPermissionLevel", async () => {
      const publicTool: Tool = {
        name: "public_search",
        description: "Public search tool",
        inputSchema: { query: z.string() },
        visibility: "public",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };

      const adminTool: Tool = {
        name: "admin_delete",
        description: "Admin delete tool",
        inputSchema: { id: z.string() },
        visibility: "admin",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };

      // Mock listAgentToolsForPermissionLevel to return filtered tools
      mockMCPService.listAgentToolsForPermissionLevel = mock(
        (level: string) => {
          if (level === "public") {
            return [{ pluginId: "test", tool: publicTool }];
          }
          return [
            { pluginId: "test", tool: publicTool },
            { pluginId: "test", tool: adminTool },
          ];
        },
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      // Chat as public user
      await service.chat("Search for something", "test-conversation", {
        userPermissionLevel: "public",
      });

      // Verify options passed to agent.generate
      expect(mockGenerate).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });

    it("should default to public permission level if not specified", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello", "test-conversation");

      expect(mockGenerate).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });
  });

  describe("agent context retrieval", () => {
    it("passes retrieved context through agent instructions with provenance", async () => {
      const agentContextProvider = mock(async () => [
        {
          id: "summary-1",
          source: "conversation-memory",
          title: "summary from #relay-team",
          content: "The team decided to use explicit memory retrieval.",
          provenance: {
            entityType: "summary",
            conversationId: "relay-conv",
            spaceId: "mcp:relay-team",
          },
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, agentContextProvider },
      );

      await service.chat("What did we decide?", "relay-conv", {
        interfaceType: "mcp",
        channelId: "relay-team",
        channelName: "Relay Team",
        userPermissionLevel: "trusted",
      });

      expect(agentContextProvider).toHaveBeenCalledWith({
        conversationId: "relay-conv",
        message: "What did we decide?",
        interfaceType: "mcp",
        channelId: "relay-team",
        channelName: "Relay Team",
        userPermissionLevel: "trusted",
      });

      const generateInput = mockGenerate.mock.calls[0]?.[0];
      const messages = generateInput?.messages ?? [];
      expectNoSystemMessages(messages);
      expect(generateInput?.options.agentContextInstructions).toContain(
        "The team decided to use explicit memory retrieval.",
      );
      expect(generateInput?.options.agentContextInstructions).toContain(
        "conversationId=relay-conv",
      );
      expect(generateInput?.options.agentContextInstructions).toContain(
        "spaceId=mcp:relay-team",
      );
    });

    it("returns retrieved context as source citation cards", async () => {
      const agentContextProvider = mock(async () => [
        {
          id: "summary-1",
          source: "conversation-memory",
          title: "summary from #relay-team",
          content: "The team decided to use explicit memory retrieval.",
          provenance: {
            entityType: "summary",
            entityId: "summary-1",
            conversationId: "relay-conv",
          },
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, agentContextProvider },
      );

      const response = await service.chat("What did we decide?", "relay-conv");

      expect(response.cards).toEqual([
        {
          kind: "sources",
          id: "sources:agent-context",
          title: "Retrieved context",
          sources: [
            {
              id: "summary-1",
              title: "summary from #relay-team",
              source: "conversation-memory",
              entityType: "summary",
              entityId: "summary-1",
              excerpt: "The team decided to use explicit memory retrieval.",
              provenance: {
                entityType: "summary",
                entityId: "summary-1",
                conversationId: "relay-conv",
              },
            },
          ],
        },
      ]);
    });

    it("tells the agent when the context provider returns no relevant memory", async () => {
      const agentContextProvider = mock(async () => []);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, agentContextProvider },
      );

      await service.chat("What memory is available?", "empty-context", {
        interfaceType: "mcp",
        channelId: "empty-space",
        userPermissionLevel: "trusted",
      });

      const generateInput = mockGenerate.mock.calls[0]?.[0];
      const messages = generateInput?.messages ?? [];
      expectNoSystemMessages(messages);
      expect(generateInput?.options.agentContextInstructions).toContain(
        "No relevant conversation memory was retrieved for this turn.",
      );
    });
  });

  describe("error handling", () => {
    it("should handle agent errors gracefully", async () => {
      mockGenerate.mockImplementationOnce(() =>
        Promise.reject(new Error("Agent error")),
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat("Hello", "test-conversation");
      expect(response.text).toBe(agentTurnFailedMessage);
      expect(response.error).toBe(agentTurnFailedMessage);
    });

    it.each(["public", "trusted", "admin"] as const)(
      "tells a %s sender in a room only that the turn failed, and logs why once",
      async (userPermissionLevel) => {
        const failure = new Error(
          "Failed after 3 attempts. Last error: Rate limit reached for gpt-x in organization org-SECRET123",
        );
        mockGenerate.mockImplementationOnce(() => Promise.reject(failure));
        const logged = createMockLogger();
        const service = AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logged,
          { agentFactory: mockAgentFactory },
        );

        const response = await service.chat("Hello", "matrix:room1", {
          interfaceType: "matrix",
          channelId: "room1",
          userPermissionLevel,
          source: { messageId: "message-1" },
        });

        expect(response.text).toBe(agentTurnFailedMessage);
        // The cause is beside the answer for operator tools such as the
        // evaluations; what every interface reads of it has no such field.
        expect(response.failureCause).toBe(failure.message);
        expect(JSON.stringify(parseAgentResponse(response))).not.toMatch(
          /org-SECRET|gpt-x|Rate/,
        );
        expect(logged.error).toHaveBeenCalledTimes(1);
        expect(logged.error).toHaveBeenCalledWith("Agent turn failed", {
          conversationId: "matrix:room1",
          interfaceType: "matrix",
          messageId: "message-1",
          error: failure,
        });
      },
    );

    it("keeps failed-turn uploads available to the next agent call", async () => {
      const storedMessages: Message[] = [];
      mockConversationService.addMessage = mock(async (request) => {
        storedMessages.push({
          id: `msg-${storedMessages.length + 1}`,
          conversationId: request.conversationId,
          role: request.role,
          content: request.content,
          timestamp: new Date().toISOString(),
          metadata: request.metadata ? JSON.stringify(request.metadata) : null,
        });
      });
      mockConversationService.getMessages = mock(async () => storedMessages);
      mockGenerate.mockImplementationOnce(() =>
        Promise.reject(new Error("Agent error")),
      );
      const pdfBytes = new Uint8Array([37, 80, 68, 70]);
      const uploadAttachmentResolver = mock(async () => ({
        kind: "file" as const,
        filename: "brief.pdf",
        mediaType: "application/pdf",
        data: pdfBytes,
        sizeBytes: pdfBytes.byteLength,
        source: { kind: "upload" as const, id: "upload-pdf" },
      }));
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, uploadAttachmentResolver },
      );

      const failedResponse = await service.chat(
        "Summarize this PDF",
        "test-conversation",
        {
          attachments: [
            {
              kind: "file",
              filename: "brief.pdf",
              mediaType: "application/pdf",
              data: pdfBytes,
              sizeBytes: pdfBytes.byteLength,
              source: { kind: "upload", id: "upload-pdf" },
            },
          ],
        },
      );
      await service.chat("try again", "test-conversation");

      expect(failedResponse.text).toBe(agentTurnFailedMessage);
      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-pdf",
      });
      const retryGenerateInput = mockGenerate.mock.calls[1]?.[0];
      expect(retryGenerateInput?.messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- brief.pdf; upload id: "upload-pdf"; mediaType: application/pdf',
            ),
          },
          {
            type: "file",
            data: pdfBytes,
            mediaType: "application/pdf",
            filename: "brief.pdf",
          },
        ],
      });
    });

    it("keeps agent diagnostics out of both fields of a failed peer turn", async () => {
      mockGenerate.mockImplementation(async () => {
        throw new Error("private runtime details");
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const response = await service.chat("hello", "peer-failure", {
        interfaceType: "a2a",
      });
      expect(response.text).toContain("could not answer");
      expect(response.error).toBe(response.text);
      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "private runtime details",
      );
    });

    it("tells the user plainly when the AI provider declined the turn", async () => {
      mockGenerate.mockImplementation(async () => {
        throw new AIProviderDeclinedError(new Error("flagged"));
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat("hello", "test-conversation");

      const declined =
        "The AI provider declined this request. Try rephrasing your message.";
      expect(response.text).toBe(declined);
      expect(response.error).toBe(declined);
    });

    it("reports a refusal after a tool ran as an error, not as an answer", async () => {
      const declined =
        "The AI provider declined this request. Try rephrasing your message.";
      mockGenerate.mockImplementation(async () => ({
        text: declined,
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        declined: true as const,
      }));
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat("hello", "test-conversation");

      expect(response.text).toBe(declined);
      expect(response.error).toBe(declined);
    });

    it("drains queued messages after a turn errors", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      mockGenerate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
          throw new Error("Agent error");
        }
        return {
          text: `response-${turn}`,
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => mockGenerate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe(agentTurnFailedMessage);
      expect(secondResponse.text).toBe("response-2");
      expect(mockGenerate).toHaveBeenCalledTimes(2);
    });

    it("should handle empty response from agent", async () => {
      mockAgentGenerateResult = {
        text: "",
        steps: [],
        usage: { inputTokens: 10, outputTokens: 0, totalTokens: 10 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat("Hello", "test-conversation");
      expect(response.text).toBe("");
    });
  });

  describe("confirmation flow", () => {
    function approvalIdOf(response: AgentResponse, index = 0): string {
      return expectDefined(
        response.pendingConfirmations?.[index],
        "pending approval",
      ).id;
    }

    const adminConfirmationContext = {
      userPermissionLevel: "admin" as const,
      interfaceType: "evaluation",
    };
    const setupConfirmationResponse = (
      text = "Are you sure you want to delete this note?",
      summary = "Delete note 'Meeting Notes'?",
      preview?: string,
    ): void => {
      mockAgentGenerateResult = {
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
    };

    it.each(["web-chat", "mcp", "cli", "slack"])(
      "requires a separate %s decision by the requester per peer message, even if the model repeats ids",
      async (transport) => {
        const toolName = "agent_call";
        const messages = ["First?", "Second?"];
        const agent = "partner.example";
        const handler = mock(async (_input: unknown) => ({
          success: true as const,
          data: {
            state: "completed",
            response: "Saturday.",
            sources: [
              {
                id: "post:rota",
                title: "Rota",
                source: "post",
                url: "https://partner.example/rota",
              },
            ],
          },
          completionDetail: "Saturday.",
        }));
        const tool: Tool = {
          name: toolName,
          description: "Ask",
          inputSchema: { agent: z.string(), message: z.string() },
          visibility: "trusted",
          handler,
        };
        mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
          { pluginId: "test", tool },
        ]);
        const calls = messages.map((message, i) => ({
          toolName,
          toolCallId: `call-${i}`,
          input: { agent, message },
        }));
        mockAgentGenerateResult = {
          text: "Sent!",
          steps: [
            {
              toolCalls: calls,
              toolResults: calls.map(({ toolName, toolCallId, input }) => ({
                toolName,
                toolCallId,
                output: {
                  needsConfirmation: true,
                  toolName,
                  summary: `Send this message to ${agent}?`,
                  preview: input.message,
                  completionSummary: `Reply from ${agent}`,
                  args: {
                    ...input,
                    confirmed: true,
                    confirmationToken: "private",
                  },
                },
              })),
            },
          ],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
        const service = AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          { agentFactory: mockAgentFactory },
        );
        const user = (
          userId: string,
          interfaceType = transport,
        ): ChatContext => ({
          interfaceType,
          channelId: "original",
          userPermissionLevel: "admin" as const,
          actor: {
            identity: { kind: "user" as const, userId, canonicalId: userId },
            interfaceType,
            role: "user" as const,
          },
        });
        const owner: ChatContext = {
          ...user("alice"),
          userPermissionLevel: "trusted",
        };
        const room = "test-conversation";
        if (!owner.actor) throw new Error("Missing requester");
        const bot = { ...owner, actor: { ...owner.actor, isBot: true } };
        const blocked = await service.chat("Ask twice", room, bot);
        expect(blocked.text).toContain("Nothing sent");
        expect(blocked.pendingConfirmations ?? []).toHaveLength(0);
        expect(blocked.cards ?? []).toHaveLength(0);
        expect(mockGenerate).toHaveBeenCalledTimes(1);
        mockGenerate.mockClear();
        const first = await service.chat("Ask twice", room, owner);
        expect(first.text).toContain("Nothing sent");
        expect(first.pendingConfirmations).toHaveLength(2);
        expect(JSON.stringify(first)).not.toContain("confirmationToken");
        const [one, two] = first.pendingConfirmations ?? [];
        if (!one || !two) throw new Error("Missing reviews");
        const decide = (
          id: string,
          yes = true,
          caller = owner,
        ): Promise<AgentResponse> =>
          service.confirmPendingAction(room, yes, id, caller);
        await decide(one.id, false);
        await service.chat("yes", room, owner);
        expect(two.id).toStartWith("approval:peer-");
        await decide(two.id, true, bot);
        await decide(two.id, true, {
          ...owner,
          actor: { ...owner.actor, role: "assistant" },
        });
        expect(handler).not.toHaveBeenCalled();
        const denied = await decide(two.id, true, user("bob"));
        expect(denied.pendingConfirmations).toEqual([]);
        expect(
          (await service.chat("yes", room, user("bob"))).pendingConfirmations,
        ).toEqual([]);
        const { channelId: _channel, ...unbound } = owner;
        await decide(two.id, true, unbound);
        await decide(two.id, true, {
          ...owner,
          userPermissionLevel: "public",
        });
        await decide(
          two.id,
          true,
          user("alice", transport === "cli" ? "web-chat" : "cli"),
        );
        await decide(two.id, true, { ...owner, channelId: "elsewhere" });
        await decide(two.id, true, {
          ...owner,
          interfaceId: "another-install",
        });
        await decide(two.id, true, {
          ...owner,
          audience: {
            permissionLevel: "trusted",
            directMessages: false,
            groupId: "different-group",
          },
        });
        expect(handler).not.toHaveBeenCalled();
        const [sent] = await Promise.all([decide(two.id), decide(two.id)]);
        expect(sent.text).toBe("Reply from partner.example\n\nSaturday.");
        expect(sent.cards).toContainEqual(
          expect.objectContaining({
            kind: "sources",
            sources: [expect.objectContaining({ title: "Rota" })],
          }),
        );
        expect(handler).toHaveBeenCalledTimes(1);
        expect(two.args).toEqual({ agent, message: "Second?" });
        expect(handler).toHaveBeenCalledWith(
          {
            agent,
            message: "Second?",
            confirmed: true,
            confirmationToken: "private",
          },
          expect.objectContaining({
            interfaceType: transport,
            peerMessageReview: true,
          }),
        );
        expect(mockGenerate).toHaveBeenCalledTimes(1);
        const fresh = await service.chat("Ask again", room, owner);
        expect(fresh.pendingConfirmations?.[1]?.id).not.toBe(two.id);
        await decide(two.id);
        expect(handler).toHaveBeenCalledTimes(1);
      },
    );

    describe("a reply that asks for confirmation with nothing to approve", () => {
      const usage = { inputTokens: 1, outputTokens: 2, totalTokens: 3 };
      const claim = (
        steps: BrainAgentResult["steps"] = [],
        text = "Confirmation required.",
      ): BrainAgentResult => ({ text, steps, usage });
      const call = (
        toolName: string,
        output: unknown,
      ): BrainAgentResult["steps"][number] => ({
        toolCalls: [{ toolCallId: `call-${toolName}`, toolName, input: {} }],
        toolResults: [{ toolCallId: `call-${toolName}`, toolName, output }],
      });
      const proposal = call("system_update", {
        needsConfirmation: true,
        toolName: "system_update",
        summary: "Update the note?",
        args: { id: "note" },
      });
      const ask = async (
        ...results: BrainAgentResult[]
      ): Promise<AgentResponse> => {
        const remaining = [...results];
        mockGenerate.mockImplementation(
          async () => remaining.shift() ?? claim(),
        );
        const tool = (
          name: string,
          sideEffects: NonNullable<Tool["sideEffects"]>,
        ): { pluginId: string; tool: Tool } => ({
          pluginId: "system",
          tool: {
            name,
            description: name,
            inputSchema: {},
            handler: async () => ({ success: true, data: {} }),
            sideEffects,
          },
        });
        mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
          tool("system_get", "none"),
          tool("system_update", "writes"),
        ]);
        return AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          { agentFactory: mockAgentFactory },
        ).chat(
          "replace the note",
          "test-conversation",
          adminConfirmationContext,
        );
      };

      it("asks the model again and returns the approval it then requests", async () => {
        const response = await ask(claim(), claim([proposal], ""));

        expect(mockGenerate).toHaveBeenCalledTimes(2);
        expect(response.text).toBe("Confirmation required.");
        expect(response.pendingConfirmations).toHaveLength(1);
        expect(response.usage.totalTokens).toBe(6);
        expect(mockGenerate.mock.calls[1]?.[0].messages.at(-1)).toMatchObject({
          role: "user",
        });
      });

      it("asks again after reads and after an update that was refused", async () => {
        const response = await ask(
          claim(
            [
              call("system_get", { success: true, data: {} }),
              call("system_update", { success: false, error: "Not found" }),
            ],
            "Here is the change.\n\nConfirmation required.",
          ),
          claim([proposal], ""),
        );

        expect(mockGenerate).toHaveBeenCalledTimes(2);
        expect(response.pendingConfirmations).toHaveLength(1);
      });

      it("says nothing is waiting when the model still requests no approval", async () => {
        const response = await ask(claim(), claim());

        expect(mockGenerate).toHaveBeenCalledTimes(2);
        expect(response.pendingConfirmations).toBeUndefined();
        expect(response.text).not.toContain("Confirmation required");
        expect(response.text).toContain("Nothing is waiting for your approval");
      });

      it("does not run the turn again once something was written", async () => {
        const response = await ask(
          claim([call("system_update", { success: true, data: {} })]),
        );

        expect(mockGenerate).toHaveBeenCalledTimes(1);
        expect(response.text).not.toContain("Confirmation required");
      });
    });

    describe("a reply that leaves out what was asked for", () => {
      const usage = { inputTokens: 1, outputTokens: 2, totalTokens: 3 };
      const result = (
        text: string,
        steps: BrainAgentResult["steps"] = [],
      ): BrainAgentResult => ({ text, steps, usage });
      const call = (
        toolName: string,
        output: unknown,
      ): BrainAgentResult["steps"][number] => ({
        toolCalls: [
          {
            toolCallId: `call-${toolName}`,
            toolName,
            input: { action: "status" },
          },
        ],
        toolResults: [{ toolCallId: `call-${toolName}`, toolName, output }],
      });
      const status = call("playbook_manage", {
        success: true,
        data: { activeRun: { id: "run", status: "active" } },
      });
      const list = call("action-board_list", {
        success: true,
        data: { cards: ["Posters need a room number"] },
      });
      const blockers = "The posters need a room number.";
      const advice = "Confirm the room first, so the posters can be printed.";
      const ask = async (
        check: NonNullable<AgentConfig["replyDraftCheck"]>,
        ...results: BrainAgentResult[]
      ): Promise<AgentResponse> => {
        const remaining = [...results];
        mockGenerate.mockImplementation(
          async () => remaining.shift() ?? result("Unexpected"),
        );
        return AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          { agentFactory: mockAgentFactory, replyDraftCheck: check },
        ).chat(
          "Now finish it. What is still blocking us?",
          "test-conversation",
          adminConfirmationContext,
        );
      };

      it("asks once more, without tools, from what the turn already read", async () => {
        const addMessage = mock(mockConversationService.addMessage);
        mockConversationService.addMessage = addMessage;
        const check = mock(async () => "No first action is recommended.");
        const response = await ask(
          check,
          result(blockers, [status, list]),
          result(advice),
        );

        expect(response.text).toBe(advice);
        expect(response.usage.totalTokens).toBe(6);
        expect(check).toHaveBeenCalledTimes(1);
        expect(check).toHaveBeenCalledWith(
          expect.objectContaining({
            question: "Now finish it. What is still blocking us?",
            reply: blockers,
            userPermissionLevel: "admin",
          }),
        );
        expect(mockGenerate).toHaveBeenCalledTimes(2);
        const retry = mockGenerate.mock.calls[1]?.[0];
        expect(retry?.options.disableTools).toBe(true);
        const reminder = JSON.stringify(retry?.messages.at(-1));
        expect(reminder).toContain("No first action is recommended.");
        expect(reminder).toContain("Posters need a room number");
        // The saved reply keeps the facts of the turn that did the reading.
        const saved = JSON.stringify(addMessage.mock.calls.at(-1));
        expect(saved).toContain(advice);
        expect(saved).not.toContain(blockers);
        expect(saved).toContain("action-board_list");
      });

      it("sends the draft as written when nothing is missing", async () => {
        const response = await ask(
          async () => undefined,
          result(blockers, [status, list]),
        );
        expect(response.text).toBe(blockers);
        expect(mockGenerate).toHaveBeenCalledTimes(1);
      });

      it("sends the draft when the check fails", async () => {
        const response = await ask(
          async () => {
            throw new Error("judge unavailable");
          },
          result(blockers, [status, list]),
        );
        expect(response.text).toBe(blockers);
        expect(mockGenerate).toHaveBeenCalledTimes(1);
      });

      it("keeps the draft when the second answer is empty", async () => {
        const response = await ask(
          async () => "No first action is recommended.",
          result(blockers, [status, list]),
          result(""),
        );
        expect(response.text).toBe(blockers);
      });

      it("never checks a reply that awaits an approval", async () => {
        const check = mock(async () => "No first action is recommended.");
        const response = await ask(
          check,
          result("", [
            call("system_update", {
              needsConfirmation: true,
              toolName: "system_update",
              summary: "Update the note?",
              args: { id: "note" },
            }),
          ]),
        );
        expect(response.pendingConfirmations).toHaveLength(1);
        expect(check).not.toHaveBeenCalled();
        expect(mockGenerate).toHaveBeenCalledTimes(1);
      });
    });

    it("implicitly declines an authorized pending confirmation before processing a topic change", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const pending = await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      expect(pending.text).toBe(
        "Please confirm deleting the note.\n\nConfirmation required.",
      );

      mockAgentGenerateResult = {
        text: "fresh answer",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      };

      const response = await service.chat(
        "actually, tell me something else",
        "test-conversation",
        adminConfirmationContext,
      );

      expect(response.text).toBe("fresh answer");
      expect(response.pendingConfirmations).toBeUndefined();
      expect(mockGenerate).toHaveBeenCalledTimes(2);
      expect(mockConversationService.addMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id: approvalIdOf(pending),
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("says an approved action's outcome is unknown when recording it fails, and logs why once", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");
      const failure = new Error("SQLITE_FULL at /data/brain.db");
      const logged = createMockLogger();
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logged,
        { agentFactory: mockAgentFactory },
      );
      const pending = await service.chat(
        "Delete the note",
        "test-conversation",
        adminConfirmationContext,
      );
      mockConversationService.addMessage = mock(() => Promise.reject(failure));

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(pending),
        adminConfirmationContext,
      );

      expect(response.text).toBe(
        "Something went wrong while I was doing this, so I cannot say whether it was done. Check before you ask for it again.",
      );
      expect(response.error).toBe(response.text);
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith(
        "Approved action failed",
        expect.objectContaining({
          conversationId: "test-conversation",
          approvalId: approvalIdOf(pending),
          error: failure,
        }),
      );
    });

    it("confirms from an unclassified plain yes sent through chat", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      const response = await service.chat(
        "yes",
        "test-conversation",
        adminConfirmationContext,
      );

      expect(response.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
      expect(mockGenerate).toHaveBeenCalledTimes(1);
    });

    it("routes the turn and its confirmed tool to the installed interface they came through", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");

      const deleteHandler = mock(
        async (_input: unknown, _context: unknown) => ({
          success: true as const,
        }),
      );
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const context = {
        ...adminConfirmationContext,
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      };

      await service.chat("delete my note", "test-conversation", context);
      await service.chat("yes", "test-conversation", context);

      expect(mockGenerate.mock.calls[0]?.[0].options).toMatchObject({
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      });
      expect(deleteHandler.mock.calls[0]?.[1]).toMatchObject({
        interfaceType: "campfire",
        interfaceId: "@fixture/campfire:campfire",
      });
    });

    it("hands the confirmed tool whether its caller is the anchor", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");

      const deleteHandler = mock(
        async (_input: unknown, _context: unknown) => ({
          success: true as const,
        }),
      );
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const context = { ...adminConfirmationContext, isAnchor: true };

      await service.chat("delete my note", "test-conversation", context);
      await service.chat("yes", "test-conversation", context);

      expect(deleteHandler.mock.calls[0]?.[1]).toMatchObject({
        isAnchor: true,
      });
    });

    it("leaves pending confirmation untouched and rejects unauthorized bystander messages", async () => {
      setupConfirmationResponse("Please confirm deleting the note.");

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      mockAgentGenerateResult = {
        text: "answer for bob",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      };
      // Bob is not authorized to resolve the Admin's pending confirmation, so
      // his message is rejected promptly rather than held in the serialized
      // queue — no generation runs for him and the pending action is intact.
      const bobResponse = await service.chat(
        "tell me something else",
        "test-conversation",
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(bobResponse.approvalState).toBe("waiting");
      expect(bobResponse.text).toBe(
        "A pending action is awaiting confirmation. Please try again once it has been resolved.",
      );
      expect(bobResponse.pendingConfirmations?.map(({ id }) => id)).toEqual([
        approvalIdOf(request),
      ]);
      expect(mockGenerate).toHaveBeenCalledTimes(1);

      const cancelResponse = await service.confirmPendingAction(
        "test-conversation",
        false,
        approvalIdOf(request),
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(cancelResponse.text).toContain("cancelled");
      expect(mockGenerate).toHaveBeenCalledTimes(1);
    });

    it("declines for an authorized queued message when the previous turn asks for confirmation", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      mockGenerate.mockImplementation(async () => {
        const turn = ++callCount;
        if (turn === 1) {
          await firstTurnGate;
          return {
            text: "Confirmation required.",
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
                      summary: "Delete note 'Meeting Notes'?",
                      args: { noteId: "123" },
                    },
                  },
                ],
              },
            ],
            usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
          };
        }
        return {
          text: "queued answer",
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const first = service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      await waitUntil(
        () => mockGenerate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat(
        "new topic instead",
        "test-conversation",
        adminConfirmationContext,
      );

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe("Confirmation required.");
      expect(secondResponse.text).toBe("queued answer");
      expect(secondResponse.pendingConfirmations).toBeUndefined();
      expect(mockGenerate).toHaveBeenCalledTimes(2);
    });

    for (const choice of [
      "guide",
      "save-only",
      "cancel",
      "other-type",
      "two-guides",
    ] as const) {
      it(`binds only the offered guide decision to the confirmed write: ${choice}`, async () => {
        const args = { entityType: choice === "other-type" ? "post" : "note" };
        const toolName = "system_create";
        const call = { toolCallId: "repeated", toolName };
        mockAgentGenerateResult = {
          text: "Confirmation required.",
          steps: [
            {
              toolCalls: [{ ...call, input: args }],
              toolResults: [
                {
                  ...call,
                  output: {
                    needsConfirmation: true,
                    toolName,
                    summary: "Save this?",
                    args,
                  },
                },
              ],
            },
          ],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
        const handler = mock(async () => ({ success: true as const }));
        mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
          {
            pluginId: "test",
            tool: {
              name: toolName,
              description: "Save",
              inputSchema: { entityType: z.string() },
              visibility: "trusted" as const,
              handler,
            },
          },
        ]);
        const service = AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          {
            agentFactory: mockAgentFactory,
            agentContextProvider: async ({ phase }) =>
              phase
                ? [
                    {
                      id: "visit-1",
                      source: "playbook-receipt",
                      content: "The handoff is still open.",
                    },
                  ]
                : [
                    // A paused review beside the guide offers no save.
                    {
                      id: "review",
                      source: "active-playbook",
                      content: "An unfinished review.",
                    },
                    ...(choice === "two-guides"
                      ? [
                          {
                            id: "second",
                            source: "active-playbook",
                            content: "Capture an idea.",
                            writeApproval: {
                              step: "visit-2",
                              label: "Save for “Capture”",
                              targets: [
                                {
                                  toolName: "system_create" as const,
                                  entityType: "note",
                                },
                              ],
                            },
                          },
                        ]
                      : []),
                    {
                      id: "run",
                      source: "active-playbook",
                      content: "Make a handoff.",
                      writeApproval: {
                        step: "visit-1",
                        label: "Save for “Meeting handoff”",
                        targets: [
                          { toolName: "system_create", entityType: "note" },
                        ],
                      },
                    },
                  ],
          },
        );
        const proposal = await service.chat(
          "Save this",
          "approval-choice",
          adminConfirmationContext,
        );
        const pending = proposal.pendingConfirmations?.[0];
        if (!pending) throw new Error("No pending save");
        expect(handler).not.toHaveBeenCalled();
        const applies = choice !== "other-type" && choice !== "two-guides";
        expect(pending.playbookLabel).toBe(
          applies ? "Save for “Meeting handoff”" : undefined,
        );
        if (applies) {
          expect(pending.id).not.toBe("approval:repeated");
          expect(proposal.cards?.[0]).toMatchObject({
            id: pending.id,
            playbookLabel: pending.playbookLabel,
          });
        }
        const result = await service.confirmPendingAction(
          "approval-choice",
          choice !== "cancel",
          pending.id,
          { ...adminConfirmationContext, forPlaybook: choice !== "save-only" },
        );
        if (choice === "cancel" || !applies)
          expect(handler).not.toHaveBeenCalled();
        else {
          expect(handler).toHaveBeenCalledTimes(1);
          expect(handler).toHaveBeenCalledWith(
            args,
            choice === "guide"
              ? expect.objectContaining({ playbookStep: "visit-1" })
              : expect.not.objectContaining({
                  playbookStep: expect.anything(),
                }),
          );
          expect(result.text.includes("still open")).toBe(choice === "guide");
          expect(result.confirmationFollowUp).toBe(
            choice === "guide" ? "The handoff is still open." : undefined,
          );
        }
        expect(mockGenerate).toHaveBeenCalledTimes(1);
      });
    }

    it("does not execute the destructive handler before explicit confirmation", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("delete my note", "test-conversation");

      expect(deleteHandler).not.toHaveBeenCalled();
    });

    const requestShortApproval = async (
      idleTtlMs?: number,
    ): Promise<{
      id: string;
      service: AgentService;
      handler: ReturnType<typeof mock>;
    }> => {
      setupConfirmationResponse();
      const handler = mock(async () => ({ success: true as const }));
      const tool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          pendingApprovalTtlMs: IDLE_ACTOR_TTL_MS,
          ...(idleTtlMs !== undefined
            ? { conversationActorIdleTtlMs: idleTtlMs }
            : {}),
        },
      );
      const request = await service.chat(
        "delete my note",
        "test-conversation",
        adminConfirmationContext,
      );
      return { service, handler, id: approvalIdOf(request) };
    };

    for (const route of ["button", "yes"] as const) {
      it(`refuses an expired approval via ${route} without executing or asking the model`, async () => {
        const { service, handler, id } = await requestShortApproval();
        await pastIdleActorTtl();
        const response =
          route === "button"
            ? await service.confirmPendingAction(
                "test-conversation",
                true,
                id,
                adminConfirmationContext,
              )
            : await service.chat(
                "yes",
                "test-conversation",
                adminConfirmationContext,
              );
        expect(handler).not.toHaveBeenCalled();
        expect(mockGenerate).toHaveBeenCalledTimes(1);
        expect(response.text).toContain("expired");
        expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            metadata: expect.objectContaining({
              cards: [
                expect.objectContaining({
                  id,
                  state: "output-denied",
                }),
              ],
            }),
          }),
        );
        expect(
          service
            .getConversationActors()
            .peek("test-conversation")
            ?.getSnapshot()
            .matches("idle"),
        ).toBe(true);
      });
    }

    it("records expiry at the approval deadline, before normal actor eviction", async () => {
      const addMessage = mock(mockConversationService.addMessage);
      mockConversationService.addMessage = addMessage;
      const { service, handler } = await requestShortApproval();
      await waitUntil(
        () =>
          addMessage.mock.calls.some(([message]) =>
            message.content.includes("expired"),
          ),
        "the deadline to close the card without waiting for a reply or idle eviction",
      );
      expect(getConversationActorCount(service)).toBe(1);
      const response = await service.chat(
        "yes",
        "test-conversation",
        adminConfirmationContext,
      );
      expect(response.text).toContain("expired");
      expect(handler).not.toHaveBeenCalled();
      expect(mockGenerate).toHaveBeenCalledTimes(1);
      expect(
        addMessage.mock.calls.filter(([message]) =>
          message.content.includes("expired"),
        ),
      ).toHaveLength(1);
    });

    it("releases an abandoned approval even when the idle timeout comes first", async () => {
      const { service, handler, id } = await requestShortApproval(1);
      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the abandoned approval to expire and its actor to be evicted",
      );
      expect(handler).not.toHaveBeenCalled();
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          content: expect.stringContaining("expired"),
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("rejects confirmation when the explicit approval id does not match", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("delete my note", "test-conversation");
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        "approval:wrong-call",
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe(
        "No pending action matches approval id 'approval:wrong-call'.",
      );
      expect(deleteHandler).not.toHaveBeenCalled();
    });

    it("fails closed when confirmation caller context is missing", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "external", externalActorId: "eval-admin-alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );
      // Deliberately under-arity: the point is what happens when a caller
      // omits the context the signature requires, which a direct call cannot
      // express. The annotation states the expected result rather than
      // asserting it onto Reflect.apply's `any`.
      const response: AgentResponse = await Reflect.apply(
        service.confirmPendingAction,
        service,
        ["test-conversation", true, approvalIdOf(request)],
      );

      expect(response.text).toBe("Confirmation requires caller context.");
      expect(deleteHandler).not.toHaveBeenCalled();
    });

    it("rejects confirmation from a different non-admin actor in a shared conversation", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock((level) =>
        level === "admin" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      const id = approvalIdOf(request);
      const publicResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(publicResponse.text).toBe(
        "You are not authorized to confirm this pending action.",
      );
      expect(
        publicResponse.pendingConfirmations?.map((item) => item.id),
      ).toEqual([id]);
      expect(deleteHandler).not.toHaveBeenCalled();

      const adminResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(adminResponse.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
    });

    it("returns promptly for a bystander message during a pending confirmation without stalling the queue", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "admin",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock((level) =>
        level === "admin" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      // A public bystander sends an arbitrary (non-yes/no) message while a
      // confirmation is pending. It must not block the serialized queue while
      // waiting for the Admin to resolve the pending action.
      const bystander = service.chat(
        "what's the weather?",
        "test-conversation",
        {
          userPermissionLevel: "public",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "bob", canonicalId: "bob" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      // A deadline guard rather than a wait: the race below fails loudly with
      // this message if the queue stalls, instead of hanging until the runner
      // times out with no explanation.
      const timeout = Bun.sleep(1000).then((): never => {
        throw new Error("bystander chat stalled the queue");
      });

      const bystanderResponse = await Promise.race([bystander, timeout]);

      // The bystander gets an informative response and the confirmation is
      // left intact for the authorized actor.
      expect(bystanderResponse.text).toBe(
        "A pending action is awaiting confirmation. Please try again once it has been resolved.",
      );
      expect(
        bystanderResponse.pendingConfirmations?.map(({ id }) => id),
      ).toEqual([approvalIdOf(request)]);
      const denied = await service.chat("yes", "test-conversation", {
        userPermissionLevel: "public",
        interfaceType: "evaluation",
      });
      expect(denied.approvalState).toBe("waiting");
      expect(deleteHandler).not.toHaveBeenCalled();

      // The Admin can still confirm afterward through the serialized queue.
      const adminResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        {
          userPermissionLevel: "admin",
          interfaceType: "evaluation",
          actor: {
            identity: { kind: "user", userId: "alice", canonicalId: "alice" },
            interfaceType: "evaluation",
            role: "user",
          },
        },
      );

      expect(adminResponse.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(deleteHandler).toHaveBeenCalledTimes(1);
    });

    // The agent's text stays in the reply, with the request below it, so an
    // answer written alongside a proposed save is not lost.
    it("keeps the agent's text and asks for confirmation below it", async () => {
      setupConfirmationResponse("Here is the cleanup plan.");

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "delete my note",
        "test-conversation",
      );

      const id = approvalIdOf(response);
      expect(id).toStartWith("approval:");
      expect(response.pendingConfirmations).toEqual([
        {
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          summary: "Delete note 'Meeting Notes'?",
          args: { noteId: "123" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note 'Meeting Notes'?",
          state: "approval-requested",
        },
      ]);
      expect(response.text).toBe(
        "Here is the cleanup plan.\n\nConfirmation required.",
      );
      expect(response.toolResults).toEqual([]);
      expect(mockConversationService.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          content: "Here is the cleanup plan.\n\nConfirmation required.",
        }),
      );
    });

    it("saves and returns the confirmed action success result", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toBe("Completed: Delete note 'Meeting Notes'");
      expect(response.text).not.toContain("Result:");
      expect(response.text).not.toContain('"success": true');
      expect(response.toolResults).toEqual([
        {
          toolName: "delete_note",
          args: { noteId: "123" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note 'Meeting Notes'?",
          state: "output-available",
          output: { success: true },
        },
      ]);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });

    it("stores confirmed update entity ids in conversation memory", async () => {
      mockAgentGenerateResult = {
        text: "Please confirm title update.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-1",
                toolName: "system_update",
                input: {
                  entityType: "note",
                  id: "rizom-brains-provenance-token-concept-note",
                  fields: { title: "Rizom Brains and Provenance" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-1",
                toolName: "system_update",
                output: {
                  needsConfirmation: true,
                  toolName: "system_update",
                  summary: 'Update "Untitled"?',
                  args: {
                    entityType: "note",
                    id: "rizom-brains-provenance-token-concept-note",
                    fields: { title: "Rizom Brains and Provenance" },
                    confirmed: true,
                    contentHash: "hash-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const updateHandler = mock(async () => ({
        success: true as const,
        data: { updated: "rizom-brains-provenance-token-concept-note" },
      }));
      const updateTool: Tool = {
        name: "system_update",
        description: "Update entity",
        inputSchema: { entityType: z.string(), id: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: updateTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "give it a title",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).toBe('Completed: Update "Untitled"');
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "note",
                entityId: "rizom-brains-provenance-token-concept-note",
                operation: "updated",
              },
            ],
          }),
        }),
      );
    });

    it("includes attachment cards from confirmed create results", async () => {
      mockAgentGenerateResult = {
        text: "Please confirm image generation.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-1",
                toolName: "system_create",
                input: {
                  entityType: "image",
                  prompt: "Generate a mossy robot",
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-1",
                toolName: "system_create",
                output: {
                  needsConfirmation: true,
                  toolName: "system_create",
                  summary: "Generate image?",
                  args: {
                    entityType: "image",
                    prompt: "Generate a mossy robot",
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "mossy-robot",
          status: "generating",
          jobId: "job-1",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=mossy-robot",
            downloadUrl:
              "/api/chat/attachments/image?id=mossy-robot&download=1",
            filename: "mossy-robot.png",
            source: {
              entityType: "image",
              entityId: "mossy-robot",
              attachmentType: "generated",
            },
          },
        },
      }));
      const createTool: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const id = approvalIdOf(
        await service.chat("generate an image", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "system_create",
          input: { entityType: "image", prompt: "Generate a mossy robot" },
          summary: "Generate image?",
          state: "output-available",
          output: expect.objectContaining({ success: true }),
        },
        {
          kind: "attachment",
          id: "attachment:mossy-robot",
          jobId: "job-1",
          title: "mossy-robot.png",
          description:
            "image generation has been queued. This artifact will open once the job completes.",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=mossy-robot",
            downloadUrl:
              "/api/chat/attachments/image?id=mossy-robot&download=1",
            filename: "mossy-robot.png",
            source: {
              entityType: "image",
              entityId: "mossy-robot",
              attachmentType: "generated",
            },
          },
        },
      ]);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "image",
                entityId: "mossy-robot",
                operation: "created",
                status: "generating",
              },
            ],
          }),
        }),
      );
    });

    it("adds a fallback follow-up for confirmed async generation when no agent context is available", async () => {
      mockAgentGenerateResult = {
        text: "Please confirm post generation.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-generate-post",
                toolName: "system_generate",
                input: {
                  operation: {
                    kind: "prompt",
                    entityType: "post",
                    prompt: "Generate a post outline",
                  },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-generate-post",
                toolName: "system_generate",
                output: {
                  needsConfirmation: true,
                  toolName: "system_generate",
                  summary: "Generate post outline?",
                  args: {
                    operation: {
                      kind: "prompt",
                      entityType: "post",
                      prompt: "Generate a post outline",
                    },
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "post-outline",
          status: "generating",
          jobId: "job-1",
        },
      }));
      const createTool: Tool = {
        name: "system_generate",
        description: "Generate entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "generate a post outline",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toContain("Completed: Generate post outline");
      expect(response.text).toContain("The draft is generating now.");
      expect(response.text).toContain("ready");
    });

    it("says a confirmed save is saved, not that a draft is generating", async () => {
      mockAgentGenerateResult = {
        text: "Please confirm the note.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-save-note",
                toolName: "system_create",
                input: {
                  entityType: "link",
                  source: { kind: "url", url: "https://example.com" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-save-note",
                toolName: "system_create",
                output: {
                  needsConfirmation: true,
                  toolName: "system_create",
                  summary: "Create link?",
                  completionSummary: "Saved link.",
                  args: {
                    entityType: "link",
                    source: { kind: "url", url: "https://example.com" },
                    confirmed: true,
                    confirmationToken: "token-1",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const createHandler = mock(async () => ({
        success: true as const,
        data: {
          entityId: "example-com",
          status: "generating",
          jobId: "job-1",
        },
      }));
      const createTool: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: { entityType: z.string() },
        visibility: "trusted",
        handler: createHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "system", tool: createTool },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "save https://example.com",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe(
        "Completed: Saved link.\n\nIt is saved; its content is still being processed and will be ready shortly.",
      );
    });

    it("removes confirmation punctuation from completed action text", async () => {
      setupConfirmationResponse("Done.", 'Create "download"?');
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: mock(async () => ({ success: true as const, data: {} })),
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "notes", tool: deleteTool },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat("save image", "test-conversation");
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).toBe('Completed: Create "download"');
    });

    it("does not repeat destructive preview text after confirmation", async () => {
      setupConfirmationResponse(
        "Deleted.",
        "Delete note 'Meeting Notes'?",
        "Sensitive content that should only appear before approval.",
      );

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const pending = await service.chat("delete my note", "test-conversation");
      expect(pending.pendingConfirmations?.[0]?.summary).toBe(
        "Delete note 'Meeting Notes'?",
      );
      expect(pending.pendingConfirmations?.[0]?.preview).toBe(
        "Sensitive content that should only appear before approval.",
      );

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(pending),
        adminConfirmationContext,
      );

      expect(response.text).toContain("Completed: Delete note 'Meeting Notes'");
      expect(response.text).not.toContain("Sensitive content");
      const resolvedCard = response.cards?.[0];
      expect(resolvedCard?.kind).toBe("tool-approval");
      if (resolvedCard?.kind !== "tool-approval") {
        throw new Error("Expected tool approval card");
      }
      expect(resolvedCard.summary).toBe("Delete note 'Meeting Notes'?");
      expect(resolvedCard.preview).toBeUndefined();
    });

    for (const scenario of [
      "answered",
      "partial",
      "stale",
      "other caller",
      "wrong item",
    ]) {
      it(`binds confirmation evidence to one successful action and its request: ${scenario}`, async () => {
        const question =
          "Give Mina until Friday and explain what changes for registration.";
        const toolName = "action-board_act";
        const action = "update";
        const items = [{ id: "room", revision: "rev" }];
        if (scenario === "partial")
          items.push({ id: "second", revision: "rev2" });
        const call = {
          toolName,
          toolCallId: "change",
          input: { action, items },
        };
        mockGenerate.mockResolvedValueOnce({
          text: "",
          usage: mockAgentGenerateResult.usage,
          steps: [
            {
              toolCalls: [call],
              toolResults: [
                {
                  ...call,
                  output: {
                    needsConfirmation: true,
                    toolName,
                    summary: "Change deadline?",
                    args: {
                      action,
                      items,
                      confirmed: true,
                      confirmationToken: "private-token",
                    },
                  },
                },
              ],
            },
          ],
        });
        const answer = "Registration still needs venue confirmation.";
        mockGenerate.mockResolvedValue({
          text: answer,
          steps: [],
          usage: mockAgentGenerateResult.usage,
        });
        const handler = mock(async () => ({
          success: true as const,
          data: {
            done: scenario === "stale" ? 0 : 1,
            skipped: 0,
            failed: scenario === "stale" || scenario === "partial" ? 1 : 0,
            results: items.map((_, index) =>
              scenario === "stale" || index
                ? { item: index + 1, status: "failed", message: "Changed" }
                : { item: 1, status: "done" },
            ),
          },
        }));
        mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
          {
            pluginId: "action-board",
            tool: {
              name: toolName,
              description: "Change",
              inputSchema: {},
              handler,
            },
          },
        ]);
        const agentContextProvider = mock(async () => [
          {
            source: "confirmation-evidence",
            id: scenario === "wrong item" ? "other" : "room",
            content: "Waiting for venue confirmation",
          },
        ]);
        const service = AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          { agentFactory: mockAgentFactory, agentContextProvider },
        );
        const user = {
          userPermissionLevel: "admin" as const,
          interfaceType: "evaluation",
        };
        const proposal = await service.chat(
          question,
          "test-conversation",
          user,
        );
        const response = await service.confirmPendingAction(
          "test-conversation",
          true,
          approvalIdOf(proposal),
          {
            ...user,
            ...(scenario === "other caller"
              ? {
                  actor: {
                    identity: { kind: "user" as const, userId: "other" },
                    interfaceType: "evaluation",
                    role: "user" as const,
                  },
                }
              : {}),
          },
        );
        expect(handler).toHaveBeenCalledTimes(1);
        expect(response.toolResults).toHaveLength(1);
        if (scenario !== "answered") {
          expect(mockGenerate).toHaveBeenCalledTimes(1);
          expect(response.confirmationFollowUp).toBeUndefined();
          if (scenario !== "wrong item")
            expect(
              JSON.stringify(agentContextProvider.mock.calls.slice(1)),
            ).not.toContain(question);
          return;
        }
        expect(agentContextProvider).toHaveBeenLastCalledWith(
          expect.objectContaining({
            phase: "confirmation",
            message: question,
            confirmedAction: { toolName, action, itemId: "room" },
          }),
        );
        const followUp = mockGenerate.mock.calls[1]?.[0];
        expect(followUp?.options.disableTools).toBe(true);
        expect(followUp?.messages).toHaveLength(1);
        const prompt = JSON.stringify(followUp?.messages);
        expect(prompt).toContain(question);
        expect(prompt).toContain("Waiting for venue confirmation");
        expect(prompt).not.toContain("private-token");
        expect(response.confirmationFollowUp).toBe(answer);
        expect(response.text).toBe(`Completed: Change deadline\n\n${answer}`);
        expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: response.text,
          }),
        );
      });
    }

    it("runs a follow-up assistant turn after a successful confirmed action", async () => {
      mockGenerate.mockImplementationOnce(
        async (_params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
        }) => ({
          text: "Confirmation required.",
          steps: [
            {
              toolCalls: [
                {
                  toolCallId: "call-update-note",
                  toolName: "update_note",
                  input: { noteId: "123", title: "New title" },
                },
              ],
              toolResults: [
                {
                  toolCallId: "call-update-note",
                  toolName: "update_note",
                  output: {
                    needsConfirmation: true,
                    toolName: "update_note",
                    summary: "Update note 'Roadmap'?",
                    completionSummary: "Updated note.",
                    args: { noteId: "123", title: "New title" },
                  },
                },
              ],
            },
          ],
          usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
        }),
      );
      mockGenerate.mockImplementationOnce(
        async (params: {
          messages: ModelMessage[];
          options: BrainCallOptions;
        }) => {
          expect(params.options.disableTools).toBe(true);
          expect(params.messages.at(-1)).toEqual({
            role: "user",
            content: expect.stringContaining("Completed: Updated note."),
          });
          return {
            text: "Would you like an outline or a short draft?",
            steps: [],
            usage: { inputTokens: 20, outputTokens: 30, totalTokens: 50 },
          };
        },
      );

      const updateHandler = mock(async () => ({ success: true as const }));
      const updateTool: Tool = {
        name: "update_note",
        description: "Update note",
        inputSchema: { noteId: z.string(), title: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: updateTool },
      ]);

      const agentContextProvider = mock(async () => [
        {
          id: "guide",
          source: "active-playbook",
          content: "Offer an outline or a draft.",
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          agentContextProvider,
        },
      );

      const id = approvalIdOf(
        await service.chat("update my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(mockGenerate).toHaveBeenCalledTimes(2);
      expect(agentContextProvider).toHaveBeenLastCalledWith(
        expect.objectContaining({
          phase: "confirmation",
          conversationId: "test-conversation",
        }),
      );
      expect(response.text).toBe(
        "Completed: Updated note.\n\nWould you like an outline or a short draft?",
      );
      expect(response.toolResults).toEqual([
        {
          toolName: "update_note",
          args: { noteId: "123", title: "New title" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-update-note",
          toolName: "update_note",
          input: { noteId: "123", title: "New title" },
          summary: "Update note 'Roadmap'?",
          completionSummary: "Updated note.",
          state: "output-available",
          output: { success: true },
        },
      ]);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });

    const confirmSaveNote = async (
      followUp:
        | ((params: { abortSignal?: AbortSignal }) => Promise<BrainAgentResult>)
        | undefined,
      signal?: AbortSignal,
      save: () => Promise<{ success: true }> = async () => ({ success: true }),
    ): Promise<{
      id: string;
      response: Promise<AgentResponse>;
      service: AgentService;
      saveHandler: ReturnType<typeof mock>;
    }> => {
      mockGenerate.mockImplementationOnce(async () => ({
        text: "Confirmation required.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-save-note",
                toolName: "save_note",
                input: { title: "Roadmap" },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-save-note",
                toolName: "save_note",
                output: {
                  needsConfirmation: true,
                  toolName: "save_note",
                  summary: "Save note 'Roadmap'?",
                  completionSummary: 'Saved note "Roadmap".',
                  args: { title: "Roadmap" },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      }));
      if (followUp) mockGenerate.mockImplementationOnce(followUp);

      const saveHandler = mock(save);
      const saveTool: Tool = {
        name: "save_note",
        description: "Save note",
        inputSchema: { title: z.string() },
        visibility: "trusted",
        handler: saveHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: saveTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          agentContextProvider: mock(async () => [
            {
              id: "memory",
              source: "conversation-memory",
              content: "Library meeting",
            },
            ...(followUp
              ? [
                  {
                    id: "guide",
                    source: "active-playbook",
                    content: "Offer a draft or an outline.",
                  },
                ]
              : []),
          ]),
        },
      );

      const id = approvalIdOf(
        await service.chat("save my note", "test-conversation"),
      );
      return {
        id,
        service,
        response: service.confirmPendingAction(
          "test-conversation",
          true,
          id,
          { userPermissionLevel: "admin", interfaceType: "evaluation" },
          signal,
        ),
        saveHandler,
      };
    };

    it("leaves the receipt alone when only conversation memory comes back", async () => {
      const { response, saveHandler } = await confirmSaveNote(undefined);
      expect((await response).text).toBe('Completed: Saved note "Roadmap".');
      expect(saveHandler).toHaveBeenCalledTimes(1);
      expect(mockGenerate).toHaveBeenCalledTimes(1);
    });

    for (const [label, followUpError] of [
      ["fails", new Error("Provider unavailable")],
      ["is declined by the provider", new AIProviderDeclinedError("refusal")],
    ] as const) {
      it(`reports the confirmed action's success when its follow-up reply ${label}`, async () => {
        const {
          id,
          response: pending,
          saveHandler,
        } = await confirmSaveNote(async () => {
          throw followUpError;
        });
        const response = await pending;

        expect(mockGenerate).toHaveBeenCalledTimes(2);
        expect(saveHandler).toHaveBeenCalledTimes(1);
        expect(response.text).toBe('Completed: Saved note "Roadmap".');
        expect(response.error).toBeUndefined();
        expect(response.cards).toEqual([
          expect.objectContaining({
            kind: "tool-approval",
            id,
            state: "output-available",
          }),
        ]);
        expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: 'Completed: Saved note "Roadmap".',
          }),
        );
      });
    }

    for (const state of ["output-available", "output-error"] as const) {
      it(`records ${state} when the caller leaves during the confirmed action`, async () => {
        const controller = new AbortController();
        const disconnected = new Error("caller disconnected");
        const { id, response, service, saveHandler } = await confirmSaveNote(
          undefined,
          controller.signal,
          async () => {
            controller.abort(disconnected);
            if (state === "output-error") throw new Error("Storage is full");
            return { success: true };
          },
        );
        expect(await response.catch((error: unknown) => error)).toBe(
          disconnected,
        );
        // The client returns immediately; the serialized turn still has to drain.
        await service
          .getConversationActors()
          .enqueue("test-conversation", async () => undefined);
        expect(saveHandler).toHaveBeenCalledTimes(1);
        expect(mockGenerate).toHaveBeenCalledTimes(1);
        expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
          expect.objectContaining({
            role: "assistant",
            content: expect.stringContaining(
              state === "output-error"
                ? approvedActionFailedMessage
                : 'Saved note "Roadmap".',
            ),
            metadata: expect.objectContaining({
              cards: [
                expect.objectContaining({
                  id,
                  state,
                }),
              ],
            }),
          }),
        );
      });
    }

    it("still stops a confirmed action's turn stopped during its follow-up reply", async () => {
      const controller = new AbortController();
      const stopReason = new Error("caller disconnected");
      const { id, response, service } = await confirmSaveNote(
        async (params) => {
          controller.abort(stopReason);
          throw params.abortSignal?.reason;
        },
        controller.signal,
      );

      let receivedError: unknown;
      try {
        await response;
      } catch (error) {
        receivedError = error;
      }
      expect(receivedError).toBe(stopReason);
      await service
        .getConversationActors()
        .enqueue("test-conversation", async () => undefined);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: 'Completed: Saved note "Roadmap".',
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-available",
              }),
            ],
          }),
        }),
      );
    });

    it("surfaces and saves the confirmed action failure result", async () => {
      setupConfirmationResponse("Deleted.");

      const deleteHandler = mock(async () => ({
        success: false as const,
        error: "Entity not found: note/woodchuck-note",
      }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toBe(
        "Failed: Delete note 'Meeting Notes'\n\nEntity not found: note/woodchuck-note",
      );
      expect(response.text).not.toContain("Result:");
      expect(response.text).not.toContain('"success": false');
      expect(response.toolResults).toEqual([
        {
          toolName: "delete_note",
          args: { noteId: "123" },
          error: { message: "Entity not found: note/woodchuck-note" },
        },
      ]);
      expect(response.cards).toEqual([
        {
          kind: "tool-approval",
          id,
          toolCallId: "call-1",
          toolName: "delete_note",
          input: { noteId: "123" },
          summary: "Delete note 'Meeting Notes'?",
          state: "output-error",
          output: {
            success: false,
            error: "Entity not found: note/woodchuck-note",
          },
          error: "Entity not found: note/woodchuck-note",
        },
      ]);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: response.text,
        }),
      );
    });

    it("gives the words of a refusal to take a public entry off the site", async () => {
      setupConfirmationResponse("Deleted.");
      const logged = createMockLogger();
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "test",
          tool: {
            name: "delete_note",
            description: "Delete note",
            inputSchema: { noteId: z.string() },
            visibility: "trusted" as const,
            handler: mock(async () => {
              throw StaysHereRefusal.of({ entityType: "note", id: "page" }, [
                "third.example",
              ]);
            }),
          },
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logged,
        { agentFactory: mockAgentFactory },
      );
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toContain("Nothing was saved");
      expect(response.text).toContain("third.example");
      expect(response.text).not.toContain(approvedActionFailedMessage);
      expect(logged.error).not.toHaveBeenCalled();
    });

    it("saves a terminal approval card when the confirmed tool throws, and logs why once", async () => {
      setupConfirmationResponse("Deleted.");
      const failure = new Error("Database unavailable at /srv/private.db");
      const logged = createMockLogger();
      const addMessage = mock(mockConversationService.addMessage);
      mockConversationService.addMessage = addMessage;

      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: mock(async () => {
          throw failure;
        }),
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logged,
        { agentFactory: mockAgentFactory },
      );

      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.cards).toContainEqual(
        expect.objectContaining({
          kind: "tool-approval",
          id,
          state: "output-error",
          error: approvedActionFailedMessage,
        }),
      );
      expect(response.failureCause).toBe(failure.message);
      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "Database",
      );
      expect(JSON.stringify(addMessage.mock.calls)).not.toContain("Database");
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith("Approved action failed", {
        conversationId: "test-conversation",
        interfaceType: adminConfirmationContext.interfaceType,
        approvalId: id,
        toolName: "delete_note",
        error: failure,
      });
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                id,
                state: "output-error",
              }),
            ],
          }),
        }),
      );
    });

    it("logs why an approved action failed where the place may not hear it", async () => {
      setupConfirmationResponse("Deleted.");
      const failure = new Error("Database unavailable at /srv/private.db");
      const logged = createMockLogger();
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "test",
          tool: {
            name: "delete_note",
            description: "Delete note",
            inputSchema: { noteId: z.string() },
            visibility: "admin" as const,
            handler: mock(async () => {
              throw failure;
            }),
          },
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logged,
        { agentFactory: mockAgentFactory },
      );
      const inTeamRoom = {
        ...adminConfirmationContext,
        audience: {
          permissionLevel: "trusted" as const,
          directMessages: true,
        },
      };
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation", inTeamRoom),
      );

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        inTeamRoom,
      );

      expect(JSON.stringify(parseAgentResponse(response))).not.toContain(
        "Database",
      );
      expect(logged.error).toHaveBeenCalledTimes(1);
      expect(logged.error).toHaveBeenCalledWith(
        "Approved action failed",
        expect.objectContaining({ error: failure }),
      );
    });

    it("coerces non-compliant confirmed action results from registered tools", async () => {
      setupConfirmationResponse("Deleted.");

      const realMCPService = MCPService.createFresh(
        createMockMessageBus(),
        logger,
      );
      const deleteHandler = mock(async () => JSON.parse('{"success":false}'));
      realMCPService.registerTool("test", {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      });

      const service = AgentService.createFresh(
        realMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "trusted",
        },
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        adminConfirmationContext,
      );

      expect(response.text).not.toContain('"success": false');
      expect(response.text).toContain(
        "Tool delete_note returned an invalid response shape",
      );
      expect(response.cards?.[0]).toEqual(
        expect.objectContaining({
          state: "output-error",
          error: "Tool delete_note returned an invalid response shape",
        }),
      );
    });

    it("should track pending confirmation for approval-gated actions", async () => {
      setupConfirmationResponse();

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      // Chat triggers a tool that needs confirmation
      const chatResponse = await service.chat(
        "delete my note",
        "test-conversation",
      );
      expect(chatResponse.pendingConfirmations?.[0]?.toolName).toBe(
        "delete_note",
      );
      const id = approvalIdOf(chatResponse);
      expect(chatResponse.cards?.[0]?.id).toBe(id);

      // Confirm the action
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toBeDefined();
    });

    it("uses stable action labels after confirmed system updates", async () => {
      mockAgentGenerateResult = {
        text: "Confirmation required.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-update-profile",
                toolName: "system_update",
                input: {
                  entityType: "anchor-profile",
                  id: "anchor-profile",
                  fields: { name: "Tess Tickel" },
                },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-update-profile",
                toolName: "system_update",
                output: {
                  needsConfirmation: true,
                  toolName: "system_update",
                  summary: 'Update "Alex Chen"?',
                  completionSummary: "Updated anchor profile.",
                  args: {
                    entityType: "anchor-profile",
                    id: "anchor-profile",
                    fields: { name: "Tess Tickel" },
                    confirmed: true,
                    contentHash: "old-profile-hash",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const updateHandler = mock(async () => ({
        success: true as const,
        data: { updated: "anchor-profile" },
      }));
      const updateTool: Tool = {
        name: "system_update",
        description: "Update entity",
        inputSchema: {
          entityType: z.string(),
          id: z.string(),
          fields: z.record(z.string(), z.unknown()).optional(),
          confirmed: z.boolean(),
          contentHash: z.string(),
        },
        visibility: "trusted",
        handler: updateHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "core", tool: updateTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "update my profile",
        "test-conversation",
      );
      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        { userPermissionLevel: "admin", interfaceType: "evaluation" },
      );

      expect(response.text).toBe("Completed: Updated anchor profile.");
      expect(response.text).not.toContain("Entities affected this turn");
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: "Completed: Updated anchor profile.",
          metadata: expect.objectContaining({
            entityMemoryRefs: [
              {
                entityType: "anchor-profile",
                entityId: "anchor-profile",
                operation: "updated",
              },
            ],
          }),
        }),
      );
      expect(updateHandler).toHaveBeenCalledWith(
        {
          entityType: "anchor-profile",
          id: "anchor-profile",
          fields: { name: "Tess Tickel" },
          confirmed: true,
          contentHash: "old-profile-hash",
        },
        expect.any(Object),
      );
    });

    it("cancels the second create and executes only the first with its original token", async () => {
      const toolName = "system_create";
      const toolCalls = ["First", "Second"].map((title) => ({
        toolName,
        toolCallId: `create-${title}`,
        input: { entityType: "note", title },
      }));
      const toolResults = toolCalls.map(({ toolCallId, input }) => ({
        toolName,
        toolCallId,
        output: {
          needsConfirmation: true,
          toolName,
          summary: `Create ${input.title}?`,
          args: {
            ...input,
            confirmed: true,
            confirmationToken: `token-${input.title}`,
          },
        },
      }));
      mockAgentGenerateResult.steps = [{ toolCalls, toolResults }];
      const handler = mock(async () => ({ success: true as const }));
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        {
          pluginId: "system",
          tool: {
            name: toolName,
            description: "Create a note",
            inputSchema: { entityType: z.string(), title: z.string() },
            visibility: "trusted" as const,
            handler,
          },
        },
      ]);
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const room = "test-conversation";
      const pending = await service.chat(
        "Create both notes",
        room,
        adminConfirmationContext,
      );
      const [first, second] = pending.pendingConfirmations ?? [];
      if (!first || !second)
        throw new Error("Expected two independent approvals");
      const cancelled = await service.confirmPendingAction(
        room,
        false,
        second.id,
        adminConfirmationContext,
      );
      expect(cancelled.text).toBe("Action cancelled: Create Second?");
      expect(handler).not.toHaveBeenCalled();
      await service.confirmPendingAction(
        room,
        true,
        first.id,
        adminConfirmationContext,
      );
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith(
        {
          entityType: "note",
          title: "First",
          confirmed: true,
          confirmationToken: "token-First",
        },
        expect.any(Object),
      );
    });

    it("keeps multiple pending approvals distinct by approval id", async () => {
      mockAgentGenerateResult = {
        text: "Delete and update requested.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-delete",
                toolName: "delete_note",
                input: { noteId: "123" },
              },
              {
                toolCallId: "call-update",
                toolName: "update_note",
                input: { noteId: "456", title: "New title" },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-delete",
                toolName: "delete_note",
                output: {
                  needsConfirmation: true,
                  toolName: "delete_note",
                  summary: "Delete note 'Meeting Notes'?",
                  args: { noteId: "123" },
                },
              },
              {
                toolCallId: "call-update",
                toolName: "update_note",
                output: {
                  needsConfirmation: true,
                  toolName: "update_note",
                  summary: "Update note 'Roadmap'?",
                  args: { noteId: "456", title: "New title" },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const deleteHandler = mock(async () => ({ success: true as const }));
      const updateHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      const updateTool: Tool = {
        name: "update_note",
        description: "Update note",
        inputSchema: { noteId: z.string(), title: z.string() },
        visibility: "trusted",
        handler: updateHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock(() => [
        { pluginId: "test", tool: deleteTool },
        { pluginId: "test", tool: updateTool },
      ]);

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const pending = await service.chat(
        "delete and update",
        "test-conversation",
      );

      const deleteId = approvalIdOf(pending);
      const updateId = approvalIdOf(pending, 1);
      expect(pending.cards?.map((card) => card.id)).toEqual([
        deleteId,
        updateId,
      ]);

      const updateResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        updateId,
        adminConfirmationContext,
      );
      expect(updateResponse.text).toBe("Completed: Update note 'Roadmap'");
      expect(updateHandler).toHaveBeenCalledWith(
        { noteId: "456", title: "New title" },
        expect.any(Object),
      );
      expect(deleteHandler).not.toHaveBeenCalled();

      const deleteResponse = await service.confirmPendingAction(
        "test-conversation",
        true,
        deleteId,
        adminConfirmationContext,
      );
      expect(deleteResponse.text).toBe(
        "Completed: Delete note 'Meeting Notes'",
      );
      expect(deleteHandler).toHaveBeenCalledWith(
        { noteId: "123" },
        expect.any(Object),
      );
    });

    it("should cancel pending confirmation when user declines", async () => {
      setupConfirmationResponse();

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      // Chat triggers a tool that needs confirmation
      const id = approvalIdOf(
        await service.chat("delete my note", "test-conversation"),
      );

      // Cancel it
      const response = await service.confirmPendingAction(
        "test-conversation",
        false,
        id,
        adminConfirmationContext,
      );

      expect(response.text).toContain("cancelled");
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "assistant",
          content: expect.stringContaining("cancelled"),
          metadata: expect.objectContaining({
            cards: [
              expect.objectContaining({
                kind: "tool-approval",
                id,
                state: "output-denied",
              }),
            ],
          }),
        }),
      );
    });

    it("should execute confirmed actions with original permission and routing context", async () => {
      setupConfirmationResponse();

      const deleteHandler = mock(async () => ({ success: true as const }));
      const deleteTool: Tool = {
        name: "delete_note",
        description: "Delete note",
        inputSchema: { noteId: z.string() },
        visibility: "trusted",
        handler: deleteHandler,
      };
      mockMCPService.listAgentToolsForPermissionLevel = mock((level: string) =>
        level === "trusted" ? [{ pluginId: "test", tool: deleteTool }] : [],
      );

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const request = await service.chat(
        "delete my note",
        "test-conversation",
        {
          userPermissionLevel: "trusted",
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            identity: {
              kind: "user",
              userId: "usr_mira",
              canonicalId: "user:mira",
            },
            interfaceType: "matrix",
            role: "user",
            displayName: "Mira",
          },
        },
      );
      await service.confirmPendingAction(
        "test-conversation",
        true,
        approvalIdOf(request),
        {
          userPermissionLevel: "trusted",
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            identity: {
              kind: "user",
              userId: "usr_mira",
              canonicalId: "user:mira",
            },
            interfaceType: "matrix",
            role: "user",
            displayName: "Mira",
          },
        },
      );

      expect(
        mockMCPService.listAgentToolsForPermissionLevel,
      ).toHaveBeenCalledWith("trusted", undefined);
      expect(deleteHandler).toHaveBeenCalledWith(
        { noteId: "123" },
        expect.objectContaining({
          interfaceType: "matrix",
          channelId: "!room:example.org",
          channelName: "Ops",
          actor: {
            kind: "user",
            userId: "usr_mira",
            canonicalId: "user:mira",
          },
          displayName: "Mira",
          userPermissionLevel: "trusted",
        }),
      );
    });

    it("should return error when confirming without pending action", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.confirmPendingAction(
        "test-conversation",
        true,
        "approval:noop",
        adminConfirmationContext,
      );

      expect(response.text).toContain("No pending");
    });
  });

  describe("conversation actor lifecycle", () => {
    it("clears same-turn attachments from actor context after completion", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("describe this", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "image.png",
            mediaType: "image/png",
            data: new Uint8Array([1, 2, 3]),
            sizeBytes: 3,
          },
        ],
      });

      expect(
        getConversationActorAttachments(service, "test-conversation"),
      ).toEqual([]);
    });

    it("evicts idle conversation actors after the configured TTL", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, conversationActorIdleTtlMs: 5 },
      );

      await service.chat("hello", "test-conversation");
      expect(getConversationActorCount(service)).toBe(1);

      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the idle conversation actor to be evicted",
      );
    });

    it("does not evict actors while awaiting confirmation", async () => {
      mockAgentGenerateResult = {
        text: "Please confirm deleting the note.",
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
                  summary: "Delete note 'Meeting Notes'?",
                  args: { noteId: "123" },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, conversationActorIdleTtlMs: 5 },
      );

      await service.chat("delete my note", "test-conversation", {
        userPermissionLevel: "admin",
        interfaceType: "evaluation",
      });
      await pastIdleActorTtl();

      expect(getConversationActorCount(service)).toBe(1);
    });

    it("does not evict actors while queued messages are pending", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      mockGenerate.mockImplementation(async () => {
        await firstTurnGate;
        return {
          text: "done",
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, conversationActorIdleTtlMs: 5 },
      );

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => mockGenerate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");
      await pastIdleActorTtl();

      expect(getConversationActorCount(service)).toBe(1);

      releaseFirst();
      await Promise.all([first, second]);
    });

    it("continues a conversation after its idle actor is evicted", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory, conversationActorIdleTtlMs: 5 },
      );

      await service.chat("hello", "test-conversation");
      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the idle conversation actor to be evicted",
      );

      mockAgentGenerateResult = {
        text: "welcome back",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      };
      const response = await service.chat("again", "test-conversation");

      expect(response.text).toBe("welcome back");
      expect(getConversationActorCount(service)).toBe(1);
    });
  });

  describe("agent creation", () => {
    it("should create agent with character from BrainCharacterService", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello", "test-conversation");

      expect(mockAgentFactory).toHaveBeenCalledWith(
        expect.objectContaining({
          identity: expect.objectContaining({ name: "Test Brain" }),
        }),
      );
    });

    it("should pass plugin instructions from MCPService to agent factory", async () => {
      const mcpWithInstructions = createMockMCPService();
      mcpWithInstructions.getInstructions = mock(() => [
        "Always log unfulfilled requests.",
      ]);

      const service = AgentService.createFresh(
        mcpWithInstructions,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      await service.chat("Hello", "test-conversation");

      const createCallArgs = mockAgentFactory.mock.calls[0]?.[0];
      expect(createCallArgs?.pluginInstructions).toEqual([
        "Always log unfulfilled requests.",
      ]);
    });

    it("should pass brain-specific agent instructions to agent factory", async () => {
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        {
          agentFactory: mockAgentFactory,
          agentInstructions: ["Prefer team synthesis over publishing."],
        },
      );

      await service.chat("Hello", "test-conversation");

      const createCallArgs = mockAgentFactory.mock.calls[0]?.[0];
      expect(createCallArgs?.agentInstructions).toEqual([
        "Prefer team synthesis over publishing.",
      ]);
    });
  });

  describe("assistant turn facts", () => {
    const readSeed = (): BrainAgentResult => ({
      text: "Here is the outline.",
      steps: [
        {
          toolCalls: [
            {
              toolName: "system_get",
              toolCallId: "read-1",
              input: { entityType: "note", id: "seed" },
            },
          ],
          toolResults: [
            {
              toolName: "system_get",
              toolCallId: "read-1",
              output: {
                success: true,
                data: {
                  entity: { id: "seed", entityType: "note", content: "Seed" },
                },
              },
            },
          ],
        },
      ],
      usage: { inputTokens: 50, outputTokens: 10, totalTokens: 60 },
    });

    it("records when a completed turn started, what it read and which tools it called", async () => {
      mockAgentGenerateResult = readSeed();
      const savedMessages: unknown[] = [];
      mockConversationService.addMessage = mock(async (request) => {
        savedMessages.push(request);
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      const before = new Date().toISOString();
      await service.chat("Outline my seed note", "test-conversation");
      const after = new Date().toISOString();

      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: "Here is the outline.",
          metadata: expect.objectContaining({
            assistantTurn: {
              startedAt: expect.any(String),
              retrieved: [{ entityType: "note", entityId: "seed" }],
              toolCalls: [{ toolName: "system_get", ok: true }],
            },
          }),
        }),
      );
      const saved = z
        .object({
          role: z.string(),
          metadata: z.record(z.string(), z.unknown()).optional(),
        })
        .parse(savedMessages.at(-1));
      const startedAt = z
        .object({ assistantTurn: z.object({ startedAt: z.string() }) })
        .parse(saved.metadata).assistantTurn.startedAt;
      expect(startedAt >= before && startedAt <= after).toBe(true);
    });

    it("records no turn facts on a reply that awaits confirmation", async () => {
      mockAgentGenerateResult = {
        ...readSeed(),
        steps: [
          ...readSeed().steps,
          {
            toolCalls: [
              {
                toolName: "system_update",
                toolCallId: "update-1",
                input: { entityType: "note", id: "seed" },
              },
            ],
            toolResults: [
              {
                toolName: "system_update",
                toolCallId: "update-1",
                output: {
                  needsConfirmation: true,
                  toolName: "system_update",
                  summary: "Update seed?",
                  args: { entityType: "note", id: "seed", confirmed: true },
                },
              },
            ],
          },
        ],
      };
      const savedMessages: unknown[] = [];
      mockConversationService.addMessage = mock(async (request) => {
        savedMessages.push(request);
      });
      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );
      await service.chat("Update my seed note", "test-conversation");

      const saved = z
        .object({
          role: z.string(),
          metadata: z.record(z.string(), z.unknown()).optional(),
        })
        .parse(savedMessages.at(-1));
      expect(saved.role).toBe("assistant");
      expect(saved.metadata ?? {}).not.toHaveProperty("assistantTurn");
    });

    it.each([
      { awaitingConfirmation: false, carriesFacts: true },
      { awaitingConfirmation: true, carriesFacts: false },
    ])(
      "stores entity refs and contact candidates only on a completed reply (awaiting confirmation: $awaitingConfirmation)",
      async ({ awaitingConfirmation, carriesFacts }) => {
        const pendingStep = {
          toolCalls: [
            {
              toolName: "system_delete",
              toolCallId: "delete-1",
              input: { entityType: "note", id: "old" },
            },
          ],
          toolResults: [
            {
              toolName: "system_delete",
              toolCallId: "delete-1",
              output: {
                needsConfirmation: true,
                toolName: "system_delete",
                summary: "Delete old?",
                args: { entityType: "note", id: "old", confirmed: true },
              },
            },
          ],
        };
        mockAgentGenerateResult = {
          text: "Saved the draft.",
          steps: [
            {
              toolCalls: [
                {
                  toolName: "system_create",
                  toolCallId: "create-1",
                  input: { entityType: "note", title: "Draft" },
                },
                {
                  toolName: "agent_call",
                  toolCallId: "call-1",
                  input: { agent: "https://agent.example", message: "Hi" },
                },
              ],
              toolResults: [
                {
                  toolName: "system_create",
                  toolCallId: "create-1",
                  output: { success: true, data: { entityId: "draft" } },
                },
                {
                  toolName: "agent_call",
                  toolCallId: "call-1",
                  output: {
                    success: true,
                    data: {
                      agentContactCandidate: {
                        source: { kind: "url", url: "https://agent.example" },
                      },
                    },
                  },
                },
              ],
            },
            ...(awaitingConfirmation ? [pendingStep] : []),
          ],
          usage: { inputTokens: 50, outputTokens: 10, totalTokens: 60 },
        };
        const savedMessages: unknown[] = [];
        mockConversationService.addMessage = mock(async (request) => {
          savedMessages.push(request);
        });
        const service = AgentService.createFresh(
          mockMCPService,
          mockConversationService,
          mockCharacterService,
          mockProfileService,
          logger,
          { agentFactory: mockAgentFactory },
        );
        await service.chat("Save a draft", "test-conversation");

        const saved = z
          .object({
            role: z.string(),
            metadata: z.record(z.string(), z.unknown()).optional(),
          })
          .parse(savedMessages.at(-1));
        expect(saved.role).toBe("assistant");
        const metadata = saved.metadata ?? {};
        expect(Object.keys(metadata).sort()).toEqual(
          [
            "actor",
            "source",
            "userPermissionLevel",
            // A reply awaiting confirmation carries its approval card instead.
            ...(carriesFacts
              ? ["entityMemoryRefs", "agentContactCandidates", "assistantTurn"]
              : ["cards"]),
          ].sort(),
        );
        if (carriesFacts)
          expect(metadata).toMatchObject({
            entityMemoryRefs: [{ entityId: "draft", operation: "created" }],
            agentContactCandidates: [
              { source: { kind: "url", url: "https://agent.example" } },
            ],
          });
      },
    );
  });

  describe("toolResults in response", () => {
    it("uses a tool-result state prompt when a terminal tool call returns no model text", async () => {
      mockAgentGenerateResult = {
        text: "",
        steps: [
          {
            toolCalls: [
              {
                toolName: "playbook_manage",
                toolCallId: "call1",
                input: {
                  action: "start",
                  playbookId: "rover-onboarding",
                  lifecycle: "first-admin-web-chat",
                },
              },
            ],
            toolResults: [
              {
                toolName: "playbook_manage",
                toolCallId: "call1",
                output: {
                  success: true,
                  data: {
                    currentState: {
                      prompt:
                        "Rover is your personal knowledge and publishing brain. Want to continue?",
                    },
                    cards: [
                      {
                        kind: "actions",
                        id: "actions:playbook:run-1",
                        title: "Continue Rover Onboarding",
                        actions: [
                          {
                            type: "event",
                            id: "playbook:run-1:NEXT",
                            label: "Keep going",
                            event: "NEXT",
                          },
                        ],
                      },
                    ],
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 0, totalTokens: 50 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Start the Rover onboarding playbook.",
        "test-conversation",
      );

      expect(response.text).toBe(
        "Rover is your personal knowledge and publishing brain. Want to continue?",
      );
      expect(response.cards).toEqual([
        expect.objectContaining({ id: "actions:playbook:run-1" }),
      ]);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content:
            "Rover is your personal knowledge and publishing brain. Want to continue?",
        }),
      );
    });

    it("reports a failed tool call when the model returns no text after it", async () => {
      mockAgentGenerateResult = {
        text: "",
        steps: [
          {
            toolCalls: [
              {
                toolName: "playbook_manage",
                toolCallId: "call1",
                input: { action: "start", lifecycle: "first-knowledge-loop" },
              },
            ],
            toolResults: [
              {
                toolName: "playbook_manage",
                toolCallId: "call1",
                output: {
                  success: false,
                  error:
                    "Invalid playbook_manage input: playbookId is required for action=start.",
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 0, totalTokens: 50 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Start playbook first-knowledge-loop.",
        "test-conversation",
      );

      const expected =
        "I couldn't complete that: Invalid playbook_manage input: playbookId is required for action=start.";
      expect(response.text).toBe(expected);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: "assistant", content: expected }),
      );
    });

    it("should include tool results in response when agent calls tools", async () => {
      // Mock agent to return tool calls with data output
      mockAgentGenerateResult = {
        text: "I found some notes for you.",
        steps: [
          {
            toolCalls: [
              {
                toolName: "search",
                toolCallId: "call1",
                input: { query: "typescript" },
              },
            ],
            toolResults: [
              {
                toolName: "search",
                toolCallId: "call1",
                output: {
                  success: true,
                  data: { results: ["note1", "note2"] },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 100, totalTokens: 150 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Search for typescript",
        "test-conversation",
      );

      expect(response.toolResults).toBeDefined();
      expect(response.toolResults?.length).toBe(1);
      expect(response.toolResults?.[0]?.toolName).toBe("search");
      expect(response.toolResults?.[0]?.data).toEqual({
        results: ["note1", "note2"],
      });
    });

    it("should include attachment cards for document generation results", async () => {
      mockAgentGenerateResult = {
        text: "Queued PDF generation.",
        steps: [
          {
            toolCalls: [
              {
                toolName: "system_generate",
                toolCallId: "call1",
                input: {
                  entityType: "document",
                  source: {
                    kind: "attachment",
                    sourceEntityType: "deck",
                    sourceEntityId: "deck-1",
                    attachmentType: "carousel",
                  },
                },
              },
            ],
            toolResults: [
              {
                toolName: "system_generate",
                toolCallId: "call1",
                output: {
                  success: true,
                  data: {
                    jobId: "job-1",
                    documentId: "deck-carousel",
                    attachment: {
                      mediaType: "application/pdf",
                      url: "/api/chat/attachments/document?id=deck-carousel",
                      downloadUrl:
                        "/api/chat/attachments/document?id=deck-carousel&download=1",
                      filename: "deck-carousel.pdf",
                      source: {
                        entityType: "document",
                        entityId: "deck-carousel",
                        attachmentType: "carousel",
                      },
                    },
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 20, totalTokens: 70 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Generate a carousel PDF",
        "test-conversation",
      );

      expect(response.cards).toEqual([
        {
          kind: "attachment",
          id: "attachment:deck-carousel",
          jobId: "job-1",
          title: "deck-carousel.pdf",
          description:
            "PDF generation has been queued. This artifact will open once the job completes.",
          attachment: {
            mediaType: "application/pdf",
            url: "/api/chat/attachments/document?id=deck-carousel",
            downloadUrl:
              "/api/chat/attachments/document?id=deck-carousel&download=1",
            filename: "deck-carousel.pdf",
            source: {
              entityType: "document",
              entityId: "deck-carousel",
              attachmentType: "carousel",
            },
          },
        },
      ]);
    });

    it("should include attachment cards for image generation results", async () => {
      mockAgentGenerateResult = {
        text: "Queued image generation.",
        steps: [
          {
            toolCalls: [
              {
                toolName: "system_create",
                toolCallId: "call1",
                input: {
                  entityType: "image",
                  prompt: "Generate a mossy robot",
                },
              },
            ],
            toolResults: [
              {
                toolName: "system_create",
                toolCallId: "call1",
                output: {
                  success: true,
                  data: {
                    entityId: "mossy-robot",
                    status: "generating",
                    jobId: "job-1",
                    attachment: {
                      mediaType: "image/png",
                      url: "/api/chat/attachments/image?id=mossy-robot",
                      downloadUrl:
                        "/api/chat/attachments/image?id=mossy-robot&download=1",
                      filename: "mossy-robot.png",
                      source: {
                        entityType: "image",
                        entityId: "mossy-robot",
                        attachmentType: "generated",
                      },
                    },
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 50, outputTokens: 20, totalTokens: 70 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Generate a mossy robot",
        "test-conversation",
      );

      const expectedCards = [
        {
          kind: "attachment" as const,
          id: "attachment:mossy-robot",
          jobId: "job-1",
          title: "mossy-robot.png",
          description:
            "image generation has been queued. This artifact will open once the job completes.",
          attachment: {
            mediaType: "image/png",
            url: "/api/chat/attachments/image?id=mossy-robot",
            downloadUrl:
              "/api/chat/attachments/image?id=mossy-robot&download=1",
            filename: "mossy-robot.png",
            source: {
              entityType: "image",
              entityId: "mossy-robot",
              attachmentType: "generated",
            },
          },
        },
      ];
      expect(response.cards).toEqual(expectedCards);
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content: "Queued image generation.",
          metadata: expect.objectContaining({
            cards: expectedCards,
            entityMemoryRefs: [
              {
                entityType: "image",
                entityId: "mossy-robot",
                operation: "created",
                status: "generating",
              },
            ],
          }),
        }),
      );
    });

    it("should return empty toolResults array when no tools are called", async () => {
      mockAgentGenerateResult = {
        text: "Hello! How can I help you?",
        steps: [],
        usage: { inputTokens: 50, outputTokens: 20, totalTokens: 70 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat("Hello", "test-conversation");

      expect(response.toolResults).toBeDefined();
      expect(response.toolResults?.length).toBe(0);
    });

    it("caps and sorts structured entity search sources by score", async () => {
      mockAgentGenerateResult = {
        text: "Your notes describe resilience as graceful degradation.",
        steps: [
          {
            toolCalls: [
              {
                toolCallId: "call-search",
                toolName: "system_search",
                input: { query: "resilience", entityType: "note" },
              },
            ],
            toolResults: [
              {
                toolCallId: "call-search",
                toolName: "system_search",
                output: {
                  success: true,
                  data: {
                    results: [
                      {
                        entity: {
                          id: "security",
                          entityType: "note",
                          content: "Security policy content.",
                          metadata: { title: "Security Policy" },
                        },
                        score: 0.42,
                        excerpt: "Security policy content.",
                      },
                      {
                        entity: {
                          id: "resilience-note",
                          entityType: "note",
                          content:
                            "Resilience preserves essential function under stress.",
                          metadata: { title: "Resilience Is Not Redundancy" },
                        },
                        score: 0.91,
                        excerpt:
                          "Resilience preserves essential function under stress.",
                      },
                      {
                        entity: {
                          id: "distributed-systems-primer",
                          entityType: "note",
                          content: "Distributed systems fail in partial ways.",
                          metadata: {
                            title: "Distributed Systems: A Practical Primer",
                          },
                        },
                        score: 0.83,
                        excerpt: "Distributed systems fail in partial ways.",
                      },
                      {
                        entity: {
                          id: "green-software",
                          entityType: "note",
                          content: "Carbon efficiency notes.",
                          metadata: { title: "Green Software" },
                        },
                        score: 0.35,
                        excerpt: "Carbon efficiency notes.",
                      },
                      {
                        entity: {
                          id: "resilience-post",
                          entityType: "post",
                          content: "Redundancy is not resilience.",
                          metadata: { title: "More Replicas Are Not Enough" },
                        },
                        score: 0.87,
                        excerpt: "Redundancy is not resilience.",
                      },
                    ],
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 25, outputTokens: 40, totalTokens: 65 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "what do we know about resilience?",
        "test-conversation",
      );

      const expectedSourcesCard = {
        kind: "sources" as const,
        id: "sources:tool-results",
        title: "Retrieved sources",
        sources: [
          {
            id: "note:resilience-note",
            title: "Resilience Is Not Redundancy",
            source: "note",
            entityType: "note",
            entityId: "resilience-note",
            excerpt: "Resilience preserves essential function under stress.",
            provenance: { toolName: "system_search", score: 0.91 },
          },
          {
            id: "post:resilience-post",
            title: "More Replicas Are Not Enough",
            source: "post",
            entityType: "post",
            entityId: "resilience-post",
            excerpt: "Redundancy is not resilience.",
            provenance: { toolName: "system_search", score: 0.87 },
          },
          {
            id: "note:distributed-systems-primer",
            title: "Distributed Systems: A Practical Primer",
            source: "note",
            entityType: "note",
            entityId: "distributed-systems-primer",
            excerpt: "Distributed systems fail in partial ways.",
            provenance: { toolName: "system_search", score: 0.83 },
          },
        ],
      };
      expect(response.cards).toContainEqual(expectedSourcesCard);
      expect(response.cards).not.toContainEqual(
        expect.objectContaining({
          sources: expect.arrayContaining([
            expect.objectContaining({ entityId: "security" }),
          ]),
        }),
      );
      expect(mockConversationService.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [expectedSourcesCard],
          }),
        }),
      );
    });

    it("should include multiple tool results when agent calls multiple tools", async () => {
      mockAgentGenerateResult = {
        text: "Here's what I found.",
        steps: [
          {
            toolCalls: [
              {
                toolName: "search",
                toolCallId: "call1",
                input: { query: "typescript" },
              },
            ],
            toolResults: [
              {
                toolName: "search",
                toolCallId: "call1",
                output: { success: true, data: { results: ["note1"] } },
              },
            ],
          },
          {
            toolCalls: [
              {
                toolName: "get_note",
                toolCallId: "call2",
                input: { id: "note1" },
              },
            ],
            toolResults: [
              {
                toolName: "get_note",
                toolCallId: "call2",
                output: {
                  success: true,
                  data: {
                    title: "TypeScript Guide",
                    content: "Content here...",
                  },
                },
              },
            ],
          },
        ],
        usage: { inputTokens: 100, outputTokens: 150, totalTokens: 250 },
      };

      const service = AgentService.createFresh(
        mockMCPService,
        mockConversationService,
        mockCharacterService,
        mockProfileService,
        logger,
        { agentFactory: mockAgentFactory },
      );

      const response = await service.chat(
        "Find typescript notes and show me the first one",
        "test-conversation",
      );

      expect(response.toolResults?.length).toBe(2);
      expect(response.toolResults?.[0]?.toolName).toBe("search");
      expect(response.toolResults?.[0]?.data).toBeDefined();
      expect(response.toolResults?.[1]?.toolName).toBe("get_note");
      expect(response.toolResults?.[1]?.data).toBeDefined();
    });
  });
});
