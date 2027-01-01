/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type {
  ChatSession,
  ChatSessionListQuery,
  RenameChatSessionResponse,
} from "@brains/contracts/chat";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";
import { createStudioQueryClient } from "./query-client";
import { studioChatKeys } from "./studio-chat-contracts";
import {
  useChatSessions,
  type ChatSessions,
  type ChatSessionsInput,
} from "./use-chat-sessions";
import { untilIdle, untilShown } from "../../test/fixtures/settled";

function session(
  id: string,
  overrides: Partial<ChatSession> = {},
): ChatSession {
  return {
    id,
    title: `Session ${id}`,
    lastActiveAt: "2026-09-19T00:00:00.000Z",
    ...overrides,
  };
}

let renameResult: RenameChatSessionResponse;
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  renameResult = { renamed: true, title: "Renamed" };
  windowInstance = new Window({ url: "http://brain.test/studio/chat" });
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

/** Wait until every listing asked for was answered and rendered. */
const answered = (client: QueryClient): Promise<void> =>
  untilIdle(() => client.isFetching() > 0);

interface Harness {
  queries: ChatSessionListQuery[];
  navigations: Array<[string, { preserveWork?: boolean } | undefined]>;
  client: QueryClient;
  sessions: () => ChatSessions;
}

async function renderSessions(
  overrides: Partial<ChatSessionsInput> = {},
  listed: ChatSession[] = [session("a")],
): Promise<Harness> {
  const client = createStudioQueryClient();
  const harness: Harness = {
    queries: [],
    navigations: [],
    client,
    sessions: (): ChatSessions => {
      throw new Error("hook did not render");
    },
  };
  let latest: ChatSessions | undefined;
  function Probe(): ReactElement | null {
    latest = useChatSessions({
      chatClient: {
        listSessions: async (query): Promise<ChatSession[]> => {
          harness.queries.push(query ?? {});
          return listed;
        },
        // Like the server: an applied rename is what the next listing shows.
        renameSession: async (id): Promise<RenameChatSessionResponse> => {
          if (renameResult.renamed)
            listed = listed.map((item) =>
              item.id === id ? { ...item, title: renameResult.title } : item,
            );
          return renameResult;
        },
      },
      queryClient: client,
      sessionId: null,
      studioBasePath: "/studio",
      navigate: (href, options): void => {
        harness.navigations.push([href, options]);
      },
      ...overrides,
    });
    return null;
  }
  await act(async () => {
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Probe)),
    );
  });
  await answered(client);
  harness.sessions = (): ChatSessions => {
    if (!latest) throw new Error("hook did not render");
    return latest;
  };
  return harness;
}

describe("useChatSessions", () => {
  it("restores the filtered picker on reload, not on another visit or account", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "picker-owner");
    document.body.append(host);
    window.history.replaceState({ __TSR_key: "original" }, "");
    const first = await renderSessions({ sessionId: "a" });
    await act(async () => {
      first.sessions().setConversationsOpen(true);
      first.sessions().sessionControls.onSearch("autumn");
      first.sessions().sessionControls.onView({
        archived: true,
        query: "autumn",
        offset: 25,
      });
    });
    window.dispatchEvent(new window.Event("pagehide"));
    const again = await renderSessions({ sessionId: "a" });
    expect(again.sessions().conversationsOpen).toBe(true);
    expect(again.queries).toEqual([
      { archived: true, query: "autumn", offset: 25 },
    ]);
    host.setAttribute("data-studio-principal-id", "other");
    const other = await renderSessions({ sessionId: "a" });
    expect(other.sessions().conversationsOpen).toBe(false);
    expect(other.sessions().sessionControls.search).toBe("");
    host.setAttribute("data-studio-principal-id", "picker-owner");
    window.history.pushState({ __TSR_key: "fresh" }, "");
    const fresh = await renderSessions({ sessionId: "a" });
    expect(fresh.sessions().sessionControls.search).toBe("");
  });
  it("keeps known conversations and the paging offset when one record is unavailable", async () => {
    const harness = await renderSessions({
      chatClient: {
        listSessions: async (_, onOmitted): Promise<ChatSession[]> => {
          onOmitted?.(1);
          return Array.from({ length: 24 }, (_, index) =>
            session(String(index)),
          );
        },
        renameSession: async () => renameResult,
      },
    });
    expect(harness.sessions().sessions).toHaveLength(24);
    expect(harness.sessions().sessionControls.omitted).toBe(1);
    expect(harness.sessions().sessionControls.error).toContain(
      "Some conversations",
    );
  });
  it("keeps pins and reading position across mounts only for the signed-in account", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account-a");
    document.body.append(host);
    const first = await renderSessions({ sessionId: "a" });
    await act(async () =>
      first.sessions().sessionControls.marks.togglePin("a"),
    );
    const restored = await renderSessions();
    expect(restored.sessions().sessionControls.marks.pins).toEqual(["a"]);
    expect(
      restored.sessions().sessionControls.marks.isUnread(session("a")),
    ).toBe(false);
    expect(
      restored
        .sessions()
        .sessionControls.marks.isUnread(
          session("a", { lastActiveAt: "2026-09-19T00:05:00.000Z" }),
        ),
    ).toBe(true);
    host.setAttribute("data-studio-principal-id", "account-b");
    const other = await renderSessions();
    expect(other.sessions().sessionControls.marks.pins).toEqual([]);
  });

  it("finds approvals beyond the first page without opening message threads", async () => {
    const first = Array.from({ length: 25 }, (_, i) => session(`c-${i}`));
    const harness = await renderSessions({
      chatClient: {
        listSessions: async (query) =>
          query?.offset === 25
            ? [session("later", { pendingApprovals: 1 })]
            : first,
        renameSession: async () => renameResult,
      },
    });
    await act(async () =>
      harness.sessions().sessionControls.onView({
        focus: "pending",
        offset: 0,
        archived: false,
        query: "",
      }),
    );
    await answered(harness.client);
    expect(harness.sessions().sessions.map((item) => item.id)).toEqual([
      "later",
    ]);
  });

  it("lists sessions for the current view", async () => {
    const harness = await renderSessions();

    expect(harness.sessions().sessions.map((entry) => entry.id)).toEqual(["a"]);
    expect(harness.queries).toEqual([
      { query: "", archived: false, offset: 0 },
    ]);
  });

  it("debounces a search into one view change and resets the offset", async () => {
    const harness = await renderSessions();
    await act(async () => {
      harness.sessions().sessionControls.onView({
        query: "",
        archived: false,
        offset: 25,
      });
    });
    harness.queries.length = 0;

    await act(async () => {
      harness.sessions().sessionControls.onSearch("dra");
    });
    await act(async () => {
      harness.sessions().sessionControls.onSearch("draft");
    });
    // Neither keystroke asks right away.
    expect(harness.queries).toEqual([]);

    await untilShown(() => harness.queries.length > 0, "the search to be sent");
    await answered(harness.client);

    expect(harness.queries).toEqual([
      { query: "draft", archived: false, offset: 0 },
    ]);
    expect(harness.sessions().sessionControls.search).toBe("draft");
  });

  it("resolves the current session from another cached page", async () => {
    const client = createStudioQueryClient();
    client.setQueryData(
      [
        ...studioChatKeys.sessions,
        { query: "old", archived: false, offset: 0 },
      ],
      [session("z", { title: "Archived elsewhere" })],
    );
    const harness = await renderSessions({
      queryClient: client,
      sessionId: "z",
    });
    // The rendered page does not contain z; the cache from another page does.
    expect(harness.sessions().sessions.map((entry) => entry.id)).toEqual(["a"]);
    expect(harness.sessions().currentSession?.title).toBe("Archived elsewhere");
  });

  it("reports an archived session", async () => {
    const harness = await renderSessions({ sessionId: "a" }, [
      session("a", { archived: true }),
    ]);

    expect(harness.sessions().archivedSession).toBe(true);
  });

  it("renames the current session wherever it is cached", async () => {
    const harness = await renderSessions({ sessionId: "a" });
    renameResult = { renamed: true, title: "Field notes" };

    await act(async () => harness.sessions().renameCurrent("Field notes"));
    await answered(harness.client);

    expect(harness.sessions().currentSession?.title).toBe("Field notes");
  });

  it("refuses a rename the server did not apply", async () => {
    const harness = await renderSessions({ sessionId: "a" });
    renameResult = { renamed: false, title: "Session a" };

    const failure = await harness
      .sessions()
      .renameCurrent("Field notes")
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      message: "The conversation could not be renamed.",
    });
    expect(harness.sessions().currentSession?.title).toBe("Session a");
  });

  // On a phone the conversations are their own screen: Chat opens on them
  // with nothing open, and over a conversation that is.
  it("opens on the conversations only when no conversation is open", async () => {
    expect((await renderSessions()).sessions().conversationsOpen).toBe(true);
    expect(
      (await renderSessions({ sessionId: "a" })).sessions().conversationsOpen,
    ).toBe(false);
  });

  it("navigates to a session, closing the conversations and the details", async () => {
    const harness = await renderSessions();
    await act(async () => {
      harness.sessions().setDetailsOpen(true);
    });
    expect(harness.sessions().conversationsOpen).toBe(true);

    await act(async () => harness.sessions().navigateToSession("b", true));

    // The chat route is absolute; the studio base path is deliberately ignored.
    expect(harness.navigations).toEqual([
      [`${STUDIO_CHAT_ROUTE_PATH}?session=b`, { preserveWork: true }],
    ]);
    expect(harness.sessions().conversationsOpen).toBe(false);
    expect(harness.sessions().detailsOpen).toBe(false);
  });

  it("closes the details on demand, leaving the conversations where they are", async () => {
    const harness = await renderSessions();
    await act(async () => {
      harness.sessions().setDetailsOpen(true);
    });

    await act(async () => harness.sessions().closeDisclosures());

    expect(harness.sessions().conversationsOpen).toBe(true);
    expect(harness.sessions().detailsOpen).toBe(false);
    expect(harness.navigations).toEqual([]);
  });

  it("surfaces a listing failure with a retry", async () => {
    const client = createStudioQueryClient();
    let attempts = 0;
    const harness = await renderSessions({
      queryClient: client,
      chatClient: {
        listSessions: async (): Promise<ChatSession[]> => {
          attempts += 1;
          if (attempts === 1) throw new Error("offline");
          return [session("a")];
        },
        renameSession: async (): Promise<RenameChatSessionResponse> =>
          renameResult,
      },
    });

    expect(harness.sessions().sessionControls.error).toBe(
      "Conversations: Could not load data. Retry or reload Chat.",
    );

    await act(async () => harness.sessions().sessionControls.onRetry());
    await answered(harness.client);

    expect(harness.sessions().sessionControls.error).toBeNull();
    expect(harness.sessions().sessions.map((entry) => entry.id)).toEqual(["a"]);
  });
});
