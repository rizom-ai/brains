/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import ProjectHome from "./project-home";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { untilIdle } from "../../test/fixtures/settled";

const row = (
  entityType: string,
  id: string,
  frontmatter: Record<string, unknown>,
): Record<string, unknown> => ({
  entityType,
  id,
  contentHash: `${id}-1`,
  frontmatter: { title: id, visibility: "shared", ...frontmatter },
  displayTitle: id,
  updated: "2026-12-01T00:00:00.000Z",
});
const brief = row("project", "harbor", {
  grouping: "projects",
  value: "Harbor",
  phase: "active",
  goal: "Submit",
});

let restoreGlobals: RestoreGlobals;
let root: Root;
let queries: QueryClient;
let decision: Record<string, unknown>;
/** Who reads a new card on this brain's Board. */
let audience: string;

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (input): Promise<Response> => {
    const path = new URL(String(input), "http://brain.test").pathname;
    if (path.endsWith("/members") && !path.endsWith("/groups/members"))
      return Response.json({ members: [{ id: "u-mara", name: "Mara" }] });
    if (path.endsWith("/types")) return Response.json(navigation);
    if (path.endsWith("/workspace"))
      return Response.json({
        workspace: {
          id: "action-board:board",
          data: {
            view: {
              title: "Board",
              blocks: [],
              primaryAction: {
                actionId: "create",
                label: "New card",
                input: { project: "Harbor", expectedVisibility: audience },
              },
            },
          },
        },
      });
    return Response.json(
      path.endsWith("/groups/members")
        ? { kind: "members", entities: [decision], total: 1 }
        : { entities: [brief], total: 1 },
    );
  },
});

const capabilities = { canRead: true, canCreate: true, canUpdate: true };
const navigation = {
  types: [
    { entityType: "project", capabilities },
    { entityType: "action-item", capabilities },
  ],
  groupings: [
    {
      key: "projects",
      field: "projects",
      label: "Projects",
      types: ["action-item", "event"],
    },
  ],
  projectGrouping: "projects",
  workspaces: [
    {
      id: "action-board:board",
      urlQuery: true,
      lifecycle: {
        entityType: "action-item",
        libraryViews: { version: 1, board: true, projectBoard: true },
      },
    },
    {
      id: "third-party:dates",
      urlQuery: true,
      opens: { entityType: "event", queryKey: "event", projectCalendar: true },
    },
  ],
};

async function open(
  search = "?id=harbor",
  navigate: (href: string) => void = () => undefined,
): Promise<string> {
  const loaded = await api.fetchNavigation();
  await act(async () =>
    root.render(
      <QueryClientProvider client={queries}>
        <StudioApiProvider api={api}>
          <ProjectHome
            chat={undefined}
            navigation={loaded}
            search={search}
            navigate={navigate}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await untilIdle(() => queries.isFetching() > 0);
  return document.body.textContent;
}

beforeEach(() => {
  const windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    NodeFilter: windowInstance.NodeFilter,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    ResizeObserver: windowInstance.ResizeObserver,
    MutationObserver: windowInstance.MutationObserver,
  });
  queries = createStudioQueryClient();
  audience = "shared";
  decision = row("decision", "Use slate", { status: "active" });
  const container = document.createElement("div");
  container.setAttribute("data-studio-root", "");
  container.setAttribute("data-studio-principal-id", "u-mara");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  restoreGlobals();
});

it("offers only admitted project perspectives and never opens a global page for a missing slot", async () => {
  let target = "";
  await open("?id=harbor", (href) => {
    target = href;
  });
  const tabs = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      'nav[aria-label="Project views"] button',
    ),
  );
  expect(tabs.map((t) => t.textContent)).toEqual([
    "Overview",
    "Knowledge",
    "Board",
    "Calendar",
  ]);
  tabs.at(-1)?.click();
  expect(target).toContain("third-party%3Adates");
  expect(target).toContain("projectScope=harbor");
  tabs.at(-2)?.click();
  expect(target).toContain("project=Harbor");
  expect(target).toContain("projectKey=projects");
  expect(await open("?id=harbor&view=conversation")).toContain(
    "This project view is unavailable",
  );
});

describe("a decision on a project's page", () => {
  it("is offered as a card where new cards are shared with the team", async () => {
    const page = await open();
    expect(page).toContain("+ New card");
    expect(page).toContain("Review as card");
  });

  it.each(["restricted", "public"])(
    "is not offered where new cards are %s",
    async (visibility) => {
      audience = visibility;
      const page = await open();
      expect(page).toContain("Use slate");
      expect(page).toContain("+ New card");
      expect(page).not.toContain("Review as card");
    },
  );

  it("is not offered when the decision itself is not shared", async () => {
    decision = row("decision", "Use slate", {
      status: "active",
      visibility: "restricted",
    });
    const page = await open();
    expect(page).toContain("Use slate");
    expect(page).toContain("+ New card");
    expect(page).not.toContain("Review as card");
  });
});
