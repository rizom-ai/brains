/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  type RouterHistory,
} from "@tanstack/react-router";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement, type RefObject } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  StudioApi,
  type EntityDetail,
  type EntityTypeInfo,
  type StudioTypeCapabilities,
} from "./api";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import {
  editorWorkflowReducer,
  hasUnsavedEditorChanges,
  initialEditorWorkflowState,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import { studioKeys } from "./queries";
import { createStudioQueryClient } from "./query-client";
import type { MobileEditorPane } from "./app-view";
import {
  useEntityOpener,
  type EntityOpener,
  type EntityOpenerInput,
} from "./use-entity-opener";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { watchRequests } from "../../test/fixtures/settled";

const { watch, held, settle } = watchRequests();

const capabilities: StudioTypeCapabilities = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canDelete: false,
  canExtract: false,
  canPublish: false,
  canAssist: false,
};

const noteType: EntityTypeInfo = {
  entityType: "note",
  classification: "content",
  label: "Notes",
  singularLabel: "Note",
  isSingleton: false,
  hasBody: true,
  count: 1,
  capabilities,
  hierarchy: { kind: "folder", nested: true },
};

function entity(id: string): EntityDetail {
  return {
    id,
    entityType: "note",
    frontmatter: { title: id },
    updated: "2026-09-18T00:00:00.000Z",
    created: "2026-09-18T00:00:00.000Z",
    body: `# ${id}`,
    contentHash: `hash-${id}`,
  };
}

interface Transport {
  api: StudioApi;
  entityFetches: string[];
  schemaFetches: string[];
  /** Hold an entity response until released. */
  hold: (id: string) => Deferred;
}

it("opens a missing singleton as a clean creation draft through the route lifecycle", async () => {
  const transport = createTransport();
  const harness = createHarness(transport, "/studio/grouping-definitions");
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname.endsWith("/schema"))
        return Response.json({
          entityType: "grouping-definitions",
          format: "frontmatter",
          isSingleton: true,
          hasBody: false,
          fields: [
            {
              name: "groupings",
              label: "Groupings",
              widget: "object",
              default: {},
            },
          ],
        });
      if (url.pathname.endsWith("/hierarchy"))
        return Response.json({ entities: [], folders: [], total: 0 });
      return Response.json({}, { status: 404 });
    }),
  });
  await harness.render({
    api,
    entityType: "grouping-definitions",
    routeTarget: { kind: "collection", entityType: "grouping-definitions" },
  });
  const state = harness.dispatches.reduce(
    editorWorkflowReducer,
    initialEditorWorkflowState,
  );
  expect(state.mode.kind).toBe("create");
  expect(state.draft).toEqual({ groupings: {} });
  expect(hasUnsavedEditorChanges(state)).toBe(false);
});

it("starts a new entry in the open folder only when its type nests", async () => {
  const inFolder = `?prefix=${encodeURIComponent(JSON.stringify(["a"]))}`;
  const created = async (nested: boolean): Promise<unknown> => {
    const harness = createHarness(createTransport(), "/studio/entities/memo");
    await harness.render({
      createMode: true,
      entityType: "memo",
      routeTarget: { kind: "collection", entityType: "memo" },
      routeSearch: inFolder,
      activeType: {
        ...noteType,
        entityType: "memo",
        hierarchy: { kind: "folder", nested },
      },
    });
    const state = harness.dispatches.reduce(
      editorWorkflowReducer,
      initialEditorWorkflowState,
    );
    return state.mode.kind === "create" ? state.mode.prefix : undefined;
  };

  expect(await created(false)).toBeNull();
  expect(await created(true)).toEqual(["a"]);
});

it("starts a new entry from the starter its route names, filed under the starter's title", async () => {
  const formType: EntityTypeInfo = {
    ...noteType,
    entityType: "form",
    hasBody: false,
    hierarchy: { kind: "folder", nested: false },
    starters: [
      {
        id: "quiz",
        label: "Quiz — scored questions with results",
        description: "Two scored questions.",
        fields: { title: "Quick quiz", target: "quiz-result" },
      },
    ],
  };
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname.endsWith("/schema"))
        return Response.json({
          entityType: "form",
          format: "frontmatter",
          isSingleton: false,
          hasBody: false,
          fields: [
            { name: "title", label: "Title", widget: "text", required: true },
            { name: "target", label: "Target", widget: "text", required: true },
            {
              name: "visibility",
              label: "Visibility",
              widget: "select",
              required: true,
              default: "public",
              options: ["public"],
            },
          ],
        });
      return Response.json({}, { status: 404 });
    }),
  });
  const started = async (routeSearch: string): Promise<unknown> => {
    const harness = createHarness(createTransport(), "/studio/entities/form");
    await harness.render({
      api,
      createMode: true,
      entityType: "form",
      routeTarget: { kind: "collection", entityType: "form" },
      routeSearch,
      activeType: formType,
    });
    return harness.dispatches.reduce(
      editorWorkflowReducer,
      initialEditorWorkflowState,
    );
  };

  expect(await started("?mode=create&starter=quiz")).toMatchObject({
    mode: { kind: "create", segment: "quick-quiz", segmentFollowsTitle: true },
    draft: { title: "Quick quiz", target: "quiz-result", visibility: "public" },
    body: "",
  });
  // A starter nobody offers, or none, opens an empty editor as before.
  for (const search of ["?mode=create&starter=gone", "?mode=create"])
    expect(await started(search)).toMatchObject({
      mode: { kind: "create", segment: "" },
      draft: { visibility: "public" },
    });
});

describe("a new entry", () => {
  const started = async (
    schema: Record<string, unknown>,
    overrides: Partial<EntityOpenerInput> = {},
  ): Promise<{
    state: EditorWorkflowState;
    error: string | null;
  }> => {
    const harness = createHarness(createTransport(), "/studio/entities/memo");
    await harness.render({
      api: new StudioApi({
        basePath: "/studio",
        fetch: watch(async (input): Promise<Response> => {
          const url = new URL(String(input), "http://brain.test");
          return url.pathname.endsWith("/schema")
            ? Response.json({
                entityType: "memo",
                format: "frontmatter",
                isSingleton: false,
                hasBody: true,
                fields: [{ name: "title", label: "Title", widget: "string" }],
                ...schema,
              })
            : Response.json({}, { status: 404 });
        }),
      }),
      createMode: true,
      entityType: "memo",
      routeTarget: { kind: "collection", entityType: "memo" },
      activeType: { ...noteType, entityType: "memo" },
      ...overrides,
    });
    return {
      state: harness.dispatches.reduce(
        editorWorkflowReducer,
        initialEditorWorkflowState,
      ),
      error: harness.opener().loadError,
    };
  };

  it("opens with the body its type starts from, which is nothing unsaved", async () => {
    const { state } = await started({
      bodyTemplate: "## Context\n\n## Result\n",
    });
    expect(state.body).toBe("## Context\n\n## Result\n");
    expect(hasUnsavedEditorChanges(state)).toBe(false);
  });

  it("asks for no file name where its fields give it its address", async () => {
    const named = await started({});
    expect(named.state.mode).toMatchObject({ kind: "create", prefix: null });
    const { state } = await started({ addressedByFields: true });
    expect(state.mode.kind).toBe("create");
    expect(state.mode).not.toHaveProperty("segment");
  });

  it("does not open for a type that is made elsewhere", async () => {
    const { state, error } = await started(
      {},
      {
        activeType: {
          ...noteType,
          entityType: "memo",
          createdElsewhere: true,
        },
      },
    );
    expect(state.mode.kind).toBe("browse");
    expect(error).toBe("Creating memo is not allowed.");
  });
});

function createTransport(schemaGate?: Deferred): Transport {
  const entityFetches: string[] = [];
  const schemaFetches: string[] = [];
  const holds = new Map<string, Deferred>();
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname.endsWith("/schema")) {
        schemaFetches.push(url.searchParams.get("id") ?? "type");
        if (schemaGate) await held(schemaGate.promise);
        return Response.json({
          entityType: "note",
          format: "frontmatter",
          isSingleton: false,
          hasBody: true,
          fields: [],
        });
      }
      if (url.pathname.endsWith("/entities")) {
        const id = url.searchParams.get("id") ?? "";
        entityFetches.push(id);
        if (id === "withdrawn" || id === "unreachable")
          return Response.json(
            { error: "Unavailable" },
            { status: id === "withdrawn" ? 404 : 503 },
          );
        const gate = holds.get(id);
        if (gate) await held(gate.promise);
        return Response.json({ entity: entity(id) });
      }
      return Response.json({}, { status: 404 });
    }),
  });
  return {
    api,
    entityFetches,
    schemaFetches,
    hold: (id): Deferred => {
      const gate = deferred();
      holds.set(id, gate);
      return gate;
    },
  };
}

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
  dispatches: EditorWorkflowAction[];
  render: (overrides?: Partial<EntityOpenerInput>) => Promise<void>;
  opener: () => EntityOpener;
}

function createHarness(transport: Transport, initialPath: string): Harness {
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const dispatches: EditorWorkflowAction[] = [];
  const preferredMobilePane: RefObject<MobileEditorPane | null> = {
    current: null,
  };
  const client = createStudioQueryClient();
  let latest: EntityOpener | undefined;
  const baseInput = (): EntityOpenerInput => ({
    api: transport.api,
    queryClient: client,
    history,
    studioBasePath: "/studio",
    routeTarget: { kind: "collection", entityType: "note" },
    routePathname: history.location.pathname,
    routeSearch: "",
    currentStudioPathname: history.location.pathname,
    createMode: false,
    entityType: "note",
    collectionType: "note",
    activeType: noteType,
    entityCollectionQuery: studioCollectionQuerySchema.parse({}),
    preferredMobilePane,
    dispatchEditor: (action): void => {
      dispatches.push(action);
    },
    setMobilePane: () => undefined,
  });
  let input = baseInput();
  // One component for every render, as the page keeps its own.
  function Probe(): ReactElement | null {
    latest = useEntityOpener(input);
    return null;
  }
  return {
    history,
    dispatches,
    render: async (overrides = {}): Promise<void> => {
      input = { ...baseInput(), ...overrides };
      await act(async () => {
        root.render(
          createElement(QueryClientProvider, { client }, createElement(Probe)),
        );
      });
      await settle();
    },
    opener: (): EntityOpener => {
      if (!latest) throw new Error("hook did not render");
      return latest;
    },
  };
}

function openedIds(dispatches: EditorWorkflowAction[]): string[] {
  return dispatches.flatMap((action) =>
    action.type === "documentOpened" ? [action.document.entity.id] : [],
  );
}

describe("useEntityOpener", () => {
  it("withdraws denied entries and their count from cached results, but not on a temporary failure", async () => {
    for (const id of ["withdrawn", "unreachable"]) {
      const client = createStudioQueryClient();
      const page = studioKeys.entityPage(
        "note",
        studioCollectionQuerySchema.parse({}),
      );
      const keep = { id: "other" };
      const initial = { entities: [keep, { id }], total: 2 };
      client.setQueryData(page, initial);
      const harness = createHarness(
        createTransport(),
        `/studio/entities/note/${id}`,
      );
      await harness.render({
        queryClient: client,
        routeTarget: { kind: "entity", entityType: "note", id },
      });
      expect(harness.opener().loadError).not.toBeNull();
      expect(client.getQueryData(page)).toEqual(
        id === "withdrawn" ? { entities: [keep], total: 1 } : initial,
      );
      client.clear();
    }
  });

  it("opens the route's entity into the editor", async () => {
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note/n1");

    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n1" },
    });

    expect(transport.entityFetches).toEqual(["n1"]);
    expect(openedIds(harness.dispatches)).toEqual(["n1"]);
    expect(harness.opener().loadError).toBeNull();
  });

  it("reuses only a signed-in reader's common note layout, not entries, creation defaults or individual fields", async () => {
    const shell = document.createElement("div");
    shell.dataset["studioRoot"] = "";
    shell.dataset["studioPrincipalId"] = "first";
    document.body.append(shell);
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note/n1");
    const open = (fieldsPerEntry = false): Promise<void> =>
      harness.render({
        routeTarget: { kind: "entity", entityType: "note", id: "n1" },
        activeType: { ...noteType, fieldsPerEntry },
      });
    await open();
    await harness.render();
    await open();
    expect(transport.schemaFetches).toEqual(["type"]);
    expect(transport.entityFetches).toEqual(["n1", "n1"]);
    shell.dataset["studioPrincipalId"] = "second";
    await open();
    await harness.render({ createMode: true });
    await open(true);
    await open(true);
    expect(transport.schemaFetches).toEqual([
      "type",
      "type",
      "type",
      "n1",
      "n1",
    ]);
  });

  it("reads an entry alongside its schema but waits for both to open", async () => {
    const schema = deferred();
    const transport = createTransport(schema);
    const harness = createHarness(transport, "/studio/entities/note/n1");
    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n1" },
    });
    const started = [...transport.entityFetches];
    const early = openedIds(harness.dispatches);
    schema.resolve();
    await settle();
    expect(started).toEqual(["n1"]);
    expect(early).toEqual([]);
    expect(openedIds(harness.dispatches)).toEqual(["n1"]);
  });

  it("drops a superseded open when a later route wins the race", async () => {
    const transport = createTransport();
    const slow = transport.hold("n1");
    const harness = createHarness(transport, "/studio/entities/note/n1");

    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n1" },
    });
    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n2" },
      routePathname: "/studio/entities/note/n2",
      currentStudioPathname: "/studio/entities/note/n2",
    });
    slow.resolve();
    await settle();

    expect(transport.entityFetches).toEqual(["n1", "n2"]);
    expect(openedIds(harness.dispatches)).toEqual(["n2"]);
  });

  it("navigates to the entity route and records the pending open when the route differs", async () => {
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note");
    await harness.render();

    await act(async () => harness.opener().openEntity("n3", { kind: "saved" }));

    expect(harness.history.location.pathname).toBe("/studio/entities/note/n3");
    expect(harness.opener().pendingOpenState.current).toEqual({
      pathname: "/studio/entities/note/n3",
      save: { kind: "saved" },
    });
    expect(transport.entityFetches).toEqual([]);
  });

  it("opens an entry by its own type, returning to the collection it was listed in", async () => {
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note");
    await harness.render();

    await act(async () =>
      harness.opener().openEntity("n1:s1", { kind: "idle" }, "memo"),
    );

    expect(harness.history.location.pathname).toBe(
      "/studio/entities/memo/n1%3As1",
    );
    expect(harness.history.location.state).toMatchObject({
      studioCollectionPath: "/studio/entities/note",
    });
  });

  it("keeps what was typed while the open entry is read again", async () => {
    const harness = createHarness(
      createTransport(),
      "/studio/entities/note/n1",
    );
    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n1" },
    });
    const typed = harness.dispatches.length;
    await act(async () => harness.opener().openEntity("n1"));
    await settle();
    const state = [
      ...harness.dispatches.slice(0, typed),
      { type: "bodyChanged" as const, body: "Typed meanwhile" },
      ...harness.dispatches.slice(typed),
    ].reduce(editorWorkflowReducer, initialEditorWorkflowState);
    expect(harness.dispatches.length).toBeGreaterThan(typed);
    expect(state.body).toBe("Typed meanwhile");
  });

  it("says when what a save stored could not be read back, and when it could", async () => {
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note/n1");
    const routeTarget = {
      kind: "entity",
      entityType: "note",
      id: "unreachable",
    } as const;
    await harness.render({ routeTarget });
    const document = harness.opener().currentOpenRequest();
    await act(async () =>
      harness.opener().openEntity("unreachable", { kind: "saved" }),
    );
    await settle();
    expect(harness.dispatches.at(-1)).toMatchObject({ type: "readBackFailed" });
    // Read again, it is still the same document: a save of it is still its own.
    expect(harness.opener().currentOpenRequest()).toBe(document);
  });

  it("holds a new entry whose first read back failed, rather than leaving it saving", async () => {
    const harness = createHarness(createTransport(), "/studio/entities/note");
    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "unreachable" },
    });
    // As the navigation a creation ends in leaves it for the route to open.
    harness.opener().pendingOpenState.current = {
      pathname: "/studio/entities/note/unreachable",
      save: { kind: "saved" },
    };
    await act(async () => harness.opener().retryOpen());
    await settle();
    expect(harness.dispatches.at(-1)).toMatchObject({ type: "readBackFailed" });
  });

  it("says that an entry it left cannot be opened again", async () => {
    const harness = createHarness(createTransport(), "/studio/entities/note");
    const entry = {
      routeTarget: { kind: "entity", entityType: "note", id: "unreachable" },
    } as const;
    harness.history.push("/studio/entities/note");
    await harness.render();
    // As a creation ends: its entry's route opens, and cannot be read back.
    harness.opener().pendingOpenState.current = {
      pathname: "/studio/entities/note/unreachable",
      save: { kind: "saved" },
    };
    await harness.render(entry);
    expect(harness.dispatches.at(-1)).toMatchObject({ type: "readBackFailed" });

    await harness.render();
    await harness.render(entry);
    expect(harness.opener().loadError).toContain("Unavailable");
  });

  it("re-runs the open on retry and ignores results after supersession", async () => {
    const transport = createTransport();
    const harness = createHarness(transport, "/studio/entities/note/n1");
    await harness.render({
      routeTarget: { kind: "entity", entityType: "note", id: "n1" },
    });
    expect(transport.entityFetches).toEqual(["n1"]);

    const slow = transport.hold("n1");
    await act(async () => harness.opener().retryOpen());
    await act(async () => harness.opener().supersedeOpen());
    slow.resolve();
    await settle();

    expect(transport.entityFetches).toEqual(["n1", "n1"]);
    expect(openedIds(harness.dispatches)).toEqual(["n1"]);
    expect(harness.opener().currentOpenRequest()).toBeGreaterThan(1);
  });
});
