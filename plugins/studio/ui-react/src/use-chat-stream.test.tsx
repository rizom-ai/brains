/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import type {
  ChatHistoryMessage,
  ChatMessage,
  ChatMessageRequest,
  ChatClient,
} from "@brains/contracts/chat";
import { Window } from "happy-dom";
import { act, createElement, useRef, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { createStudioQueryClient } from "./query-client";
import { studioChatKeys } from "./studio-chat-contracts";
import { useChatStream, type ChatStream } from "./use-chat-stream";

const encoder = new TextEncoder();

function sse(...events: string[]): Response {
  return new Response(events.map((event) => `data: ${event}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
}

/** A stream that stays open until released, so a second send can supersede it. */
function heldStream(): {
  response: Response;
  release: (event?: string) => void;
  aborted: () => boolean;
  signal: (value: AbortSignal | undefined) => void;
} {
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  let abortSignal: AbortSignal | undefined;
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(streamController): void {
        controller = streamController;
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
  return {
    response,
    release: (event): void => {
      if (event) controller?.enqueue(encoder.encode(`data: ${event}\n\n`));
      controller?.close();
    },
    aborted: (): boolean => abortSignal?.aborted === true,
    signal: (value): void => {
      abortSignal = value;
    },
  };
}

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

interface StreamCall {
  request: ChatMessageRequest;
  signal: AbortSignal | undefined;
}

interface Harness {
  stream: () => ChatStream;
  calls: StreamCall[];
  history: ChatHistoryMessage[];
  historyFails: boolean;
  navigations: string[];
  client: ReturnType<typeof createStudioQueryClient>;
}

async function renderStream(
  respond: (call: StreamCall) => Response | Promise<Response>,
  sessionId: string | null = "c1",
  page?: {
    tool: string;
    revision: () => number;
    query: Record<string, string>;
    show: (query: Record<string, string>) => void;
    offer: (query: Record<string, string>) => void;
  },
): Promise<Harness> {
  const client = createStudioQueryClient();
  const draftStore = new StudioChatDraftStore();
  const harness: Harness = {
    calls: [],
    history: [{ id: "m1", role: "assistant", content: "Stored" }],
    historyFails: false,
    navigations: [],
    client,
    stream: (): ChatStream => {
      throw new Error("hook did not render");
    },
  };
  let latest: ChatStream | undefined;
  function Probe(): ReactElement | null {
    const mountedRef = useRef(true);
    const currentDraftKey = useRef("key");
    const adoptedSessionRef = useRef<string | null>(null);
    latest = useChatStream({
      chatClient: {
        streamMessages: async (request, options): Promise<Response> => {
          const call = { request, signal: options?.signal };
          harness.calls.push(call);
          return respond(call);
        },
        getThread: async (): Promise<{ messages: ChatHistoryMessage[] }> => {
          if (harness.historyFails) throw new Error("history away");
          return { messages: harness.history };
        },
        runAction: async (): Promise<
          Awaited<ReturnType<ChatClient["runAction"]>>
        > => ({
          text: "acted",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }),
      },
      ...(page && {
        viewing: { query: page.query },
        presentation: { ...page },
      }),
      queryClient: client,
      sessionId,
      apiPath: undefined,
      draftStore,
      draftKey: "key",
      currentDraftKey,
      mountedRef,
      adoptedSessionRef,
      uploads: [],
      uploading: false,
      uploadAttemptCount: 0,
      navigateToSession: (conversationId): void => {
        harness.navigations.push(conversationId ?? "");
      },
    });
    return null;
  }
  await act(async () => {
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Probe)),
    );
  });
  harness.stream = (): ChatStream => {
    if (!latest) throw new Error("hook did not render");
    return latest;
  };
  return harness;
}

const userTurn: ChatMessage[] = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "hello" }] },
];

describe("useChatStream", () => {
  it("moves only the asking page, once, after a completed provider read, and offers the view where it cannot", async () => {
    let edits = 0;
    const shown: Record<string, string>[] = [];
    const offered: Record<string, string>[] = [];
    const page = {
      query: { project: "Harbor + Fair #2" },
      tool: "example_read",
      revision: (): number => edits,
      show: (q: Record<string, string>): void => {
        shown.push(q);
      },
      offer: (q: Record<string, string>): void => {
        offered.push(q);
      },
    };
    const query = { ...page.query, view: "board" };
    const result = (
      toolName = page.tool,
      present = true,
      target: Record<string, string> = query,
      error?: string,
    ): string =>
      JSON.stringify({
        type: "data-tool-result",
        data: {
          toolName,
          args: { present },
          ...(error && { error: { message: error } }),
          data: { pageView: { query: target, total: 2 } },
        },
      });
    const done = '{"type":"finish"}';
    let events: string[] = [];
    let interrupt = false;
    const h = await renderStream(
      () => {
        if (interrupt) edits++;
        return sse(...events);
      },
      "c1",
      page,
    );
    for (events of [
      [result("other"), done],
      [result(undefined, false), done],
      [result(), result(undefined, true, query, "failed"), done],
      [result()],
      [result(), '{"type":"abort"}', done],
    ]) {
      await act(async () => {
        await h.stream().runStream("c1", userTurn);
      });
      expect(shown).toEqual([]);
    }
    events = [result(), done];
    interrupt = true;
    await act(async () => {
      await h.stream().runStream("c1", userTurn);
    });
    expect(shown).toEqual([]);
    // The person changed the page meanwhile: it stays, and the view is offered.
    expect(offered).toEqual([query]);
    interrupt = false;
    await act(async () => {
      await h.stream().runStream("c1", userTurn);
    });
    expect(shown).toEqual([query]);
    // A filter they dropped or replaced goes, and a corrected read counts.
    const wider = { view: "list" };
    const other = { view: "list", project: "Reading room" };
    for (events of [
      [result(undefined, true, wider), done],
      [
        result(undefined, true, query, "failed"),
        result(undefined, true, other),
        done,
      ],
    ])
      await act(async () => {
        await h.stream().runStream("c1", userTurn);
      });
    expect(shown).toEqual([query, wider, other]);
    expect(offered).toHaveLength(1);
  });
  it("replaces the optimistic copy with authoritative history when a turn completes", async () => {
    const harness = await renderStream(() =>
      sse('{"type":"text-delta","id":"r","delta":"Hi"}', '{"type":"finish"}'),
    );

    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });

    expect(harness.stream().pendingMessages).toEqual([]);
    expect(harness.stream().stream).toBeNull();
    expect(harness.stream().sending).toBe(false);
    expect(harness.client.getQueryData(studioChatKeys.messages("c1"))).toEqual({
      messages: harness.history,
    });
  });

  it("retains distinct job handles even when progress and finish arrive together", async () => {
    const harness = await renderStream(() =>
      sse(
        ...["one", "two", "one"].map((id) =>
          JSON.stringify({
            type: "data-progress",
            id: `progress:${id}`,
            data: {
              type: "job",
              status: "processing",
              operationType: "file_operations",
            },
          }),
        ),
        '{"type":"finish"}',
      ),
    );
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    expect(harness.stream().trackedJobs).toEqual({
      session: "c1",
      ids: ["one", "two"],
    });
    await act(async () => harness.stream().reset());
    expect(harness.stream().trackedJobs).toBeNull();
  });

  it("keeps tool activity on its own reply across turns, clearing it when leaving the conversation", async () => {
    const harness = await renderStream(() =>
      sse(
        '{"type":"data-status","data":{"toolName":"system_search","status":"tool-completed"}}',
        '{"type":"finish"}',
      ),
    );
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    harness.history = [
      ...harness.history,
      { id: "m2", role: "assistant", content: "Second answer" },
    ];
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    expect([...harness.stream().activityByMessage.keys()]).toEqual([
      "m1",
      "m2",
    ]);
    const second = harness.stream().activityByMessage.get("m2");
    // A delayed history read returning only old messages must not relabel them.
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    expect(harness.stream().activityByMessage.get("m2")).toBe(second);
    await act(async () => harness.stream().reset());
    expect(harness.stream().activityByMessage.size).toBe(0);
  });

  it("records an interrupted response with its retry when the server stops", async () => {
    const harness = await renderStream(() =>
      sse(
        '{"type":"text-delta","id":"r","delta":"Partial"}',
        '{"type":"abort","reason":"Server stopped"}',
      ),
    );

    await act(async () => {
      await harness.stream().runStream("c1", userTurn, undefined, {
        text: "hello",
        uploads: [],
      });
    });

    expect(harness.stream().interrupted).toMatchObject({
      kind: "stopped",
      retry: { text: "hello", uploads: [] },
    });
    // The partial answer is kept so the reader can still see it.
    expect(harness.stream().pendingMessages).toHaveLength(1);
  });

  it("keeps a complete answer on screen when the history cannot be read", async () => {
    const harness = await renderStream(() =>
      sse(
        '{"type":"data-status","data":{"toolName":"system_search","status":"tool-completed"}}',
        '{"type":"text-delta","id":"r","delta":"Hi"}',
        '{"type":"finish"}',
      ),
    );
    harness.historyFails = true;
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    expect(harness.stream().sending).toBe(false);
    expect(harness.stream().interrupted).toBeNull();
    expect(harness.stream().pendingMessages).toMatchObject([{ content: "Hi" }]);
    expect(harness.stream().stream).toMatchObject({ text: "" });
    expect(harness.stream().stream?.activity).toHaveLength(1);
  });

  it("parks the composer for an action and leaves an interrupted turn as it is", async () => {
    const harness = await renderStream(() =>
      sse('{"type":"abort","reason":"Server stopped"}'),
    );
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    await act(async () => harness.stream().setSending(true));
    expect(harness.stream().sending).toBe(true);
    expect(harness.stream().interrupted?.kind).toBe("stopped");
    await act(async () => harness.stream().setSending(false));
    expect(harness.stream().sending).toBe(false);
    expect(harness.stream().interrupted?.kind).toBe("stopped");
  });

  it("supersedes an in-flight turn when a second one starts", async () => {
    const held = heldStream();
    let first = true;
    const harness = await renderStream((call) => {
      if (!first) {
        return sse('{"type":"finish"}');
      }
      first = false;
      held.signal(call.signal);
      return held.response;
    });

    let firstAccepted: Promise<boolean> | undefined;
    await act(async () => {
      firstAccepted = harness.stream().runStream("c1", userTurn);
      await Promise.resolve();
    });
    await act(async () => {
      await harness.stream().runStream("c1", userTurn);
    });
    held.release('{"type":"finish"}');
    await act(async () => {
      await firstAccepted;
    });

    expect(harness.calls).toHaveLength(2);
    expect(held.aborted()).toBe(true);
    // The superseded turn must not leave the hook mid-send.
    expect(harness.stream().sending).toBe(false);
  });

  it("aborts and clears everything on reset", async () => {
    const held = heldStream();
    const harness = await renderStream((call) => {
      held.signal(call.signal);
      return held.response;
    });

    await act(async () => {
      void harness.stream().runStream("c1", userTurn);
      await Promise.resolve();
    });
    expect(harness.stream().sending).toBe(true);

    await act(async () => harness.stream().reset());

    expect(held.aborted()).toBe(true);
    expect(harness.stream().sending).toBe(false);
    expect(harness.stream().stream).toBeNull();
    expect(harness.stream().pendingMessages).toEqual([]);
    expect(harness.stream().interrupted).toBeNull();
    expect(harness.stream().error).toBeNull();
  });
});
