/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  createMemoryHistory,
  type RouterHistory,
} from "@tanstack/react-router";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement, type RefObject } from "react";
import { createRoot, type Root } from "react-dom/client";
import type {
  StudioTypeCapabilities,
  StudioWorkspaceInfo,
  TypeSchema,
} from "./api";
import type { StudioWorkspaceQuery } from "./queries";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import { consumeStudioCreatePrefill } from "./create-prefill";
import type { WorkspaceQueryState } from "./use-studio-data";
import {
  useStudioNavigationActions,
  type PendingOpenState,
  type StudioNavigationActions,
  type StudioNavigationActionsInput,
} from "./use-studio-navigation-actions";

const capabilities: StudioTypeCapabilities = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canDelete: false,
  canExtract: false,
  canPublish: false,
  canAssist: false,
};

const noteSchema: TypeSchema = {
  entityType: "note",
  format: "frontmatter",
  isSingleton: false,
  hasBody: true,
  fields: [],
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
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

interface Harness {
  history: RouterHistory;
  pendingOpen: RefObject<PendingOpenState | null>;
  workspaceQueries: Record<string, WorkspaceQueryState>;
  actions: () => StudioNavigationActions;
}

async function renderActions(
  overrides: Partial<StudioNavigationActionsInput> = {},
  initialPath = "/studio/entities/note",
): Promise<Harness> {
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const pendingOpen: RefObject<PendingOpenState | null> = { current: null };
  const harness: Harness = {
    history,
    pendingOpen,
    workspaceQueries: {},
    actions: () => {
      throw new Error("hook did not render");
    },
  };
  let latest: StudioNavigationActions | undefined;
  function Probe(): ReactElement | null {
    latest = useStudioNavigationActions({
      history,
      studioBasePath: "/studio",
      routeSearch: "",
      entityType: "note",
      collectionType: "note",
      entityCollectionQuery: studioCollectionQuerySchema.parse({}),
      groupReturnPath: undefined,
      workspaces: [],
      schema: noteSchema,
      activeCapabilities: capabilities,
      pendingOpenState: pendingOpen,
      setWorkspaceQueries: (update) => {
        harness.workspaceQueries =
          typeof update === "function"
            ? update(harness.workspaceQueries)
            : update;
      },
      ...overrides,
    });
    return null;
  }
  await act(async () => {
    root.render(createElement(Probe));
  });
  harness.actions = (): StudioNavigationActions => {
    if (!latest) throw new Error("hook did not render");
    return latest;
  };
  return harness;
}

describe("useStudioNavigationActions", () => {
  it("returns a deep-linked editor to its exact filtered grouping", async () => {
    const groupReturnPath =
      "/studio/groups/clients?value=%20Acme%20&type=note&q=brief&offset=50";
    const harness = await renderActions(
      { groupReturnPath },
      "/studio/entities/note/n1",
    );
    await act(async () => harness.actions().backToList());
    expect(harness.history.location.href).toBe(groupReturnPath);
  });
  it("routes rail selections to collection and workspace paths", async () => {
    const harness = await renderActions();

    await act(async () => harness.actions().selectEntityType("post"));
    expect(harness.history.location.pathname).toBe("/studio/entities/post");

    await act(async () => harness.actions().selectWorkspace("inbox"));
    expect(harness.history.location.pathname).toBe("/studio/workspaces/inbox");
  });

  it("changes the page and folder through the collection search", async () => {
    const harness = await renderActions();

    await act(async () => harness.actions().changeEntityPage(20));
    expect(harness.history.location.pathname).toBe("/studio/entities/note");
    expect(harness.history.location.search).toContain("offset=20");

    await act(async () => harness.actions().selectFolder(["archive"]));
    expect(harness.history.location.search).toContain("archive");
    // A folder change resets paging; the default offset is omitted from the search.
    expect(harness.history.location.search).not.toContain("offset=");
  });

  it("starts a creation only when the type allows it", async () => {
    const blocked = await renderActions({
      activeCapabilities: { ...capabilities, canCreate: false },
    });
    await act(async () => blocked.actions().startCreate());
    expect(blocked.history.location.search).toBe("");

    await act(async () => root.unmount());
    root = createRoot(document.body);
    const allowed = await renderActions();
    await act(async () => allowed.actions().startCreate());
    expect(allowed.history.location.search).toContain("mode=create");
    expect(allowed.history.location.state).toMatchObject({
      studioCollectionPath: expect.stringContaining("/studio/entities/note"),
    });
  });

  it("starts a creation from a starter by naming it in the route", async () => {
    const harness = await renderActions();
    await act(async () => harness.actions().startCreate("quiz"));
    const search = new URLSearchParams(harness.history.location.search);
    expect(search.get("mode")).toBe("create");
    expect(search.get("starter")).toBe("quiz");
  });

  it("opens a workspace entity and records the pending open for the opener", async () => {
    const harness = await renderActions();

    await act(async () => harness.actions().openWorkspaceEntity("post", "p1"));

    expect(harness.history.location.pathname).toBe("/studio/entities/post/p1");
    expect(harness.history.location.state).toMatchObject({
      studioCollectionPath: "/studio/entities/post",
    });
    expect(harness.pendingOpen.current).toEqual({
      pathname: "/studio/entities/post/p1",
      save: { kind: "idle" },
    });
  });

  it("falls back to replacing the collection path when there is nothing to go back to", async () => {
    const harness = await renderActions({}, "/studio/entities/note/n1");

    await act(async () => harness.actions().backToList());

    expect(harness.history.location.pathname).toBe("/studio/entities/note");
    expect(harness.history.length).toBe(1);
  });

  it("keeps a contained entry's collection on its container", async () => {
    const harness = await renderActions(
      { entityType: "memo", collectionType: "note" },
      "/studio/entities/memo/n1%3As1",
    );

    await act(async () => harness.actions().backToList());
    expect(harness.history.location.pathname).toBe("/studio/entities/note");

    await act(async () => harness.actions().selectFolder(["n1"]));
    expect(harness.history.location.pathname).toBe("/studio/entities/note");

    await act(async () => harness.actions().changeEntityPage(50));
    expect(harness.history.location.pathname).toBe("/studio/entities/note");
  });

  const inbox: StudioWorkspaceInfo = {
    id: "unified-inbox:inbox",
    pluginId: "unified-inbox",
    label: "Inbox",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 1,
    permission: "admin",
    section: "home",
    entityTypes: [],
    urlQuery: true,
  };
  const inboxPath = "/studio/workspaces/unified-inbox%3Ainbox";
  it("keeps project scope in both the request and link when a Calendar tab replaces its query", async () => {
    const calendar = {
      ...inbox,
      id: "events",
      opens: {
        entityType: "event",
        queryKey: "event",
        projectCalendar: true as const,
      },
    };
    const path = "/studio/workspaces/events";
    const h = await renderActions(
      {
        workspaces: [calendar],
        routeSearch: "?projectScope=river&month=2026-12",
      },
      path,
    );
    window.history.replaceState(null, "", path);
    await act(async () =>
      h
        .actions()
        .changeWorkspaceQuery(calendar.id, { view: "list" }, { view: "list" }),
    );
    expect(h.workspaceQueries["events"]?.query).toEqual({
      projectScope: "river",
      view: "list",
    });
    expect(h.history.location.search).toContain("projectScope=river");
  });
  const high = { urgency: "high" };
  const selected = { ...high, selected: "email:notes" };

  it("gives an Inbox item one Back step above the filtered list, not one per filter or row", async () => {
    const { history, actions } = await renderActions({ workspaces: [inbox] });
    history.push(inboxPath);
    window.history.replaceState(null, "", inboxPath);
    const change = async (query: StudioWorkspaceQuery): Promise<void> => {
      await act(async () =>
        actions().changeWorkspaceQuery(inbox.id, query, query),
      );
    };
    await change(high);
    expect(history.length).toBe(2);
    await change(selected);
    expect(history.length).toBe(3);
    await change({ ...selected, selected: "email:second" });
    expect(history.length).toBe(3);
    history.back();
    expect(history.location.href).toBe(`${inboxPath}?urgency=high`);
    history.forward();
    expect(history.location.search).toContain("selected=email%3Asecond");
    await change(high);
    expect(history.location.href).toBe(`${inboxPath}?urgency=high`);
    history.back();
    expect(history.location.href).toBe("/studio/entities/note");
  });

  it("closes a card back to the Board it was opened from, in one Back step", async () => {
    const board: StudioWorkspaceInfo = {
      ...inbox,
      id: "tasks:board",
      section: "library",
      opens: { entityType: "task", queryKey: "card", projectBoard: true },
    };
    const path = "/studio/workspaces/tasks%3Aboard";
    const inHarbor = {
      project: "Harbor",
      projectKey: "projects",
      projectScope: "harbor",
    };
    const { history, actions } = await renderActions({ workspaces: [board] });
    history.push(
      `${path}?project=Harbor&projectKey=projects&projectScope=harbor`,
    );
    window.history.replaceState(null, "", path);
    const change = async (query: StudioWorkspaceQuery): Promise<void> => {
      await act(async () =>
        actions().changeWorkspaceQuery(board.id, query, query),
      );
    };
    await change({ ...inHarbor, card: "one" });
    await change({ ...inHarbor, card: "two" });
    expect(history.length).toBe(3);
    expect(history.location.search).toContain("card=two");
    history.back();
    expect(history.location.search).not.toContain("card");
    expect(history.location.search).toContain("projectScope=harbor");
    history.forward();
    await change(inHarbor);
    expect(history.location.search).not.toContain("card");
    expect(history.location.pathname).toBe(path);
    history.back();
    expect(history.location.href).toBe("/studio/entities/note");
  });

  it("closes a deep-linked Inbox item in place, without leaving Studio", async () => {
    const { history, actions } = await renderActions({ workspaces: [inbox] });
    history.push(`${inboxPath}?selected=email%3Anotes&urgency=high`);
    window.history.replaceState(null, "", inboxPath);
    await act(async () => actions().changeWorkspaceQuery(inbox.id, high, high));
    expect(history.location.href).toBe(`${inboxPath}?urgency=high`);
    expect(history.length).toBe(2);
  });

  it("follows a filter on a page opened from a link with a plain colon", async () => {
    const { history, actions } = await renderActions({ workspaces: [inbox] });
    history.push("/studio/workspaces/unified-inbox:inbox");
    window.history.replaceState(null, "", history.location.pathname);
    await act(async () => actions().changeWorkspaceQuery(inbox.id, high, high));
    expect(history.location.href).toBe(`${inboxPath}?urgency=high`);
  });

  it("stores a workspace query without a url search for a workspace it does not know", async () => {
    const harness = await renderActions();

    await act(async () =>
      harness.actions().changeWorkspaceQuery("inbox", { tab: "all" }),
    );

    expect(harness.workspaceQueries).toEqual({
      inbox: { query: { tab: "all" } },
    });
  });

  it("opens the new entry editor from a workspace without saving", async () => {
    const harness = await renderActions();
    await act(async () =>
      harness.actions().openWorkspaceLaunch({
        target: "create-entry",
        entityType: "social-post",
      }),
    );
    expect(harness.history.location.href).toBe(
      "/studio/entities/social-post?mode=create",
    );
  });

  it("routes launch intents to their workspaces", async () => {
    const harness = await renderActions();

    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "site" }),
    );

    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/site-builder:site",
    );

    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "traffic" }),
    );

    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/analytics:traffic",
    );

    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "board" }),
    );

    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/action-board:board",
    );
  });

  it("starts Inbox notes as Restricted without putting content in the URL", async () => {
    const harness = await renderActions();
    await act(async () =>
      harness.actions().openWorkspaceLaunch({
        target: "inbox-capture-note",
        entityType: "mail-item",
        entityId: "mail-1",
        title: "Private subject",
        summary: "Private summary",
      }),
    );
    expect(harness.history.location.search).toBe("?mode=create");
    const state = harness.history.location.state;
    expect(JSON.stringify(state)).not.toContain("Private");
    expect(consumeStudioCreatePrefill(state, "note", () => {})).toMatchObject({
      visibility: "restricted",
      body: "Private summary",
    });
    expect(consumeStudioCreatePrefill(state, "note", () => {})).toBeUndefined();
  });

  it("opens the Board to track an Inbox item as a card", async () => {
    const harness = await renderActions();

    await act(async () =>
      harness.actions().openWorkspaceLaunch({
        target: "inbox-track-action-item",
        sourceId: "mail-items",
        title: "Time-sensitive request",
        summary: "A routing summary.",
        entityType: "mail-item",
        entityId: "mail-1",
      }),
    );

    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/action-board:board",
    );
    expect(
      Object.fromEntries(new URLSearchParams(harness.history.location.search)),
    ).toEqual({
      trackSource: "mail-items",
      trackType: "mail-item",
      trackId: "mail-1",
    });
  });

  it("opens the Board with the exact project filter and clears it on an ordinary launch", async () => {
    const harness = await renderActions();
    const project = "Harbor & Fair + #2";
    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "board", project }),
    );
    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/action-board:board",
    );
    expect(
      new URLSearchParams(harness.history.location.search).get("project"),
    ).toBe(project);
    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "board" }),
    );
    expect(harness.history.location.search).toBe("");
  });

  it("returns to the project by exact value instead of a matching title", async () => {
    const harness = await renderActions();
    const value = "A + B & C";
    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "project", value }),
    );
    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/studio:projects",
    );
    expect(
      new URLSearchParams(harness.history.location.search).get("value"),
    ).toBe(value);
  });

  it("opens Memory on the channel and the entry a launch names", async () => {
    const harness = await renderActions();

    await act(async () =>
      harness.actions().openWorkspaceLaunch({
        target: "memory",
        channel: "discord:guild:product",
        selected: "product-decision-42-1",
      }),
    );

    expect(decodeURIComponent(harness.history.location.pathname)).toBe(
      "/studio/workspaces/conversation-memory:memory",
    );
    const search = new URLSearchParams(harness.history.location.search);
    expect(search.get("channel")).toBe("discord:guild:product");
    expect(search.get("selected")).toBe("product-decision-42-1");

    await act(async () =>
      harness.actions().openWorkspaceLaunch({ target: "memory" }),
    );
    expect(harness.history.location.search).toBe("");
  });
});
