/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  QueryClient,
  QueryClientProvider,
  environmentManager,
} from "@tanstack/react-query";
const originalIsServer = environmentManager.isServer();
import { Window } from "happy-dom";
import { act, createElement, useState, type ReactElement } from "react";
import { useChatPage } from "./chat-page";
import { createRoot, type Root } from "react-dom/client";
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { StudioChatWorkspace } from "./studio-chat-workspace";
import { PrivateSelection } from "./private-selection";
import { StudioApiProvider } from "./studio-api-context";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { OPEN_STUDIO_PALETTE_EVENT } from "./palette-events";
import type { ChatCard } from "@brains/contracts/chat";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { untilShown, watchRequests } from "../../test/fixtures/settled";

/** The transport the mounted workspace is given; each test may replace it. */
let restoreGlobals: RestoreGlobals;
let chatFetch: AppFetch;
let windowInstance: Window;
let root: Root;
let queryClient: QueryClient;
let navigations: string[];

const { watch, held, settle } = watchRequests();

function click(element: unknown, description: string): void {
  if (
    typeof element !== "object" ||
    element === null ||
    !("click" in element) ||
    typeof element.click !== "function"
  ) {
    throw new Error(`${description} is not interactive`);
  }
  const activate = element.click.bind(element);
  void act(() => activate());
}

async function openDetails(): Promise<void> {
  click(
    document.querySelector('[aria-label="Conversation details and options"]'),
    "Conversation details",
  );
  await settle();
}

/** The conversations stay in view beside the open one; wait for them. */
async function openHistory(): Promise<void> {
  await settle();
}

const waitForSessions = (): Promise<void> =>
  untilShown(
    () => document.querySelectorAll(".studio-chat-session").length === 2,
    "the Studio Chat sessions",
  );

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  navigations = [];
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    NodeFilter: windowInstance.NodeFilter,
    HTMLFormElement: windowInstance.HTMLFormElement,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  windowInstance.Element.prototype.scrollIntoView = (): void => {};
  chatFetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url === "/api/chat/sessions") {
      return Response.json({
        sessions: [
          {
            id: "conversation-1",
            title: "Launch narrative",
            lastActiveAt: "2026-09-02T09:48:00.000Z",
            contextHandoff: {
              version: 1,
              sourceId: "unified-inbox",
              itemId: "item-1",
              titleSeed: "Release decision",
            },
          },
          {
            id: "conversation-2",
            title: "Quarterly review",
            lastActiveAt: "2026-09-02T08:12:00.000Z",
          },
        ],
      });
    }
    if (url.startsWith("/api/chat/messages?id=")) {
      return Response.json({ messages: [] });
    }
    throw new Error(`Unexpected Studio Chat request: ${url}`);
  };

  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  environmentManager.setIsServer(() => originalIsServer);
  restoreGlobals();
});

async function mountChat(
  store: StudioChatDraftStore,
  sessionId: string | null = "conversation-1",
  apiPath = "/api/chat",
  question: string | null = null,
  canSearchEntries = false,
): Promise<void> {
  await act(async () =>
    root.render(
      createElement(
        AppFetchProvider,
        { fetch: watch((input, init) => chatFetch(input, init)) },
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(StudioChatWorkspace, {
            draftStore: store,
            canSearchEntries,
            apiPath,
            question,
            studioBasePath: "/studio",
            sessionId,
            handoff: null,
            types: [],
            workspaces: [],
            navigate: (href) => navigations.push(href),
            selectEntityType: () => {},
            selectWorkspace: () => {},
          }),
        ),
      ),
    ),
  );
  await settle();
}

const shows: { next: Record<string, string> } = { next: {} };
/** A page of a plugin beside a private chat, as Chat hosts it. */
type PageContext =
  | "private"
  | "other session"
  | "room"
  | "shared"
  | "selection"
  | "other account"
  | "new tab";

function PageProbe({
  context = "private",
}: {
  context?: PageContext;
}): ReactElement {
  const id = "visiting:shows";
  const [listed, setListed] = useState(false);
  // A copied address: its visit is another tab's, so it opens nothing.
  const [visit, setVisit] = useState<string | null>(() =>
    context === "new tab"
      ? new URL(navigations[0] ?? "/", "http://brain.test").searchParams.get(
          "panel",
        )
      : null,
  );
  const sessionId = context === "other session" ? "other" : "same";
  const page = useChatPage(
    {
      sessionId,
      roomId: context === "room" ? "room" : null,
      studioBasePath: "/studio",
      handoff: null,
      types: [],
      workspaces: [
        {
          id,
          pluginId: "visiting",
          label: "Shows",
          rendererName: "DeclarativeOperatorWorkspace",
          priority: 1,
          permission: "trusted",
          section: "library",
          entityTypes: [],
          asks: true,
          urlQuery: true,
          presentTool: "visiting_list",
        },
      ],
      pageHost: {
        visit,
        perform: async () => undefined,
        openWorkspaceEntity: () => {},
        openWorkspaceLaunch: () => {},
      },
      navigate: (href) => {
        navigations.push(href);
        setVisit(new URL(href, "http://brain.test").searchParams.get("panel"));
      },
      selectWorkspace: () => {},
    },
    {
      id: sessionId,
      ...(context === "shared" && { shared: { owner: "someone" } }),
      ...(context === "selection" && {
        contextHandoff: {
          version: 1 as const,
          sourceId: "studio-library",
          itemId: "private-map",
          titleSeed: "Selection",
        },
      }),
      title: "Conversation",
      lastActiveAt: "2026-07-10T12:04:00.000Z",
    },
    true,
    listed,
  );
  return (
    <div>
      <button
        onClick={() =>
          page.onPageRead?.("same", [
            {
              toolName: "visiting_list",
              args: { present: true },
              data: {
                pageView: { query: shows.next, total: 1 },
              },
            },
          ])
        }
      >
        Show
      </button>
      <button onClick={() => setListed(true)}>Conversations</button>
      <button onClick={() => page.goBack()}>Go back</button>
      <small>{page.viewing?.pageVersion}</small>
      <div id="beside">{page.page}</div>
      {!page.hidesList && <nav>The conversations</nav>}
      {page.notice}
      <output>
        {page.blocked ? "Blocked" : page.viewing?.query["project"]}
      </output>
    </div>
  );
}

it("opens a plugin page in the original chat, keeps it through a hiccup, keeps filters out of history, and hides a withdrawn read", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "reader");
  queryClient = createStudioQueryClient();
  let refused: number | undefined;
  let version = "a";
  const paths: string[] = [];
  const id = "visiting:shows";
  shows.next = { project: "River Voices" };
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      paths.push(String(input));
      return refused
        ? Response.json({ error: "Unavailable" }, { status: refused })
        : Response.json({
            workspace: {
              id,
              rendererName: "DeclarativeOperatorWorkspace",
              pageVersion: version.repeat(64),
              data: { view: { title: "Only river shows", blocks: [] } },
            },
          });
    },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <StudioApiProvider api={api}>
          <PageProbe />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await act(async () => click(document.querySelector("button"), "show"));
  await untilShown(
    () => document.body.textContent.includes("Only river shows"),
    "the original workspace",
  );
  expect(navigations[0]).toStartWith("/chat?session=same&panel=");
  expect(navigations[0]).not.toContain("River");
  expect(paths[0]).toContain("project=River+Voices");
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  expect(document.querySelector("small")?.textContent).toBe("a".repeat(64));
  // A page is live: what others or the brain change on it stops no question.
  version = "b";
  await act(async () => queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.querySelector("small")?.textContent === "b".repeat(64),
    "the changed page",
  );
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  // One read that fails takes nothing off the page: words may be typed there.
  refused = 503;
  const shown = document.querySelector("section");
  expect(shown).not.toBeNull();
  await act(async () => queryClient.getQueryCache().onFocus());
  await untilShown(
    () =>
      document.body.textContent.includes("Showing previously loaded content"),
    "the failed refresh",
  );
  expect(document.querySelector("section")).toBe(shown);
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  refused = 404;
  await act(async () => queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.body.textContent.includes("Page unavailable"),
    "denied read",
  );
  expect(document.body.textContent).not.toContain("Only river shows");
  expect(document.querySelector("output")?.textContent).toBe("Blocked");

  refused = undefined;
  const reads = paths.length;
  const visits = navigations.length;
  for (const context of [
    "other session",
    "room",
    "shared",
    "selection",
    "other account",
    "new tab",
  ] as const) {
    document.body.setAttribute(
      "data-studio-principal-id",
      context === "other account" ? "other" : "reader",
    );
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <StudioApiProvider api={api}>
            <PageProbe
              key={context === "new tab" ? "other" : undefined}
              context={context}
            />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await act(async () =>
      click(document.querySelector("button"), "try stale read"),
    );
    expect(document.querySelector("output")?.textContent).toBe("Blocked");
    expect(document.body.textContent).not.toContain("Only river shows");
    expect(document.querySelector("small")?.textContent).toBe("");
    expect(paths.length).toBe(reads);
    expect(navigations.length).toBe(visits);
  }
});

it("never moves the page over words being written on it, and lists the conversations on a phone", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "reader");
  queryClient = createStudioQueryClient();
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> =>
      Response.json({
        workspace: {
          id: "visiting:shows",
          rendererName: "DeclarativeOperatorWorkspace",
          data: { view: { title: "Shows here", blocks: [] } },
        },
      }),
  });
  const press = (name: string): Promise<void> =>
    act(async () =>
      click(
        [...document.querySelectorAll("button")].find(
          (item) => item.textContent === name,
        ),
        name,
      ),
    );
  const mounted = act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <StudioApiProvider api={api}>
          <PageProbe />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await mounted;
  shows.next = { project: "River Voices" };
  await press("Show");
  await untilShown(
    () => document.body.textContent.includes("Shows here"),
    "the page",
  );
  // An open record is no filter, and every filter may go.
  const words = document.createElement("textarea");
  document.querySelector("#beside [role=region]")?.append(words);
  shows.next = { view: "board" };
  await press("Show");
  expect(navigations).toHaveLength(1);
  await press("Open Shows view");
  expect(navigations).toHaveLength(1);
  expect(document.body.textContent).toContain("Save or close your text");
  words.remove();
  await press("Open Shows view");
  expect(navigations).toHaveLength(2);
  await untilShown(
    () => document.querySelector("section") !== null,
    "the board",
  );
  expect(document.querySelector("nav")).toBeNull();
  await press("Go back");
  expect(navigations.at(-1)).toBe(navigations[0]);
  await untilShown(
    () => document.querySelector("section") !== null,
    "the view before it",
  );

  await act(async () =>
    windowInstance.happyDOM.setWindowSize({ width: 390, height: 844 }),
  );
  await press("Conversations");
  expect(document.querySelector("nav")?.textContent).toBe("The conversations");
  // Listed over the page, not instead of it: what stands there is kept.
  expect(document.querySelector("section")).not.toBeNull();
});

it("drops a private preview when the provider disappears while the tab is away", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "reader");
  queryClient = createStudioQueryClient();
  let removed = false;
  const provider = "visiting:shows",
    entityType = "exhibition";
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> =>
      removed
        ? Response.json({ error: "Unavailable" }, { status: 404 })
        : Response.json({
            selection: {
              provider,
              entityType,
              mode: "list",
              query: { scope: "collection" },
            },
            total: 1,
            modes: ["list", "board"],
            preview: [{ id: "river", title: "River voices" }],
          }),
  });
  await act(async () =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(StudioApiProvider, {
          api,
          children: createElement(PrivateSelection, {
            id: crypto.randomUUID(),
            session: "private",
            question: "",
            navigate: () => {},
            workspaces: [
              {
                id: provider,
                pluginId: "visiting",
                label: "Exhibitions",
                rendererName: "DeclarativeOperatorWorkspace",
                priority: 1,
                permission: "trusted",
                section: "library",
                entityTypes: [],
                lifecycle: {
                  entityType,
                  initial: "open",
                  field: "status",
                  states: [{ id: "open", label: "Open" }],
                  steps: [],
                  libraryViews: { version: 1, board: true },
                },
              },
            ],
          }),
        }),
      ),
    ),
  );
  await untilShown(
    () => document.body.textContent.includes("River voices"),
    "the private preview",
  );
  removed = true;
  await act(async () => queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.body.textContent.includes("Private selection unavailable"),
    "the revoked selection",
    500,
  );
  expect(document.body.textContent).not.toContain("River voices");
});

describe("sharing a chat", () => {
  const ada = { id: "ada", name: "Ada Vale", you: true };
  const bob = { id: "bob", name: "Bob Reed", you: false };
  const cy = { id: "cy", name: "Cy Lund", you: false };
  const mine = {
    sharing: null,
    readers: [ada],
    owned: {
      held: 1,
      people: [bob, cy],
      groups: [{ id: "grp_board", name: "Board", people: [ada, bob] }],
    },
  };
  let readers: unknown;
  let messages: unknown[];
  let shared: unknown[];
  let owner: string | undefined;
  let gone: boolean;

  beforeEach(() => {
    readers = mine;
    messages = [];
    shared = [];
    owner = undefined;
    gone = false;
    const listed = chatFetch;
    chatFetch = async (input, init): Promise<Response> => {
      const url = String(input);
      if (url.startsWith("/api/chat/sessions/sharing")) {
        if (gone)
          return new Response("Conversation not found", { status: 404 });
        if (init?.method === "PUT") {
          const { sharing } = JSON.parse(String(init.body));
          shared.push(sharing);
          readers = { ...mine, sharing, readers: [ada, bob] };
        }
        return Response.json(readers);
      }
      if (url.startsWith("/api/chat/messages"))
        return gone
          ? new Response("Conversation not found", { status: 404 })
          : Response.json({ messages });
      if (url === "/api/chat/sessions" && owner)
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Launch narrative",
              lastActiveAt: "2026-09-02T09:48:00.000Z",
              shared: { owner },
            },
          ],
        });
      return listed(input, init);
    };
  });

  const button = (name: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll("button")].find((item) =>
      item.textContent.startsWith(name),
    );
  const option = (name: string): HTMLElement | undefined =>
    [
      ...document.querySelectorAll<HTMLElement>("[role=radio],[role=checkbox]"),
    ].find((item) => item.querySelector("strong")?.textContent === name);

  it("is only yours until you choose who reads it, and says what they do not", async () => {
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-who")?.textContent).toContain(
      "Only you",
    );
    click(button("Share"), "Share");
    await settle();
    expect(option("Just me")?.getAttribute("aria-checked")).toBe("true");
    expect(document.body.textContent).not.toContain("stays with you");

    click(option("Certain people"), "Certain people");
    await settle();
    expect(button("Share with 0 people")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("One answer stays with you");
    click(option("Bob Reed"), "Bob");
    await settle();
    click(button("Share with 1 person"), "Share with one");
    await settle();
    expect(shared).toEqual([{ kind: "people", personIds: ["bob"] }]);
    expect(document.querySelector(".studio-chat-who")?.textContent).toContain(
      "Shared with Bob",
    );

    click(button("Sharing"), "Sharing");
    await settle();
    click(option("Just me"), "Just me");
    await settle();
    click(button("Keep it to myself"), "Keep it");
    await settle();
    expect(shared.at(-1)).toBeNull();
  });

  it("can be shared with a group, whoever is in it", async () => {
    await mountChat(new StudioChatDraftStore());
    click(button("Share"), "Share");
    await settle();
    expect(option("Board")?.textContent).toContain(
      "Bob, and whoever joins this group",
    );
    click(option("Board"), "Board");
    await settle();
    click(button("Share with 1 person"), "Share");
    await settle();
    expect(shared).toEqual([{ kind: "group", groupId: "grp_board" }]);
  });

  it("names who wrote what, and marks what only the owner sees", async () => {
    messages = [
      { id: "q1", role: "user", content: "The fee?", onlyYou: true },
      { id: "a1", role: "assistant", content: "It is 900.", onlyYou: true },
      { id: "q2", role: "user", content: "And who opens?", author: "Bob Reed" },
    ];
    await mountChat(new StudioChatDraftStore());
    const turns = [...document.querySelectorAll("[data-chat-turn]")].map(
      (turn) => turn.textContent,
    );
    expect(turns[0]).toStartWith("You");
    expect(turns[1]).toContain("Only you see this question and its answer.");
    expect(turns[2]).toStartWith("Bob Reed");
    expect(document.body.textContent.split("Only you see this")).toHaveLength(
      2,
    );
  });

  it("leaves what is the owner's to them, and is gone once it is not shared", async () => {
    owner = "Bob Reed";
    readers = { sharing: { kind: "team" }, readers: [bob, ada] };
    messages = [
      { id: "q", role: "user", content: "A plan", author: "Bob Reed" },
    ];
    await mountChat(new StudioChatDraftStore());
    expect(document.body.textContent).toContain("Shared by Bob Reed");
    expect(
      [...document.querySelectorAll("button")].map((item) => item.textContent),
    ).not.toContain("Sharing");
    await openDetails();
    expect(document.querySelector('[aria-label="Delete conversation"]')).toBe(
      null,
    );
    expect(button("Archive")).toBeUndefined();

    gone = true;
    await act(async () => queryClient.refetchQueries());
    await settle();
    expect(document.querySelector("[data-chat-turn]")).toBeNull();
    expect(document.body.textContent).toContain("no longer shared with you");
    expect(button("Retry conversation")).toBeUndefined();
  });
});

describe("checking an uncited answer", () => {
  for (const scenario of [
    "uncited",
    "cited",
    "unavailable",
    "attachment",
  ] as const) {
    it(`offers a separate lookup only on request: ${scenario}`, async () => {
      const events: unknown[] = [];
      window.addEventListener(OPEN_STUDIO_PALETTE_EVENT, (event) => {
        if (event instanceof CustomEvent) events.push(event.detail);
      });
      const previous = chatFetch;
      chatFetch = async (input, init): Promise<Response> => {
        if (!String(input).startsWith("/api/chat/messages?id="))
          return previous(input, init);
        return Response.json({
          messages: [
            { id: "q", role: "user", content: "Where did we meet?" },
            {
              id: "r",
              role: "assistant",
              content: "I don't know.",
              ...(scenario === "cited" && {
                cards: [
                  {
                    kind: "sources",
                    id: "s",
                    sources: [{ id: "p", source: "note" }],
                  },
                ],
              }),
              ...(scenario === "attachment" && {
                cards: [
                  {
                    kind: "attachment",
                    id: "file",
                    title: "Landscape",
                    attachment: {
                      mediaType: "image/png",
                      url: "/images/landscape.png",
                    },
                  },
                ],
              }),
            },
          ],
        });
      };
      await mountChat(
        new StudioChatDraftStore(),
        "conversation-1",
        "/api/chat",
        null,
        scenario !== "unavailable",
      );
      await settle();
      expect(
        document.querySelector('[data-role="assistant"]')?.textContent,
      ).toContain("I don't know.");
      expect(events).toEqual([]);
      const button = [...document.querySelectorAll("button")].find(
        (element) => element.textContent === "Search saved entries",
      );
      if (scenario === "uncited") {
        click(button, "lookup");
        expect(events).toEqual(["Where did we meet?"]);
      } else expect(button).toBeUndefined();
    });
  }
});

describe("rich dialogue in Studio Chat", () => {
  const waitForAttachmentStatus = (label: string): Promise<void> =>
    untilShown(
      () =>
        document.querySelector('.studio-chat-card [role="status"]')
          ?.textContent === label,
      `the attachment status to become ${label}`,
    );

  const image: Extract<ChatCard, { kind: "attachment" }> = {
    kind: "attachment",
    id: "image-card",
    title: "Generated landscape",
    attachment: { mediaType: "image/png", url: "/images/landscape.png" },
  };

  function serveCard(
    card: ChatCard,
    job: () => Response = () =>
      Response.json({ id: "job-image", status: "completed" }),
  ): void {
    const previous = chatFetch;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url.startsWith("/api/chat/messages?id="))
        return Response.json({
          messages: [
            {
              id: "generated",
              role: "assistant",
              content: "Here is your image.",
              cards: [card],
            },
          ],
        });
      if (url.startsWith("/api/chat/jobs/status?id=")) return job();
      return previous(input, init);
    };
  }

  it("batches only explicitly selected approvals after a separate confirmation", async () => {
    const transport = chatFetch;
    const sends: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            {
              id: "m",
              role: "assistant",
              content: "Proposals",
              cards: ["first", "second", "third"].map((id) => ({
                id,
                kind: "tool-approval",
                state: "approval-requested",
                toolName: "system_create",
                summary: `Create ${id}`,
                ...(id === "first"
                  ? { playbookLabel: "Save for “Meeting handoff”" }
                  : {}),
              })),
            },
          ],
        });
      if (String(input) === "/api/chat") {
        sends.push(String(init?.body));
        return new Response('data: {"type":"finish"}\n\n');
      }
      return transport(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    const choose = (text: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (button) => button.textContent === text,
        ),
        text,
      );
    choose("Review together");
    await settle();
    const options = document.querySelectorAll(
      '[role="dialog"] input[type="checkbox"]',
    );
    expect(options).toHaveLength(3);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Batch approval saves without advancing a guide.",
    );
    click(options[0], "first");
    click(options[2], "third");
    choose("Approve selected");
    await settle();
    expect(sends).toEqual([]);
    choose("Confirm approval · 2");
    await settle();
    expect(sends).toHaveLength(1);
    expect(sends[0]).toContain("first");
    expect(sends[0]).toContain("third");
    expect(sends[0]).not.toContain("second");
    expect(sends[0]).not.toContain("forPlaybook");
  });

  it("restores a personal draft and saves edits against the remote revision", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const transport = chatFetch;
    const writes: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return transport(input, init);
      const body = String(init?.body);
      const writing = body.includes('"draft"');
      if (writing) writes.push(body);
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: false,
        draft: {
          revision: writing ? "2" : "1",
          text: writing ? "Edited" : "Remote draft",
        },
      });
    };
    const store = new StudioChatDraftStore();
    await mountChat(store);
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    expect(store.read(key).text).toBe("Remote draft");
    await act(async () => {
      store.update(key, { text: "Edited" });
      window.dispatchEvent(new window.Event("focus"));
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain('"expectedUserId":"account"');
    expect(writes[0]).toContain('"revision":"1"');
    expect(writes[0]).toContain("Edited");
  });

  it("does not restore sent text after losing a write response and clearing the composer", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const previous = chatFetch;
    let dropped = false;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return previous(input, init);
      const body = String(init?.body);
      if (body.includes('"canvas"'))
        return Response.json({ value: null, revision: "", conflict: false });
      if (body.includes('"draft"') && !dropped) {
        dropped = true;
        throw new TypeError("response dropped");
      }
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: dropped && body.includes('"draft"'),
        draft: dropped
          ? { revision: "new", text: "Just sent" }
          : { revision: "old", text: "" },
      });
    };
    const store = new StudioChatDraftStore();
    await mountChat(store);
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    await act(async () => {
      store.update(key, { text: "Just sent" });
      window.dispatchEvent(new window.Event("focus"));
    });
    await act(async () => {
      store.update(key, { text: "" });
      window.dispatchEvent(new window.Event("online"));
    });
    expect(store.read(key).text).toBe("");
    expect(document.body.textContent).toContain(
      "Draft changed on another device",
    );
  });

  it("asks before restoring local text over a draft cleared elsewhere", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const transport = chatFetch;
    const writes: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return transport(input, init);
      const body = String(init?.body);
      if (body.includes('"draft"')) writes.push(body);
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: false,
        draft: { revision: "cleared", text: "" },
      });
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Still on this device" });
    await mountChat(store);
    expect(document.body.textContent).toContain(
      "Draft changed on another device",
    );
    expect(store.read(key).text).toBe("Still on this device");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Use other version",
      ),
      "Use cleared draft",
    );
    await settle();
    expect(store.read(key).text).toBe("");
    expect(writes).toEqual([]);
  });

  it("shows concrete publish impact and requires a separate decision before replacing a proposal", async () => {
    serveCard({
      kind: "tool-approval",
      id: "pending",
      toolName: "content-pipeline_act",
      summary: "Publish it?",
      state: "approval-requested",
      input: {
        action: "publish",
        items: [{ platform: "Newsletter", audience: "Members" }],
      },
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Make it shorter",
    });
    const transport = chatFetch;
    const requests: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat") {
        requests.push(String(init?.body));
        return new Response('data: {"type":"finish"}\n\n');
      }
      return transport(input, init);
    };
    await mountChat(store);
    expect(
      document.querySelector(".studio-chat-approval")?.textContent,
    ).toContain("Destination: Newsletter · Audience: Members");
    click(
      document.querySelector('[aria-label="Send message"]'),
      "Request revision",
    );
    await settle();
    expect(requests).toHaveLength(0);
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Decline and send",
      ),
      "Decline and send",
    );
    await settle();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("Make it shorter");
    expect(requests[0]).not.toContain("approval-responded");
  });

  it("does not pass a typed yes to an agent awaiting confirmation", async () => {
    serveCard({
      kind: "tool-approval",
      id: "pending",
      toolName: "system_delete",
      summary: "Delete?",
      state: "approval-requested",
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "yes",
    });
    await mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await settle();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Use the approval card",
    );
    expect(document.querySelector("textarea")?.value).toBe("yes");
  });

  it("restores recorded tool outcomes, stages edits and branches only through the selected message", async () => {
    const transport = chatFetch;
    const branches: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            { id: "q", role: "user", content: "Find the pilot notes" },
            {
              id: "a",
              role: "assistant",
              content: "Here they are",
              toolCalls: [{ toolName: "system_search", ok: true }],
            },
          ],
        });
      if (
        String(input) === "/api/chat/sessions?id=conversation-1" &&
        init?.method === "POST"
      ) {
        branches.push(String(init.body));
        return Response.json({ conversationId: "web-branch" });
      }
      return transport(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    expect(
      document.querySelector(".studio-chat-progress li")?.textContent,
    ).toContain("Completed · search");
    click(
      document.querySelector('[aria-label="Message options"]'),
      "Message options",
    );
    await settle();
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Edit and resend",
      ),
      "Edit",
    );
    await settle();
    expect(document.querySelector("textarea")?.value).toBe(
      "Find the pilot notes",
    );
    click(
      document.querySelector('[aria-label="Reply options"]'),
      "Reply options",
    );
    await settle();
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Branch from here",
      ),
      "Branch",
    );
    await settle();
    expect(branches).toEqual([JSON.stringify({ messageId: "a" })]);
    expect(navigations.at(-1)).toContain("web-branch");
  });

  it("reconnects to a stored job and dismisses tracking without resubmitting a prompt", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const key =
      "studio.chat.jobs:" +
      JSON.stringify(["/api/chat", "account", "conversation-1"]);
    window.localStorage.setItem(key, JSON.stringify(["job-1"]));
    const transport = chatFetch;
    const requests: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      const url = String(input);
      if (url === "/api/chat/continuity")
        return Response.json({
          since: 1,
          pins: [],
          read: [],
          draft: { text: "", revision: "" },
          conflict: false,
        });
      if (url === "/api/chat" || url.startsWith("/api/chat/jobs/status"))
        requests.push(url);
      if (url === "/api/chat/jobs/status?id=job-1")
        return Response.json({ id: "job-1", status: "processing" });
      return transport(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    const tasks = [...document.querySelectorAll("summary")].find((item) =>
      item.textContent.includes("Background work"),
    );
    click(tasks, "Background work");
    await settle();
    const choose = (name: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (item) => item.textContent === name,
        ),
        name,
      );
    choose("Pause tracking");
    await settle();
    expect(document.body.textContent).toContain("Tracking paused");
    choose("Resume tracking");
    await settle();
    choose("Dismiss");
    await settle();
    expect(requests[0]).toBe("/api/chat/jobs/status?id=job-1");
    expect(requests).not.toContain("/api/chat");
    expect(window.localStorage.getItem(key)).toBeNull();
  });

  it("bookmarks an answer, shows the recap and jumps to the saved message", async () => {
    const transport = chatFetch;
    chatFetch = async (input, init): Promise<Response> =>
      String(input).startsWith("/api/chat/messages?")
        ? Response.json({
            messages: [
              { id: "q", role: "user", content: "What changed?" },
              {
                id: "a",
                role: "assistant",
                content: "The new deadline is Friday.",
              },
            ],
          })
        : transport(input, init);
    await mountChat(new StudioChatDraftStore());
    click(
      document.querySelector('[aria-label="Reply options"]'),
      "Reply options",
    );
    await settle();
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Bookmark message",
      ),
      "Bookmark message",
    );
    await settle();
    click(
      document.querySelector('[aria-label="Conversation details and options"]'),
      "Details",
    );
    await settle();
    const summary = [...document.querySelectorAll("summary")].find((el) =>
      el.textContent.includes("1 bookmarked"),
    );
    click(summary, "Summary");
    await settle();
    const index = summary?.parentElement;
    expect(index?.textContent).toContain(
      "Latest reply · The new deadline is Friday.",
    );
    click(index?.querySelector('input[type="checkbox"]'), "Bookmarks only");
    await settle();
    const jumps = [...(index?.querySelectorAll("button") ?? [])].filter(
      (button) => button.textContent === "Go to message",
    );
    expect(jumps).toHaveLength(1);
    click(jumps[0], "Go to saved answer");
    await settle();
    expect(document.activeElement?.getAttribute("data-chat-turn")).toBe("a");
  });

  it("pins a conversation and filters for pending approvals without opening other threads", async () => {
    const transport = chatFetch;
    let reads = 0;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat/sessions")
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "First",
              lastActiveAt: "2026-09-02T09:48:00.000Z",
            },
            {
              id: "conversation-2",
              title: "Second",
              pendingApprovals: 1,
              lastActiveAt: "2026-09-02T08:12:00.000Z",
            },
          ],
        });
      if (String(input).startsWith("/api/chat/messages?")) reads++;
      return transport(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    await waitForSessions();
    click(document.querySelector('[aria-label="Pin Second"]'), "Pin");
    await settle();
    expect(
      document.querySelector(".studio-chat-session-title")?.textContent,
    ).toBe("Second");
    const filter = document.querySelector<HTMLSelectElement>(
      '[aria-label="Filter conversations by status"]',
    );
    if (!filter) throw Error("Missing status filter");
    await act(async () => {
      filter.value = "pending";
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(document.querySelectorAll(".studio-chat-session")).toHaveLength(1);
    expect(
      document.querySelector(".studio-chat-session")?.textContent,
    ).toContain("Needs approval");
    expect(reads).toBe(1);
  });

  it("stages a revision without sending an approval or losing the draft", async () => {
    serveCard({
      kind: "tool-approval",
      id: "publish",
      toolName: "content-pipeline_act",
      summary: "Publish June notes?",
      state: "approval-requested",
      input: { action: "publish" },
      preview: "Draft text",
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Change the ending",
    });
    await mountChat(store);
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Missing composer");
    const actions = [
      ...document.querySelectorAll(".studio-chat-approval-action"),
    ];
    expect(actions.map((action) => action.textContent)).toEqual([
      "Decline",
      "Ask for changes",
      "Publish",
    ]);
    click(actions[1], "Ask for changes");
    await settle();
    expect(document.activeElement).toBe(field);
    expect(field.value).toContain("Publish June notes?");
    expect(field.value).toContain("Change the ending");
    expect(document.querySelector(".studio-chat-approval")).not.toBeNull();
  });

  for (const preview of [
    "- Review: monthly.\n+ Review: weekly.\n+ ",
    'projects: ["May"] → ["June"]',
  ]) {
    it(`preserves the exact text when highlighting and enlarging an edit: ${preview}`, async () => {
      serveCard({
        kind: "tool-approval",
        id: "update",
        toolName: "system_update",
        summary: "Update garden log?",
        state: "approval-requested",
        preview,
      });
      await mountChat(new StudioChatDraftStore());
      const inline = document.querySelector(".studio-chat-card-preview");
      expect(inline?.textContent).toBe(preview);
      expect(inline?.querySelector("del")).not.toBeNull();
      expect(inline?.querySelector("ins")).not.toBeNull();
      const expand = document.querySelector(
        '.studio-chat-approval [aria-haspopup="dialog"]',
      );
      click(expand, "Expand preview");
      await settle();
      const dialog = document.querySelector('[role="dialog"]');
      expect(dialog?.querySelector("pre")?.textContent).toBe(preview);
      expect(dialog?.querySelector(".studio-chat-approval-action")).toBeNull();
      click(
        dialog?.querySelector('[data-slot="dialog-close"]'),
        "Close preview",
      );
      await settle();
      expect(document.activeElement).toBe(expand);
    });
  }

  it("does not interpret a draft list as a diff", async () => {
    serveCard({
      kind: "tool-approval",
      id: "create",
      toolName: "system_create",
      summary: "Create list?",
      state: "approval-requested",
      preview: "- First\n- Second",
    });
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card-preview del")).toBeNull();
  });

  it("shows the deletion target and a safe alternative before approval", async () => {
    serveCard({
      kind: "tool-approval",
      id: "delete",
      toolName: "system_delete",
      summary: "Delete draft?",
      state: "approval-requested",
      input: { entityType: "post", id: "draft-7" },
    });
    await mountChat(new StudioChatDraftStore());
    const card = document.querySelector(".studio-chat-approval");
    expect(card?.textContent).toContain("post · draft-7");
    expect(card?.textContent).toContain("can’t undo");
    expect(card?.querySelector("button")?.textContent).toBe("Keep");
    expect(card?.querySelector("[data-primary]")?.textContent).toBe("Delete");
  });

  it("inserts a local reference into the current draft without sending or navigating", async () => {
    serveCard({
      kind: "sources",
      id: "local",
      sources: [
        {
          id: "note:pilot",
          source: "note",
          title: "Garden log",
          entityType: "note",
          entityId: "pilot",
        },
        {
          id: "peer",
          source: "note",
          title: "Remote log",
          entityType: "note",
          entityId: "other",
          address: "@peer.test/note/other",
        },
      ],
    });
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Compare these" });
    await mountChat(store, "conversation-1", "/api/chat", null, true);
    const field = document.querySelector("textarea");
    field?.setSelectionRange(7, 7);
    click(
      document.querySelector('[aria-label="Reference a saved entry"]'),
      "Reference",
    );
    await settle();
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error("Reference picker did not open");
    expect(dialog.textContent).toContain("Garden log");
    expect(dialog.textContent).not.toContain("Remote log");
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find((button) =>
        button.textContent.includes("Garden log"),
      ),
      "Choose entry",
    );
    await settle();
    expect(store.read(key).text).toBe(
      "Compare [[note/pilot|Garden log]] these",
    );
    expect(document.activeElement).toBe(field);
    expect(navigations).toHaveLength(0);
  });

  it("omits old playbook instructions from citations", async () => {
    serveCard({
      kind: "sources",
      id: "sources:agent-context",
      sources: [
        {
          id: "run",
          source: "active-playbook",
          excerpt: "Current state id (tool use only)",
        },
      ],
    });
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-sources")).toBeNull();
    expect(document.body.textContent).not.toContain("tool use only");
  });

  it("expands and collapses a long footnote in place without navigating", async () => {
    const excerpt =
      "Two missed watering shifts. The tomatoes and climbing beans wilted in the afternoon sun. Next time we should arrange cover before the weekend and leave the gate unlocked.";
    serveCard({
      kind: "sources",
      id: "garden",
      sources: [
        {
          id: "note:pilot",
          source: "note",
          title: "Garden log",
          excerpt,
        },
      ],
    });
    await mountChat(new StudioChatDraftStore());
    const button = document.querySelector(
      '[aria-label="Excerpt from Garden log"]',
    );
    expect(button?.textContent).toContain("Two missed watering shifts.");
    expect(button?.textContent).not.toContain("leave the gate unlocked");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    click(button, "Expand excerpt");
    await settle();
    expect(button?.textContent).toBe(excerpt);
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    click(button, "Collapse excerpt");
    await settle();
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(navigations).toHaveLength(0);
  });

  for (const previewUrl of [undefined, "/images/preview.png"]) {
    it(`renders a ready image using ${previewUrl ? "its preview URL" : "the main URL fallback"}`, async () => {
      serveCard({
        ...image,
        attachment: {
          ...image.attachment,
          ...(previewUrl ? { previewUrl } : {}),
        },
      });
      await mountChat(new StudioChatDraftStore());
      expect(
        document.querySelector(".studio-chat-card img")?.getAttribute("src"),
      ).toBe(previewUrl ?? image.attachment.url);
      const links = [
        ...document.querySelectorAll<HTMLAnchorElement>(".studio-chat-card a"),
      ];
      expect(
        links.find((link) => link.textContent === "Open")?.getAttribute("href"),
      ).toBe(image.attachment.url);
      expect(
        links
          .find((link) => link.textContent === "Download")
          ?.getAttribute("href"),
      ).toBe(image.attachment.url);
    });
  }

  it("enlarges an image on demand and restores focus when closed", async () => {
    serveCard(image);
    await mountChat(new StudioChatDraftStore());
    const trigger = document.querySelector(
      '[aria-label="Enlarge Generated landscape"]',
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    click(trigger, "Image preview");
    await settle();
    expect(
      document.querySelector('[role="dialog"] img')?.getAttribute("src"),
    ).toBe(image.attachment.url);
    expect(
      document.querySelector('[role="dialog"] a')?.getAttribute("download"),
    ).not.toBeNull();
    click(
      document.querySelector('[role="dialog"] [data-slot="dialog-close"]'),
      "Close preview",
    );
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  for (const [choice, approved, forPlaybook] of [
    ["Cancel", false, false],
    ["Save only", true, false],
    ["Save for “Meeting handoff”", true, true],
  ] as const) {
    it(`submits one decision for a restored guide approval: ${choice}`, async () => {
      const transport = chatFetch;
      const requests: string[] = [];
      chatFetch = async (input, init): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id="))
          return Response.json({
            messages: [
              {
                id: "turn-1",
                role: "assistant",
                content: "Confirmation required.",
                cards: [
                  {
                    kind: "tool-approval",
                    id: "approval:choice",
                    toolName: "system_create",
                    summary: "Save meeting minutes?",
                    state: "approval-requested",
                    playbookLabel: "Save for “Meeting handoff”",
                  },
                ],
              },
            ],
          });
        if (String(input) === "/api/chat" && init?.method === "POST") {
          requests.push(String(init.body));
          return new Response('data: {"type":"finish"}\n\n', {
            headers: { "Content-Type": "text/event-stream" },
          });
        }
        return transport(input, init);
      };
      await mountChat(new StudioChatDraftStore());
      const decisions = [
        ...document.querySelectorAll(".studio-chat-approval-actions button"),
      ];
      expect(decisions.map((item) => item.textContent)).toEqual([
        "Cancel",
        "Ask for changes",
        "Save for “Meeting handoff”",
        "Save only",
      ]);
      expect(
        decisions
          .filter((item) => item.hasAttribute("data-primary"))
          .map((item) => item.textContent),
      ).toEqual(["Save only"]);
      click(
        decisions.find((item) => item.textContent === choice),
        choice,
      );
      await settle();
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain(`"approved":${String(approved)}`);
      expect(requests[0]?.includes('"forPlaybook":true')).toBe(forPlaybook);
      expect(requests[0]).not.toContain("playbookStep");
    });
  }

  for (const [state, label] of [
    ["output-denied", "Declined"],
    ["output-available", "Completed"],
    ["output-error", "Action failed"],
  ] as const) {
    it(`retires only the earlier request on a restored ${state} receipt`, async () => {
      const request = {
        kind: "tool-approval",
        id: "approval:call-1",
        toolName: "system_create",
        summary: "Create note?",
        state: "approval-requested",
      } as const;
      const cards: ChatCard[] = [
        { ...request, preview: "First proposal" },
        { ...request, toolName: "system_update", summary: "Edit note?" },
        { ...request, state },
        { ...request, preview: "Second proposal" },
      ];
      const transport = chatFetch;
      chatFetch = async (input, init): Promise<Response> =>
        String(input).startsWith("/api/chat/messages?id=")
          ? Response.json({
              messages: cards.map((card, index) => ({
                id: `turn-${index}`,
                role: "assistant",
                content: `Turn ${index}`,
                cards: [card],
              })),
            })
          : transport(input, init);
      await mountChat(new StudioChatDraftStore());
      const turns = document.querySelectorAll(".studio-chat-turn");
      expect(turns).toHaveLength(4);
      expect(turns[0]?.textContent).toContain("First proposal");
      expect(turns[0]?.textContent).not.toContain("Approval required");
      expect(turns[0]?.querySelector("button")).toBeNull();
      expect(turns[1]?.textContent).toContain("Approval required");
      expect(turns[2]?.textContent).toContain(label);
      const jump = document.querySelector(".studio-chat-review-jump");
      expect(jump?.textContent).toContain("2 pending approvals");
      click(jump, "Review first pending approval");
      expect(document.activeElement).toBe(
        turns.item(1).querySelector(".studio-chat-approval"),
      );
      click(jump, "Review next pending approval");
      expect(document.activeElement).toBe(
        turns.item(3).querySelector(".studio-chat-approval"),
      );
      expect(turns[3]?.textContent).toContain("Second proposal");
      expect(turns[3]?.textContent).toContain("Approval required");
    });
  }

  for (const [state, label] of [
    ["approval-requested", "Approval required"],
    ["approval-responded", "Decision received"],
    ["output-available", "Completed"],
    ["output-denied", "Declined"],
    ["output-error", "Action failed"],
  ] as const) {
    it(`retains the server-owned ${state} receipt and complete action details`, async () => {
      const preview =
        "Exact proposed change\n" + "detail ".repeat(10_000) + "END OF PREVIEW";
      serveCard({
        kind: "tool-approval",
        id: "approval-card",
        toolName: "update_entity",
        summary: "Update the project note",
        state,
        preview,
        input: { revision: "revision-17" },
        ...(state === "output-error"
          ? { error: "Revision conflict — inspect the current record." }
          : {}),
        ...(state === "output-available"
          ? { output: { revision: "revision-18" } }
          : {}),
      });
      await mountChat(new StudioChatDraftStore());
      const card = document.querySelector(".studio-chat-card");
      expect(card?.textContent).toContain(label);
      expect(card?.textContent).toContain(preview);
      expect(card?.textContent).toContain("revision-17");
      if (state === "output-error") {
        expect(card?.textContent).toContain("Revision conflict");
        expect(card?.querySelector("button")).toBeNull();
      }
      if (state === "output-available")
        expect(card?.textContent).toContain("revision-18");
    });
  }

  it("polls generation, displays the image only on completion, and stops polling", async () => {
    environmentManager.setIsServer(() => false);
    let calls = 0;
    serveCard({ ...image, jobId: "job-image" }, () =>
      Response.json({
        id: "job-image",
        status: ++calls === 1 ? "processing" : "completed",
      }),
    );
    await mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("generating");
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(document.querySelector(".studio-chat-card a")).toBeNull();
    await untilShown(
      () => document.querySelector(".studio-chat-card img") !== null,
      "the generated image",
      5000,
    );
    expect(calls).toBe(2);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    });
    expect(calls).toBe(2);
  }, 10000);

  for (const status of ["failed"]) {
    it(`does not present ${status} generation as a ready image`, async () => {
      serveCard({ ...image, jobId: "job-image" }, () =>
        Response.json({ id: "job-image", status }),
      );
      await mountChat(new StudioChatDraftStore());
      await waitForAttachmentStatus(status);
      expect(document.querySelector(".studio-chat-card img")).toBeNull();
      expect(document.querySelector(".studio-chat-card a")).toBeNull();
    });
  }

  it("keeps durable images accessible when their job record is no longer available", async () => {
    serveCard(
      { ...image, jobId: "job-image" },
      () => new Response("Job not found", { status: 404 }),
    );
    await mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("status unknown");
    expect(
      document.querySelector(".studio-chat-card img")?.getAttribute("src"),
    ).toBe(image.attachment.url);
    expect(document.querySelector(".studio-chat-card")?.textContent).toContain(
      "status unknown",
    );
  });

  it("retries only the status read after a lookup failure", async () => {
    let reads = 0;
    serveCard({ ...image, jobId: "job-image" }, () =>
      ++reads === 1
        ? new Response("Unavailable", { status: 503 })
        : Response.json({ id: "job-image", status: "completed" }),
    );
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    await waitForAttachmentStatus("Status unavailable");
    click(
      [...document.querySelectorAll(".studio-chat-card button")].find(
        (button) => button.textContent === "Check status",
      ),
      "Check status",
    );
    await waitForAttachmentStatus("ready");
    expect(reads).toBe(2);
    expect(document.querySelector(".studio-chat-card img")).not.toBeNull();
  });

  it("does not poll after an expired session or expose a stale attachment", async () => {
    environmentManager.setIsServer(() => false);
    let calls = 0;
    serveCard({ ...image, jobId: "job-image" }, () =>
      ++calls === 1
        ? Response.json({ id: "job-image", status: "processing" })
        : new Response("Sign in", { status: 401 }),
    );
    await mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("generating");
    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: ["studio", "chat", "attachment-job"],
      });
    });
    await waitForAttachmentStatus("Status unavailable");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    });
    expect(calls).toBe(2);
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(document.querySelectorAll(".studio-chat-card button")).toHaveLength(
      1,
    );
  });

  it("does not reuse a completed task result when the signed-in account changes", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "one");
    document.body.append(host);
    serveCard({ ...image, jobId: "job-image" });
    const store = new StudioChatDraftStore();
    await mountChat(store);
    await waitForAttachmentStatus("ready");
    const transport = chatFetch;
    chatFetch = async (input, init): Promise<Response> =>
      String(input).includes("/jobs/status")
        ? new Response("Forbidden", { status: 403 })
        : transport(input, init);
    host.setAttribute("data-studio-principal-id", "two");
    await mountChat(store);
    await waitForAttachmentStatus("Status unavailable");
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(
      queryClient.getQueryData([
        "studio",
        "chat",
        "attachment-job",
        "one",
        "/api/chat/jobs/status",
        "job-image",
      ]),
    ).toMatchObject({ status: "completed" });
  });

  for (const url of [
    "/api/chat/attachments/video?id=launch",
    "https://example.org/external.mp4",
  ])
    it(`only embeds an authorized video route: ${url}`, async () => {
      serveCard({ ...image, attachment: { mediaType: "video/mp4", url } });
      await mountChat(new StudioChatDraftStore());
      const video = document.querySelector(".studio-chat-card video");
      if (url.startsWith("/")) {
        expect(video?.getAttribute("src")).toBe(url);
        expect(video?.getAttribute("preload")).toBe("none");
        await act(async () => video?.dispatchEvent(new Event("error")));
        expect(document.body.textContent).toContain(
          "Video preview unavailable",
        );
      }
      expect(document.querySelector(".studio-chat-card video")).toBeNull();
      expect(
        document.querySelector(".studio-chat-card a")?.getAttribute("href"),
      ).toBe(url);
    });

  it("keeps non-image attachments downloadable without an image element", async () => {
    serveCard({
      ...image,
      attachment: {
        mediaType: "application/pdf",
        url: "/files/report.pdf",
        downloadUrl: "/files/report/download",
      },
    });
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(
      [...document.querySelectorAll(".studio-chat-card a")]
        .find((link) => link.textContent === "Download")
        ?.getAttribute("href"),
    ).toBe("/files/report/download");
  });

  it("preserves file links when an image preview fails to load", async () => {
    serveCard(image);
    await mountChat(new StudioChatDraftStore());
    const preview = document.querySelector(".studio-chat-card img");
    expect(preview).not.toBeNull();
    await act(async () => preview?.dispatchEvent(new Event("error")));
    expect(document.querySelector(".studio-chat-card")?.textContent).toContain(
      "Image preview unavailable",
    );
    expect(
      document.querySelector(".studio-chat-card a")?.getAttribute("href"),
    ).toBe(image.attachment.url);
  });
});

describe("native Studio Chat workspace", () => {
  it("follows the keyboard only while the visual viewport is reduced, not on focus or zoom", async () => {
    const viewport = Object.assign(new windowInstance.EventTarget(), {
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", {
      value: viewport,
      configurable: true,
    });
    await mountChat(new StudioChatDraftStore());
    const shell = document.querySelector<HTMLElement>('[data-view="chat"]');
    const input = document.querySelector<HTMLTextAreaElement>(
      ".studio-chat-message",
    );
    if (!input || !shell) throw Error("Missing Chat shell");
    input.focus();
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    viewport.height -= 240;
    viewport.scale = 1.5;
    viewport.dispatchEvent(new windowInstance.Event("resize"));
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    viewport.scale = 1;
    viewport.dispatchEvent(new windowInstance.Event("resize"));
    expect(shell.style.getPropertyValue("--chat-height")).toBe(
      `${viewport.height}px`,
    );
    viewport.offsetTop = 30;
    viewport.dispatchEvent(new windowInstance.Event("scroll"));
    expect(shell.style.getPropertyValue("--chat-offset")).toBe("30px");
    // A tap can blur the field before the keyboard closes. Don't move Send under the finger.
    input.blur();
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(true);
    viewport.height = window.innerHeight;
    viewport.dispatchEvent(new windowInstance.Event("resize"));
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    expect(shell.style.getPropertyValue("--chat-height")).toBe("");
  });
  it("opens the composer for the bar's Ask without replacing a draft", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "Still writing" });
    await mountChat(store, null, "/api/chat", "");
    expect(
      document.querySelector("[data-studio-phone-bar] h1")?.textContent,
    ).toBe("New conversation");
    expect(
      document.querySelector<HTMLTextAreaElement>(".studio-chat-message")
        ?.value,
    ).toBe("Still writing");
    expect(navigations).toEqual([]);
  });
  it("opens a carried question separately and keeps both drafts editable", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "Unsent message" });
    await mountChat(store, null, "/api/chat", "New question?");
    const input = document.querySelector<HTMLTextAreaElement>(
      ".studio-chat-message",
    );
    expect(input?.value).toBe("New question?");
    const switcher = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Switch draft",
    );
    if (!switcher) throw new Error("Missing draft switch");
    await act(async () => switcher.click());
    expect(input?.value).toBe("Unsent message");
    await act(async () => switcher.click());
    expect(input?.value).toBe("New question?");
    expect(navigations).toEqual([]);
  });
  for (const historyFails of [false, true]) {
    it(`shows one approval across stream completion when history ${historyFails ? "fails" : "loads"}`, async () => {
      const store = new StudioChatDraftStore();
      store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
        text: "Generate a car without wheels",
      });
      const previous = chatFetch;
      let reads = 0;
      let sends = 0;
      const transport: {
        controller?: ReadableStreamDefaultController<Uint8Array>;
      } = {};
      const encoder = new TextEncoder();
      const approval = {
        kind: "tool-approval",
        id: "approval-car",
        toolCallId: "call-car",
        toolName: "system_generate",
        state: "approval-requested",
        summary: "Generate Car Without Wheels?",
        input: { entityType: "image", title: "Car Without Wheels" },
      };
      chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id=")) {
          reads++;
          if (reads === 1) return Response.json({ messages: [] });
          if (historyFails) return new Response("Unavailable", { status: 503 });
          return Response.json({
            messages: [
              {
                id: "saved-response",
                role: "assistant",
                content: "Confirmation required.",
                cards: [approval],
              },
            ],
          });
        }
        if (String(input) === "/api/chat" && init?.method === "POST") {
          sends++;
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller): void {
                transport.controller = controller;
                for (const event of [
                  {
                    type: "text-delta",
                    id: "reply",
                    delta: "Confirmation required.",
                  },
                  {
                    type: "data-status",
                    data: {
                      status: "tool-running",
                      toolName: "system_generate",
                      label: "image generation",
                    },
                  },
                  {
                    type: "data-progress",
                    data: {
                      type: "job",
                      status: "processing",
                      operationType: "content_operations",
                      message: "Preparing image",
                      progress: { current: 1, total: 3, percentage: 33 },
                    },
                  },
                  {
                    type: "tool-input-available",
                    toolCallId: "call-car",
                    toolName: "system_generate",
                    input: approval.input,
                    title: approval.summary,
                  },
                  {
                    type: "tool-approval-request",
                    toolCallId: "call-car",
                    approvalId: "approval-car",
                  },
                ])
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
                  );
              },
            }),
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }
        return previous(input, init);
      };
      const approvals = (): HTMLButtonElement[] =>
        [...document.querySelectorAll("button")].filter(
          (button) => button.textContent === "Approve",
        );
      await mountChat(store);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await untilShown(() => approvals().length > 0, "the approval");
      expect(approvals()).toHaveLength(1);
      expect(
        document.querySelector(".studio-chat-progress summary")?.textContent,
      ).toContain("Preparing image · 1 of 3");
      expect(reads).toBe(1);
      await act(async () => {
        transport.controller?.enqueue(
          encoder.encode('data: {"type":"finish"}\n\n'),
        );
        transport.controller?.close();
      });
      await untilShown(
        () =>
          document.querySelector('button[aria-label="Send message"]') !== null,
        "the answer to finish",
      );
      await settle();
      expect(reads).toBeGreaterThanOrEqual(2);
      expect(
        document.querySelector(".studio-chat-progress summary")?.textContent,
      ).toContain("2 updates");
      expect(
        document.querySelector(".studio-chat-progress li")?.textContent,
      ).toContain("Running · image generation");
      expect(approvals()).toHaveLength(1);
      expect(sends).toBe(1);
    });
  }

  it("shares collection search and filter disclosure, and needs no pager for one page", async () => {
    await mountChat(new StudioChatDraftStore());
    await openHistory();
    const controls = document.querySelector(
      ".studio-chat-session-controls .studio-collection-controls",
    );
    expect(controls).not.toBeNull();
    expect(controls?.querySelector("summary")?.textContent).toBe("Filter");
    // Two conversations fit on one page, so there is nothing to page through;
    // longer histories keep a range without an invented total (below).
    expect(
      document.querySelector('[aria-label="Conversation pages"]'),
    ).toBeNull();
  });

  it("pages an unknown Chat total through an empty trailing page without dropping the draft", async () => {
    const previous = chatFetch;
    const reads: string[] = [];
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname === "/api/chat/sessions") {
        reads.push(url.search);
        return Response.json({
          sessions:
            url.searchParams.get("offset") === "25"
              ? []
              : Array.from({ length: 25 }, (_, index) => ({
                  id: index === 0 ? "conversation-1" : `page-${index}`,
                  title: `Conversation ${index + 1}`,
                  lastActiveAt: "2026-09-11T12:00:00Z",
                })),
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep this unsent" });
    await mountChat(store);
    await openHistory();
    const pages = (): Element | null =>
      document.querySelector('[aria-label="Conversation pages"]');
    expect(pages()?.textContent).toContain("1–25");
    const next = [...(pages()?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Next",
    );
    if (!next) throw Error("Missing next page");
    await act(async () => next.click());
    await settle();
    expect(reads.some((query) => query.includes("offset=25"))).toBe(true);
    expect(pages()?.textContent).toContain("No results on this page");
    expect(pages()?.textContent).not.toContain("26–25");
    const back = [...(pages()?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Previous",
    );
    if (!back) throw Error("Missing previous page");
    expect(back.disabled).toBe(false);
    await act(async () => back.click());
    await settle();
    expect(pages()?.textContent).toContain("1–25");
    expect(store.read(key).text).toBe("Keep this unsent");
    expect(navigations).toHaveLength(0);
  });

  it("loads archived sessions through the scoped API without replacing the open conversation", async () => {
    const previous = chatFetch;
    const requests: string[] = [];
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      requests.push(String(input));
      if (String(input) === "/api/chat/sessions?archived=true")
        return Response.json({
          sessions: [
            {
              id: "archived-1",
              title: "Archived discussion",
              lastActiveAt: "2026-09-11T12:00:00Z",
              archived: true,
            },
          ],
        });
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep my draft" });
    await mountChat(store);
    await openHistory();
    const select = document.querySelector<HTMLSelectElement>(
      ".studio-chat-session-controls select",
    );
    if (!select) throw new Error("Missing session archive filter");
    await act(async () => {
      select.value = "archived";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(requests).toContain("/api/chat/sessions?archived=true");
    expect(document.body.textContent).toContain("Archived discussion");
    expect(
      document.querySelector(".studio-chat-session-heading")?.textContent,
    ).toBe("Launch narrative");
    expect(store.read(key).text).toBe("Keep my draft");
    expect(navigations).toHaveLength(0);
  });

  it("keeps a proposed rename after failure and sends it only on explicit submit", async () => {
    const previous = chatFetch;
    let renames = 0;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "PUT") {
        renames += 1;
        return new Response("Unavailable", { status: 503 });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Unsent message" });
    await mountChat(store);
    await openDetails();
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Rename",
      ),
      "Rename",
    );
    await settle();
    const input = document.querySelector<HTMLInputElement>(
      ".studio-chat-rename input",
    );
    if (!input) throw new Error("Rename input missing");
    expect(document.activeElement).toBe(input);
    expect(renames).toBe(0);
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Save title",
      ),
      "Save title",
    );
    await settle();
    expect(renames).toBe(1);
    expect(input.value).toBe("Launch narrative");
    expect(
      document.querySelector(".studio-chat-rename [role=alert]"),
    ).not.toBeNull();
    expect(store.read(key).text).toBe("Unsent message");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Cancel",
      ),
      "Cancel rename",
    );
    await settle();
    expect(renames).toBe(1);
    expect(document.querySelector(".studio-chat-rename")).toBeNull();
  });

  it("shows the current guide, sends the scoped skip and refreshes completion", async () => {
    const previous = chatFetch;
    let action: unknown;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?id="))
        return Response.json({
          messages: [],
          playbook: {
            runId: "run-1",
            title: "First idea",
            completed: Boolean(action),
            linear: true,
            canSkip: !action,
            currentState: action ? "finish" : "personalize",
            steps: [
              {
                id: "save",
                title: "Save a thought",
                done: true,
                skipped: false,
                optional: false,
              },
              {
                id: "personalize",
                title: "Personalize",
                done: Boolean(action),
                skipped: Boolean(action),
                optional: true,
              },
            ],
          },
        });
      if (String(input) === "/api/chat/actions") {
        action = JSON.parse(String(init?.body));
        return Response.json({
          text: "All set.",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        });
      }
      return previous(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    await settle();
    const panel = document.querySelector(".studio-playbook");
    expect(panel?.textContent).toContain("2 / 2 · Personalize · Optional");
    click(panel?.querySelector("button[aria-expanded]"), "Expand guide");
    await settle();
    expect(panel?.textContent).toContain("Save a thought");
    click(
      [...document.querySelectorAll(".studio-playbook button")].find(
        (button) => button.textContent === "Skip",
      ),
      "Skip",
    );
    await settle();
    expect(action).toMatchObject({
      conversationId: "conversation-1",
      action: {
        type: "event",
        event: "SKIP",
        runId: "run-1",
        fromState: "personalize",
      },
    });
    expect(panel?.textContent).toContain("Complete");
    expect(panel?.textContent).toContain("Skipped");
  });

  it("preserves a reader's scroll position until Jump to latest is selected", async () => {
    await mountChat(new StudioChatDraftStore());
    const scroll = document.querySelector<HTMLElement>(
      ".studio-chat-thread-scroll",
    );
    if (!scroll) throw new Error("Missing conversation scroller");
    expect(scroll.tabIndex).toBe(0);
    expect(scroll.getAttribute("aria-label")).toBe("Conversation messages");
    Object.defineProperties(scroll, {
      scrollHeight: { configurable: true, value: 1200 },
      clientHeight: { configurable: true, value: 400 },
    });
    const historyKey = ["studio", "chat", "messages", "conversation-1"];
    const first = { id: "a", role: "assistant", content: "First answer" };
    await act(async () =>
      queryClient.setQueryData(historyKey, { messages: [first] }),
    );
    await settle();
    expect(scroll.scrollTop).toBe(1200);
    scroll.scrollTop = 100;
    await act(async () => scroll.dispatchEvent(new Event("scroll")));
    await act(async () =>
      queryClient.setQueryData(historyKey, {
        messages: [first, { ...first, id: "b", content: "New answer" }],
      }),
    );
    await settle();
    expect(scroll.scrollTop).toBe(100);
    click(
      [...document.querySelectorAll("button")].find((button) =>
        button.textContent.includes("Jump to latest"),
      ),
      "Jump to latest",
    );
    await settle();
    expect(scroll.scrollTop).toBe(1200);
    expect(document.body.textContent).not.toContain("Jump to latest");
    expect(document.activeElement).toBe(scroll);
  });

  it("recovers a temporary history and draft outage without sending a message", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const previous = chatFetch;
    let reads = 0,
      drafts = 0,
      sends = 0;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat") sends++;
      if (String(input).startsWith("/api/chat/messages?id=")) {
        reads++;
        return reads === 1
          ? new Response(null, { status: 503 })
          : Response.json({
              messages: [
                { id: "m1", role: "assistant", content: "Recovered history" },
              ],
            });
      }
      if (String(input) === "/api/chat/continuity") {
        const body = String(init?.body);
        if (body.includes('"canvas"'))
          return Response.json({ value: null, revision: "", conflict: false });
        if (body.includes('"session"') && ++drafts === 1)
          throw new TypeError("Private network detail");
        return Response.json({
          since: 1,
          pins: [],
          read: [],
          conflict: false,
          draft: { revision: "1", text: "Recovered draft" },
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    await mountChat(store);
    expect(document.body.textContent).toContain("Retrying…");
    expect(document.body.textContent).not.toContain("Private network detail");
    await untilShown(
      () =>
        document.body.textContent.includes("Recovered history") &&
        store.read(studioChatDraftKey("/api/chat", "conversation-1")).text ===
          "Recovered draft",
      "the history and the draft to be read again",
    );
    await settle();
    expect([reads, drafts, sends]).toEqual([2, 2, 0]);
  });

  it("retries a refused history read only on request without sending a message or hiding the composer", async () => {
    const previous = chatFetch;
    let reads = 0;
    let sends = 0;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST") sends += 1;
      if (String(input).startsWith("/api/chat/messages?id=")) {
        reads += 1;
        return reads === 1
          ? new Response("Forbidden", { status: 403 })
          : Response.json({
              messages: [
                {
                  id: "recovered",
                  role: "assistant",
                  content: "Recovered history",
                },
              ],
            });
      }
      return previous(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    expect(document.querySelector("textarea")).not.toBeNull();
    expect(document.body.textContent).toContain(
      "Conversation could not be loaded",
    );
    expect(document.body.textContent).not.toContain("No messages yet");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Retry conversation",
      ),
      "Retry conversation",
    );
    await settle();
    expect(document.body.textContent).toContain("Recovered history");
    expect(reads).toBe(2);
    expect(sends).toBe(0);
  });

  it("restores each session's draft without persisting it outside the mounted Studio", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "First unfinished message",
    });
    store.update(studioChatDraftKey("/api/chat", "conversation-2"), {
      text: "Second unfinished message",
    });
    await mountChat(store);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "First unfinished message",
    );
    await mountChat(store, "conversation-2");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Second unfinished message",
    );
    await mountChat(store);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "First unfinished message",
    );
  });

  it("shows the new-conversation prompt while the disabled history query is pending", async () => {
    await mountChat(new StudioChatDraftStore(), null);
    expect(
      document.querySelector('section[aria-label="New conversation"]')
        ?.textContent,
    ).toContain(
      "No messages yet. Your draft stays in the composer until you send it.",
    );
    expect(document.body.textContent).not.toContain("Opening conversation…");
    expect(document.body.textContent).not.toContain("Working set");
  });

  it("does not reserve an empty desktop conversation rail", async () => {
    const previous = chatFetch;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> =>
      String(input) === "/api/chat/sessions"
        ? Response.json({ sessions: [] })
        : previous(input, init);
    await mountChat(new StudioChatDraftStore(), null);
    expect(document.querySelector(".studio-chat-sessions")).toBeNull();
    expect(
      document.querySelector('section[aria-label="New conversation"]'),
    ).not.toBeNull();
  });

  it("can review a refused prompt and its files after sending another message and changing conversations", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, {
      text: "Earlier",
      uploads: [
        {
          id: "file",
          ref: { kind: "upload", id: "file" },
          filename: "earlier.txt",
          mediaType: "text/plain",
          sizeBytes: 8,
          createdAt: "2026-09-05T12:00:00Z",
          url: "/api/chat/uploads/file",
          downloadUrl: "/api/chat/uploads/file?download=true",
        },
      ],
    });
    const original = store.read(key);
    const previous = chatFetch;
    const posts: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      posts.push(String(init.body));
      if (posts.length === 1) {
        store.update(key, { text: "Later" });
        return new Response("Unavailable", { status: 503 });
      }
      return new Response('data: {"type":"finish"}\n\n', {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    const review = (): HTMLButtonElement | undefined =>
      [...document.querySelectorAll("button")].find(
        (el) => el.textContent === "Review retry in composer",
      );
    await mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await settle();
    expect(store.read(key)).toEqual({ text: "Later", uploads: [] });
    expect(review()?.disabled).toBe(true);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await settle();
    expect(posts[1]).toContain("Later");
    expect(posts[1]).not.toContain("data-upload");
    await mountChat(store, "conversation-2");
    expect(review()).toBeUndefined();
    await mountChat(store);
    click(review(), "Review earlier request");
    await settle();
    expect(store.read(key)).toEqual(original);
    expect(posts).toHaveLength(2);
  });

  for (const sessionId of ["conversation-1", null]) {
    it(`keeps a rejected send in ${sessionId ?? "a new conversation"} for correction or retry`, async () => {
      const store = new StudioChatDraftStore(),
        key = studioChatDraftKey("/api/chat", sessionId);
      store.update(key, { text: "Keep this if sending fails" });
      const previous = chatFetch;
      chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> =>
        String(input) === "/api/chat" && init?.method === "POST"
          ? new Response("Unavailable", { status: 503 })
          : previous(input, init);
      await mountChat(store, sessionId);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await settle();
      expect(store.read(key).text).toBe("Keep this if sending fails");
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.value,
      ).toBe("Keep this if sending fails");
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
      expect(
        document.querySelectorAll('.studio-chat-turn[data-role="user"]'),
      ).toHaveLength(0);
      expect(navigations).toHaveLength(0);
    });
  }

  it("only adds reviewed speech to the draft and ignores results after cancellation", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Already typed" });
    let finish = (): void => {
      throw new Error("Not listening");
    };
    let cancelled = 0;
    window.SpeechRecognition = class {
      onresult = (_event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }): void => {};
      onend = (): void => {};
      onerror = (): void => {};
      start(): void {
        finish = (): void => {
          this.onresult({ results: [[{ transcript: "voice text" }]] });
          this.onend();
        };
      }
      abort(): void {
        cancelled++;
      }
    };
    await mountChat(store);
    const choose = (name: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (el) => el.textContent.trim() === name,
        ),
        name,
      );
    click(document.querySelector('[aria-label="Dictate message"]'), "Dictate");
    await settle();
    choose("Start listening");
    await settle();
    choose("Cancel listening");
    await act(async () => finish());
    expect(cancelled).toBe(1);
    expect(
      document.querySelector<HTMLTextAreaElement>('[aria-label="Transcript"]')
        ?.value,
    ).toBe("");
    choose("Start listening");
    await act(async () => finish());
    expect(store.read(key).text).toBe("Already typed");
    choose("Add to draft");
    await settle();
    expect(store.read(key).text).toBe("Already typed voice text");
  });

  it("keeps typed text when microphone access is denied and never sends a message", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep me" });
    window.SpeechRecognition = class {
      onresult = (): void => {};
      onend = (): void => {};
      onerror = (): void => {};
      start(): void {
        throw new Error("Denied");
      }
      abort(): void {}
    };
    await mountChat(store);
    click(document.querySelector('[aria-label="Dictate message"]'), "Dictate");
    await settle();
    click(
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent === "Start listening",
      ),
      "Start",
    );
    await settle();
    expect(document.body.textContent).toContain("Voice input is unavailable");
    expect(store.read(key).text).toBe("Keep me");
    expect(document.querySelector('[data-role="user"]')).toBeNull();
  });

  it("keeps an unresolved file with its original draft when reviewing a memory", async () => {
    const transport = chatFetch;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            { role: "user", id: "one", content: "We agreed to plant trees." },
          ],
        });
      if (String(input) === "/api/chat/uploads")
        return new Response("Offline", { status: 503 });
      return transport(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Private draft" });
    await mountChat(store);
    const picker = document.querySelector("input[type=file]");
    if (!picker) throw Error("Missing file picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["private"], "private.txt")],
    });
    await act(async () => {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    await openDetails();
    const section = [...document.querySelectorAll("details")].find(
      (el) =>
        el.querySelector("summary")?.textContent === "Conversation memory",
    );
    if (!section) throw Error("Missing memory section");
    await act(async () => {
      section.open = true;
      section.dispatchEvent(new Event("toggle"));
    });
    await settle();
    const buttons = [...section.querySelectorAll("button")];
    click(
      buttons.find((b) => b.textContent === "Use quote"),
      "Use quote",
    );
    await settle();
    expect(section.querySelector("textarea")?.value).toBe(
      "We agreed to plant trees.",
    );
    expect(
      buttons.find((b) => b.textContent === "Draft restricted memory request")
        ?.disabled,
    ).toBe(true);
    expect(section.textContent).not.toContain("Turn this chat into a playbook");
    expect(store.read(key).text).toBe("Private draft");
    expect(store.hasOtherDrafts(key)).toBe(false);
  });

  it("passes dropped files and clipboard images through upload without sending", async () => {
    const transport = chatFetch;
    const names: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/uploads") return transport(input, init);
      const file =
        init?.body instanceof FormData ? init.body.get("file") : null;
      if (!(file instanceof File)) throw new Error("No file");
      names.push(file.name);
      return Response.json({ error: "Upload refused" }, { status: 400 });
    };
    await mountChat(new StudioChatDraftStore());
    const field = document.querySelector("textarea");
    if (!field) throw new Error("No composer");
    for (const type of ["drop", "paste"]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(
        event,
        type === "drop" ? "dataTransfer" : "clipboardData",
        {
          value: {
            files: [new File(["file"], `${type}.png`, { type: "image/png" })],
          },
        },
      );
      await act(async () => {
        field.dispatchEvent(event);
      });
      await settle();
      expect(event.defaultPrevented).toBe(true);
    }
    expect(names).toEqual(["drop.png", "paste.png"]);
    expect(
      document.querySelector('[aria-label="Retry uploading paste.png"]'),
    ).not.toBeNull();
  });

  it("keeps successful uploads when another file fails and retries only that file", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    const attempts: string[] = [];
    const previous = chatFetch;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat/uploads") return previous(input, init);
      if (!(init?.body instanceof FormData))
        throw new Error("Missing upload form");
      const file = init.body.get("file");
      if (!(file instanceof File)) throw new Error("Missing file");
      attempts.push(file.name);
      if (
        file.name === "retry.txt" &&
        attempts.filter((name) => name === file.name).length === 1
      )
        return Response.json(
          { error: "Temporary upload failure" },
          { status: 503 },
        );
      const id = `upload-${crypto.randomUUID()}`;
      return Response.json({
        id,
        ref: { kind: "upload", id },
        filename: file.name,
        mediaType: "text/plain",
        sizeBytes: file.size,
        createdAt: "2026-09-11T12:00:00Z",
        url: `/api/chat/uploads/${file.name}`,
        downloadUrl: `/api/chat/uploads/${file.name}?download=true`,
      });
    };
    await mountChat(store);
    const picker =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) throw new Error("No upload picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["ok"], "ready.txt"), new File(["retry"], "retry.txt")],
    });
    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true })),
    );
    await settle();
    expect(store.read(key).uploads.map((upload) => upload.filename)).toEqual([
      "ready.txt",
    ]);
    expect(document.body.textContent).toContain("1 of 2 ready · 1 failed");
    expect(document.body.textContent).toContain(
      "Chat API could not upload file (503)",
    );
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.disabled,
    ).toBe(true);
    click(
      document.querySelector('[aria-label="Retry uploading retry.txt"]'),
      "Retry file",
    );
    await settle();
    expect(attempts).toEqual(["ready.txt", "retry.txt", "retry.txt"]);
    expect(store.read(key).uploads.map((upload) => upload.filename)).toEqual([
      "ready.txt",
      "retry.txt",
    ]);
    expect(
      document.querySelector('[aria-label="File upload progress"]'),
    ).toBeNull();
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.disabled,
    ).toBe(false);
  });

  it("does not attach a late upload to another session", async () => {
    const store = new StudioChatDraftStore();
    const previous = chatFetch;
    let complete: ((response: Response) => void) | undefined;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) === "/api/chat/uploads")
        return held(
          new Promise<Response>((resolve) => {
            complete = resolve;
          }),
        );
      return previous(input, init);
    };
    await mountChat(store);
    const picker =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) throw new Error("No upload picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["text"], "late.txt")],
    });
    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true })),
    );
    expect(document.body.textContent).toContain("Uploading…");
    await mountChat(store, "conversation-2");
    const id = `upload-${crypto.randomUUID()}`;
    await act(async () =>
      complete?.(
        Response.json({
          id,
          ref: { kind: "upload", id },
          filename: "late.txt",
          mediaType: "text/plain",
          sizeBytes: 4,
          createdAt: "2026-09-11T12:00:00Z",
          url: `/api/chat/uploads/${id}`,
          downloadUrl: `/api/chat/uploads/${id}?download=true`,
        }),
      ),
    );
    await settle();
    expect(
      store.read(studioChatDraftKey("/api/chat", "conversation-2")).uploads,
    ).toHaveLength(0);
    expect(document.body.textContent).not.toContain("late.txt");
  });

  it("keeps attached drafts reachable and allows removing an attachment without sending it", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, {
      uploads: [
        {
          id: "upload-1",
          ref: { kind: "upload", id: "upload-1" },
          filename: "notes.txt",
          mediaType: "text/plain",
          sizeBytes: 3,
          createdAt: "2026-09-05T12:00:00Z",
          url: "/api/chat/uploads/upload-1",
          downloadUrl: "/api/chat/uploads/upload-1?download=true",
        },
      ],
    });
    await mountChat(store);
    await openDetails();
    expect(
      document.querySelector<HTMLButtonElement>(".studio-chat-header-action")
        ?.disabled,
    ).toBe(true);
    expect(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Delete conversation"]',
      )?.disabled,
    ).toBe(true);
    click(
      document.querySelector('[aria-label="Remove notes.txt from message"]'),
      "Remove attachment",
    );
    await settle();
    expect(store.read(key).uploads).toHaveLength(0);
    expect(store.hasDrafts()).toBe(false);
    expect(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Delete conversation"]',
      )?.disabled,
    ).toBe(false);
    expect(
      document.querySelector<HTMLButtonElement>(".studio-chat-header-action")
        ?.disabled,
    ).toBe(false);
  });

  it("offers deletion for archived conversations but not an unsaved conversation", async () => {
    const previous = chatFetch;
    chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat/sessions")
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Archived conversation",
              archived: true,
              lastActiveAt: "2026-09-27T09:00:00Z",
            },
          ],
        });
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    await mountChat(store);
    await openDetails();
    expect(
      document.querySelector('[aria-label="Delete conversation"]'),
    ).not.toBeNull();
    expect(document.querySelector(".studio-chat-header-action")).toBeNull();
    await mountChat(store, null);
    await openDetails();
    expect(
      document.querySelector('[aria-label="Delete conversation"]'),
    ).toBeNull();
  });

  it("requires explicit confirmation and supports cancelling conversation deletion", async () => {
    const previous = chatFetch;
    const deletions: string[] = [];
    chatFetch = async (input, init): Promise<Response> => {
      if (init?.method !== "DELETE") return previous(input, init);
      deletions.push(String(input));
      return Response.json({ deleted: true });
    };
    await mountChat(new StudioChatDraftStore());
    await openDetails();
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await settle();
    expect(deletions).toEqual([]);
    expect(
      document.querySelector(
        '[role="group"][aria-label="Confirm conversation deletion"]',
      )?.textContent,
    ).toContain("cannot be undone");
    click(
      document.querySelector('[aria-label="Cancel conversation deletion"]'),
      "Cancel",
    );
    await settle();
    expect(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
    ).toBeNull();
    expect(deletions).toEqual([]);
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await settle();
    click(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
      "Confirm",
    );
    await settle();
    expect(deletions).toEqual(["/api/chat/sessions?id=conversation-1"]);
    expect(navigations).toEqual(["/chat"]);
  });

  for (const result of ["rejected", "unacknowledged"] as const) {
    it(`keeps the conversation and offers no automatic retry when deletion is ${result}`, async () => {
      const previous = chatFetch;
      let deletions = 0;
      chatFetch = async (input, init): Promise<Response> => {
        if (init?.method !== "DELETE") return previous(input, init);
        deletions++;
        return result === "rejected"
          ? new Response("Unavailable", { status: 503 })
          : Response.json({ deleted: false });
      };
      await mountChat(new StudioChatDraftStore());
      await openDetails();
      click(
        document.querySelector('[aria-label="Delete conversation"]'),
        "Delete",
      );
      await settle();
      click(
        document.querySelector(
          '[aria-label="Permanently delete conversation"]',
        ),
        "Confirm",
      );
      await settle();
      expect(deletions).toBe(1);
      expect(navigations).toEqual([]);
      expect(
        document.querySelector(
          '[role="group"][aria-label="Confirm conversation deletion"] [role="alert"]',
        )?.textContent,
      ).toContain("Deletion could not be confirmed");
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
    });
  }

  for (const switchSession of [false, true]) {
    it(`locks composition during deletion and ignores stale completion=${switchSession}`, async () => {
      const previous = chatFetch,
        store = new StudioChatDraftStore();
      const pending: { finish?: () => void } = {};
      let deletions = 0;
      chatFetch = async (input, init): Promise<Response> => {
        if (init?.method !== "DELETE") return previous(input, init);
        deletions++;
        return held(
          new Promise<Response>((resolve) => {
            pending.finish = (): void =>
              resolve(Response.json({ deleted: true }));
          }),
        );
      };
      await mountChat(store);
      await openDetails();
      click(
        document.querySelector('[aria-label="Delete conversation"]'),
        "Delete",
      );
      await settle();
      const confirm = document.querySelector(
        '[aria-label="Permanently delete conversation"]',
      );
      click(confirm, "Confirm");
      click(confirm, "Duplicate confirm");
      await settle();
      expect(deletions).toBe(1);
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(true);
      if (switchSession) await mountChat(store, "conversation-2");
      await act(async () => pending.finish?.());
      await settle();
      expect(navigations).toEqual(switchSession ? [] : ["/chat"]);
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
    });
  }

  it("protects unsent work and never carries deletion confirmation into another session", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep my draft" });
    await mountChat(store);
    await openDetails();
    const blocked = document.querySelector<HTMLButtonElement>(
      '[aria-label="Delete conversation"]',
    );
    expect(blocked?.disabled).toBe(true);
    // Why it is blocked is on screen, not only in a tooltip, and names it.
    const reason = document.getElementById(
      blocked?.getAttribute("aria-describedby") ?? "",
    );
    expect(reason?.textContent).toBe(
      "Send or clear the draft before archiving or deleting.",
    );
    // Deleting reads as destructive.
    expect(blocked?.getAttribute("data-variant")).toBe("danger");
    await act(async () => store.update(key, { text: "" }));
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await settle();
    expect(
      document
        .querySelector('[aria-label="Permanently delete conversation"]')
        ?.getAttribute("data-variant"),
    ).toBe("danger");
    await mountChat(store, "conversation-2");
    await openDetails();
    expect(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
    ).toBeNull();
  });

  for (const switchSession of [false, true]) {
    it(`protects composition during archive and ${switchSession ? "ignores a late result after switching sessions" : "returns after acknowledgement"}`, async () => {
      const store = new StudioChatDraftStore(),
        previous = chatFetch;
      const pending: { finish?: () => void } = {};
      chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (init?.method !== "PUT") return previous(input, init);
        return held(
          new Promise<Response>((resolve) => {
            pending.finish = (): void =>
              resolve(Response.json({ archived: true }));
          }),
        );
      };
      await mountChat(store);
      await openDetails();
      click(document.querySelector(".studio-chat-header-action"), "Archive");
      await settle();
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(true);
      expect(navigations).toHaveLength(0);
      if (switchSession) await mountChat(store, "conversation-2");
      await act(async () => pending.finish?.());
      await settle();
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
      expect(navigations).toEqual(switchSession ? [] : ["/chat"]);
    });
  }

  it("adopts a new session only after acceptance and carries text composed while waiting", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "First message" });
    const previous = chatFetch;
    const pending: { accept?: () => void } = {};
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      return held(
        new Promise<Response>((resolve, reject) => {
          pending.accept = (): void =>
            resolve(
              new Response(
                'data: {"type":"text-delta","id":"reply","delta":"Accepted"}\n\n',
                { headers: { "Content-Type": "text/event-stream" } },
              ),
            );
          init.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Stopped", "AbortError")),
            { once: true },
          );
        }),
      );
    };
    await mountChat(store, null);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await settle();
    expect(navigations).toHaveLength(0);
    // The sent text leaves the composer immediately; only a refusal returns it.
    expect(store.read(key).text).toBe("");
    await act(async () =>
      store.update(key, { text: "My next unsent thought" }),
    );
    await act(async () => pending.accept?.());
    await settle();
    const href = navigations[0];
    if (!href) throw new Error("Missing adopted conversation route");
    const sessionId = new URL(href, "http://brain.test").searchParams.get(
      "session",
    );
    if (!sessionId) throw new Error("Missing adopted conversation id");
    expect(store.read(key).text).toBe("");
    expect(store.read(studioChatDraftKey("/api/chat", sessionId)).text).toBe(
      "My next unsent thought",
    );
  });

  it("reconciles the first persisted turn without duplicating its optimistic messages", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", null), {
      text: "First message",
    });
    const previous = chatFetch;
    let conversationId = "";
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url === "/api/chat" && init?.method === "POST") {
        const body: unknown = JSON.parse(String(init.body));
        if (
          typeof body !== "object" ||
          body === null ||
          !("id" in body) ||
          typeof body.id !== "string"
        )
          throw new Error("Missing streamed conversation id");
        conversationId = body.id;
        return new Response(
          'data: {"type":"text-delta","id":"reply","delta":"Accepted"}\n\n',
          { headers: { "Content-Type": "text/event-stream" } },
        );
      }
      if (
        conversationId &&
        url === `/api/chat/messages?id=${encodeURIComponent(conversationId)}`
      ) {
        return Response.json({
          messages: [
            {
              id: "stored-user",
              role: "user",
              content: "First message",
            },
            {
              id: "stored-assistant",
              role: "assistant",
              content: "Accepted",
            },
          ],
        });
      }
      return previous(input, init);
    };

    await mountChat(store, null);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await untilShown(() => navigations.length > 0, "the new conversation");
    const href = navigations[0];
    if (!href) throw new Error("Missing adopted conversation route");
    const adoptedId = new URL(href, "http://brain.test").searchParams.get(
      "session",
    );
    if (!adoptedId) throw new Error("Missing adopted conversation id");

    await mountChat(store, adoptedId);
    expect(
      document.querySelectorAll('.studio-chat-turn[data-role="user"]'),
    ).toHaveLength(1);
    expect(
      document.querySelectorAll('.studio-chat-turn[data-role="assistant"]'),
    ).toHaveLength(1);
  });

  it("stops the active stream, retains received text, and does not erase the next draft", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Start a response" });
    const previous = chatFetch;
    const request: { signal?: AbortSignal | null | undefined } = {};
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      request.signal = init.signal;
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller): void {
            controller.enqueue(
              new TextEncoder().encode(
                'data: {"type":"text-delta","id":"reply","delta":"Received partial response"}\n\n',
              ),
            );
            init.signal?.addEventListener(
              "abort",
              () => controller.error(new DOMException("Stopped", "AbortError")),
              { once: true },
            );
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
    await mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await settle();
    expect(request.signal).toBeDefined();
    expect(store.read(key).text).toBe("");
    await act(async () => store.update(key, { text: "My next thought" }));
    const stop = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Stop",
    );
    click(stop, "Stop");
    await settle();
    expect(request.signal?.aborted).toBe(true);
    expect(document.body.textContent).toContain("Received partial response");
    expect(store.read(key).text).toBe("My next thought");
    expect(
      document.querySelector('[aria-label="Send message"]'),
    ).not.toBeNull();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(
      document.querySelector(".studio-chat-interruption")?.textContent,
    ).toContain("Stopped");
    const retry = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Review retry in composer",
    );
    expect(retry?.disabled).toBe(true);
  });

  for (const [ending, label] of [
    ["", "Connection lost"],
    ['data: {"type":"abort","reason":"Server stopped"}\n\n', "Stopped"],
    [
      'data: {"type":"error","errorText":"Provider unavailable"}\n\n',
      "Response failed",
    ],
  ] as const) {
    it(`preserves partial output after ${label} and only stages a retry`, async () => {
      const store = new StudioChatDraftStore();
      const key = studioChatDraftKey("/api/chat", "conversation-1");
      store.update(key, { text: "Perform the requested task" });
      const previous = chatFetch;
      let sends = 0;
      let reads = 0;
      chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id=")) reads += 1;
        if (String(input) === "/api/chat" && init?.method === "POST") {
          sends += 1;
          return new Response(
            'data: {"type":"text-delta","id":"reply","delta":"Partial output"}\n\n' +
              ending,
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }
        return previous(input, init);
      };
      await mountChat(store);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await settle();
      expect(document.body.textContent).toContain(label);
      expect(document.body.textContent).toContain("Partial output");
      expect(document.body.textContent).toContain(
        "may repeat completed actions",
      );
      expect(reads).toBe(1);
      expect(store.read(key).text).toBe("");
      const retry = [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Review retry in composer",
      );
      click(retry, "Review retry");
      await settle();
      expect(sends).toBe(1);
      expect(store.read(key).text).toBe("Perform the requested task");
      expect(document.activeElement?.tagName).toBe("TEXTAREA");
      await mountChat(store, "conversation-2");
      expect(document.querySelector(".studio-chat-interruption")).toBeNull();
      expect(store.read(key).text).toBe("Perform the requested task");
    });
  }

  it("opens an authorized context session and seeds the native composer", async () => {
    let contextBody: unknown;
    const store = new StudioChatDraftStore();
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url === "/custom/chat/sessions") {
        return Response.json({ sessions: [] });
      }
      if (url === "/custom/chat/messages?id=context-conversation")
        return Response.json({ messages: [] });
      if (url === "/custom/chat/context-sessions" && init?.method === "POST") {
        contextBody = JSON.parse(String(init.body));
        return Response.json({ conversationId: "context-conversation" });
      }
      throw new Error(`Unexpected Studio Chat request: ${url}`);
    };

    await act(async () => {
      root.render(
        createElement(
          AppFetchProvider,
          { fetch: watch((input, init) => chatFetch(input, init)) },
          createElement(
            QueryClientProvider,
            { client: queryClient },
            createElement(StudioChatWorkspace, {
              apiPath: "/custom/chat",
              draftStore: store,
              studioBasePath: "/studio",
              sessionId: null,
              handoff: {
                sourceId: "mail-items",
                itemId: "mail-1",
                label: "Mercury launch",
                prompt:
                  "Help me understand this Inbox item and decide what to do next.",
              },
              types: [],
              workspaces: [],
              navigate: (href: string) => navigations.push(href),
              selectEntityType: () => {},
              selectWorkspace: () => {},
            }),
          ),
        ),
      );
    });
    await settle();

    expect(contextBody).toEqual({
      version: 1,
      sourceId: "mail-items",
      itemId: "mail-1",
      titleSeed: "Mercury launch",
    });
    expect(navigations).toContain("/chat?session=context-conversation");
    await mountChat(store, "context-conversation", "/custom/chat");
    expect(
      document.querySelector<HTMLTextAreaElement>(
        ".studio-chat-composer textarea",
      )?.value,
    ).toBe("Help me understand this Inbox item and decide what to do next.");
  });

  it("keeps history and context out of the conversation at every width", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Keep this draft",
    });
    await mountChat(store);
    expect(document.querySelector(".studio-chat-sessions")).toBeNull();
    expect(document.querySelector(".studio-chat-context")).toBeNull();
    expect(document.body.textContent).not.toContain("Working set");
    await openDetails();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Conversation details",
    );
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Release decision",
    );
    expect(
      document.querySelector(".studio-chat-thread-scroll .studio-chat-context"),
    ).toBeNull();
    windowInstance.happyDOM.setWindowSize({ width: 390, height: 844 });
    expect(document.querySelectorAll(".studio-chat-context")).toHaveLength(1);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Keep this draft",
    );
    await mountChat(store, "conversation-2");
    expect(
      document
        .querySelector('[aria-label="Conversation details and options"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("says which entry a conversation is about, and opens it", async () => {
    const previous = chatFetch;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (
        new URL(String(input), "http://brain.test").pathname ===
        "/api/chat/sessions"
      )
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Is the provenance argument sound?",
              lastActiveAt: "2026-09-11T12:00:00Z",
              contextHandoff: {
                version: 1,
                sourceId: "studio-entry",
                itemId: "post:urban-sensing",
                titleSeed: "Urban Sensing Networks",
              },
            },
          ],
        });
      return previous(input, init);
    };
    await mountChat(new StudioChatDraftStore());
    await settle();
    await settle();
    expect(
      document.querySelector("[data-studio-chat-about]")?.textContent,
    ).toBe("About: Urban Sensing Networks");
    expect(
      document.querySelector(".studio-chat-session-note")?.textContent,
    ).toBe("Urban Sensing Networks");
    const open = document.querySelector<HTMLAnchorElement>(
      ".studio-chat-open-entry",
    );
    expect(open?.getAttribute("href")).toBe(
      "/studio/entities/post/urban-sensing",
    );
    expect(open?.getAttribute("title")).toBe("Open Urban Sensing Networks");
    click(open, "Open entry");
    expect(navigations).toContain("/studio/entities/post/urban-sensing");
  });

  it("starts a new chat from the phone bar without moving the current draft", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Still writing" });
    await mountChat(store);
    click(
      document.querySelector(
        '[data-studio-phone-action] [aria-label="New conversation"]',
      ),
      "New conversation in the phone bar",
    );
    expect(navigations).toEqual(["/chat"]);
    expect(store.read(key).text).toBe("Still writing");
    expect(store.read(studioChatDraftKey("/api/chat", null)).text).toBe("");
  });

  it("keeps the conversations in view, choosing one keeping messages and drafts", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Keep this draft",
    });
    await mountChat(store);
    await waitForSessions();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(
      document.querySelector('aside[aria-label="Conversations"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('.studio-chat-session[aria-current="true"]')
        ?.textContent,
    ).toContain("Launch narrative");
    const launch = [...document.querySelectorAll(".studio-chat-session")].find(
      (element) => element.textContent.includes("Launch narrative"),
    );
    click(launch, "Launch narrative session");
    await settle();
    expect(navigations).toContain("/chat?session=conversation-1");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Keep this draft",
    );
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("empties the composer as the message enters the transcript, before the response", async () => {
    const previous = chatFetch;
    let release = (): void => {};
    const accepted = new Promise<void>((resolve) => {
      release = resolve;
    });
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST" && String(input).endsWith("/api/chat")) {
        await held(accepted);
        return new Response(`data: {"type":"finish"}\n\n`, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Send me" });
    await mountChat(store);
    const form = document.querySelector<HTMLFormElement>(
      ".studio-chat-composer-form",
    );
    if (!form) throw new Error("Composer form missing");
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    // The request has not been answered yet: the transcript owns the message
    // and the composer is already empty, so it never reads as unsent.
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "",
    );
    expect(document.body.textContent).toContain("Send me");
    expect(store.read(key).text).toBe("");
    await act(async () => {
      release();
      await settle();
    });
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "",
    );
  });

  it("restores the composer when the send is refused", async () => {
    const previous = chatFetch;
    chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST" && String(input).endsWith("/api/chat")) {
        return new Response("Unavailable", { status: 503 });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Send me" });
    await mountChat(store);
    const form = document.querySelector<HTMLFormElement>(
      ".studio-chat-composer-form",
    );
    if (!form) throw new Error("Composer form missing");
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await settle();
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Send me",
    );
    expect(store.read(key).text).toBe("Send me");
  });
});
