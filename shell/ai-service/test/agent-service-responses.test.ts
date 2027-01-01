import { describe, expect, it, beforeEach, mock } from "bun:test";
import { z } from "@brains/utils/zod";
import type { BrainAgentResult } from "../src/agent-types";
import { AgentFixture } from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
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
      fixture.result = readSeed();
      const savedMessages: unknown[] = [];
      fixture.conversations.addMessage = mock(async (request) => {
        savedMessages.push(request);
      });
      const service = fixture.create();
      const before = new Date().toISOString();
      await service.chat("Outline my seed note", "test-conversation");
      const after = new Date().toISOString();

      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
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
      fixture.result = {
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
      fixture.conversations.addMessage = mock(async (request) => {
        savedMessages.push(request);
      });
      const service = fixture.create();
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
        fixture.result = {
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
        fixture.conversations.addMessage = mock(async (request) => {
          savedMessages.push(request);
        });
        const service = fixture.create();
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
      fixture.result = {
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

      const service = fixture.create();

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
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          content:
            "Rover is your personal knowledge and publishing brain. Want to continue?",
        }),
      );
    });

    it("reports a failed tool call when the model returns no text after it", async () => {
      fixture.result = {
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

      const service = fixture.create();

      const response = await service.chat(
        "Start playbook first-knowledge-loop.",
        "test-conversation",
      );

      const expected =
        "I couldn't complete that: Invalid playbook_manage input: playbookId is required for action=start.";
      expect(response.text).toBe(expected);
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: "assistant", content: expected }),
      );
    });

    it("should include tool results in response when agent calls tools", async () => {
      // Mock agent to return tool calls with data output
      fixture.result = {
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

      const service = fixture.create();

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
      fixture.result = {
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

      const service = fixture.create();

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
      fixture.result = {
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

      const service = fixture.create();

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
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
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
      fixture.result = {
        text: "Hello! How can I help you?",
        steps: [],
        usage: { inputTokens: 50, outputTokens: 20, totalTokens: 70 },
      };

      const service = fixture.create();

      const response = await service.chat("Hello", "test-conversation");

      expect(response.toolResults).toBeDefined();
      expect(response.toolResults?.length).toBe(0);
    });

    it("caps and sorts structured entity search sources by score", async () => {
      fixture.result = {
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

      const service = fixture.create();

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
      expect(fixture.conversations.addMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({
          role: "assistant",
          metadata: expect.objectContaining({
            cards: [expectedSourcesCard],
          }),
        }),
      );
    });

    it("should include multiple tool results when agent calls multiple tools", async () => {
      fixture.result = {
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

      const service = fixture.create();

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
