/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { studioTypeHierarchy } from "../../src/config";
import type { SectionPage } from "../../src/section-contract";
import { STUDIO_SECTION_PAGES } from "../../src/section-pages";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioSectionPage from "./studio-section-page";

const NOW = "2026-11-10T09:00:00.000Z";
let restoreGlobals: RestoreGlobals;
let browser: Window;
let root: Root;
let opened: string[];
let asked: string[];
let answer: (offset: number) => SectionPage | number;
let connection: unknown;

beforeEach(() => {
  browser = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(browser, {
    HTMLInputElement: browser.HTMLInputElement,
    MouseEvent: browser.MouseEvent,
    Event: browser.Event,
    CustomEvent: browser.CustomEvent,
    getComputedStyle: browser.getComputedStyle.bind(browser),
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  opened = [];
  asked = [];
  connection = null;
  answer = (): SectionPage => ({ now: NOW, bands: [], states: {}, next: null });
});
afterEach(async () => {
  await act(async () => root.unmount());
  await browser.happyDOM.abort();
  browser.close();
  restoreGlobals();
});

const type = (
  entityType: string,
  label: string,
  count: number,
  classification: EntityTypeInfo["classification"] = "content",
): EntityTypeInfo => ({
  entityType,
  classification,
  label,
  singularLabel: label,
  isSingleton: false,
  hasBody: true,
  count,
  hierarchy: studioTypeHierarchy(entityType),
  capabilities: {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  },
});
const page = (
  id: string,
  label: string,
  section: StudioWorkspaceInfo["section"],
  more: Partial<StudioWorkspaceInfo> = {},
): StudioWorkspaceInfo => ({
  id,
  section,
  pluginId: "test",
  label,
  rendererName: "DeclarativeOperatorWorkspace",
  priority: 10,
  permission: "trusted",
  entityTypes: [],
  ...more,
});
const workspaces: StudioWorkspaceInfo[] = [
  ...STUDIO_SECTION_PAGES.map((entry) => ({ ...entry, entityTypes: [] })),
  page("content-pipeline:publishing", "Queue", "publish"),
  page("site-builder:site", "Site", "publish", {
    description: "Your public website.",
  }),
  page("studio:appearance", "Dashboard appearance", "publish"),
  page("action-board:board", "Tasks", "work"),
  page("web-chat:chat", "Chat", "chat"),
  page("directory-sync:sync", "Sync", "settings"),
  page("studio:connections", "Connections", "settings", {
    connections: [
      {
        kind: "connection",
        id: "mail",
        title: "Mail",
        group: "Messages",
        description: "Reads the shared mailbox.",
        guidance: "Ask for an address.",
        limit: 2,
        fields: [{ key: "address", label: "Address", kind: "email" }],
      },
    ],
  }),
];

async function show(id: string, badges = {}): Promise<void> {
  const workspace = workspaces.find((entry) => entry.id === id);
  if (!workspace) throw new Error(`Missing ${id}`);
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname.startsWith("/api/connections/"))
        return connection === null
          ? new Response("{}", { status: 503 })
          : Response.json(connection);
      asked.push(url.search);
      const body = answer(Number(url.searchParams.get("offset")));
      return typeof body === "number"
        ? new Response("{}", { status: body })
        : Response.json(body);
    },
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <StudioApiProvider api={api}>
          <StudioSectionPage
            workspace={workspace}
            navigation={{
              types: [
                type("note", "Notes", 4),
                type("post", "Posts", 2),
                type("deck", "Decks", 0),
                type("skill", "Skills", 3, "system"),
                type("action-item", "Task", 0),
              ],
              workspaces,
              workspaceBadges: badges,
              active: null,
              activeWorkspace: id,
              onSelect: (entityType) => opened.push(entityType),
              onSelectWorkspace: (workspaceId) => opened.push(workspaceId),
            }}
            onNavigate={(href) => opened.push(href)}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
}
const link = (text: string): HTMLAnchorElement => {
  const found = [...document.querySelectorAll("a")].find(
    (one) => one.firstChild?.textContent === text,
  );
  if (!found) throw new Error(`Missing link ${text}`);
  return found;
};
const entry = (
  id: string,
  more: Partial<SectionPage["bands"][number]["entries"][number]> = {},
): SectionPage["bands"][number]["entries"][number] => ({
  id,
  entityType: "note",
  typeLabel: "Note",
  title: id,
  href: `/studio/entities/note/${id}`,
  ...more,
});

describe("a section's own page", () => {
  it("shows its bands, and opens an entry in place", async () => {
    answer = (): SectionPage => ({
      now: NOW,
      bands: [
        {
          id: "due",
          title: "Due",
          empty: "Nothing is due.",
          entries: [
            entry("harbor", {
              due: { label: "Due", day: "2026-11-02", overdue: true },
            }),
          ],
        },
        {
          id: "moved",
          title: "Moved lately",
          empty: "Nothing yet.",
          entries: [],
        },
      ],
      states: {},
      next: null,
    });
    await show("studio:work");
    expect(asked).toEqual(["?id=work&offset=0"]);
    expect(document.querySelector("h1")?.textContent).toBe("Work");
    expect(document.body.textContent).toContain(", overdue");
    expect(
      document.querySelector('[data-section-band="moved"]')?.textContent,
    ).toContain("Nothing yet.");
    await act(async () => link("harbor").click());
    expect(opened).toEqual(["/studio/entities/note/harbor"]);
  });

  it("lists the Library by type, and shows older entries on request", async () => {
    answer = (offset): SectionPage => ({
      now: NOW,
      bands: [
        {
          id: "entries",
          title: "Newest",
          empty: "Nothing here yet.",
          entries: [entry(offset === 0 ? "first" : "second")],
        },
      ],
      states: {},
      next: offset === 0 ? 30 : null,
    });
    await show("studio:library");
    expect(link("Posts").getAttribute("href")).toBe("/studio/entities/post");
    const more = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "Show older entries",
    );
    await act(async () => more?.click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(link("first")).toBeDefined();
    expect(link("second")).toBeDefined();
    expect(document.body.textContent).not.toContain("Show older entries");
  });

  it("maps the section's pages with how they stand and their settings", async () => {
    answer = (): SectionPage => ({
      now: NOW,
      bands: [],
      states: {
        "site-builder:site": { label: "3 changes ahead", tone: "warn" },
      },
      next: null,
    });
    await show("studio:publishing", { "content-pipeline:publishing": 2 });
    const map = document.querySelector('[aria-label="Pages in Publishing"]');
    expect(map?.textContent).toContain("2 need you");
    expect(map?.textContent).toContain("Your public website.");
    expect(map?.textContent).toContain("3 changes ahead");
    await act(async () => link("Dashboard appearance").click());
    expect(opened).toEqual(["studio:appearance"]);
  });

  it("shows in Brain what it learned and the gaps it sees, then its pages", async () => {
    answer = (): SectionPage => ({
      now: NOW,
      bands: [
        {
          id: "learned",
          title: "Learned lately",
          empty: "Nothing yet.",
          entries: [],
        },
        {
          id: "gaps",
          title: "Gaps it sees",
          empty: "It sees no gaps.",
          entries: [],
          lines: [
            {
              id: "weakness-0",
              title: "Little about funding",
              detail: "Two notes mention it.",
              href: "/studio/entities/swot/swot",
            },
          ],
        },
      ],
      states: {},
      next: null,
    });
    await show("studio:brain");
    expect(asked).toEqual(["?id=brain&offset=0"]);
    expect(document.body.textContent).toContain("Two notes mention it.");
    await act(async () => link("Little about funding").click());
    await act(async () => link("Open Chat").click());
    expect(opened).toEqual([
      "/studio/entities/swot/swot",
      "/studio/workspaces/web-chat%3Achat",
    ]);
    expect(link("Skills").getAttribute("href")).toBe("/studio/entities/skill");
  });

  it("offers the next step where nothing is due, waits or is written", async () => {
    const empty = (id: string) => (): SectionPage => ({
      now: NOW,
      bands: [{ id, title: id, empty: "Nothing.", entries: [] }],
      states: {},
      next: null,
    });
    answer = empty("due");
    await show("studio:work");
    expect(link("New task").getAttribute("href")).toBe(
      "/studio/workspaces/action-board%3Aboard#action-create",
    );
    answer = empty("queued");
    await show("studio:publishing");
    expect(link("New posts").getAttribute("href")).toBe(
      "/studio/entities/post?mode=create",
    );
    answer = empty("entries");
    await show("studio:library");
    expect(link("New notes").getAttribute("href")).toBe(
      "/studio/entities/note?mode=create",
    );
    answer = empty("published");
    await show("studio:publishing");
    expect(
      document.querySelector('[data-section-band="published"]')?.textContent,
    ).toBe("publishedNothing.");
  });

  const settings = (): SectionPage => ({
    now: NOW,
    bands: [
      {
        id: "attention",
        title: "Needs attention",
        empty: "Nothing here needs attention.",
        entries: [],
        lines: [
          {
            id: "directory-sync:sync",
            title: "Sync",
            detail: "The repository refused the key.",
            tone: "warn",
            href: "/studio/workspaces/directory-sync:sync",
            page: "directory-sync:sync",
          },
        ],
      },
    ],
    states: {
      "directory-sync:sync": { label: "Needs attention", tone: "warn" },
    },
    next: null,
  });

  it("gathers in Settings what does not work, a connection too", async () => {
    answer = settings;
    connection = {
      management: "owner",
      revision: 1,
      instances: [
        {
          id: "one",
          name: "Shared mailbox",
          identity: "hello@brain.test",
          state: "started",
          status: { text: "Password refused", ok: false },
          values: {},
        },
        {
          id: "two",
          name: "Second mailbox",
          identity: "two@brain.test",
          state: "paused",
          values: {},
        },
      ],
    };
    await show("studio:settings");
    const band = document.querySelector('[data-section-band="attention"]');
    expect(
      [...(band?.querySelectorAll("a") ?? [])].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual([
      "SyncThe repository refused the key.",
      "Shared mailboxPassword refused",
    ]);
    // Said above with its reason, so its line below does not say it again.
    const map = document.querySelector('[aria-label="Pages in Settings"]');
    expect(map?.textContent).toBe("ConnectionsSync");
    await act(async () => link("Shared mailbox").click());
    expect(opened).toEqual(["/studio/workspaces/studio%3Aconnections"]);
  });

  const calm = (): SectionPage => ({
    ...settings(),
    bands: settings().bands.map((band) => ({ ...band, lines: [] })),
  });

  it("says that a connection's state is unknown, never that all is well", async () => {
    answer = calm;
    await show("studio:settings");
    expect(document.body.textContent).toContain("could not be read");
    expect(document.body.textContent).not.toContain("Nothing here needs");
  });

  it("says in Settings that nothing needs attention", async () => {
    answer = calm;
    connection = { management: "owner", revision: 1, instances: [] };
    await show("studio:settings");
    expect(document.body.textContent).toContain(
      "Nothing here needs attention.",
    );
  });

  it("lists every type, the empty ones too, on All types", async () => {
    await show("studio:types");
    expect(asked).toEqual([]);
    expect(
      [...document.querySelectorAll('[aria-label="All types"] a')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["Notes4", "Posts2", "Decks0"]);
  });

  it("says when it could not be read, and keeps the map", async () => {
    answer = (): number => 500;
    await show("studio:publishing");
    expect(document.body.textContent).toContain("Could not load this page.");
    expect(link("Queue")).toBeDefined();
  });
});
