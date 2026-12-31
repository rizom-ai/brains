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
];

async function show(id: string, badges = {}): Promise<void> {
  const workspace = workspaces.find((entry) => entry.id === id);
  if (!workspace) throw new Error(`Missing ${id}`);
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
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

  it("shows Brain from the menu alone, without asking the server", async () => {
    await show("studio:brain");
    expect(asked).toEqual([]);
    expect(link("Skills").getAttribute("href")).toBe("/studio/entities/skill");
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
    expect(document.body.textContent).toContain("could not be read");
    expect(link("Queue")).toBeDefined();
  });
});
