/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider, useMutation } from "@tanstack/react-query";
import {
  createMemoryHistory,
  type RouterHistory,
} from "@tanstack/react-router";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  ApiError,
  StudioApi,
  type EntityDetail,
  type StudioTypeCapabilities,
  type TypeSchema,
} from "./api";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import {
  editorWorkflowReducer,
  initialEditorWorkflowState,
  type EditorWorkflowAction,
  type EditorWorkflowState,
  type SaveOutcome,
} from "./editor-workflow";
import type {
  DeleteEntityInput,
  SaveEntityInput,
  SaveEntityResult,
} from "./mutations";
import { SaveStateNotice } from "./editor-status";
import { createStudioQueryClient } from "./query-client";
import { studioKeys } from "./queries";
import type { FieldAssistState } from "./entity-fields";
import {
  useEditorActions,
  type EditorActions,
  type EditorActionsInput,
} from "./use-editor-actions";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { watchRequests } from "../../test/fixtures/settled";

const capabilities: StudioTypeCapabilities = {
  canRead: true,
  canCreate: true,
  canUpdate: true,
  canDelete: true,
  canExtract: false,
  canPublish: false,
  canAssist: true,
};

const noteSchema: TypeSchema = {
  entityType: "note",
  format: "frontmatter",
  isSingleton: false,
  hasBody: true,
  fields: [],
};

const openNote: EntityDetail = {
  id: "n1",
  entityType: "note",
  frontmatter: { title: "One" },
  updated: "2026-09-18T00:00:00.000Z",
  created: "2026-09-18T00:00:00.000Z",
  body: "# One",
  contentHash: "hash-1",
};

function editing(entity: EntityDetail): EditorWorkflowState {
  return {
    ...initialEditorWorkflowState,
    mode: { kind: "edit", entity },
    draft: { ...entity.frontmatter },
    body: entity.body,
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

const { watch, settle } = watchRequests();

interface Harness {
  history: RouterHistory;
  dispatches: EditorWorkflowAction[];
  saves: SaveEntityInput[];
  deletes: DeleteEntityInput[];
  opened: Array<[string, unknown]>;
  assistStates: FieldAssistState[];
  assistRequests: number;
  /** Bump to make every save started before the bump look superseded. */
  requestId: { current: number };
  saveGate: Deferred;
  saveError: Error | null;
  deleteError: Error | null;
  /** What a save answers beyond the entry's own write. */
  saveResult: Partial<SaveEntityResult>;
  actions: () => EditorActions;
}

async function renderActions(
  overrides: Partial<EditorActionsInput> = {},
): Promise<Harness> {
  const history = createMemoryHistory({
    initialEntries: ["/studio/entities/note/n1"],
  });
  const harness: Harness = {
    history,
    dispatches: [],
    saves: [],
    deletes: [],
    opened: [],
    assistStates: [],
    assistRequests: 0,
    requestId: { current: 1 },
    saveGate: deferred(),
    saveError: null,
    deleteError: null,
    saveResult: {},
    actions: (): EditorActions => {
      throw new Error("hook did not render");
    },
  };
  harness.saveGate.resolve();
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname.endsWith("/assist")) {
        harness.assistRequests += 1;
        return Response.json({
          variant: "summarize",
          targetField: "summary",
          suggestion: "A short summary.",
        });
      }
      return Response.json({}, { status: 404 });
    }),
  });
  const client = createStudioQueryClient();
  let latest: EditorActions | undefined;
  function Probe(): ReactElement | null {
    const saveEntityMutation = useMutation({
      mutationFn: async (
        saveInput: SaveEntityInput,
      ): Promise<SaveEntityResult> => {
        harness.saves.push(saveInput);
        await harness.saveGate.promise;
        if (harness.saveError) throw harness.saveError;
        return {
          entityId: saveInput.kind === "update" ? saveInput.id : "created",
          jobId: "job-1",
          ...harness.saveResult,
        };
      },
    });
    const deleteEntityMutation = useMutation({
      mutationFn: async (
        deleteInput: DeleteEntityInput,
      ): Promise<{ deleted: boolean }> => {
        harness.deletes.push(deleteInput);
        if (harness.deleteError) throw harness.deleteError;
        return { deleted: true };
      },
    });
    latest = useEditorActions({
      api,
      queryClient: client,
      history,
      studioBasePath: "/studio",
      entityType: "note",
      collectionType: "note",
      entityCollectionQuery: studioCollectionQuerySchema.parse({}),
      groupReturnPath: undefined,
      activeCapabilities: capabilities,
      schema: noteSchema,
      editor: editing(openNote),
      dispatchEditor: (action): void => {
        harness.dispatches.push(action);
      },
      createPath: null,
      syncStatus: null,
      deleting: false,
      saveEntityMutation,
      deleteEntityMutation,
      openEntity: (id, nextState): void => {
        harness.opened.push([id, nextState]);
      },
      currentOpenRequest: (): number => harness.requestId.current,
      setMobilePane: () => undefined,
      setFieldAssistState: (update): void => {
        harness.assistStates.push(
          typeof update === "function"
            ? update(harness.assistStates.at(-1) ?? { kind: "idle" })
            : update,
        );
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
  harness.actions = (): EditorActions => {
    if (!latest) throw new Error("hook did not render");
    return latest;
  };
  return harness;
}

describe("useEditorActions", () => {
  for (const [fields, pane] of [
    [["title"], "write"],
    [["body"], "write"],
    [["label"], "details"],
    [["label", "title"], "write"],
  ] as const) {
    it(`reveals ${pane} for a rejected ${fields.join(" and ")}`, async () => {
      const panes: string[] = [];
      const harness = await renderActions({
        schema: {
          ...noteSchema,
          fields: [
            { name: "title", label: "Title", widget: "string" },
            { name: "label", label: "Label", widget: "string" },
          ],
        },
        setMobilePane: (next) =>
          panes.push(typeof next === "function" ? next("write") : next),
      });
      harness.saveError = new ApiError(
        400,
        "Invalid",
        fields.map((field) => ({ path: [field], message: "Try again" })),
      );
      await act(async () => harness.actions().save());
      await settle();
      expect(panes).toEqual([pane]);
    });
  }
  it("invalidates cached workspace lists on a save, even inside the freshness window", async () => {
    const queryClient = createStudioQueryClient();
    const key = studioKeys.workspace("content-pipeline:publishing", {});
    queryClient.setQueryData(key, { drafts: [] });
    const harness = await renderActions({ queryClient });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
    await act(async () => harness.actions().save());
    await settle();
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it.each([
    { pendingChanges: true, invalid: false },
    { pendingChanges: false, invalid: true },
  ])(
    "refuses a direct save while a compound field blocks serialization (%j)",
    async (state) => {
      const harness = await renderActions({
        editor: { ...editing(openNote), compoundFields: { groupings: state } },
      });
      await act(async () => harness.actions().save());
      await settle();
      expect(harness.saves).toEqual([]);
      expect(harness.dispatches).toEqual([]);
    },
  );
  it("does not save definitions when their schema context is unavailable", async () => {
    const entityType = "grouping-definitions";
    const entity = {
      ...openNote,
      id: entityType,
      entityType,
      frontmatter: { groupings: {} },
      body: "",
    };
    const harness = await renderActions({
      entityType,
      editor: editing(entity),
      schema: { ...noteSchema, entityType, isSingleton: true, hasBody: false },
    });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.saves).toEqual([]);
    expect(harness.dispatches).toEqual([]);
  });

  it("does not directly save unchanged existing definitions", async () => {
    const entityType = "grouping-definitions";
    const harness = await renderActions({
      entityType,
      editor: editing({ ...openNote, entityType, id: entityType }),
      schema: {
        ...noteSchema,
        entityType,
        isSingleton: true,
        groupingDefinitions: {
          contributorTypes: [],
          systemTypes: [],
          issues: [],
        },
      },
    });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.saves).toEqual([]);
    expect(harness.dispatches).toEqual([]);
  });

  it("returns to the exact grouping after deleting a member", async () => {
    const groupReturnPath =
      "/studio/groups/clients?value=%20Acme%20&type=note&q=brief&offset=50";
    const harness = await renderActions({ groupReturnPath });
    await act(async () => harness.actions().remove());
    await settle();
    expect(harness.deletes).toEqual([
      { entityType: "note", id: "n1", baseContentHash: "hash-1" },
    ]);
    expect(harness.history.location.href).toBe(groupReturnPath);
  });
  it("keeps the draft on an audience change and submits the review only on confirmation", async () => {
    const harness = await renderActions({
      editor: {
        ...editing({ ...openNote, audience: "previous" }),
        body: "Unsent draft",
      },
    });
    harness.saveError = new ApiError(412, "Review access", [], {
      code: "sharing-audience",
      acknowledgement: "reviewed",
    });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.opened).toEqual([]);
    expect(harness.saves[0]).toMatchObject({
      audience: "previous",
      body: "Unsent draft",
    });
    expect(harness.dispatches.at(-1)).toMatchObject({
      type: "saveFailed",
      save: { kind: "error", acknowledgement: "reviewed" },
    });
    harness.saveError = null;
    await act(async () => harness.actions().save("reviewed"));
    await settle();
    expect(harness.saves[1]).toMatchObject({
      audience: "reviewed",
      body: "Unsent draft",
    });
    expect(harness.opened).toHaveLength(1);
  });

  it("saves an open entity as an update against its content hash and reopens it", async () => {
    const harness = await renderActions();

    await act(async () => harness.actions().save());
    await settle();

    expect(harness.saves).toEqual([
      {
        kind: "update",
        entityType: "note",
        id: "n1",
        // Nothing in this schema is conditionally hidden, so the whole draft is sent.
        frontmatter: { title: "One" },
        baseContentHash: "hash-1",
        body: "# One",
      },
    ]);
    expect(harness.dispatches.map((action) => action.type)).toContain(
      "saveStarted",
    );
    expect(harness.opened).toEqual([["n1", { kind: "saved", noop: false }]]);
  });

  it.each([false, true])(
    "guards direct singleton creation saves (dirty: %s)",
    async (dirty) => {
      const harness = await renderActions({
        schema: { ...noteSchema, isSingleton: true },
        editor: {
          ...initialEditorWorkflowState,
          mode: { kind: "create", initial: { draft: "{}", body: "" } },
          body: dirty ? "Changed" : "",
        },
      });
      await act(async () => harness.actions().save());
      await settle();
      expect(harness.saves).toHaveLength(dirty ? 1 : 0);
    },
  );

  it("allows existing singleton no-op saves", async () => {
    const harness = await renderActions({
      schema: { ...noteSchema, isSingleton: true },
    });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.saves).toHaveLength(1);
  });

  it("saves a named creation with its id path", async () => {
    const harness = await renderActions({
      editor: {
        ...initialEditorWorkflowState,
        mode: { kind: "create", segment: "hello" },
        body: "# Hello",
      },
      createPath: ["hello"],
    });

    await act(async () => harness.actions().save());
    await settle();

    expect(harness.saves).toEqual([
      {
        kind: "create",
        entityType: "note",
        idPath: ["hello"],
        frontmatter: {},
        body: "# Hello",
      },
    ]);
  });

  it("reads a stored save back instead of writing it again", async () => {
    const outcome = { kind: "saved" as const, noop: false };
    const harness = await renderActions({
      editor: {
        ...editing(openNote),
        body: "# One, and more",
        save: {
          kind: "unread",
          entityId: "n1",
          message: "Studio is offline.",
          outcome,
        },
      },
    });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.saves).toEqual([]);
    expect(harness.opened).toEqual([["n1", outcome]]);
  });

  it("ignores a save result once the open request has moved on", async () => {
    const harness = await renderActions();
    harness.saveGate = deferred();

    await act(async () => harness.actions().save());
    harness.requestId.current += 1;
    harness.saveGate.resolve();
    await settle();

    expect(harness.saves).toHaveLength(1);
    expect(harness.opened).toEqual([]);
  });

  it("reports a 409 on an open entity as a conflict", async () => {
    const harness = await renderActions();
    harness.saveError = new ApiError(409, "Someone else saved first");

    await act(async () => harness.actions().save());
    await settle();

    const failed = harness.dispatches.find(
      (action) => action.type === "saveFailed",
    );
    expect(failed).toMatchObject({
      type: "saveFailed",
      save: { kind: "conflict", message: "Someone else saved first" },
    });
    expect(harness.opened).toEqual([]);
  });

  it("refuses to delete without the capability and otherwise returns to the collection", async () => {
    const blocked = await renderActions({
      activeCapabilities: { ...capabilities, canDelete: false },
    });
    await act(async () => blocked.actions().remove());
    await settle();
    expect(blocked.deletes).toEqual([]);

    await act(async () => root.unmount());
    root = createRoot(document.body);
    const allowed = await renderActions();
    await act(async () => allowed.actions().remove());
    await settle();

    expect(allowed.deletes).toEqual([
      { entityType: "note", id: "n1", baseContentHash: "hash-1" },
    ]);
    expect(allowed.dispatches.map((action) => action.type)).toContain(
      "deleteSucceeded",
    );
    expect(allowed.history.location.pathname).toBe("/studio/entities/note");
  });

  it("shows a delete refused over a newer version as a stale save is shown", async () => {
    const harness = await renderActions();
    harness.deleteError = new ApiError(
      409,
      "This entry changed since you opened it. Nothing was deleted. Review the latest version before deleting it.",
    );
    await act(async () => harness.actions().remove());
    await settle();

    // The version shown is the one the delete names.
    expect(harness.deletes).toEqual([
      { entityType: "note", id: "n1", baseContentHash: "hash-1" },
    ]);
    // The entry stays open, its delete dialog closed, in the conflict state.
    const state = harness.dispatches.reduce(editorWorkflowReducer, {
      ...editing(openNote),
      deleteOpen: true,
    });
    expect(state.mode).toEqual({ kind: "edit", entity: openNote });
    expect(state.deleteOpen).toBe(false);
    expect(state.save).toEqual({
      kind: "conflict",
      message:
        "This entry changed since you opened it. Nothing was deleted. Review the latest version before deleting it.",
    });
    expect(harness.history.location.pathname).toBe("/studio/entities/note/n1");

    await act(async () =>
      root.render(
        createElement(SaveStateNotice, {
          state: state.save,
          conflictActions: createElement("button", {}, "Use latest version"),
        }),
      ),
    );
    const notice = document.querySelector("[data-studio-conflict]");
    expect(notice?.textContent).toContain("This entry changed elsewhere");
    expect(notice?.textContent).toContain("Nothing was deleted.");
    expect(notice?.textContent).toContain("Use latest version");
  });

  it("returns a deleted contained entry to its container's collection", async () => {
    const harness = await renderActions({
      entityType: "memo",
      collectionType: "note",
    });
    await act(async () => harness.actions().remove());
    await settle();

    expect(harness.deletes).toEqual([
      { entityType: "memo", id: "n1", baseContentHash: "hash-1" },
    ]);
    expect(harness.history.location.pathname).toBe("/studio/entities/note");
  });

  it("requests a field suggestion and applies it back into the draft", async () => {
    const harness = await renderActions();

    await act(async () =>
      harness.actions().runFieldAssist("summarize", "summary"),
    );
    await settle();

    expect(harness.assistRequests).toBe(1);
    expect(harness.assistStates.map((state) => state.kind)).toEqual([
      "loading",
      "suggested",
    ]);

    await act(async () =>
      harness.actions().applyFieldAssist("summary", "A short summary."),
    );

    expect(harness.dispatches.at(-1)).toEqual({
      type: "fieldAssistApplied",
      field: "summary",
      suggestion: "A short summary.",
    });
    expect(harness.assistStates.at(-1)).toEqual({ kind: "idle" });
  });
});

describe("saving an entry's language versions", () => {
  const translated: EntityDetail = {
    ...openNote,
    versions: [
      { language: "zh-TW", texts: { title: "一" }, contentHash: "zh-1" },
    ],
  };
  const edited: EditorWorkflowState = {
    ...editing(translated),
    versions: { "zh-TW": { title: "壹" }, fr: { title: "Un" }, de: {} },
  };

  it("sends the versions that changed with the entry's save", async () => {
    const harness = await renderActions({ editor: edited });
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.saves[0]).toMatchObject({
      kind: "update",
      entryUnchanged: true,
      versions: [
        {
          language: "zh-TW",
          texts: { title: "壹" },
          baseContentHash: "zh-1",
        },
        // Opened without one: written meanwhile, it is not saved over.
        { language: "fr", texts: { title: "Un" }, baseContentHash: null },
      ],
    });
    expect(harness.opened).toEqual([["n1", { kind: "saved", noop: false }]]);
  });

  it("reads the entry back when a version is refused, naming its language", async () => {
    const harness = await renderActions({ editor: edited });
    harness.saveResult = {
      skipped: true,
      versionErrors: [{ language: "fr", message: "title: Too long" }],
    };
    await act(async () => harness.actions().save());
    await settle();
    const outcome: SaveOutcome = {
      kind: "error",
      message: "Some translations were not saved.",
      versions: [{ language: "fr", message: "title: Too long" }],
    };
    expect(harness.dispatches.at(-1)).toEqual({
      type: "saveLanded",
      entityId: "n1",
      outcome,
    });
    // The entry itself was written: the next save must name that version.
    expect(harness.opened).toEqual([["n1", outcome]]);
  });

  it("counts a save that wrote only a version as a save that changed something", async () => {
    const harness = await renderActions({ editor: edited });
    harness.saveResult = { skipped: true, versionsWritten: 2 };
    await act(async () => harness.actions().save());
    await settle();
    expect(harness.opened).toEqual([["n1", { kind: "saved", noop: false }]]);
  });
});
