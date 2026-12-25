import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import {
  createPluginHarness,
  createMockAuthBackend,
} from "@brains/plugins/test";
import { createA2APlugin, resolvePublicHost } from "./a2a-plugin";
import type { A2AConfigInput } from "../src/config";
import { z } from "@brains/utils/zod";
import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  a2aAgentsContract,
  a2aAskContract,
  a2aCallContract,
  a2aEntrySearchContract,
  a2aTurnContract,
} from "@brains/contracts";
import { requestedUrl } from "@brains/utils/safe-public-fetch";

function mockA2AFetch(): ReturnType<typeof mock> {
  return mock(
    async (
      input: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = requestedUrl(input, init).toString();
      if (url.endsWith("/.well-known/agent-card.json")) {
        const origin = url.replace("/.well-known/agent-card.json", "");
        return new Response(
          JSON.stringify({ name: "Remote", url: `${origin}/a2a` }),
        );
      }
      return new Response(
        `data: ${JSON.stringify({
          result: {
            final: true,
            status: {
              state: "completed",
              message: { parts: [{ kind: "text", text: "Agent answer" }] },
            },
          },
        })}\n\n`,
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  );
}

/** The peers an admin approved contacting; the others are only saved. */
const approvedPeer = async (domain: string): Promise<boolean> =>
  domain === "approved.example" || domain === "restricted.example";

describe("A2A call message handlers", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let fetchFn: ReturnType<typeof mockA2AFetch>;

  beforeEach(async () => {
    harness = createPluginHarness();
    harness.addEntities([
      {
        id: "approved.example",
        entityType: "agent",
        content: "Approved",
        metadata: { name: "Approved Agent", status: "approved" },
      },
      {
        id: "discovered.example",
        entityType: "agent",
        content: "Discovered",
        metadata: { name: "Discovered Agent", status: "discovered" },
      },
      {
        id: "archived.example",
        entityType: "agent",
        content: "Archived",
        metadata: { name: "Archived Agent", status: "archived" },
      },
    ]);
    fetchFn = mockA2AFetch();
    // The handlers get their fetch from the interface's deps, so the fake goes
    // in there rather than over the global.
    await harness.installPlugin(
      createA2APlugin(
        {},
        {
          fetch: fetchFn,
          resolveHostname: resolvePublicHost,
          isContactApproved: approvedPeer,
        },
      ),
    );
  });

  afterEach(async () => {
    await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
  });

  it("lists only approved directory agents", async () => {
    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: a2aAgentsContract.name,
        payload: { userPermissionLevel: "trusted" },
        sender: "studio",
      });

    expect(response).toEqual({
      success: true,
      data: {
        agents: [{ id: "approved.example", label: "Approved Agent" }],
      },
    });
  });

  it("searches any brain by its domain, without a model", async () => {
    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: a2aEntrySearchContract.name,
        payload: { brain: "unsaved.example", query: "tea" },
        sender: "agent-discovery",
      });

    // This brain's card offers no shared entries, so it is not searched.
    expect(response).toMatchObject({
      success: true,
      data: { status: "refused", code: "not_offered" },
    });
  });

  it("answers through the same result shape as agent_call", async () => {
    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: a2aCallContract.name,
        payload: {
          agent: "approved.example",
          instruction: "Is this accurate?",
          selection: "Selected markdown",
          userPermissionLevel: "trusted",
        },
        sender: "studio",
      });
    const tool = harness
      .getCapabilities()
      .tools.find((candidate) => candidate.name === "agent_call");
    if (!tool) throw new Error("Expected agent_call tool");
    const toolResult = await tool.handler(
      { agent: "approved.example", message: "Compare shape" },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test" },
      },
    );

    expect("success" in response && response.success).toBe(true);
    expect(response).toHaveProperty("data.response", "Agent answer");
    expect(response).toHaveProperty("data.state", "completed");
    expect(toolResult).toHaveProperty("data.response", "Agent answer");
    expect(toolResult).toHaveProperty("data.state", "completed");
  });

  it("refuses unapproved and archived agents before network contact", async () => {
    for (const agent of ["discovered.example", "archived.example"]) {
      const response = await harness
        .getMockShell()
        .getMessageBus()
        .send({
          type: a2aCallContract.name,
          payload: {
            agent,
            instruction: "Review",
            selection: "Text",
            userPermissionLevel: "admin",
          },
          sender: "studio",
        });
      expect(response).toMatchObject({
        success: false,
        code: "permission_denied",
        error: expect.stringContaining(agent),
      });
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("refuses unknown agents instead of making a one-shot call", async () => {
    const response = await harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: a2aCallContract.name,
        payload: {
          agent: "unknown.example",
          instruction: "Review",
          selection: "Text",
          userPermissionLevel: "admin",
        },
        sender: "studio",
      });

    expect(response).toMatchObject({
      success: false,
      code: "permission_denied",
      error: expect.stringContaining("saved"),
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  describe("at the requester's access", () => {
    beforeEach(() => {
      harness.addEntities([
        {
          id: "restricted.example",
          entityType: "agent",
          content: "Restricted",
          visibility: "restricted",
          metadata: { name: "Restricted Agent", status: "approved" },
        },
      ]);
    });

    type Bus = ReturnType<
      ReturnType<
        ReturnType<typeof createPluginHarness>["getMockShell"]
      >["getMessageBus"]
    >;
    const call = (
      userPermissionLevel: "admin" | "trusted",
    ): ReturnType<Bus["send"]> =>
      harness
        .getMockShell()
        .getMessageBus()
        .send({
          type: a2aCallContract.name,
          payload: {
            agent: "restricted.example",
            instruction: "Review",
            selection: "Text",
            userPermissionLevel,
          },
          sender: "studio",
        });

    it("refuses a trusted author an agent saved restricted, before network contact", async () => {
      expect(await call("trusted")).toMatchObject({
        success: false,
        code: "permission_denied",
        error: "Agent restricted.example is not saved or approved.",
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it("calls an agent saved restricted for an admin", async () => {
      const response = await call("admin");

      expect(response).toHaveProperty("data.response", "Agent answer");
    });

    it("lists only the agents the requester can see", async () => {
      const list = (
        userPermissionLevel: "admin" | "trusted",
      ): ReturnType<Bus["send"]> =>
        harness.getMockShell().getMessageBus().send({
          type: a2aAgentsContract.name,
          payload: { userPermissionLevel },
          sender: "studio",
        });

      expect(await list("trusted")).toEqual({
        success: true,
        data: {
          agents: [{ id: "approved.example", label: "Approved Agent" }],
        },
      });
      expect(await list("admin")).toEqual({
        success: true,
        data: {
          agents: [
            { id: "approved.example", label: "Approved Agent" },
            { id: "restricted.example", label: "Restricted Agent" },
          ],
        },
      });
    });
  });
});

describe("A2A network ask channel", () => {
  const sources = [
    {
      id: "post:a-piece",
      title: "A piece",
      source: "post",
      url: "https://approved.example/posts/a-piece",
    },
  ];

  function citingFetch(cited: unknown[] = sources): ReturnType<typeof mock> {
    return mock(
      async (
        input: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        const url = requestedUrl(input, init).toString();
        if (url.endsWith("/.well-known/agent-card.json")) {
          const origin = url.replace("/.well-known/agent-card.json", "");
          return new Response(
            JSON.stringify({ name: "Remote", url: `${origin}/a2a` }),
          );
        }
        const events = [
          {
            result: {
              kind: "artifact-update",
              taskId: "t",
              artifact: {
                artifactId: "a",
                name: "sources",
                parts: [{ kind: "data", data: { sources: cited } }],
              },
            },
          },
          {
            result: {
              kind: "status-update",
              final: true,
              status: {
                state: "completed",
                message: { parts: [{ kind: "text", text: "Cited answer" }] },
              },
            },
          },
        ];
        return new Response(
          events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
          { headers: { "Content-Type": "text/event-stream" } },
        );
      },
    );
  }

  /** A peer that never answers: the request settles only when it is aborted. */
  function hangingFetch(): ReturnType<typeof mock> {
    return mock(
      (_input: string | URL | Request, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) return;
          if (signal.aborted) reject(signal.reason);
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        }),
    );
  }

  async function installed(
    fetchFn: ReturnType<typeof mock>,
    config: A2AConfigInput = {},
    auth?: ReturnType<typeof createMockAuthBackend>,
  ): Promise<ReturnType<typeof createPluginHarness>> {
    const harness = createPluginHarness();
    if (auth) harness.getMockShell().getAuthRegistry().bindBackend(auth);
    harness.addEntities([
      {
        id: "approved.example",
        entityType: "agent",
        content: "Approved",
        metadata: { name: "Approved Agent", status: "approved" },
      },
      {
        id: "discovered.example",
        entityType: "agent",
        content: "Discovered",
        metadata: { name: "Discovered Agent", status: "discovered" },
      },
    ]);
    await harness.installPlugin(
      createA2APlugin(config, {
        resolveHostname: resolvePublicHost,
        fetch: fetchFn,
        isContactApproved: approvedPeer,
      }),
    );
    return harness;
  }

  type Bus = ReturnType<
    ReturnType<
      ReturnType<typeof createPluginHarness>["getMockShell"]
    >["getMessageBus"]
  >;
  const ask = (
    harness: ReturnType<typeof createPluginHarness>,
    agent: string,
    signal?: AbortSignal,
    userPermissionLevel?: "public" | "trusted" | "admin",
  ): ReturnType<Bus["send"]> =>
    harness
      .getMockShell()
      .getMessageBus()
      .send({
        type: a2aAskContract.name,
        payload: {
          agent,
          question: "What do you know about gardens?",
          ...(signal && { signal }),
          ...(userPermissionLevel && { userPermissionLevel }),
        },
        sender: "agent",
      });

  it("uses only public A2A for the site consultation, never this Brain’s trust grant", async () => {
    const key = mock(async (): Promise<never> => {
      throw new Error("Signing key unavailable");
    });
    const fetchFn = citingFetch();
    const harness = await installed(
      fetchFn,
      {},
      createMockAuthBackend({
        getIssuer: () => "https://owner.example",
        getA2ASigningKey: key,
      }),
    );
    try {
      const result = await harness
        .getMockShell()
        .getMessageBus()
        .send({
          sender: "agent",
          type: a2aAskContract.name,
          payload: {
            agent: "approved.example",
            question: "Compost?",
            publicOnly: true,
          },
        });
      expect(result).toMatchObject({
        success: true,
        data: { response: "Cited answer" },
      });
      expect(key).not.toHaveBeenCalled();
      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(await ask(harness, "approved.example")).toMatchObject({
        success: false,
      });
      expect(key).toHaveBeenCalledTimes(1);
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("honors network caller cancellation before contacting the peer", async () => {
    const fetchFn = citingFetch();
    const harness = await installed(fetchFn);
    try {
      const response = await ask(
        harness,
        "approved.example",
        AbortSignal.abort(),
      );
      expect(response).toMatchObject({ success: false });
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("asks a peer saved above public only for a caller who may see it", async () => {
    const fetchFn = citingFetch();
    const harness = await installed(fetchFn);
    harness.addEntities([
      {
        id: "approved.example",
        entityType: "agent",
        content: "Approved",
        metadata: { name: "Approved Agent", status: "approved" },
        visibility: "shared",
      },
    ]);
    try {
      for (const level of [undefined, "public"] as const)
        expect(
          await ask(harness, "approved.example", undefined, level),
        ).toMatchObject({ success: false });
      // A public-only consultation cannot use an elevated directory level.
      expect(
        await harness
          .getMockShell()
          .getMessageBus()
          .send({
            type: a2aAskContract.name,
            sender: "agent",
            payload: {
              agent: "approved.example",
              question: "Compost?",
              publicOnly: true,
              userPermissionLevel: "admin",
            },
          }),
      ).toMatchObject({ success: false });
      expect(fetchFn).not.toHaveBeenCalled();

      expect(
        await ask(harness, "approved.example", undefined, "trusted"),
      ).toMatchObject({ success: true });
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("returns the peer's answer with its sources", async () => {
    const fetchFn = citingFetch();
    const harness = await installed(fetchFn);
    try {
      const response = await ask(harness, "approved.example");
      expect(response).toEqual({
        success: true,
        data: { state: "completed", response: "Cited answer", sources },
      });
      const sent = fetchFn.mock.calls.find(
        (call) => call[1] !== undefined && call[1].method === "POST",
      );
      const body = String(sent?.[1]?.body);
      expect(body).toContain("What do you know about gardens?");
      expect(body).toContain("Answer briefly, from your own public content");
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("gives each of the peer's sources the address of its entry there", async () => {
    const harness = await installed(
      citingFetch([
        {
          id: "post:a-piece",
          title: "A piece",
          source: "post",
          entityType: "post",
          entityId: "a-piece",
        },
        {
          id: "post:soil",
          title: "Soil",
          source: "post",
          entityType: "post",
          entityId: "soil",
          brain: { name: "Jo" },
        },
      ]),
    );
    try {
      const response = await ask(harness, "approved.example");
      expect(response).toMatchObject({
        success: true,
        data: {
          sources: [
            {
              id: "@approved.example/post/a-piece",
              address: "@approved.example/post/a-piece",
            },
            { id: "post:soil", brain: { name: "Jo" } },
          ],
        },
      });
      expect(response).not.toHaveProperty("data.sources.1.address");
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  /** A peer that turns the question down with `text`. */
  function refusingFetch(text: string): ReturnType<typeof mock> {
    return mock(
      async (
        input: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        const url = requestedUrl(input, init).toString();
        if (url.endsWith("/.well-known/agent-card.json")) {
          const origin = url.replace("/.well-known/agent-card.json", "");
          return new Response(
            JSON.stringify({ name: "Remote", url: `${origin}/a2a` }),
          );
        }
        return new Response(
          `data: ${JSON.stringify({
            result: {
              kind: "status-update",
              final: true,
              status: {
                state: "failed",
                message: { parts: [{ kind: "text", text }] },
              },
            },
          })}\n\n`,
          { headers: { "Content-Type": "text/event-stream" } },
        );
      },
    );
  }

  it("treats a peer's refusal as no answer, in the peer's words", async () => {
    const harness = await installed(refusingFetch("Over for today."));
    try {
      expect(await ask(harness, "approved.example")).toEqual({
        success: false,
        error: "approved.example did not answer: Over for today.",
        code: "handler_failed",
      });
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("cuts a peer's long refusal to the public message bound", async () => {
    const harness = await installed(refusingFetch("No. ".repeat(600)));
    try {
      const response = await ask(harness, "approved.example");
      const error = "error" in response ? (response.error ?? "") : "";
      expect(error).toHaveLength(SDK_ERROR_MESSAGE_MAX_LENGTH);
      expect(error.startsWith("approved.example did not answer: No. ")).toBe(
        true,
      );
      expect(error.endsWith("…")).toBe(true);
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("refuses peers that are not saved and approved", async () => {
    const fetchFn = citingFetch();
    const harness = await installed(fetchFn);
    try {
      for (const agent of ["discovered.example", "unknown.example"]) {
        const response = await ask(harness, agent);
        expect(response).toMatchObject({
          success: false,
          code: "permission_denied",
        });
      }
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("asks only peers saved public, as network_ask picks them", async () => {
    const fetchFn = citingFetch();
    const harness = await installed(fetchFn);
    harness.addEntities([
      {
        id: "shared.example",
        entityType: "agent",
        content: "Shared",
        visibility: "shared",
        metadata: { name: "Shared Agent", status: "approved" },
      },
    ]);
    try {
      expect(await ask(harness, "shared.example")).toMatchObject({
        success: false,
        code: "permission_denied",
        error: "Agent shared.example is not saved or approved.",
      });
      expect(fetchFn).not.toHaveBeenCalled();
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  it("gives up on a peer that does not answer within the ask budget", async () => {
    const fetchFn = hangingFetch();
    const harness = await installed(fetchFn, { networkAskTimeoutMs: 20 });
    try {
      const response = await ask(harness, "approved.example");
      expect(response).toEqual({
        success: false,
        error: "approved.example did not answer within 20 ms",
        code: "deadline_exceeded",
      });
    } finally {
      await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
    }
  });

  describe("a turn in an exchange", () => {
    const turn = (
      harness: ReturnType<typeof createPluginHarness>,
      agent: string,
      message: string,
    ): ReturnType<Bus["send"]> =>
      harness.getMockShell().getMessageBus().send({
        type: a2aTurnContract.name,
        payload: { agent, message },
        sender: "seminar",
      });

    const sentText = (fetchFn: ReturnType<typeof mock>): string => {
      const sent = fetchFn.mock.calls.find(
        (call) => call[1] !== undefined && call[1].method === "POST",
      );
      const body: unknown = JSON.parse(String(sent?.[1]?.body));
      return z
        .object({
          params: z.object({
            message: z.object({
              parts: z.array(z.object({ text: z.string() })),
            }),
          }),
        })
        .parse(body)
        .params.message.parts.map((part) => part.text)
        .join("");
    };

    it("sends the message as written and returns the answer with its sources", async () => {
      const fetchFn = citingFetch();
      const harness = await installed(fetchFn);
      const message =
        "Nietzsche holds that forgetting is a power.\n\nAnswer in English; keep the quotes in German.";
      try {
        expect(await turn(harness, "approved.example", message)).toEqual({
          success: true,
          data: { state: "completed", response: "Cited answer", sources },
        });
        expect(sentText(fetchFn)).toBe(message);
      } finally {
        await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      }
    });

    it("carries a message longer than a question may be", async () => {
      const fetchFn = citingFetch();
      const harness = await installed(fetchFn);
      const message = "An opening to answer. ".repeat(400);
      try {
        expect(
          await harness
            .getMockShell()
            .getMessageBus()
            .send({
              type: a2aAskContract.name,
              payload: { agent: "approved.example", question: message },
              sender: "agent",
            }),
        ).toMatchObject({ success: false });
        expect(await turn(harness, "approved.example", message)).toEqual({
          success: true,
          data: { state: "completed", response: "Cited answer", sources },
        });
        expect(sentText(fetchFn)).toBe(message.trim());
      } finally {
        await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      }
    });

    it("gives up within the turn budget, not the ask budget", async () => {
      const harness = await installed(hangingFetch(), {
        networkAskTimeoutMs: 60_000,
        turnTimeoutMs: 20,
      });
      try {
        expect(await turn(harness, "approved.example", "A turn")).toEqual({
          success: false,
          error: "approved.example did not answer within 20 ms",
          code: "deadline_exceeded",
        });
      } finally {
        await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      }
    });

    it("is answered in the worker, where a job asks from, with nothing else of the interface", async () => {
      const fetchFn = citingFetch();
      const harness = createPluginHarness();
      harness.addEntities([
        {
          id: "approved.example",
          entityType: "agent",
          content: "Approved",
          metadata: { name: "Approved Agent", status: "approved" },
        },
      ]);
      const plugin = createA2APlugin(
        {},
        {
          fetch: fetchFn,
          resolveHostname: resolvePublicHost,
          isContactApproved: approvedPeer,
        },
      );

      await plugin.registerChannelsForExecution?.(harness.getMockShell(), {
        executionOnly: true,
      });

      expect(await turn(harness, "approved.example", "A turn")).toEqual({
        success: true,
        data: { state: "completed", response: "Cited answer", sources },
      });
      expect(await ask(harness, "approved.example")).toMatchObject({
        success: true,
      });
      expect(harness.getMockShell().getDaemonRegistry().getAll()).toEqual([]);
    });

    it("refuses peers that are not saved and approved", async () => {
      const fetchFn = citingFetch();
      const harness = await installed(fetchFn);
      try {
        for (const agent of ["discovered.example", "unknown.example"]) {
          expect(await turn(harness, agent, "A turn")).toMatchObject({
            success: false,
            code: "permission_denied",
          });
        }
        expect(fetchFn).not.toHaveBeenCalled();
      } finally {
        await harness.getMockShell().getDaemonRegistry().stopPlugin("a2a");
      }
    });
  });
});
