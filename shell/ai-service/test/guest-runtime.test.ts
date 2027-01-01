import { afterEach, describe, expect, it, mock, type Mock } from "bun:test";
import type {
  IBrainCharacterService,
  IAnchorProfileService,
} from "@brains/identity-service";
import {
  guestInterfaceType,
  getGuestSourceCards,
  RELATED_READING_ID,
  type GuestTurnSettlement,
} from "@brains/contracts/chat";
import {
  consultationInterfaceType,
  networkAskMessage,
} from "@brains/contracts";
import { testGuestExecution } from "./fixtures/guest-execution";
import { createMockMCPService } from "@brains/mcp-service/test";
import type { Tool, IMCPService } from "@brains/mcp-service";
import type {
  IConversationService,
  Message,
} from "@brains/conversation-service";
import { createSilentLogger } from "@brains/test-utils";
import { AgentService } from "../src/agent-service";
import {
  AIProviderDeclinedError,
  aiProviderDeclinedMessage,
} from "../src/errors";
import { EmbeddingUsageMeter } from "../src/embedding-usage-meter";
import { GenerationUsageMeter } from "../src/generation-usage-meter";
import { GuestTurnFailedError } from "../src/guest-turn-failure";
import { noModelCallPricing, nothingCalled } from "../src/openai-guest-pricing";
import { filterToolsForCallOptions } from "../src/brain-agent";
import { convertToSDKTools } from "../src/sdk-tools";
import type { AgentConversationStore } from "../src/turn-message-recorder";
import type {
  BrainAgent,
  BrainAgentConfig,
  BrainAgentFactory,
  ChatContext,
  AgentConfig,
  ActorEnricher,
} from "../src/agent-types";

const guestContext: ChatContext = {
  guestExecution: testGuestExecution,
  interfaceType: guestInterfaceType,
  userPermissionLevel: "public",
  isAnchor: false,
};
type Conversation = NonNullable<
  Awaited<ReturnType<IConversationService["getConversation"]>>
>;
const conversation: Conversation = {
  id: "visitor-conversation",
  sessionId: "visitor-conversation",
  channelId: "visitor-conversation",
  interfaceType: guestInterfaceType,
  personId: null,
  started: new Date().toISOString(),
  lastActive: new Date().toISOString(),
  created: new Date().toISOString(),
  updated: new Date().toISOString(),
  metadata: "{}",
};

function tool(name: string, overrides: Partial<Tool> = {}): Tool {
  return {
    name,
    description: name,
    inputSchema: {},
    visibility: "public",
    sideEffects: "none",
    handler: mock(async () => ({ success: true as const })),
    ...overrides,
  };
}

const services: AgentService[] = [];
afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.shutdown()));
});

interface GuestRuntimeHarness {
  mcp: IMCPService;
  service: AgentService;
  generate: Mock<BrainAgent["generate"]>;
  factory: Mock<BrainAgentFactory>;
  conversations: {
    [K in keyof AgentConversationStore]: Mock<AgentConversationStore[K]>;
  };
  getCharacter: Mock<IBrainCharacterService["getCharacter"]>;
  getProfile: Mock<IAnchorProfileService["getProfile"]>;
  getInstructions: Mock<IMCPService["getInstructions"]>;
  agentContextProvider: Mock<NonNullable<AgentConfig["agentContextProvider"]>>;
  uploadAttachmentResolver: Mock<
    NonNullable<AgentConfig["uploadAttachmentResolver"]>
  >;
  canonicalIdentityResolver: {
    enrichActor: Mock<ActorEnricher["enrichActor"]>;
  };
}

function harness(
  stored: Conversation | null = conversation,
  history: Message[] = [],
  config: Partial<AgentConfig> = {},
  meterAuxiliary = true,
): GuestRuntimeHarness {
  const generate = mock<BrainAgent["generate"]>(async () => ({
    text: "Public answer",
    steps: [],
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
  }));
  const factory = mock((config: BrainAgentConfig): BrainAgent => {
    void config;
    return { generate };
  });
  const conversations = {
    startConversation: mock(async () => conversation.id),
    getConversation: mock(async () => stored),
    getMessages: mock(async () => history),
    addMessage: mock(async () => {}),
  } satisfies AgentConversationStore;
  const getCharacter = mock(() => ({
    name: "PRIVATE CHARACTER",
    role: "private role",
    purpose: "private purpose",
    values: ["PRIVATE VALUE"],
  }));
  const getProfile = mock(() => ({
    name: "PRIVATE ANCHOR",
    description: "private description",
    email: "private@example.test",
  }));
  const mcp = createMockMCPService();
  const getInstructions = mock(() => ["PRIVATE PLUGIN INSTRUCTIONS"]);
  mcp.getInstructions = getInstructions;
  const agentContextProvider = mock(async () => []);
  const uploadAttachmentResolver = mock(async () => null);
  const canonicalIdentityResolver = {
    enrichActor: mock<ActorEnricher["enrichActor"]>(async (actor) => actor),
  };
  const service = AgentService.createFresh(
    mcp,
    conversations,
    { getCharacter },
    { getProfile },
    createSilentLogger(),
    {
      agentFactory: factory,
      agentInstructions: ["PRIVATE BRAIN INSTRUCTIONS"],
      agentContextProvider,
      uploadAttachmentResolver,
      canonicalIdentityResolver,
      ...(meterAuxiliary
        ? { generationUsage: GenerationUsageMeter.createFresh() }
        : {}),
      ...config,
    },
  );
  services.push(service);
  return {
    mcp,
    service,
    generate,
    factory,
    conversations,
    getCharacter,
    getProfile,
    getInstructions,
    agentContextProvider,
    uploadAttachmentResolver,
    canonicalIdentityResolver,
  };
}

describe("account consultation boundary", () => {
  it("only reviews as the local requester, never generates, and dispatches once in the same channel", async () => {
    const id = "account-ask";
    const actor = {
      identity: { kind: "user" as const, userId: "sam" },
      displayName: "Sam",
      interfaceType: consultationInterfaceType,
      role: "user" as const,
    };
    const context: ChatContext = {
      actor,
      interfaceType: consultationInterfaceType,
      interfaceId: "web-chat",
      channelId: id,
      userPermissionLevel: "public",
      isAnchor: false,
    };
    const h = harness({
      ...conversation,
      id,
      sessionId: id,
      channelId: id,
      interfaceType: consultationInterfaceType,
      personId: "p",
      metadata: JSON.stringify({ reviewerId: "sam" }),
    });
    const question = "Should I use compost?";
    let sends = 0;
    const network = tool("network_ask", {
      handler: async (args, caller) => {
        expect(caller).toMatchObject({
          actor: actor.identity,
          interfaceType: consultationInterfaceType,
          peerMessageReview: true,
          userPermissionLevel: "public",
        });
        if (
          sends === 0 &&
          JSON.stringify(args) === JSON.stringify({ question })
        )
          return {
            needsConfirmation: true,
            toolName: "network_ask",
            summary: "To: jo.example",
            preview: networkAskMessage(question),
            args: {
              question,
              recipients: ["jo.example"],
              confirmed: true,
              confirmationToken: "secret-token",
            },
          };
        sends++;
        return {
          success: true,
          data: {
            answers: [{ agent: "jo.example", answer: "Yes", sources: [] }],
          },
        };
      },
    });
    h.mcp.listAgentToolsForPermissionLevel = (): ReturnType<
      IMCPService["listAgentToolsForPermissionLevel"]
    > => [{ pluginId: "test", tool: network }];
    const other = {
      ...context,
      actor: {
        ...actor,
        identity: { kind: "user" as const, userId: "another" },
      },
    };
    await expect(h.service.chat(question, id, other)).rejects.toThrow(
      "Consultation unavailable",
    );
    await expect(
      h.service.chat(question, id, { ...context, interfaceType: "web-chat" }),
    ).rejects.toThrow("Consultation unavailable");
    const result = await h.service.chat(question, id, context);
    const [approval] = result.pendingConfirmations ?? [];
    if (!approval) throw new Error(`Expected a proposal: ${result.text}`);
    expect(approval.args).toMatchObject({
      question,
      recipients: ["jo.example"],
    });
    expect((await h.service.chat("yes", id, context)).approvalState).toBe(
      "waiting",
    );
    expect(JSON.stringify(result)).not.toContain("secret-token");
    for (const wrong of [
      other,
      { ...context, channelId: "other" },
      { ...context, interfaceType: "web-chat" },
    ]) {
      const denied = await h.service.confirmPendingAction(
        id,
        true,
        approval.id,
        wrong,
      );
      expect(denied.toolResults).toBeUndefined();
    }
    expect(sends).toBe(0);
    const sent = await h.service.confirmPendingAction(
      id,
      true,
      approval.id,
      context,
    );
    expect(sent.toolResults?.[0]?.data).toMatchObject({
      answers: [{ agent: "jo.example" }],
    });
    await h.service.confirmPendingAction(id, true, approval.id, context);
    expect(sends).toBe(1);
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.conversations.getMessages).not.toHaveBeenCalled();
  });
});

describe("guest runtime boundary", () => {
  it("rejects privilege, anchor, actor, source and attachment escalation before model or storage writes", async () => {
    const h = harness();
    const escalations: ChatContext[] = [
      { userPermissionLevel: "admin" },
      { userPermissionLevel: "trusted" },
      { isAnchor: true },
      {
        actor: {
          identity: { kind: "user", userId: "owner" },
          displayName: "Owner",
          interfaceType: "web-chat",
          role: "user",
        },
      },
      { source: { channelName: "Private inbox" } },
      {
        attachments: [
          {
            kind: "text",
            filename: "private.txt",
            mediaType: "text/plain",
            content: "PRIVATE",
          },
        ],
      },
    ];
    for (const escalation of escalations) {
      await expect(
        h.service.chat("hello", conversation.id, {
          ...guestContext,
          ...escalation,
        }),
      ).rejects.toThrow("Guest execution denied");
    }
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.conversations.startConversation).not.toHaveBeenCalled();
    expect(h.conversations.addMessage).not.toHaveBeenCalled();
  });

  it("requires reserved runtime limits and rejects oversized input before storage writes", async () => {
    const h = harness();
    await expect(
      h.service.chat("hello", conversation.id, {
        interfaceType: guestInterfaceType,
        userPermissionLevel: "public",
      }),
    ).rejects.toThrow("Guest execution limits required");
    await expect(
      h.service.chat(
        "x".repeat(testGuestExecution.limits.messageCharacters + 1),
        conversation.id,
        guestContext,
      ),
    ).rejects.toThrow("Guest input limit exceeded");
    expect(h.conversations.getMessages).not.toHaveBeenCalled();
    expect(h.conversations.addMessage).not.toHaveBeenCalled();
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("surfaces failed guest execution as a failure rather than a successful error-text response", async () => {
    const h = harness();
    h.generate.mockImplementationOnce(async () => {
      throw new Error("PRIVATE execution details");
    });
    const response = await h.service.chat(
      "Question",
      conversation.id,
      guestContext,
    );
    expect(response).toMatchObject({
      text: "",
      error: "Guest execution unavailable",
      // The model was asked, and never said what that took.
      guestSettlement: { cost: { state: "unknown" } },
    });
    expect(JSON.stringify(response)).not.toContain("PRIVATE");
  });

  describe("settles a failed turn at what it had cost by then", () => {
    const answered: GuestTurnSettlement = {
      usage: {
        modelCalls: 1,
        inputTokens: 10,
        cachedInputTokens: 0,
        outputTokens: 4,
        reasoningTokens: 0,
        embeddingTokens: 0,
      },
      cost: { state: "known", microUsd: 9, pricing: "test-revision" },
    };
    const failing = async (h: GuestRuntimeHarness): Promise<unknown> => {
      const response = await h.service.chat(
        "Question",
        conversation.id,
        guestContext,
      );
      expect(response.text).toBe("");
      expect(response.error).toBe("Guest execution unavailable");
      return response.guestSettlement?.cost;
    };

    it("nothing, when the question could not be stored", async () => {
      const h = harness();
      h.conversations.addMessage.mockImplementationOnce(async () => {
        throw new Error("The database is locked");
      });
      expect(await failing(h)).toMatchObject({ state: "known", microUsd: 0 });
      expect(h.generate).not.toHaveBeenCalled();
    });

    it("the calls that finished before one failed, with their embeddings", async () => {
      const embeddingUsage = EmbeddingUsageMeter.createFresh();
      const h = harness(conversation, [], { embeddingUsage });
      h.generate.mockImplementationOnce(async () => {
        embeddingUsage.record("openai:text-embedding-3-small", 1_000);
        throw new GuestTurnFailedError(new Error("Provider failed"), answered);
      });
      expect(await failing(h)).toMatchObject({ state: "known", microUsd: 29 });
    });

    it("the whole answer, when the reply could not be stored", async () => {
      const h = harness();
      h.generate.mockImplementationOnce(async () => {
        h.conversations.addMessage.mockImplementationOnce(async () => {
          throw new Error("The database is locked");
        });
        return {
          text: "Public answer",
          steps: [],
          usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
          guestSettlement: answered,
        };
      });
      expect(await failing(h)).toMatchObject({ state: "known", microUsd: 9 });
    });
  });

  it("tells a guest the provider declined, as a failed turn with its cost and no provider detail", async () => {
    const h = harness();
    // A second decline after the one retry reaches the service as this error.
    h.generate.mockImplementationOnce(async () => {
      throw new GuestTurnFailedError(
        new AIProviderDeclinedError(new Error("PRIVATE flagged prompt detail")),
        nothingCalled,
      );
    });
    const response = await h.service.chat(
      "Question",
      conversation.id,
      guestContext,
    );
    expect(response).toEqual({
      text: aiProviderDeclinedMessage,
      error: aiProviderDeclinedMessage,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      guestSettlement: nothingCalled,
    });
    expect(JSON.stringify(response)).not.toContain("PRIVATE");
  });

  it("keeps a guest's next failure generic after a declined turn", async () => {
    const h = harness();
    h.generate.mockImplementationOnce(async () => {
      throw new AIProviderDeclinedError(new Error("flagged"));
    });
    await h.service.chat("Question", conversation.id, guestContext);
    h.generate.mockImplementationOnce(async () => {
      throw new Error("PRIVATE execution details");
    });
    expect(
      await h.service.chat("Another", conversation.id, guestContext),
    ).toMatchObject({ text: "", error: "Guest execution unavailable" });
  });

  it("never creates a missing guest conversation or reads an operator conversation", async () => {
    for (const stored of [
      null,
      { ...conversation, interfaceType: "web-chat" },
      { ...conversation, personId: "owner" },
    ]) {
      const h = harness(stored);
      await expect(
        h.service.chat("hello", conversation.id, guestContext),
      ).rejects.toThrow("Guest conversation unavailable");
      expect(h.generate).not.toHaveBeenCalled();
      expect(h.conversations.getMessages).not.toHaveBeenCalled();
      expect(h.conversations.startConversation).not.toHaveBeenCalled();
    }
  });

  it("denies authenticated runtime access to a guest conversation", async () => {
    const h = harness();
    await expect(
      h.service.chat("hello", conversation.id, {
        interfaceType: "web-chat",
        userPermissionLevel: "admin",
      }),
    ).rejects.toThrow("Guest conversation unavailable");
    expect(h.generate).not.toHaveBeenCalled();
  });

  it("gives the guest the brain's identity and public profile, but no email, enrichment, uploads or private history", async () => {
    const history: Message[] = [
      {
        id: "public-message",
        conversationId: conversation.id,
        role: "assistant",
        content: "Previous public answer",
        timestamp: new Date().toISOString(),
        metadata: JSON.stringify({
          userPermissionLevel: "public",
          entityMemoryRefs: [
            {
              entityType: "note",
              entityId: "PRIVATE REF",
              title: "PRIVATE TITLE",
            },
          ],
          uploadRefs: [
            {
              filename: "PRIVATE FILE",
              mediaType: "text/plain",
              source: { kind: "upload", id: "private-upload" },
            },
          ],
        }),
      },
      {
        id: "private-message",
        conversationId: conversation.id,
        role: "user",
        content: "PRIVATE HISTORY",
        timestamp: new Date().toISOString(),
        metadata: JSON.stringify({ userPermissionLevel: "admin" }),
      },
    ];
    const h = harness(conversation, history);
    const result = await h.service.chat("hello", conversation.id, guestContext);
    expect(result.text).toBe("Public answer");
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(h.generate.mock.calls[0]?.[0].options.guestExecution).toEqual(
      testGuestExecution,
    );
    expect(h.conversations.startConversation).not.toHaveBeenCalled();
    expect(h.agentContextProvider).not.toHaveBeenCalled();
    expect(h.uploadAttachmentResolver).not.toHaveBeenCalled();
    expect(h.canonicalIdentityResolver.enrichActor).not.toHaveBeenCalled();
    const [guestConfig] = h.factory.mock.calls[0] ?? [];
    expect(guestConfig?.identity.name).toBe("PRIVATE CHARACTER");
    expect(guestConfig?.profile?.name).toBe("PRIVATE ANCHOR");
    expect(JSON.stringify(h.factory.mock.calls)).not.toContain(
      "private@example.test",
    );
    expect(JSON.stringify(h.generate.mock.calls)).not.toContain("PRIVATE");
    expect(JSON.stringify(h.generate.mock.calls)).toContain(
      "Previous public answer",
    );
    expect(h.conversations.addMessage).toHaveBeenCalledTimes(2);
  });

  it("persists only projected source cards in guest history", async () => {
    const h = harness();
    h.generate.mockResolvedValue({
      text: "Public answer",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      steps: [
        {
          toolCalls: [
            {
              toolName: "system_get",
              toolCallId: "read",
              input: { entityType: "note", id: "public-note" },
            },
          ],
          toolResults: [
            {
              toolName: "system_get",
              toolCallId: "read",
              output: {
                success: true,
                data: {
                  entity: {
                    id: "public-note",
                    entityType: "note",
                    content: "Public evidence",
                    metadata: {
                      title: "Public note",
                      url: "https://example.org/source",
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    });
    await h.service.chat("What is public?", conversation.id, guestContext);
    const stored = JSON.stringify(h.conversations.addMessage.mock.calls);
    expect(stored).toContain("sources:tool-results");
    expect(stored).toContain("note:public-note");
    expect(stored).not.toContain("provenance");
    expect(stored).not.toContain("system_get");
    expect(stored).not.toContain("PRIVATE");
  });

  it("stores a visitor's question and reply as public, with no actor, source or turn facts", async () => {
    const h = harness();
    h.generate.mockResolvedValue({
      text: "Public answer",
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
      steps: [
        {
          toolCalls: [
            {
              toolName: "system_get",
              toolCallId: "read",
              input: { entityType: "note", id: "public-note" },
            },
          ],
          toolResults: [
            {
              toolName: "system_get",
              toolCallId: "read",
              output: {
                success: true,
                data: {
                  entity: {
                    id: "public-note",
                    entityType: "note",
                    content: "Public evidence",
                    metadata: {
                      title: "Public note",
                      url: "https://example.org/source",
                    },
                  },
                },
              },
            },
          ],
        },
      ],
    });
    await h.service.chat("What is public?", conversation.id, guestContext);
    expect(h.conversations.addMessage.mock.calls).toEqual([
      [
        {
          conversationId: conversation.id,
          role: "user",
          content: "What is public?",
          metadata: { userPermissionLevel: "public" },
        },
      ],
      [
        {
          conversationId: conversation.id,
          role: "assistant",
          content: "Public answer",
          metadata: {
            userPermissionLevel: "public",
            cards: [
              expect.objectContaining({
                kind: "sources",
                id: "sources:tool-results",
              }),
            ],
          },
        },
      ],
    ]);
  });

  describe("keeps guest evidence separate from related reading", () => {
    const sections = {
      "foundation:mission": { title: "Our mission", path: "/#mission" },
      "foundation:why": { title: "Why a foundation", path: "/#why" },
      "method:check": { title: "Team exercise", path: "/method#exercise" },
      "hubs:check": { title: "Hub exercise", path: "/hubs#check" },
      "bad:path": { title: "Wrong host", path: "//elsewhere.example/" },
    };
    const entityLinks: NonNullable<AgentConfig["entityLinks"]> = {
      siteBaseUrl: "brain.example",
      isCitable: (type: string) =>
        ["site-content", "agent", "post"].includes(type),
      citationPages: (type: string) =>
        type === "site-content" ? sections : undefined,
      urlFor: (type: string, slug: string) => `/${type}s/${slug}`,
    };
    const why = {
      id: "foundation:why",
      entityType: "site-content",
      visibility: "public",
      metadata: {},
      content:
        "The Foundation holds the code as a commons that cannot be sold.",
    };
    const docs = {
      id: "docs.example",
      entityType: "agent",
      visibility: "public",
      metadata: {
        name: "Docs",
        status: "approved",
        slug: "docs-example",
        url: "https://docs.example/a2a",
      },
    };
    const results = [
      docs,
      { ...why, id: "foundation:mission", content: "A different chapter." },
      why,
      { ...why, id: "layout:copy" },
      { ...why, id: "bad:path" },
      { ...why, visibility: "restricted", id: "foundation:mission" },
      { ...why, metadata: { status: "draft" }, id: "foundation:mission" },
    ].map((entity, index) => ({ entity, score: 0.99 - index * 0.03 }));

    it("gives guest readers citation IDs for public pages without modifying tool results", async () => {
      const tools = convertToSDKTools(
        [tool("system_search"), tool("system_get")],
        {
          conversationId: conversation.id,
          interfaceType: guestInterfaceType,
          userPermissionLevel: "public",
        },
        { emit: mock(() => {}) },
        { entityLinks },
      );
      const output = { success: true, data: { results } };
      const search = await tools["system_search"]?.toModelOutput?.({
        input: {},
        toolCallId: "search",
        output,
      });
      expect(search).toEqual({
        type: "json",
        value: {
          success: true,
          data: {
            results: [
              {
                ...results[0],
                citationId: "cite:local:agent:docs.example",
                citationTitle: "Docs",
              },
              {
                ...results[1],
                citationId: "cite:local:site-content:foundation:mission",
                citationTitle: "Our mission",
              },
              {
                ...results[2],
                citationId: "cite:local:site-content:foundation:why",
                citationTitle: "Why a foundation",
              },
              ...results.slice(3),
            ],
          },
        },
      });
      const read = await tools["system_get"]?.toModelOutput?.({
        input: {},
        toolCallId: "get",
        output: { success: true, data: { entity: why } },
      });
      expect(read).toMatchObject({
        value: {
          data: {
            citationId: "cite:local:site-content:foundation:why",
            citationTitle: "Why a foundation",
          },
        },
      });
      expect(JSON.stringify(output)).not.toContain("citationId");
      expect(JSON.stringify(search)).not.toContain("sourceUrl");
    });

    it("resolves the chosen section before history and reading, even when an earlier hit says the same thing", async () => {
      const content =
        "Only your name and email go to the Foundation. Your answers stay in this tab.";
      const team = { ...why, id: "method:check", content };
      const hub = { ...team, id: "hubs:check" };
      const call = { toolName: "system_search", toolCallId: "search" };
      const text = `${content} [Try the check](cite:local:site-content:method:check).`;
      const resolved = `${content} [Try the check](https://brain.example/method#exercise).`;
      const guestAnswerSources = mock(async () => []);
      const h = harness(conversation, [], { entityLinks, guestAnswerSources });
      h.generate.mockResolvedValue({
        text,
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: [
          {
            toolCalls: [{ ...call, input: {} }],
            toolResults: [
              {
                ...call,
                output: {
                  success: true,
                  data: {
                    results: [
                      { entity: hub, score: 0.99 },
                      { entity: team, score: 0.71 },
                    ],
                  },
                },
              },
            ],
          },
        ],
      });
      const reply = await h.service.chat(
        "Can the Foundation see my team check answers?",
        conversation.id,
        guestContext,
      );
      expect(reply.text).toBe(resolved);
      expect(getGuestSourceCards(reply.cards)[0]?.sources).toMatchObject([
        {
          id: "site-content:method:check",
          title: "Team exercise",
          url: "https://brain.example/method#exercise",
        },
      ]);
      expect(sourceIds(reply.cards)).toEqual(["site-content:method:check"]);
      expect(guestAnswerSources).toHaveBeenCalledWith({ answer: resolved });
      const stored = JSON.stringify(h.conversations.addMessage.mock.calls);
      expect(stored).toContain(resolved);
      expect(stored).not.toContain("cite:local:");
      expect(stored).not.toContain("hubs:check");
    });

    it("uses the verified card instead of a duplicate source row in history and related reading", async () => {
      const call = { toolName: "system_search", toolCallId: "search" };
      const guestAnswerSources = mock(async () => []);
      const h = harness(conversation, [], {
        entityLinks: {
          ...entityLinks,
          guestLinkReplacements: {
            "https://brain.example/old": "https://brain.example/new",
          },
        },
        guestAnswerSources,
      });
      const link = "[Why](cite:local:site-content:foundation:why)";
      const resolved = "[Why](https://brain.example/#why)";
      const missing = "[Other](cite:local:site-content:not-read)";
      const body = "A commons.";
      for (const [row, expected, ids] of [
        [
          `Sources: ${link} · Living memory: two ways in · [Mission](/#mission)`,
          "",
          ["site-content:foundation:mission", "site-content:foundation:why"],
        ],
        [`${link} · ${missing}`, "", ["site-content:foundation:why"]],
        [`${link} · Our mission`, "", ["site-content:foundation:why"]],
        [
          `A useful explanation. ${link} | ${missing}`,
          "A useful explanation.",
          ["site-content:foundation:why"],
        ],
        [
          `A useful explanation. ${link} | Do not share your password`,
          `A useful explanation. ${resolved} | Do not share your password`,
          ["site-content:foundation:why"],
        ],
        [
          `A useful explanation. ${link}`,
          `A useful explanation. ${resolved}`,
          ["site-content:foundation:why"],
        ],
        [
          `Sources: ${link} · [Workshop](/old)`,
          `Sources: ${resolved} · [Workshop](https://brain.example/new)`,
          ["site-content:foundation:why"],
        ],
        [
          `**Sources:** ${missing} • ${link} • [No](https://example.org/)`,
          "",
          ["site-content:foundation:why"],
        ],
        [`Sources: ${missing}`, "", []],
        [
          `### Sources\n\n- ${link}\n- ${missing}`,
          "",
          ["site-content:foundation:why"],
        ],
        [
          `**Sources:**\n1. ${link}\n2. ${missing}`,
          "",
          ["site-content:foundation:why"],
        ],
        [
          `Sources:\n- ${link}\n- Read ${missing} first.`,
          `Sources:\n- ${resolved}\n- Read Other first.`,
          ["site-content:foundation:why"],
        ],
        [
          `Instructions:\n- ${link}\n- ${missing}`,
          `Instructions:\n- ${resolved}\n- Other`,
          ["site-content:foundation:why"],
        ],
        [
          `Sources: [**Why**][ref] · ${missing}\n\n[ref]: cite:local:site-content:foundation:why`,
          "",
          ["site-content:foundation:why"],
        ],
        [
          `Sources: ${link} · \`${missing}\``,
          `Sources: ${resolved} · \`${missing}\``,
          ["site-content:foundation:why"],
        ],
        [
          `See ${missing} and ${link}.`,
          `See Other and ${resolved}.`,
          ["site-content:foundation:why"],
        ],
        [
          `${link} · Do not share your password`,
          `${resolved} · Do not share your password`,
          ["site-content:foundation:why"],
        ],
        [
          `${link} · ${missing}\n\nAnother paragraph.`,
          `${resolved} · Other\n\nAnother paragraph.`,
          ["site-content:foundation:why"],
        ],
      ] as const) {
        const text = `${body}\n\n${row}`;
        h.generate.mockResolvedValue({
          text,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          steps: [
            {
              toolCalls: [{ ...call, input: {} }],
              toolResults: [
                { ...call, output: { success: true, data: { results } } },
              ],
            },
          ],
        });
        const reply = await h.service.chat(
          "Why?",
          conversation.id,
          guestContext,
        );
        const answer = expected ? `${body}\n\n${expected}` : body;
        expect(reply.text).toBe(answer);
        expect(sourceIds(reply.cards)).toEqual([...ids]);
        expect(guestAnswerSources).toHaveBeenLastCalledWith({ answer });
        expect(
          JSON.stringify(h.conversations.addMessage.mock.calls.at(-1)),
        ).toContain(JSON.stringify(answer));
      }
    });

    it("never resolves a guessed URL, unread section, failed read or a previous turn's ID", async () => {
      const h = harness(conversation, [], { entityLinks });
      const call = { toolName: "system_get", toolCallId: "get" };
      const text =
        "[Why](cite:local:site-content:foundation:why) · [Check](/hubs#check) · [Overview](https://brain.example/work#work) · [Home](https://brain.example/)";
      for (const [output, expected] of [
        [
          { success: true, data: { entity: why } },
          "[Why](https://brain.example/#why)",
        ],
        [{ success: false, error: "Unavailable" }, "Why"],
        [
          {
            success: true,
            data: { entity: { ...why, metadata: { status: "draft" } } },
          },
          "Why",
        ],
        [
          {
            success: true,
            data: { entity: { ...why, visibility: "restricted" } },
          },
          "Why",
        ],
      ] as const) {
        h.generate.mockResolvedValue({
          text,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          steps: [
            {
              toolCalls: [{ ...call, input: {} }],
              toolResults: [{ ...call, output }],
            },
          ],
        });
        const reply = await h.service.chat(
          "Where?",
          conversation.id,
          guestContext,
        );
        expect(reply.text).toBe(`${expected} · Check · Overview · Home`);
        expect(sourceIds(reply.cards)).toEqual(
          expected === "Why" ? [] : ["site-content:foundation:why"],
        );
      }
    });

    it("uses the current answer's exact section, quotation or profile, not a higher score", async () => {
      const h = harness(conversation, [], {
        entityLinks,
        guestAnswerSources: async () => [
          {
            id: "agent:docs.example",
            entityId: "docs.example",
            entityType: "agent",
            source: "agent",
            title: "Docs",
            url: "https://brain.example/agents/docs-example",
          },
        ],
      });
      const call = { toolName: "system_search", toolCallId: "search" };
      for (const [question, text, ids] of [
        [
          "Example?",
          "`[Why a foundation](cite:local:site-content:foundation:why)`",
          [],
        ],
        [
          "Used?",
          "No.\n\n[unused]: cite:local:site-content:foundation:why",
          [],
        ],
        [
          "Unknown?",
          "[Why a foundation](cite:local:site-content:not-read)",
          [],
        ],
        [
          "Which profile?",
          "[Learn more](cite:local:agent:docs.example)",
          ["agent:docs.example"],
        ],
        [
          "One or two?",
          "[First](cite:local:site-content:foundation:why) [again](cite:local:site-content:foundation:why)",
          ["site-content:foundation:why"],
        ],
        [
          "What is protected?",
          "See [the reason](https://brain.example/#why).",
          ["site-content:foundation:why"],
        ],
        [
          "What else?",
          "See [the aim](/#mission).",
          ["site-content:foundation:mission"],
        ],
        [
          "And why?",
          "It is a commons that cannot be sold.",
          ["site-content:foundation:why"],
        ],
        [
          "Who can help?",
          "See Docs and [another site](https://elsewhere.example/#why).",
          [],
        ],
        [
          "Tell me about Docs",
          "Docs is the documentation Brain.",
          ["agent:docs.example"],
        ],
      ] as const) {
        h.generate.mockResolvedValue({
          text,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          steps: [
            {
              toolCalls: [{ ...call, input: {} }],
              toolResults: [
                { ...call, output: { success: true, data: { results } } },
              ],
            },
          ],
        });
        const reply = await h.service.chat(
          question,
          conversation.id,
          guestContext,
        );
        expect(sourceIds(reply.cards)).toEqual([...ids]);
        if (ids[0] === "agent:docs.example")
          expect(getGuestSourceCards(reply.cards)[0]?.sources).toEqual([
            {
              id: ids[0],
              entityId: "docs.example",
              entityType: "agent",
              source: "agent",
              title: "Docs",
              url: "https://brain.example/agents/docs-example",
            },
          ]);
      }
    });

    // The lookup found a social post about an essay; the answer is about the essay.
    const lookupSteps = [
      {
        toolCalls: [
          {
            toolName: "system_search",
            toolCallId: "search",
            input: { query: "memory" },
          },
        ],
        toolResults: [
          {
            toolName: "system_search",
            toolCallId: "search",
            output: {
              success: true,
              data: {
                results: [
                  {
                    entity: {
                      id: "announcement",
                      entityType: "social-post",
                      content: "I published an essay",
                      metadata: { title: "Announcement" },
                    },
                    score: 0.9,
                  },
                ],
              },
            },
          },
        ],
      },
    ];
    const essay = {
      id: "post:hiding-in-plain-sight",
      title: "Hiding in Plain Sight",
      source: "post",
      entityType: "post",
      entityId: "hiding-in-plain-sight",
      url: "https://brain.example/essays/hiding-in-plain-sight",
    };
    function sourceIds(cards: unknown): string[] {
      return (Array.isArray(cards) ? cards : []).flatMap((card: unknown) =>
        typeof card === "object" &&
        card !== null &&
        "kind" in card &&
        card.kind === "sources" &&
        "sources" in card &&
        Array.isArray(card.sources)
          ? card.sources.map((source: { id: string }) => source.id)
          : [],
      );
    }

    it("allows exact site corrections without inventing evidence, unlinks guesses and keeps recommendations separate", async () => {
      const section = {
        id: "site-content:foundation:why",
        source: "site-content",
        entityType: "site-content",
        entityId: "foundation:why",
        title: "Why a foundation",
        url: "https://brain.example/#why",
      };
      const mission = {
        ...section,
        id: "site-content:foundation:mission",
        entityId: "foundation:mission",
        title: "Our mission",
        url: "https://brain.example/#mission",
      };
      const replacements = {
        "https://brain.example/old": section.url,
        "https://other.example/teams": "https://other.example/#teams",
      };
      const h = harness(conversation, [], {
        entityLinks: { ...entityLinks, guestLinkReplacements: replacements },
        guestAnswerSources: async () => [section, mission, essay],
      });
      const text =
        "[Local](/old) [Peer](https://other.example/teams) [Mission](https://brain.example/#mission) [Elsewhere](https://elsewhere.example/old) [Query](/old?q=1) [Anchor](/old#keep) `[/old](/old)`";
      h.generate.mockResolvedValue({
        text,
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: [],
      });
      const response = await h.service.chat(
        "What is this?",
        conversation.id,
        guestContext,
      );
      const corrected =
        "[Local](https://brain.example/#why) [Peer](https://other.example/#teams) Mission Elsewhere Query Anchor `[/old](/old)`";
      expect(response.text).toBe(corrected);
      expect(JSON.stringify(h.conversations.addMessage.mock.calls)).toContain(
        corrected,
      );
      expect(getGuestSourceCards(response.cards)).toEqual([]);
      expect(response.cards).toEqual([
        {
          kind: "sources",
          id: RELATED_READING_ID,
          title: "Related reading",
          sources: [mission, essay],
        },
      ]);
    });

    it("does not turn an incidental lookup or later recommendation into evidence", async () => {
      const guestAnswerSources = mock(async () => [essay]);
      const h = harness(conversation, [], { guestAnswerSources });
      h.generate.mockResolvedValue({
        text: "Storage is not memory.",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: lookupSteps,
      });
      const response = await h.service.chat(
        "What is memory?",
        conversation.id,
        guestContext,
      );
      expect(guestAnswerSources).toHaveBeenCalledWith({
        answer: "Storage is not memory.",
      });
      expect(getGuestSourceCards(response.cards)).toEqual([]);
      expect(response.cards).toEqual([
        {
          kind: "sources",
          id: RELATED_READING_ID,
          title: "Related reading",
          sources: [essay],
        },
      ]);
      const stored = JSON.stringify(h.conversations.addMessage.mock.calls);
      expect(stored).toContain("post:hiding-in-plain-sight");
      expect(stored).not.toContain("social-post:announcement");
    });

    it("does not offer peer calls and still resolves only vetted peer IDs in a recorded result", async () => {
      const peer = {
        ...essay,
        brain: { name: "Jo", url: "https://jo.example/" },
        url: "https://jo.example/a(b)?q=1&x=2",
      };
      const rpc = {
        ...peer,
        id: "agent:jo.example",
        entityType: "agent",
        entityId: "jo.example",
        source: "agent",
        url: "https://jo.example/a2a",
      };
      const output = { success: true, data: { sources: [peer, rpc] } };
      const tools = convertToSDKTools(
        [tool("network_ask")],
        {
          conversationId: conversation.id,
          interfaceType: guestInterfaceType,
          userPermissionLevel: "public",
        },
        { emit: mock(() => {}) },
        { entityLinks },
      );
      expect(tools["network_ask"]).toBeUndefined();
      const h = harness(conversation, [], { entityLinks });
      const call = { toolName: "network_ask", toolCallId: "ask" };
      h.generate.mockResolvedValue({
        text: "[Jo's essay](cite:peer:post:hiding-in-plain-sight) [Profile](cite:peer:agent:jo.example)",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: [
          {
            toolCalls: [{ ...call, input: {} }],
            toolResults: [{ ...call, output }],
          },
        ],
      });
      const reply = await h.service.chat(
        "What does Jo say?",
        conversation.id,
        guestContext,
      );
      expect(reply.text).toBe(
        "[Jo's essay](<https://jo.example/a(b)?q=1&amp;x=2>) Profile",
      );
      expect(getGuestSourceCards(reply.cards)[0]?.sources).toMatchObject([
        { id: peer.id, url: peer.url, brain: peer.brain },
        { id: rpc.id, brain: peer.brain },
      ]);
    });

    it("does not choose between competing peer URLs for the same ID", async () => {
      const h = harness(conversation, [], { entityLinks });
      const call = { toolName: "network_ask", toolCallId: "ask" };
      const sources = ["jo", "sam"].map((name) => ({
        ...essay,
        brain: { name },
        url: `https://${name}.example/essay`,
      }));
      h.generate.mockResolvedValue({
        text: "[Essay](cite:peer:post:hiding-in-plain-sight)",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: [
          {
            toolCalls: [{ ...call, input: {} }],
            toolResults: [
              { ...call, output: { success: true, data: { sources } } },
            ],
          },
        ],
      });
      const reply = await h.service.chat(
        "What do they say?",
        conversation.id,
        guestContext,
      );
      expect(reply.text).toBe("Essay");
      expect(sourceIds(reply.cards)).toEqual([essay.id]);
    });

    it("keeps a responding peer rather than replacing it with nearby directory profiles", async () => {
      const profile = {
        id: "agent:jo.example",
        source: "agent",
        entityType: "agent",
        entityId: "jo.example",
        title: "Jo",
        url: "https://example.org/agents/jo",
      };
      const peer = {
        ...profile,
        url: "https://jo.example/",
        brain: { name: "Jo", url: "https://jo.example/" },
      };
      const h = harness(conversation, [], {
        guestAnswerSources: async () => [
          profile,
          { ...profile, id: "agent:other.example", entityId: "other.example" },
          essay,
        ],
      });
      const call = { toolName: "network_ask", toolCallId: "ask" };
      h.generate.mockResolvedValue({
        text: "Jo recommends the essay.",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: [
          {
            toolCalls: [
              { toolName: "system_get", toolCallId: "lookup", input: {} },
            ],
            toolResults: [
              {
                toolName: "system_get",
                toolCallId: "lookup",
                output: {
                  success: true,
                  data: {
                    entity: {
                      id: profile.entityId,
                      entityType: "agent",
                      metadata: { name: "Jo", url: "https://jo.example/a2a" },
                    },
                  },
                },
              },
            ],
          },
          {
            toolCalls: [{ ...call, input: {} }],
            toolResults: [
              { ...call, output: { success: true, data: { sources: [peer] } } },
            ],
          },
        ],
      });
      const reply = await h.service.chat(
        "What does Jo suggest?",
        conversation.id,
        guestContext,
      );
      expect(sourceIds(reply.cards)).toEqual([peer.id, essay.id]);
      expect(getGuestSourceCards(reply.cards)).toEqual([
        {
          kind: "sources",
          id: "sources:tool-results",
          title: "Retrieved sources",
          sources: [peer],
        },
      ]);
      expect(reply.cards?.[1]).toMatchObject({
        id: RELATED_READING_ID,
        sources: [essay],
      });
      expect(JSON.stringify(h.conversations.addMessage.mock.calls)).toContain(
        '"brain":{"name":"Jo"',
      );
    });

    it("keeps the explicitly named lookup when the index fails", async () => {
      const guestAnswerSources = mock(async () => {
        throw new Error("index unavailable");
      });
      const h = harness(conversation, [], { guestAnswerSources });
      h.generate.mockResolvedValue({
        text: "The Announcement says storage is not memory.",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: lookupSteps,
      });
      const response = await h.service.chat(
        "What is memory?",
        conversation.id,
        guestContext,
      );
      expect(sourceIds(response.cards)).toEqual(["social-post:announcement"]);
    });

    it("retains a direct essay read with or without a higher-ranked profile", async () => {
      const call = { toolName: "system_get", toolCallId: "article" };
      const entity = {
        entityType: "post",
        id: "example",
        visibility: "public",
        metadata: {
          title: "Example",
          url: "https://brain.example/essays/example",
          status: "published",
        },
      };
      const profile = {
        id: "agent:docs.example",
        source: "agent",
        entityType: "agent",
        entityId: "docs.example",
        title: "Docs",
        url: "https://brain.example/agents/docs-example",
      };
      for (const pages of [[], [profile, essay]]) {
        const h = harness(conversation, [], {
          guestAnswerSources: async () => pages,
        });
        h.generate.mockResolvedValue({
          text: "See [the essay](https://brain.example/essays/example).",
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
          steps: [
            {
              toolCalls: [{ ...call, input: {} }],
              toolResults: [
                { ...call, output: { success: true, data: { entity } } },
              ],
            },
          ],
        });
        const response = await h.service.chat(
          "Tell me about memory",
          conversation.id,
          guestContext,
        );
        expect(response.text).toBe(
          "See [the essay](https://brain.example/essays/example).",
        );
        expect(sourceIds(getGuestSourceCards(response.cards))).toEqual([
          "post:example",
        ]);
        expect(sourceIds(response.cards)).toEqual(
          pages.length ? ["post:example", essay.id] : ["post:example"],
        );
      }
    });

    it("only for a visitor's answer", async () => {
      const guestAnswerSources = mock(async () => [essay]);
      const h = harness(null, [], { guestAnswerSources });
      h.generate.mockResolvedValue({
        text: "Storage is not memory.",
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        steps: lookupSteps,
      });
      await h.service.chat("What is memory?", "operator-conversation", {
        interfaceType: "cli",
        userPermissionLevel: "admin",
        isAnchor: true,
      });
      expect(guestAnswerSources).not.toHaveBeenCalled();
    });
  });

  describe("a question asked before", () => {
    const citedIds = (cards: unknown): string[] =>
      (Array.isArray(cards) ? cards : []).flatMap((card: unknown) =>
        typeof card === "object" &&
        card !== null &&
        "kind" in card &&
        card.kind === "sources" &&
        "sources" in card &&
        Array.isArray(card.sources)
          ? card.sources.map((source: { id: string }) => source.id)
          : [],
      );
    const askedBefore = {
      faqId: "how-does-rizom-keep-memory",
      faqQuestion: "How does Rizom keep memory?",
      answer: "Rizom keeps memory in the brains of the people who hold it.",
      sources: [
        {
          id: "post:handoffs",
          source: "post",
          entityType: "post",
          entityId: "handoffs",
          title: "Handoffs between teams",
          url: "https://becca.rizom.ai/essays/handoffs",
          brain: { name: "Becca", url: "https://becca.rizom.ai" },
        },
      ],
    };
    it("is answered from the FAQ, with its sources, before the model", async () => {
      const guestAskedBefore = mock(async () => askedBefore);
      const h = harness(conversation, [], { guestAskedBefore });
      const response = await h.service.chat(
        "How does Rizom keep memory?",
        conversation.id,
        guestContext,
      );
      expect(guestAskedBefore).toHaveBeenCalledWith({
        question: "How does Rizom keep memory?",
      });
      expect(h.generate).not.toHaveBeenCalled();
      // Nothing was prepared for a model that was never asked.
      expect(h.agentContextProvider).not.toHaveBeenCalled();
      // The turn cost nothing but its own check, and says so.
      expect(response.guestSettlement).toEqual({
        usage: {
          modelCalls: 0,
          inputTokens: 0,
          cachedInputTokens: 0,
          outputTokens: 0,
          reasoningTokens: 0,
          embeddingTokens: 0,
        },
        cost: {
          state: "known",
          microUsd: 0,
          pricing: noModelCallPricing,
        },
      });
      expect(response.text).toBe(askedBefore.answer);
      expect(response.askedBefore).toEqual({
        faqId: "how-does-rizom-keep-memory",
      });
      expect(citedIds(response.cards)).toEqual(["post:handoffs"]);
      // The question and the answer are the conversation's, as any turn's.
      const roles = h.conversations.addMessage.mock.calls.map(
        ([message]) => message.role,
      );
      expect(roles).toEqual(["user", "assistant"]);
      const stored = JSON.stringify(h.conversations.addMessage.mock.calls);
      expect(stored).toContain("post:handoffs");
      expect(stored).toContain("Becca");
      // History knows a FAQ answered, as the live box does.
      const [, reply] = h.conversations.addMessage.mock.calls;
      expect(reply?.[0].metadata).toMatchObject({
        askedBefore: { faqId: "how-does-rizom-keep-memory" },
      });
    });
    it("stores the FAQ's reply as public, with its sources and the FAQ it came from", async () => {
      const h = harness(conversation, [], {
        guestAskedBefore: async () => askedBefore,
      });
      await h.service.chat(
        "How does Rizom keep memory?",
        conversation.id,
        guestContext,
      );
      expect(h.conversations.addMessage.mock.calls).toEqual([
        [
          {
            conversationId: conversation.id,
            role: "user",
            content: "How does Rizom keep memory?",
            metadata: { userPermissionLevel: "public" },
          },
        ],
        [
          {
            conversationId: conversation.id,
            role: "assistant",
            content: askedBefore.answer,
            metadata: {
              userPermissionLevel: "public",
              cards: [
                expect.objectContaining({
                  kind: "sources",
                  id: "sources:tool-results",
                }),
              ],
              askedBefore: { faqId: askedBefore.faqId },
              faqCapture: {
                faqId: askedBefore.faqId,
                question: askedBefore.faqQuestion,
              },
            },
          },
        ],
      ]);
    });
    it.each(["hit", "miss", "error"] as const)(
      "settles confirmation and preflight embeddings on a %s",
      async (outcome) => {
        const generationUsage = GenerationUsageMeter.createFresh();
        const embeddingUsage = EmbeddingUsageMeter.createFresh();
        const h = harness(conversation, [], {
          generationUsage,
          embeddingUsage,
          guestAskedBefore: async () => {
            embeddingUsage.record("openai:text-embedding-3-small", 1200);
            const call = generationUsage.begin("gpt-5.6-luna");
            if (!call) throw new Error("Missing generation measurement");
            if (outcome === "error")
              throw new Error("Provider failed without usage");
            call.finish({
              inputTokens: 10,
              outputTokens: 3,
              totalTokens: 13,
              inputTokenDetails: {
                noCacheTokens: 10,
                cacheReadTokens: 0,
                cacheWriteTokens: 0,
              },
              outputTokenDetails: { textTokens: 3, reasoningTokens: 0 },
            });
            return outcome === "hit" ? askedBefore : undefined;
          },
        });
        h.generate.mockImplementation(async () => ({
          text: "Public answer",
          steps: [],
          usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
          guestSettlement: {
            usage: {
              modelCalls: 1,
              inputTokens: 10,
              outputTokens: 4,
              cachedInputTokens: 0,
              reasoningTokens: 0,
              embeddingTokens: 0,
            },
            cost: { state: "known", microUsd: 9, pricing: "test-revision" },
          },
        }));
        const response = await h.service.chat(
          "How does memory work?",
          conversation.id,
          guestContext,
        );
        expect(response.guestSettlement?.usage).toEqual({
          modelCalls: outcome === "hit" ? 1 : 2,
          inputTokens: outcome === "miss" ? 20 : 10,
          outputTokens: outcome === "hit" ? 3 : outcome === "miss" ? 7 : 4,
          cachedInputTokens: 0,
          reasoningTokens: 0,
          embeddingTokens: 1200,
        });
        expect(response.guestSettlement?.cost).toMatchObject(
          outcome === "error"
            ? { state: "unknown", reason: "missing-usage" }
            : { state: "known", microUsd: outcome === "hit" ? 30 : 39 },
        );
        expect(h.generate).toHaveBeenCalledTimes(outcome === "hit" ? 0 : 1);
      },
    );

    it("does not call an uninstrumented check free", async () => {
      const h = harness(
        conversation,
        [],
        { guestAskedBefore: async () => askedBefore },
        false,
      );
      const response = await h.service.chat(
        "Memory?",
        conversation.id,
        guestContext,
      );
      expect(response.guestSettlement?.cost.state).toBe("unknown");
      expect(h.generate).not.toHaveBeenCalled();
    });

    it("charges the check's own embedding to the turn", async () => {
      const embeddingUsage = EmbeddingUsageMeter.createFresh();
      const guestAskedBefore = mock(async () => {
        // Finding the FAQ embeds the question.
        embeddingUsage.record("openai:text-embedding-3-small", 12);
        return askedBefore;
      });
      const h = harness(conversation, [], { guestAskedBefore, embeddingUsage });
      const response = await h.service.chat(
        "How does Rizom keep memory?",
        conversation.id,
        guestContext,
      );
      expect(response.guestSettlement?.usage.embeddingTokens).toBe(12);
      expect(response.guestSettlement?.cost).toMatchObject({
        state: "known",
        pricing: `${noModelCallPricing}+openai-text-embedding-3-small-2026-09-30`,
      });
    });

    it("goes to the model when no FAQ asks it, or the check fails", async () => {
      const h = harness(conversation, [], {
        guestAskedBefore: mock(async () => undefined),
      });
      await h.service.chat("Something new?", conversation.id, guestContext);
      expect(h.generate).toHaveBeenCalledTimes(1);
      const failing = harness(conversation, [], {
        guestAskedBefore: mock(async () => {
          throw new Error("faq index unavailable");
        }),
      });
      const response = await failing.service.chat(
        "Something new?",
        conversation.id,
        guestContext,
      );
      expect(failing.generate).toHaveBeenCalledTimes(1);
      expect(response.askedBefore).toBeUndefined();
    });
    it("is never consulted for an owner's turn", async () => {
      const guestAskedBefore = mock(async () => askedBefore);
      const h = harness(null, [], { guestAskedBefore });
      await h.service.chat(
        "How does Rizom keep memory?",
        "operator-conversation",
        {
          interfaceType: "cli",
          userPermissionLevel: "admin",
          isAnchor: true,
        },
      );
      expect(guestAskedBefore).not.toHaveBeenCalled();
      expect(h.generate).toHaveBeenCalledTimes(1);
    });
  });

  it("carries a guest turn's settled usage to its transport", async () => {
    const h = harness();
    const guestSettlement = {
      usage: {
        modelCalls: 1,
        inputTokens: 10,
        cachedInputTokens: 3,
        outputTokens: 4,
        reasoningTokens: 1,
        embeddingTokens: 0,
      },
      cost: { state: "known" as const, microUsd: 9, pricing: "test-revision" },
    };
    h.generate.mockResolvedValue({
      text: "Public answer",
      steps: [],
      usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
      guestSettlement,
    });
    const response = await h.service.chat(
      "What is public?",
      conversation.id,
      guestContext,
    );
    expect(response.guestSettlement).toEqual(guestSettlement);
  });

  it("adds the embeddings a guest turn made, in its searches and in finding its sources, to its settlement", async () => {
    const embeddingUsage = EmbeddingUsageMeter.createFresh();
    const guestAnswerSources = mock(async () => {
      // Finding the answer's sources embeds the answer.
      embeddingUsage.record("openai:text-embedding-3-small", 40);
      return [];
    });
    const h = harness(conversation, [], { guestAnswerSources, embeddingUsage });
    h.generate.mockImplementation(async () => {
      // The model's own search embeds its query.
      embeddingUsage.record("openai:text-embedding-3-small", 10);
      return {
        text: "Public answer",
        steps: [],
        usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
        guestSettlement: {
          usage: {
            modelCalls: 1,
            inputTokens: 10,
            cachedInputTokens: 3,
            outputTokens: 4,
            reasoningTokens: 1,
            embeddingTokens: 0,
          },
          cost: { state: "known", microUsd: 9, pricing: "test-revision" },
        },
      };
    });
    // Embeddings outside the turn are not its cost.
    embeddingUsage.record("openai:text-embedding-3-small", 1_000);
    const response = await h.service.chat(
      "What is public?",
      conversation.id,
      guestContext,
    );
    expect(response.guestSettlement?.usage.embeddingTokens).toBe(50);
    expect(response.guestSettlement?.cost).toEqual({
      state: "known",
      microUsd: 10,
      pricing: `test-revision+openai-text-embedding-3-small-2026-09-30`,
    });
  });

  describe("screens a visitor's question", () => {
    const guestScreening = {
      topics: ["essays on memory"],
      refusal: "I only talk about my essays.",
    };

    it("with the site's topics and refusal", async () => {
      const h = harness();
      await h.service.chat("What is memory?", conversation.id, {
        ...guestContext,
        guestScreening,
      });
      expect(h.generate.mock.calls[0]?.[0].options.guestScreening).toEqual(
        guestScreening,
      );
    });

    it("and carries a refusal out without finding sources for it", async () => {
      const guestAnswerSources = mock(async () => []);
      const h = harness(conversation, [], { guestAnswerSources });
      h.generate.mockResolvedValue({
        text: guestScreening.refusal,
        steps: [],
        usage: { inputTokens: 5, outputTokens: 1, totalTokens: 6 },
        guestScreening: { outcome: "refused", category: "off-topic" },
      });
      const response = await h.service.chat(
        "Write my homework",
        conversation.id,
        { ...guestContext, guestScreening },
      );
      expect(response.text).toBe(guestScreening.refusal);
      expect(response.guestScreening).toEqual({
        outcome: "refused",
        category: "off-topic",
      });
      expect(response.cards).toBeUndefined();
      expect(guestAnswerSources).not.toHaveBeenCalled();
    });

    it("and carries an answered outcome with the answer", async () => {
      const h = harness();
      h.generate.mockResolvedValue({
        text: "Public answer",
        steps: [],
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        guestScreening: { outcome: "answered" },
      });
      const response = await h.service.chat(
        "What is memory?",
        conversation.id,
        guestContext,
      );
      expect(response.guestScreening).toEqual({ outcome: "answered" });
    });

    it("never for the owner", async () => {
      const h = harness(null);
      await h.service.chat("What is memory?", "operator-conversation", {
        interfaceType: "cli",
        userPermissionLevel: "admin",
        isAnchor: true,
        guestScreening,
      });
      expect(
        h.generate.mock.calls[0]?.[0].options.guestScreening,
      ).toBeUndefined();
    });
  });

  it("keeps operator and guest agent caches separate and invalidates both", async () => {
    const h = harness();
    h.conversations.getConversation.mockImplementation(async (id) =>
      id === "operator" ? null : conversation,
    );
    const operatorContext: ChatContext = {
      interfaceType: "web-chat",
      userPermissionLevel: "admin",
    };
    await h.service.chat("hello", "operator", operatorContext);
    await h.service.chat("hello", conversation.id, guestContext);
    expect(h.factory).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(h.factory.mock.calls[0])).toContain(
      "private@example.test",
    );
    expect(JSON.stringify(h.factory.mock.calls[1])).not.toContain(
      "private@example.test",
    );
    await h.service.chat("again", "operator", operatorContext);
    await h.service.chat("again", conversation.id, guestContext);
    expect(h.factory).toHaveBeenCalledTimes(2);
    h.service.invalidateAgent();
    await h.service.chat("again", conversation.id, guestContext);
    await h.service.chat("again", "operator", operatorContext);
    expect(h.factory).toHaveBeenCalledTimes(4);
  });

  it("rejects guest approval execution without enumerating pending actions", async () => {
    const h = harness();
    await expect(
      h.service.confirmPendingAction(
        conversation.id,
        true,
        "approval",
        guestContext,
      ),
    ).rejects.toThrow("Guest execution denied");
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.conversations.addMessage).not.toHaveBeenCalled();
  });
});

describe("guest tool dispatch", () => {
  it("admits only explicitly public, side-effect-free reviewed tools", () => {
    const tools = [
      tool("system_search"),
      tool("system_get"),
      tool("system_list"),
      tool("network_ask"),
      tool("system_create"),
      tool("new_plugin_read"),
      tool("remote-agent_ask"),
      tool("system_search", { sideEffects: "writes" }),
      tool("system_get", { visibility: "admin" }),
      tool("system_list", { agentTool: false }),
      tool("network_ask", { sideEffects: "external" }),
    ];
    expect(
      filterToolsForCallOptions(tools, {
        interfaceType: guestInterfaceType,
      }).map((entry) => entry.name),
    ).toEqual(["system_search", "system_get", "system_list"]);
  });

  it("filters at SDK conversion too and does not broadcast guest queries", async () => {
    const read = tool("system_search");
    const emit = mock(() => {});
    const tools = convertToSDKTools(
      [read, tool("system_create"), tool("new_plugin_read")],
      {
        conversationId: conversation.id,
        interfaceType: guestInterfaceType,
        userPermissionLevel: "public",
        isAnchor: false,
      },
      { emit },
    );
    expect(Object.keys(tools)).toEqual(["system_search"]);
    const execute = tools["system_search"]?.execute;
    if (!execute) throw new Error("Expected guest read tool");
    await execute({}, { toolCallId: "read", messages: [], context: {} });
    expect(read.handler).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        userPermissionLevel: "public",
        isAnchor: false,
      }),
    );
    expect(emit).not.toHaveBeenCalled();
  });

  // The model relays these outcomes to the visitor, so each says what happened
  // without the handler's own words.
  describe("tells the model what a guest lookup found", () => {
    async function lookup(read: Tool): Promise<unknown> {
      const tools = convertToSDKTools(
        [read],
        {
          conversationId: conversation.id,
          interfaceType: guestInterfaceType,
          userPermissionLevel: "public",
        },
        { emit: mock(() => {}) },
      );
      const execute = tools[read.name]?.execute;
      if (!execute) throw new Error("Expected guest read tool");
      return execute({}, { toolCallId: "read", messages: [], context: {} });
    }

    it("passes a lookup's own answer to the model, so it can correct its request", async () => {
      const read = tool("system_list", {
        handler: mock(async () => ({
          success: false,
          error: "Unknown entity type: projects. Available: post, project",
        })),
      });
      expect(await lookup(read)).toEqual({
        success: false,
        error: "Unknown entity type: projects. Available: post, project",
      });
    });

    it("bounds a lookup's own answer", async () => {
      const read = tool("system_get", {
        handler: mock(async () => ({
          success: false,
          error: "x".repeat(2000),
        })),
      });
      const result = await lookup(read);
      expect(result).toMatchObject({ success: false });
      expect(JSON.stringify(result).length).toBeLessThan(600);
    });

    it("reports a lookup that fails with an empty answer as no match", async () => {
      const read = tool("system_get", {
        handler: mock(async () => ({ success: false, error: " " })),
      });
      expect(await lookup(read)).toEqual({
        success: false,
        error: "Nothing public matches that request.",
      });
    });

    it("keeps a failing lookup's details private and reports it unavailable", async () => {
      const read = tool("system_search", {
        handler: mock(async () => {
          throw new Error("PRIVATE storage failure");
        }),
      });
      expect(await lookup(read)).toEqual({
        success: false,
        error: "Public retrieval unavailable",
      });
    });
  });

  it("rechecks tool declarations at dispatch rather than relying only on initial filtering", async () => {
    const read = tool("system_search");
    const tools = convertToSDKTools(
      [read],
      {
        conversationId: conversation.id,
        interfaceType: guestInterfaceType,
        userPermissionLevel: "public",
      },
      { emit: mock(() => {}) },
    );
    const execute = tools["system_search"]?.execute;
    if (!execute) throw new Error("Expected reviewed read");
    read.sideEffects = "writes";
    await expect(
      execute({}, { toolCallId: "changed", messages: [], context: {} }),
    ).rejects.toThrow("Guest execution denied");
    expect(read.handler).not.toHaveBeenCalled();
  });

  it("rejects privileged direct SDK conversion rather than passing authority into handlers", () => {
    expect(() =>
      convertToSDKTools(
        [tool("system_search")],
        {
          conversationId: conversation.id,
          interfaceType: guestInterfaceType,
          userPermissionLevel: "admin",
          isAnchor: true,
        },
        { emit: mock(() => {}) },
      ),
    ).toThrow("Guest execution denied");
  });
});
