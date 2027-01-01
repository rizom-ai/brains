/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import ProjectHome from "./project-home";
import { ProjectViews } from "./project-views";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioChrome } from "./studio-chrome";
import { untilIdle, untilShown } from "../../test/fixtures/settled";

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

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;
let queries: QueryClient;
let decision: Record<string, unknown>;
/** Who reads a new card on this brain's Board. */
let audience: string;
/** What the project holds. */
let members: Record<string, unknown>[];
/** An answer of the test's own, for one request; the rest are as usual. */
let answer: (request: Request) => Response | Promise<Response> | undefined;

const api = new StudioApi({
  basePath: "/studio",
  fetch: async (input, init): Promise<Response> => {
    const url = new URL(String(input), "http://brain.test");
    const own = await answer(new Request(url, init));
    if (own) return own;
    const path = url.pathname;
    if (path.endsWith("/members") && !path.endsWith("/groups/members"))
      return Response.json({ members: [{ id: "u-mara", name: "Mara" }] });
    if (path.endsWith("/types")) return Response.json(navigation);
    if (path.endsWith("/groups/catalog"))
      return Response.json({
        grouping: navigation.groupings[0],
        values: [],
        total: 0,
      });
    if (path.endsWith("/workspace"))
      return Response.json({
        workspace: {
          id: "action-board:board",
          data: {
            view: {
              title: "Tasks",
              blocks: [],
              primaryAction: {
                actionId: "create",
                label: "New task",
                input: { project: "Harbor", expectedVisibility: audience },
              },
            },
          },
        },
      });
    return Response.json(
      path.endsWith("/groups/members")
        ? {
            kind: "members",
            entities: [decision, ...members],
            total: 1 + members.length,
          }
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
      opens: {
        entityType: "action-item",
        queryKey: "card",
        projectBoard: true,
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
          <StudioChrome contextLabel="Projects" />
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
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    NodeFilter: windowInstance.NodeFilter,
    HTMLFormElement: windowInstance.HTMLFormElement,
    HTMLInputElement: windowInstance.HTMLInputElement,
    FormData: windowInstance.FormData,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    ResizeObserver: windowInstance.ResizeObserver,
    MutationObserver: windowInstance.MutationObserver,
  });
  queries = createStudioQueryClient();
  audience = "shared";
  members = [];
  answer = (): undefined => undefined;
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
  windowInstance.close();
  restoreGlobals();
});

it("swaps New project for a way back without repeating the phone heading", async () => {
  windowInstance.happyDOM.setViewport({ width: 390, height: 844 });
  let target = "";
  const navigate = (href: string): void => {
    target = href;
  };
  await open("", navigate);
  expect(document.querySelectorAll("h1")).toHaveLength(1);
  const action = "[data-studio-phone-action] button";
  document.querySelector<HTMLButtonElement>(action)?.click();
  expect(target).toEndWith("/studio%3Aprojects?new=1");
  for (const query of ["?new=1", "?id=harbor"]) {
    target = "";
    await open(query, navigate);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector(action)).toBeNull();
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Back to Projects"]')
      ?.click();
    expect(target).toEndWith("/studio%3Aprojects");
  }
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
    "Tasks",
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

it("marks Tasks as the current project view on the board", async () => {
  const loaded = await api.fetchNavigation();
  await act(async () =>
    root.render(
      <ProjectViews
        project={{
          id: "harbor",
          title: "Harbor",
          grouping: "projects",
          value: "Harbor",
        }}
        selected="board"
        chat={false}
        workspaces={loaded.workspaces}
        admitted={["action-item", "event"]}
        select={() => undefined}
      />,
    ),
  );
  expect(document.querySelector('nav [aria-current="page"]')?.textContent).toBe(
    "Tasks",
  );
});

describe("a decision on a project's page", () => {
  it("is offered as a card where new cards are shared with the team", async () => {
    const page = await open();
    expect(page).toContain("+ New task");
    expect(page).toContain("Review as task");
  });

  it.each(["restricted", "public"])(
    "is not offered where new cards are %s",
    async (visibility) => {
      audience = visibility;
      const page = await open();
      expect(page).toContain("Use slate");
      expect(page).toContain("+ New task");
      expect(page).not.toContain("Review as task");
    },
  );

  it("is not offered when the decision itself is not shared", async () => {
    decision = row("decision", "Use slate", {
      status: "active",
      visibility: "restricted",
    });
    const page = await open();
    expect(page).toContain("Use slate");
    expect(page).toContain("+ New task");
    expect(page).not.toContain("Review as task");
  });
});

const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No ${label}: ${document.body.textContent}`);
  return found;
};
async function press(label: string): Promise<void> {
  await act(async () => button(label).click());
  await untilIdle(() => queries.isFetching() > 0);
}
const said = (role: "alert" | "status"): string[] =>
  [...document.querySelectorAll(`[role="${role}"]`)]
    .map((one) => one.textContent)
    .filter(Boolean);
const refused = (status: number, error: string): Response =>
  Response.json({ error }, { status });
/** Answers one kind of write when the test says so, and counts them. */
function hold(
  method: string,
  path: string,
): { asked: () => number; reply: (response: Response) => Promise<void> } {
  const waiting: ((response: Response) => void)[] = [];
  answer = (request): Promise<Response> | undefined => {
    if (request.method !== method || !request.url.includes(path))
      return undefined;
    return new Promise((resolve) => waiting.push(resolve));
  };
  return {
    asked: () => waiting.length,
    reply: async (response): Promise<void> => {
      await act(async () => waiting.at(-1)?.(response));
      await untilIdle(() => queries.isFetching() > 0);
    },
  };
}

describe("a new project", () => {
  async function fill(): Promise<void> {
    for (const [name, value] of [
      ["title", "Harbor"],
      ["goal", "Submit"],
      ["value", "Harbor"],
    ] as const) {
      const field = document.querySelector<HTMLInputElement>(
        `input[name="${name}"]`,
      );
      if (!field) throw new Error(`No ${name}`);
      field.value = value;
    }
  }

  it("is asked for once, says why it was refused, and can be tried again", async () => {
    let target = "";
    answer = ({ url }): Response | undefined =>
      url.includes("/groups")
        ? Response.json({ values: [], total: 0 })
        : undefined;
    await open("?new=1", (href) => {
      target = href;
    });
    await fill();
    const creating = hold("POST", "/entities");
    await press("Create project");
    expect(button("Creating…").disabled).toBe(true);
    await creating.reply(refused(409, "taken"));
    expect(said("alert")).toEqual([
      "That grouping value is unavailable. Check the project list or choose a different value.",
    ]);
    expect(button("Create project").disabled).toBe(false);

    await press("Create project");
    expect(said("alert")).toEqual([]);
    expect(target).toBe("");
    await creating.reply(Response.json({ entityId: "harbor", jobId: "1" }));
    expect(creating.asked()).toBe(2);
    expect(target).toContain("id=harbor");
  });
});

describe("a change made from a project", () => {
  it("is one at a time, and says what came of it", async () => {
    await open();
    const changing = hold("POST", "/project-carrier");
    await press("Ask to carry");
    expect(button("Ask to carry").disabled).toBe(true);
    expect(said("status")).toEqual([]);
    await changing.reply(refused(409, "Tomas asked first."));
    expect(said("status")).toEqual(["Tomas asked first."]);
    expect(button("Ask to carry").disabled).toBe(false);

    await press("Ask to carry");
    expect(said("status")).toEqual([]);
    await changing.reply(refused(500, "broken"));
    expect(said("status")).toEqual([
      "Couldn’t confirm the change. Check the latest version before retrying.",
    ]);

    await press("Ask to carry");
    await changing.reply(Response.json({}));
    expect(said("status")).toEqual([
      "You asked to carry this project. An admin will decide.",
    ]);
    expect(changing.asked()).toBe(3);
  });

  it("says what came of it while the project is read again", async () => {
    await open();
    const reading = Promise.withResolvers<Response>();
    answer = ({ method, url }): Response | Promise<Response> | undefined =>
      url.includes("/project-carrier")
        ? Response.json({})
        : method === "GET" && url.includes("type=project")
          ? reading.promise
          : undefined;
    await act(async () => button("Ask to carry").click());
    await untilIdle(() => false);
    expect(said("status")).toEqual([
      "You asked to carry this project. An admin will decide.",
    ]);
    expect(button("Ask to carry").disabled).toBe(true);
    await act(async () =>
      reading.resolve(Response.json({ entities: [brief], total: 1 })),
    );
    await untilIdle(() => queries.isFetching() > 0);
    expect(button("Ask to carry").disabled).toBe(false);
  });
});

describe("the plan of my task", () => {
  const card = row("action-item", "survey", {
    status: "doing",
    assignedTo: ["user:u-mara"],
  });
  const stored = (updated: unknown): Response =>
    Response.json({ entity: { ...card, updated, body: "" } });
  beforeEach(async () => {
    members = [card];
    await open();
  });

  it("is saved once", async () => {
    const reading = hold("GET", "id=survey");
    await press("Save task plan");
    expect(said("status")).toEqual(["Checking task…"]);
    expect(button("Save task plan").disabled).toBe(true);
    const saving = hold("POST", "/workspace");
    await reading.reply(stored(card["updated"]));
    expect(saving.asked()).toBe(1);
    expect(said("status")).toEqual(["Checking task…"]);
    await saving.reply(Response.json({ result: {} }));
    expect(said("status")).toEqual(["Plan saved."]);
    expect(button("Save task plan").disabled).toBe(true);
    // Nothing in the plan had changed, so the same card is still planned here.
    await untilShown(
      () => !button("Save task plan").disabled,
      "the plan to be open again",
    );
    expect(said("status")).toEqual(["Plan saved."]);
  });

  it("is not sent again when the save may have landed", async () => {
    const reading = hold("GET", "id=survey");
    await press("Save task plan");
    const saving = hold("POST", "/workspace");
    await reading.reply(stored(card["updated"]));
    await saving.reply(refused(500, "lost"));
    expect(said("alert")).toEqual([
      "Could not confirm this plan. Refresh and check the task, shared links and dependencies.",
    ]);
    expect(button("Save task plan").disabled).toBe(true);
  });

  it("is not saved over a task that changed", async () => {
    const reading = hold("GET", "id=survey");
    await press("Save task plan");
    const saving = hold("POST", "/workspace");
    await reading.reply(stored("2026-12-02T00:00:00.000Z"));
    expect(saving.asked()).toBe(0);
    expect(said("alert")).toEqual([
      "Task changed. Refresh the project before saving.",
    ]);
    expect(button("Save task plan").disabled).toBe(true);
  });
});

describe("a suggested addition to the brief", () => {
  const latest = (updated: unknown): Response =>
    Response.json({ entity: { ...brief, updated, body: "Before" } });
  const addition = (): HTMLTextAreaElement => {
    const field = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Suggested addition"]',
    );
    if (!field) throw new Error("No addition");
    return field;
  };
  async function review(): Promise<void> {
    const reading = hold("GET", "id=harbor");
    await press("Suggest brief update");
    expect(said("status")).toEqual(["Checking the brief…"]);
    expect(button("Suggest brief update").disabled).toBe(true);
    await reading.reply(latest(brief["updated"]));
    expect(said("status")).toEqual([]);
    expect(addition().disabled).toBe(false);
    const checked = [
      ...document.querySelectorAll<HTMLInputElement>("input[required]"),
    ].find((one) => one.type === "checkbox");
    if (checked) checked.checked = true;
  }
  beforeEach(async () => {
    await open();
  });

  it("is appended once, and put away", async () => {
    await review();
    const saving = hold("PUT", "/entities");
    await press("Append to brief");
    expect(said("status")).toEqual(["Saving…"]);
    expect(button("Close").disabled).toBe(true);
    expect(addition().disabled).toBe(true);
    await saving.reply(Response.json({ entityId: "harbor", jobId: "1" }));
    expect(saving.asked()).toBe(1);
    expect(said("status")).toEqual(["Appended to brief."]);
    expect(button("Append to brief").disabled).toBe(true);
    expect(addition().disabled).toBe(true);
    await press("Close");
    expect(said("status")).toEqual([]);
    expect(button("Suggest brief update").disabled).toBe(false);
  });

  it("stays, but is not sent again, when the save may have landed", async () => {
    await review();
    const text = addition().value;
    const saving = hold("PUT", "/entities");
    await press("Append to brief");
    await saving.reply(refused(500, "lost"));
    expect(said("alert")).toEqual([
      "Could not confirm the save. Check the latest brief before trying again. Your draft remains here.",
    ]);
    expect(addition().value).toBe(text);
    expect(addition().disabled).toBe(true);
    expect(button("Append to brief").disabled).toBe(true);
    expect(button("Close").disabled).toBe(false);
  });

  it.each([
    [
      latest("2026-12-02T00:00:00.000Z"),
      "Refresh the project before reviewing.",
    ],
    [refused(500, "broken"), "Could not open the latest brief."],
  ])(
    "is not offered over a brief that is not the one shown, and can be asked for again",
    async (reply, text) => {
      const reading = hold("GET", "id=harbor");
      await press("Suggest brief update");
      await reading.reply(reply);
      expect(said("alert")).toEqual([text]);
      await review();
    },
  );
});

describe("the projects as a board", () => {
  it("puts each project under how far it is, with who carries it and its next step", async () => {
    const went: string[] = [];
    const listed = [
      row("project", "harbor", {
        grouping: "projects",
        value: "Harbor",
        phase: "active",
        carrier: ["user:u-mara"],
      }),
      row("project", "reading-room", {
        grouping: "projects",
        value: "Reading room",
        phase: "planned",
      }),
    ];
    answer = (request): Response | undefined =>
      new URL(request.url).searchParams.get("type") === "project"
        ? Response.json({ entities: listed, total: listed.length })
        : undefined;
    await open("?view=board", (href) => went.push(href));
    const column = (phase: string): string =>
      document.querySelector(`[data-project-phase="${phase}"]`)?.textContent ??
      "";
    expect(column("planned")).toContain("Planned · 1");
    expect(column("planned")).toContain("Without a carrier");
    expect(column("active")).toContain("harbor");
    expect(column("active")).toContain("Carried by Mara");
    expect(column("completed")).toContain("None.");

    const list = [...document.querySelectorAll("button")].find(
      ({ textContent }) => textContent === "List",
    );
    expect(list?.getAttribute("aria-pressed")).toBe("false");
    await act(async () => list?.click());
    expect(went).toEqual(["/studio/workspaces/studio%3Aprojects"]);
  });
});
