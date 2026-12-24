import { describe, it, expect } from "bun:test";
import { z } from "@brains/utils/zod";
import { expectDefined } from "@brains/utils/expect-defined";
import { parseA2AResponse, createAgentCallTool } from "../src/client";
import { ANCHOR_EXTENSION_URI, parseAgentCard } from "@brains/plugins";

/** A test's peers are in no DNS; each resolves to a public address. */
const resolvePublicHost = async (): Promise<string[]> => ["93.184.216.34"];

function createSavedAgentEntityService(agentId = "remote.example.com"): {
  getEntity: (request: { entityType: string; id: string }) => Promise<{
    id: string;
    content: string;
    metadata: Record<string, unknown>;
  } | null>;
} {
  return {
    getEntity: async (request: {
      entityType: string;
      id: string;
    }): Promise<{
      id: string;
      content: string;
      metadata: Record<string, unknown>;
    } | null> => {
      if (request.entityType !== "agent" || request.id !== agentId) return null;
      return {
        id: agentId,
        content: `---\nname: Remote\nurl: 'https://${agentId}/a2a'\nstatus: approved\n---`,
        metadata: {
          name: "Remote",
          url: `https://${agentId}/a2a`,
          status: "approved",
        },
      };
    },
  };
}

const testToolContext = {
  interfaceType: "test",
  actor: { kind: "user" as const, userId: "test" },
};

describe("A2A Client", () => {
  describe("parseAgentCard", () => {
    it("should parse a valid agent card", () => {
      const card = parseAgentCard({
        name: "Rover",
        url: "https://yeehaa.io",
        skills: [],
      });

      expect(card).not.toBeNull();
      expect(card?.brainName).toBe("Rover");
      expect(card?.url).toBe("https://yeehaa.io");
    });

    it("parses the in-place anchor kind and category contract", () => {
      const card = parseAgentCard({
        name: "Rover",
        url: "https://yeehaa.io",
        capabilities: {
          extensions: [
            {
              uri: ANCHOR_EXTENSION_URI,
              params: {
                name: "Ada",
                kind: "artist",
                category: "person",
              },
            },
          ],
        },
      });

      expect(card?.anchor).toMatchObject({
        name: "Ada",
        kind: "artist",
        category: "person",
      });
    });

    it("rejects pre-cutover kind-only anchor extension data", () => {
      const card = parseAgentCard({
        name: "Rover",
        url: "https://yeehaa.io",
        capabilities: {
          extensions: [
            {
              uri: ANCHOR_EXTENSION_URI,
              params: { name: "Ada", kind: "person" },
            },
          ],
        },
      });

      expect(expectDefined(card, "agent card").anchor).toBeNull();
    });

    it("should return null for missing url", () => {
      const card = parseAgentCard({ name: "Rover" });
      expect(card).toBeNull();
    });

    it("should return null for missing name", () => {
      const card = parseAgentCard({ url: "https://yeehaa.io" });
      expect(card).toBeNull();
    });

    it("should return null for non-object input", () => {
      expect(parseAgentCard("not an object")).toBeNull();
      expect(parseAgentCard(null)).toBeNull();
      expect(parseAgentCard(42)).toBeNull();
    });
  });

  describe("parseA2AResponse", () => {
    it("should extract text from completed task", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          id: "task-1",
          contextId: "ctx-1",
          status: {
            state: "completed",
            message: {
              kind: "message",
              messageId: "msg-1",
              role: "agent",
              parts: [{ kind: "text", text: "Hello from remote agent" }],
            },
          },
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.state).toBe("completed");
      expect(result.data.response).toBe("Hello from remote agent");
    });

    it("should concatenate multiple text parts", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: {
            state: "completed",
            message: {
              parts: [
                { kind: "text", text: "Part one." },
                { kind: "text", text: "Part two." },
              ],
            },
          },
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.response).toBe("Part one.\nPart two.");
    });

    it("should handle failed task", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: {
            state: "failed",
            message: {
              parts: [{ kind: "text", text: "Something went wrong" }],
            },
          },
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.state).toBe("failed");
      expect(result.data.response).toBe("Something went wrong");
    });

    it("should return error for JSON-RPC error response", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        error: { code: -32601, message: "Method not found" },
      });

      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.error).toContain("Method not found");
    });

    it("should handle missing status message gracefully", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: {
            state: "completed",
          },
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.state).toBe("completed");
      expect(result.data.response).toBe("No response text");
    });

    it("should skip non-text parts", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: {
            state: "completed",
            message: {
              parts: [
                { kind: "data", data: { foo: "bar" } },
                { kind: "text", text: "Actual text" },
              ],
            },
          },
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.response).toBe("Actual text");
    });

    it("reads sources from the task's sources artifact", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          id: "task-1",
          status: {
            state: "completed",
            message: { parts: [{ kind: "text", text: "Cited answer" }] },
          },
          artifacts: [
            {
              artifactId: "a-1",
              name: "sources",
              parts: [
                {
                  kind: "data",
                  data: {
                    sources: [
                      {
                        id: "piece-1",
                        title: "A piece",
                        source: "yeehaa.io",
                        url: "https://yeehaa.io/pieces/a-piece",
                        brain: { name: "yeehaa", url: "https://yeehaa.io" },
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.response).toBe("Cited answer");
      expect(result.data.sources).toEqual([
        {
          id: "piece-1",
          title: "A piece",
          source: "yeehaa.io",
          url: "https://yeehaa.io/pieces/a-piece",
          brain: { name: "yeehaa", url: "https://yeehaa.io" },
        },
      ]);
    });

    it("returns no sources for a task without a sources artifact", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: {
            state: "completed",
            message: { parts: [{ kind: "text", text: "Plain answer" }] },
          },
          artifacts: [
            {
              artifactId: "a-2",
              name: "notes",
              parts: [{ kind: "data", data: { sources: "not a list" } }],
            },
          ],
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.sources).toEqual([]);
    });

    it("drops malformed citations from a sources artifact", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "task",
          status: { state: "completed" },
          artifacts: [
            {
              artifactId: "a-3",
              name: "sources",
              parts: [
                {
                  kind: "data",
                  data: {
                    sources: [
                      { id: "ok", source: "yeehaa.io" },
                      { title: "missing id and source" },
                    ],
                  },
                },
              ],
            },
          ],
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.sources).toEqual([{ id: "ok", source: "yeehaa.io" }]);
    });

    it("should handle empty result", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.state).toBe("unknown");
      expect(result.data.response).toBe("No response text");
    });

    it("should handle message response (not task)", () => {
      const result = parseA2AResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          kind: "message",
          messageId: "msg-1",
          role: "agent",
          parts: [{ kind: "text", text: "Direct message reply" }],
        },
      });

      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.response).toBe("Direct message reply");
    });
  });

  it("keeps consent, recipient resolution and failure limits in the local call guidance", () => {
    const tool = createAgentCallTool();
    const guidance = tool.localDescription;
    expect(guidance).toContain("never to draft, translate or quote");
    expect(guidance).toContain("require HTTPS");
    expect(guidance).toContain("clarify ambiguous ids and stop");
    expect(guidance).toContain("unapproved or archived");
    expect(guidance).toContain("Report failures directly");
    expect(guidance?.length).toBeLessThan(tool.description.length);
  });

  describe("createAgentCallTool outbound signing", () => {
    /** Mock fetch that serves an agent card then records the a2a call */
    function createMockFetch(capturedHeaders: Record<string, string>[]) {
      return async (
        url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        const urlStr = typeof url === "string" ? url : url.toString();

        // Agent Card discovery
        if (urlStr.includes(".well-known/agent-card.json")) {
          return new Response(
            JSON.stringify({
              name: "Remote",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        // A2A endpoint — capture headers
        const headers: Record<string, string> = {};
        if (init?.headers) {
          const h = init.headers;
          if (h instanceof Headers) {
            h.forEach((v, k) => {
              headers[k] = v;
            });
          } else if (typeof h === "object") {
            Object.assign(headers, h);
          }
        }
        capturedHeaders.push(headers);

        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              kind: "task",
              status: {
                state: "completed",
                message: {
                  parts: [{ kind: "text", text: "ok" }],
                },
              },
            },
          }),
          { status: 200 },
        );
      };
    }

    it("should not send Authorization headers", async () => {
      const capturedHeaders: Record<string, string>[] = [];
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createMockFetch(capturedHeaders),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(capturedHeaders).toHaveLength(1);
      expect(capturedHeaders[0]?.["authorization"]).toBeUndefined();
    });

    it("should sign outbound requests when a signer is configured", async () => {
      const capturedHeaders: Record<string, string>[] = [];
      const signedUrls: string[] = [];
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createMockFetch(capturedHeaders),
        requestSigner: async (request) => {
          signedUrls.push(String(request.url));
          request.headers["Signature-Input"] = "sig1=()";
          request.headers["Signature"] = "sig1=:abc:";
        },
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(signedUrls).toEqual(["https://remote.example.com/a2a"]);
      expect(capturedHeaders).toHaveLength(1);
      expect(capturedHeaders[0]?.["authorization"]).toBeUndefined();
      expect(capturedHeaders[0]?.["signature-input"]).toBe("sig1=()");
      expect(capturedHeaders[0]?.["signature"]).toBe("sig1=:abc:");
      expect(capturedHeaders[0]?.["host"]).toBe("remote.example.com");
    });
  });

  describe("SSE streaming via message/stream", () => {
    type SseEvent =
      | { state: string; final: boolean; text?: string }
      | { artifact: { name: string; parts: unknown[] } };

    /** Build an SSE response body from status-update and artifact-update events */
    function sseBody(events: SseEvent[]): ReadableStream<Uint8Array> {
      const encoder = new TextEncoder();
      return new ReadableStream({
        start(controller): void {
          for (const event of events) {
            const result =
              "artifact" in event
                ? {
                    kind: "artifact-update",
                    taskId: "task-123",
                    contextId: "ctx-1",
                    artifact: { artifactId: "art-1", ...event.artifact },
                  }
                : {
                    kind: "status-update",
                    taskId: "task-123",
                    status: {
                      state: event.state,
                      ...(event.text && {
                        message: {
                          parts: [{ kind: "text", text: event.text }],
                        },
                      }),
                    },
                    final: event.final,
                  };
            const data = { jsonrpc: "2.0", id: "req-1", result };
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
            );
          }
          controller.close();
        },
      });
    }

    function createStreamFetch(
      events: SseEvent[],
    ): (url: string | URL | Request, init?: RequestInit) => Promise<Response> {
      return async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        // Agent card discovery
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        // message/stream — return SSE
        return new Response(sseBody(events), {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      };
    }

    it.each(["web-chat-guest", "a2a"])(
      "refuses %s before discovery even without the model adapter",
      async (interfaceType) => {
        const calls: string[] = [];
        const tool = createAgentCallTool({
          entityService: createSavedAgentEntityService(),
          isContactApproved: async () => true,
          resolveHostname: resolvePublicHost,
          fetch: async () => {
            calls.push("fetch");
            return new Response(null, { status: 404 });
          },
        });
        expect(
          await tool.handler(
            { agent: "remote.example.com", message: "Question?" },
            { ...testToolContext, interfaceType },
          ),
        ).toMatchObject({ success: false });
        expect(calls).toEqual([]);
      },
    );

    it.each(["web-chat", "mcp", "cli", "matrix"])(
      "reviews the resolved %s agent destination before discovery and consumes one exact send",
      async (interfaceType) => {
        const requests: string[] = [];
        const stream = createStreamFetch([
          { state: "completed", final: true, text: "Final answer" },
        ]);
        let approved = true;
        const tool = createAgentCallTool(() => ({
          resolveHostname: resolvePublicHost,
          fetch: async (url, init): Promise<Response> => {
            requests.push(init?.method ?? "GET");
            return stream(url, init);
          },
          entityService: createSavedAgentEntityService(),
          isContactApproved: async (): Promise<boolean> => approved,
        }));
        const context = {
          ...testToolContext,
          interfaceType,
          ...(interfaceType !== "web-chat" && {
            peerMessageReview: true as const,
          }),
        };
        const input = {
          agent: "remote.example.com",
          message: "One  line.\nSecond line.",
        };
        const pending = async (): Promise<Record<string, unknown>> => {
          const proposal = await tool.handler(input, context);
          if (!("needsConfirmation" in proposal))
            throw new Error("Expected a proposal");
          expect(proposal.preview).toBe(input.message);
          expect(proposal.summary).toBe("To: remote.example.com");
          return z.record(z.string(), z.unknown()).parse(proposal.args);
        };
        const other = await tool.handler(
          { ...input, agent: "unknown.example" },
          context,
        );
        expect(other).toMatchObject({
          needsConfirmation: true,
          summary: "To: unknown.example",
        });
        for (const change of [
          { agent: "other.example" },
          { message: "Changed" },
          { requireSaved: false },
          { confirmationToken: "fake" },
        ]) {
          expect(
            await tool.handler({ ...(await pending()), ...change }, context),
          ).toMatchObject({ success: false });
        }
        const revoked = await pending();
        approved = false;
        expect(await tool.handler(revoked, context)).toMatchObject({
          success: false,
          code: "agent_not_approved",
        });
        approved = true;
        const args = await pending();
        expect(requests).toEqual([]);
        expect(await tool.handler(args, context)).toMatchObject({
          success: true,
          completionDetail: "Final answer",
        });
        expect(await tool.handler(args, context)).toMatchObject({
          success: false,
        });
        expect(requests).toEqual(["GET", "POST"]);
      },
    );

    it("doesn't replay an ambiguous delivery or publish transport diagnostics", async () => {
      let attempts = 0;
      const card = createStreamFetch([]);
      const tool = createAgentCallTool({
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        resolveHostname: resolvePublicHost,
        fetch: async (url, init) => {
          if (init?.method !== "POST") return card(url, init);
          attempts++;
          throw new Error("private transport diagnostic");
        },
      });
      const caller = { ...testToolContext, interfaceType: "web-chat" };
      const pending = await tool.handler(
        { agent: "remote.example.com", message: "Time?" },
        caller,
      );
      if (!("needsConfirmation" in pending)) throw new Error("Expected review");
      const outcome = await tool.handler(pending.args, caller);
      expect(outcome).toMatchObject({
        success: false,
        error: expect.stringContaining("couldn't be verified"),
      });
      expect(JSON.stringify(outcome)).not.toContain("private transport");
      expect(attempts).toBe(1);
    });

    it("should read SSE stream and return completed result", async () => {
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createStreamFetch([
          { state: "working", final: false },
          { state: "completed", final: true, text: "Final answer" },
        ]),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("success", true);
      expect(result).toHaveProperty("data.state", "completed");
      expect(result).toHaveProperty("data.response", "Final answer");
    });

    it("collects sources from an artifact-update event", async () => {
      const sources = [
        {
          id: "piece-1",
          title: "A piece",
          source: "remote.example.com",
          brain: { name: "Remote", url: "https://remote.example.com" },
        },
      ];
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createStreamFetch([
          { state: "working", final: false },
          {
            artifact: {
              name: "sources",
              parts: [{ kind: "data", data: { sources } }],
            },
          },
          { state: "completed", final: true, text: "Cited answer" },
        ]),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("data.response", "Cited answer");
      expect(result).toHaveProperty("data.sources", sources);
    });

    it("returns empty sources when the stream carries no artifact", async () => {
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createStreamFetch([
          { state: "completed", final: true, text: "Plain answer" },
        ]),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("data.sources", []);
    });

    it("does not substitute a placeholder for a missing or blank completed answer", async () => {
      for (const text of ["", "  \n"]) {
        const tool = createAgentCallTool({
          resolveHostname: resolvePublicHost,
          fetch: createStreamFetch([{ state: "completed", final: true, text }]),
          entityService: createSavedAgentEntityService(),
          isContactApproved: async () => true,
        });
        const result = await tool.handler(
          { agent: "remote.example.com", message: "Rewrite this" },
          testToolContext,
        );
        expect(result).toMatchObject({
          success: false,
          error: "The other Brain returned no answer text.",
        });
      }
    });

    it("should handle failed task via SSE stream", async () => {
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createStreamFetch([
          { state: "working", final: false },
          {
            artifact: {
              name: "sources",
              parts: [
                {
                  kind: "data",
                  data: { sources: [{ id: "p", source: "partial" }] },
                },
              ],
            },
          },
          { state: "failed", final: true, text: "Error: Agent crashed" },
        ]),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("success", true);
      expect(result).toHaveProperty("data.state", "failed");
      expect(result).toHaveProperty("data.sources", []);
      expect(result).toHaveProperty("data.response", "Error: Agent crashed");
    });

    it("should handle stream that closes without final event", async () => {
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: createStreamFetch([
          { state: "working", final: false },
          // stream closes without final: true
        ]),
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("success", false);
    });

    it("preserves caller cancellation through the outbound POST", async () => {
      let markPostStarted: () => void = () => {};
      const postStarted = new Promise<void>((resolve) => {
        markPostStarted = resolve;
      });
      let reportPostAbort: (reason: unknown) => void = () => {};
      const postAborted = new Promise<unknown>((resolve) => {
        reportPostAbort = resolve;
      });
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        markPostStarted();
        return new Promise<Response>((_, reject) => {
          const signal = init.signal;
          if (!signal) return;
          const rejectForAbort = (): void => {
            reportPostAbort(signal.reason);
            reject(signal.reason);
          };
          if (signal.aborted) {
            rejectForAbort();
            return;
          }
          signal.addEventListener("abort", rejectForAbort, { once: true });
        });
      };
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        requestTimeoutMs: 25,
      });
      const controller = new AbortController();
      const reason = new Error("caller stopped the A2A request");

      const pending = tool.handler(
        { agent: "remote.example.com", message: "hello" },
        {
          ...testToolContext,
          signal: controller.signal,
        },
      );
      await postStarted;
      controller.abort(reason);

      expect(await postAborted).toBe(reason);
      const rejection = await Promise.resolve(pending).then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(rejection).toBe(reason);
    });

    it("should not retry when the POST times out after it may have reached the peer", async () => {
      let postAttempts = 0;
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        postAttempts++;
        return new Promise<Response>((_, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        });
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        requestTimeoutMs: 5,
        maxNetworkAttempts: 2,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(postAttempts).toBe(1);
      expect(result).toHaveProperty("success", false);
      expect(result).toHaveProperty(
        "error",
        "Failed to reach remote agent: request timed out after 5ms",
      );
    });

    it("should not retry when the SSE stream stalls after the peer started processing", async () => {
      const encoder = new TextEncoder();
      const createStalledStream = (): ReadableStream<Uint8Array> =>
        new ReadableStream<Uint8Array>({
          start(controller): void {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  result: {
                    status: { state: "working" },
                    final: false,
                  },
                })}\n\n`,
              ),
            );
          },
        });

      let postAttempts = 0;
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        postAttempts++;
        return new Response(createStalledStream(), {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        streamIdleTimeoutMs: 5,
        maxNetworkAttempts: 2,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(postAttempts).toBe(1);
      expect(result).toHaveProperty("success", false);
      expect(result).toHaveProperty(
        "error",
        "A2A stream stalled waiting for final event after 5ms",
      );
    });

    it("awaits stream cancellation after an idle timeout", async () => {
      const encoder = new TextEncoder();
      let markCancelStarted: () => void = () => {};
      const cancelStarted = new Promise<void>((resolve) => {
        markCancelStarted = resolve;
      });
      let releaseCancel: () => void = () => {};
      const cancellation = new Promise<void>((resolve) => {
        releaseCancel = resolve;
      });
      const stalledStream = new ReadableStream<Uint8Array>({
        start(controller): void {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                result: {
                  status: { state: "working" },
                  final: false,
                },
              })}\n\n`,
            ),
          );
        },
        cancel(): Promise<void> {
          markCancelStarted();
          return cancellation;
        },
      });
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }
        return new Response(stalledStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      };
      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        streamIdleTimeoutMs: 5,
      });

      let callSettled = false;
      const call = Promise.resolve(
        tool.handler(
          { agent: "remote.example.com", message: "hello" },
          testToolContext,
        ),
      ).then((result) => {
        callSettled = true;
        return result;
      });
      await cancelStarted;
      // One turn of the macrotask queue, not a duration: the assertion below is
      // that the call has *not* settled, so the point is to give every already
      // scheduled continuation a chance to run and then find it still pending.
      await Bun.sleep(0);

      try {
        expect(callSettled).toBe(false);
      } finally {
        releaseCancel();
        await call;
      }
    });

    it("should not retry when the SSE stream errors after the response starts", async () => {
      const encoder = new TextEncoder();
      const erroringStream = new ReadableStream<Uint8Array>({
        start(controller): void {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                result: { status: { state: "working" }, final: false },
              })}\n\n`,
            ),
          );
          controller.error(new Error("stream reset"));
        },
      });

      let postAttempts = 0;
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        postAttempts++;
        return new Response(erroringStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        maxNetworkAttempts: 2,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(postAttempts).toBe(1);
      expect(result).toHaveProperty("success", false);
      expect(result).toHaveProperty(
        "error",
        "Failed to reach remote agent: stream reset",
      );
    });

    it("should retry once on transient network failure", async () => {
      let postAttempts = 0;
      const messageIds: string[] = [];
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        postAttempts++;
        const body = JSON.parse(String(init.body));
        expect(body).toHaveProperty("params.message.messageId");
        messageIds.push(body.params.message.messageId);
        if (postAttempts === 1) {
          throw new Error("fetch failed");
        }

        return new Response(
          sseBody([{ state: "completed", final: true, text: "retry ok" }]),
          {
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
          },
        );
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        maxNetworkAttempts: 2,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(postAttempts).toBe(2);
      expect(new Set(messageIds).size).toBe(1);
      expect(result).toHaveProperty("success", true);
      expect(result).toHaveProperty("data.response", "retry ok");
    });

    it("should complete a slow stream under the idle timeout", async () => {
      const encoder = new TextEncoder();
      const slowStream = new ReadableStream<Uint8Array>({
        start(controller): void {
          setTimeout(() => {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  result: {
                    status: {
                      state: "completed",
                      message: {
                        parts: [{ kind: "text", text: "slow ok" }],
                      },
                    },
                    final: true,
                  },
                })}\n\n`,
              ),
            );
            controller.close();
          }, 5);
        },
      });

      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        return new Response(slowStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        streamIdleTimeoutMs: 50,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(result).toHaveProperty("success", true);
      expect(result).toHaveProperty("data.response", "slow ok");
    });

    const PINNED_ENDPOINT = "https://93.184.216.34/a2a";
    for (const target of [
      "http://127.0.0.1:8080/internal",
      "https://other.example/a2a",
    ]) {
      it(`follows no redirect from the peer's endpoint, here to ${target}`, async () => {
        const contacted: string[] = [];
        const stream = createStreamFetch([
          { state: "completed", final: true, text: "From elsewhere" },
        ]);
        // As fetch does: "follow" (the default) fetches the location,
        // "manual" hands back the redirect, "error" refuses it.
        const fetchFn = async (
          url: string | URL | Request,
          init?: RequestInit,
        ): Promise<Response> => {
          contacted.push(String(url));
          if (!init?.method || init.method === "GET") return stream(url, init);
          // The endpoint, sent to the address its host was checked at.
          if (String(url) !== PINNED_ENDPOINT) return stream(url, init);
          const redirect = new Response(null, {
            status: 307,
            headers: { location: target },
          });
          if (init.redirect === "manual") return redirect;
          if (init.redirect === "error") throw new TypeError("redirect");
          return fetchFn(target, init);
        };

        const tool = createAgentCallTool({
          resolveHostname: resolvePublicHost,
          fetch: fetchFn,
          entityService: createSavedAgentEntityService(),
          isContactApproved: async () => true,
        });
        const result = await tool.handler(
          { agent: "remote.example.com", message: "hello" },
          testToolContext,
        );

        expect(contacted).not.toContain(target);
        // Refused as the peer's answer: the signed request is not sent again.
        expect(contacted.filter((url) => url === PINNED_ENDPOINT)).toHaveLength(
          1,
        );
        expect(result).toHaveProperty("success", false);
        expect(result).toHaveProperty(
          "error",
          "Remote agent returned HTTP 307",
        );
      });
    }

    it("should not retry client HTTP errors", async () => {
      let postAttempts = 0;
      const fetchFn = async (
        _url: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        if (!init?.method || init.method === "GET") {
          return new Response(
            JSON.stringify({
              name: "Test Agent",
              url: "https://remote.example.com/a2a",
            }),
            { status: 200 },
          );
        }

        postAttempts++;
        return new Response("Forbidden", { status: 403 });
      };

      const tool = createAgentCallTool({
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        entityService: createSavedAgentEntityService(),
        isContactApproved: async () => true,
        maxNetworkAttempts: 2,
      });

      const result = await tool.handler(
        { agent: "remote.example.com", message: "hello" },
        testToolContext,
      );

      expect(postAttempts).toBe(1);
      expect(result).toHaveProperty("success", false);
      expect(result).toHaveProperty("error", "Remote agent returned HTTP 403");
    });

    for (const saved of [true, false]) {
      it(`sends no message once the peer's host names a private address, for ${saved ? "a saved" : "an unsaved"} agent`, async () => {
        // DNS rebinding: the host answers public while its card is checked,
        // then private when the message is sent.
        let cardServed = false;
        const resolveHostname = async (): Promise<string[]> =>
          cardServed ? ["10.0.0.5"] : ["93.184.216.34"];
        const stream = createStreamFetch([
          { state: "completed", final: true, text: "From inside" },
        ]);
        const posted: string[] = [];
        const tool = createAgentCallTool({
          resolveHostname,
          fetch: async (url, init): Promise<Response> => {
            if (!init?.method || init.method === "GET") {
              cardServed = true;
            } else {
              posted.push(String(url));
            }
            return stream(url, init);
          },
          ...(saved
            ? {
                entityService: createSavedAgentEntityService(),
                isContactApproved: async (): Promise<boolean> => true,
              }
            : {
                entityService: createSavedAgentEntityService("other.example"),
              }),
          maxNetworkAttempts: 2,
        });

        const result = await tool.handler(
          { agent: "remote.example.com", message: "hello" },
          testToolContext,
        );

        expect(cardServed).toBe(true);
        expect(posted).toEqual([]);
        expect(result).toHaveProperty("success", false);
        expect(result).toHaveProperty(
          "error",
          expect.stringContaining("non-public address: 10.0.0.5"),
        );
      });
    }
  });
});
