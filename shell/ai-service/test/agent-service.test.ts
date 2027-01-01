import { createMockMCPService } from "@brains/mcp-service/test";
import { describe, expect, it, beforeEach, mock } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";
import { deferred } from "@brains/utils/deferred";
import { setImmediate as nextTurn } from "node:timers/promises";
import { AgentService } from "../src/agent-service";
import { waitUntil } from "@brains/test-utils";
import type { ConversationMessageActor } from "@brains/conversation-service";
import type { BrainAgentResult } from "../src/agent-types";
import type { BrainCallOptions } from "../src/brain-agent";
import type { ModelMessage } from "ai";
import {
  AgentFixture,
  pastIdleActorTtl,
  withoutStartingQueuedWork,
  getConversationActorCount,
  getConversationActorAttachments,
} from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
  });

  describe("chat", () => {
    it("should send message to agent and return response", async () => {
      const service = fixture.create();

      const response = await service.chat(
        "Hello, how are you?",
        "test-conversation",
      );

      expect(response.text).toBe("I found some results for you.");
      expect(response.usage.totalTokens).toBe(150);
      expect(response.pendingConfirmations).toBeUndefined();
      expect(response.cards).toBeUndefined();
      expect(fixture.generate).toHaveBeenCalled();
    });

    it("serializes concurrent messages in the same conversation and returns each caller its own response", async () => {
      let releaseFirst!: () => void;
      const firstTurnGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      let callCount = 0;
      fixture.generate.mockImplementation(async () => {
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

      const service = fixture.create();

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => fixture.generate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");

      await withoutStartingQueuedWork();
      expect(fixture.generate).toHaveBeenCalledTimes(1);

      releaseFirst();
      const [firstResponse, secondResponse] = await Promise.all([
        first,
        second,
      ]);

      expect(firstResponse.text).toBe("response-1");
      expect(secondResponse.text).toBe("response-2");
      expect(fixture.generate).toHaveBeenCalledTimes(2);
    });

    it("cancels an active turn with the original abort reason", async () => {
      let modelSignal: AbortSignal | undefined;
      fixture.generate.mockImplementation(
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
      const service = fixture.create();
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
      fixture.generate.mockImplementation(async () => {
        await firstTurnGate;
        return fixture.result;
      });
      const service = fixture.create();
      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => fixture.generate.mock.calls.length > 0,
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
      expect(fixture.generate).toHaveBeenCalledTimes(1);

      releaseFirst();
      await first;
      await withoutStartingQueuedWork();
      expect(fixture.generate).toHaveBeenCalledTimes(1);
      await service.shutdown();
    });

    it("terminally cancels active and queued turns during shutdown", async () => {
      let modelSignal: AbortSignal | undefined;
      fixture.generate.mockImplementation(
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
      const service = fixture.create();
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
      expect(fixture.generate).toHaveBeenCalledTimes(1);
      expect(
        await service
          .chat("after", "test-conversation")
          .catch((error: unknown) => error),
      ).toBe(activeError);
    });

    it("drains a cancellation-ignoring model call before shutdown settles", async () => {
      const entered = deferred();
      const release = deferred();
      const addMessage = mock(fixture.conversations.addMessage);
      fixture.conversations.addMessage = addMessage;
      let modelSignal: AbortSignal | undefined;
      fixture.generate.mockImplementation(async (params) => {
        modelSignal = params.abortSignal;
        entered.resolve();
        await release.promise;
        return fixture.result;
      });
      const service = fixture.create();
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
      fixture.generate.mockImplementation(async () => {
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

      const service = fixture.create();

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
      expect(fixture.generate).toHaveBeenCalledTimes(10);
    });

    it("should return a warming response without calling the model when the semantic index is not ready", async () => {
      const service = fixture.create({
        indexReadiness: { isIndexReady: () => false },
      });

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
      expect(fixture.generate).not.toHaveBeenCalled();
    });

    it("should include user message in messages array", async () => {
      const service = fixture.create();

      await service.chat("Search for notes", "test-conversation");

      expect(fixture.generate).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: expect.arrayContaining([
            { role: "user", content: "Search for notes" },
          ]),
        }),
      );
    });

    it("should load conversation history from ConversationService", async () => {
      // Mock existing messages in conversation
      fixture.conversations.getMessages = mock(() =>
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

      const service = fixture.create();

      await service.chat("New message", "test-conversation");

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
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
      fixture.conversations.getMessages = mock(() =>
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

      const service = fixture.create();

      await service.chat("What happened?", "shared-conversation", {
        userPermissionLevel: "public",
        interfaceType: "evaluation",
      });

      const serializedMessages = JSON.stringify(
        fixture.generate.mock.calls[0]?.[0].messages,
      );
      expect(serializedMessages).toContain("public context");
      expect(serializedMessages).not.toContain("restricted phrase");
      expect(serializedMessages).not.toContain("Show the restricted note");
      expect(fixture.conversations.addMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          role: "user",
          metadata: expect.objectContaining({
            userPermissionLevel: "public",
          }),
        }),
      );
    });

    it("injects stored entity memory metadata into the model turn without polluting visible history text", async () => {
      fixture.conversations.getMessages = mock(() =>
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

      const service = fixture.create();

      await service.chat("Use that image", "test-conversation");

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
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

    it("should save messages to ConversationService", async () => {
      const service = fixture.create();

      await service.chat("Hello", "test-conversation");

      // Should save user message and assistant response
      expect(fixture.conversations.addMessage).toHaveBeenCalledTimes(2);
    });

    it("should persist chat actor and source metadata on conversation messages", async () => {
      const service = fixture.create();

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

      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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

      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
      const service = fixture.create({
        canonicalIdentityResolver: { enrichActor },
      });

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
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
      expect(fixture.generate).toHaveBeenLastCalledWith(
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
      const service = fixture.create({
        canonicalIdentityResolver: { enrichActor },
      });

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

      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
      const service = fixture.create({
        canonicalIdentityResolver: { enrichActor },
      });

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
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
      const service = fixture.create({
        assistantAgentId: "brain:relay",
      });

      await service.chat("Hello", "test-conversation");

      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
      const service = fixture.create();

      await service.chat("Hello", "test-conversation");

      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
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
  describe("conversation actor lifecycle", () => {
    it("clears same-turn attachments from actor context after completion", async () => {
      const service = fixture.create();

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
      const service = fixture.create({ conversationActorIdleTtlMs: 5 });

      await service.chat("hello", "test-conversation");
      expect(getConversationActorCount(service)).toBe(1);

      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the idle conversation actor to be evicted",
      );
    });

    it("does not evict actors while awaiting confirmation", async () => {
      fixture.result = {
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
      const service = fixture.create({ conversationActorIdleTtlMs: 5 });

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
      fixture.generate.mockImplementation(async () => {
        await firstTurnGate;
        return {
          text: "done",
          steps: [],
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        };
      });
      const service = fixture.create({ conversationActorIdleTtlMs: 5 });

      const first = service.chat("first", "test-conversation");
      await waitUntil(
        () => fixture.generate.mock.calls.length > 0,
        "the first turn to reach the model",
      );
      const second = service.chat("second", "test-conversation");
      await pastIdleActorTtl();

      expect(getConversationActorCount(service)).toBe(1);

      releaseFirst();
      await Promise.all([first, second]);
    });

    it("continues a conversation after its idle actor is evicted", async () => {
      const service = fixture.create({ conversationActorIdleTtlMs: 5 });

      await service.chat("hello", "test-conversation");
      await waitUntil(
        () => getConversationActorCount(service) === 0,
        "the idle conversation actor to be evicted",
      );

      fixture.result = {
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
      const service = fixture.create();

      await service.chat("Hello", "test-conversation");

      expect(fixture.factory).toHaveBeenCalledWith(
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
        fixture.conversations,
        fixture.character,
        fixture.profile,
        fixture.logger,
        { agentFactory: fixture.factory },
      );

      await service.chat("Hello", "test-conversation");

      const createCallArgs = fixture.factory.mock.calls[0]?.[0];
      expect(createCallArgs?.pluginInstructions).toEqual([
        "Always log unfulfilled requests.",
      ]);
    });

    it("should pass brain-specific agent instructions to agent factory", async () => {
      const service = fixture.create({
        agentInstructions: ["Prefer team synthesis over publishing."],
      });

      await service.chat("Hello", "test-conversation");

      const createCallArgs = fixture.factory.mock.calls[0]?.[0];
      expect(createCallArgs?.agentInstructions).toEqual([
        "Prefer team synthesis over publishing.",
      ]);
    });
  });
});
