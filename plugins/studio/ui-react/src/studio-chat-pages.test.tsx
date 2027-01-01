/** @jsxImportSource react */
import { afterEach, beforeEach, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, useState, type ReactElement } from "react";
import { useChatPage } from "./chat-page";
import { PrivateSelection } from "./private-selection";
import { StudioApiProvider } from "./studio-api-context";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { untilShown } from "../../test/fixtures/settled";
import {
  type StudioChatFixture,
  createStudioChatFixture,
  click,
} from "./studio-chat-fixture";

let fixture: StudioChatFixture;
beforeEach(() => {
  fixture = createStudioChatFixture();
});
afterEach(() => fixture.close());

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
      ? new URL(
          fixture.navigations[0] ?? "/",
          "http://brain.test",
        ).searchParams.get("panel")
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
        fixture.navigations.push(href);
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
  fixture.queryClient = createStudioQueryClient();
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
    fixture.root.render(
      <QueryClientProvider client={fixture.queryClient}>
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
  expect(fixture.navigations[0]).toStartWith("/chat?session=same&panel=");
  expect(fixture.navigations[0]).not.toContain("River");
  expect(paths[0]).toContain("project=River+Voices");
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  expect(document.querySelector("small")?.textContent).toBe("a".repeat(64));
  // A page is live: what others or the brain change on it stops no question.
  version = "b";
  await act(async () => fixture.queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.querySelector("small")?.textContent === "b".repeat(64),
    "the changed page",
  );
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  // One read that fails takes nothing off the page: words may be typed there.
  refused = 503;
  const shown = document.querySelector("section");
  expect(shown).not.toBeNull();
  await act(async () => fixture.queryClient.getQueryCache().onFocus());
  await untilShown(
    () =>
      document.body.textContent.includes("Showing previously loaded content"),
    "the failed refresh",
  );
  expect(document.querySelector("section")).toBe(shown);
  expect(document.querySelector("output")?.textContent).toBe("River Voices");
  refused = 404;
  await act(async () => fixture.queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.body.textContent.includes("Page unavailable"),
    "denied read",
  );
  expect(document.body.textContent).not.toContain("Only river shows");
  expect(document.querySelector("output")?.textContent).toBe("Blocked");

  refused = undefined;
  const reads = paths.length;
  const visits = fixture.navigations.length;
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
      fixture.root.render(
        <QueryClientProvider client={fixture.queryClient}>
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
    expect(fixture.navigations.length).toBe(visits);
  }
});

it("never moves the page over words being written on it, and lists the conversations on a phone", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "reader");
  fixture.queryClient = createStudioQueryClient();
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
    fixture.root.render(
      <QueryClientProvider client={fixture.queryClient}>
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
  expect(fixture.navigations).toHaveLength(1);
  await press("Open Shows view");
  expect(fixture.navigations).toHaveLength(1);
  expect(document.body.textContent).toContain("Save or close your text");
  words.remove();
  await press("Open Shows view");
  expect(fixture.navigations).toHaveLength(2);
  await untilShown(
    () => document.querySelector("section") !== null,
    "the board",
  );
  expect(document.querySelector("nav")).toBeNull();
  await press("Go back");
  expect(fixture.navigations.at(-1)).toBe(fixture.navigations[0]);
  await untilShown(
    () => document.querySelector("section") !== null,
    "the view before it",
  );

  await act(async () =>
    fixture.windowInstance.happyDOM.setWindowSize({ width: 390, height: 844 }),
  );
  await press("Conversations");
  expect(document.querySelector("nav")?.textContent).toBe("The conversations");
  // Listed over the page, not instead of it: what stands there is kept.
  expect(document.querySelector("section")).not.toBeNull();
});

it("drops a private preview when the provider disappears while the tab is away", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "reader");
  fixture.queryClient = createStudioQueryClient();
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
    fixture.root.render(
      createElement(
        QueryClientProvider,
        { client: fixture.queryClient },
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
  await act(async () => fixture.queryClient.getQueryCache().onFocus());
  await untilShown(
    () => document.body.textContent.includes("Private selection unavailable"),
    "the revoked selection",
    500,
  );
  expect(document.body.textContent).not.toContain("River voices");
});
