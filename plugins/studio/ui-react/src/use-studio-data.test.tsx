/** @jsxImportSource react */
import {
  installDomGlobals,
  waitUntil,
  type RestoreGlobals,
} from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi, type EntityTypeInfo } from "./api";
import { initialEditorWorkflowState } from "./editor-workflow";
import { createStudioQueryClient } from "./query-client";
import {
  useStudioData,
  type StudioData,
  type StudioDataInput,
} from "./use-studio-data";
import { studioTypeHierarchy } from "../../src/config";

const noteType: EntityTypeInfo = {
  entityType: "note",
  classification: "content",
  label: "Notes",
  singularLabel: "Note",
  isSingleton: false,
  hasBody: true,
  count: 1,
  hierarchy: studioTypeHierarchy("note"),
  capabilities: {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: false,
    canAssist: true,
    canPublish: false,
    canExtract: false,
  },
};

function createApi(requests: string[]): StudioApi {
  return new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      requests.push(`${url.pathname}${url.search}`);
      if (url.pathname.endsWith("/types"))
        return Response.json({
          types: [
            noteType,
            {
              ...noteType,
              entityType: "memo",
              label: "Memos",
              containedIn: "note",
            },
            {
              ...noteType,
              entityType: "site-content",
              label: "Site content",
              hierarchy: studioTypeHierarchy("site-content"),
              fieldsPerEntry: true,
            },
          ],
          workspaces: [],
        });
      if (url.pathname.endsWith("/schema"))
        return Response.json({
          entityType: "note",
          format: "frontmatter",
          isSingleton: false,
          hasBody: true,
          fields: [],
        });
      if (url.pathname.endsWith("/hierarchy"))
        return Response.json({ entities: [], total: 0 });
      if (url.pathname.endsWith("/sync-status"))
        return Response.json({ directorySync: null, git: null });
      if (url.pathname.endsWith("/destination"))
        return Response.json({
          idPath: ["hello"],
          entityId: "hello",
          entityLeaf: { start: 0, end: 5 },
          filePath: null,
          fileLeaf: null,
        });
      return Response.json({}, { status: 404 });
    },
  });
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

async function renderData(
  input: StudioDataInput,
): Promise<{ current: () => StudioData }> {
  let latest: StudioData | undefined;
  function Probe(): ReactElement | null {
    latest = useStudioData(input);
    return null;
  }
  const client = createStudioQueryClient();
  await act(async () => {
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Probe)),
    );
  });
  // A settled query can enable a dependent one only after React flushes, so
  // idle must hold across two flushes before the data is final.
  const idleAfterFlush = async (): Promise<boolean> => {
    await act(async () => {
      await Bun.sleep(5);
    });
    return client.isFetching() === 0;
  };
  await waitUntil(
    async () => (await idleAfterFlush()) && (await idleAfterFlush()),
    "the Studio queries to settle",
  );
  return {
    current: (): StudioData => {
      if (!latest) throw new Error("hook did not render");
      return latest;
    },
  };
}

function baseInput(requests: string[]): StudioDataInput {
  return {
    api: createApi(requests),
    entityType: null,
    activeWorkspaceId: null,
    routeSearch: "",
    workspaceQueries: {},
    editor: initialEditorWorkflowState,
  };
}

describe("useStudioData", () => {
  it("loads navigation and nothing else without an entity type", async () => {
    const requests: string[] = [];
    const data = await renderData(baseInput(requests));

    expect(data.current().types?.map((type) => type.entityType)).toEqual([
      "note",
      "memo",
      "site-content",
    ]);
    expect(requests.some((path) => path.endsWith("/types"))).toBe(true);
    expect(requests.some((path) => path.includes("/schema"))).toBe(false);
    expect(requests.some((path) => path.includes("/hierarchy"))).toBe(false);
    expect(requests.some((path) => path.includes("/sync-status"))).toBe(false);
    expect(data.current().schema).toBeNull();
    expect(data.current().entities).toBeNull();
  });

  it("loads the schema, listing and sync status for an entity type", async () => {
    const requests: string[] = [];
    const data = await renderData({
      ...baseInput(requests),
      entityType: "note",
    });

    expect(requests.some((path) => path.includes("/schema?type=note"))).toBe(
      true,
    );
    expect(requests.some((path) => path.includes("/hierarchy?"))).toBe(true);
    expect(requests.some((path) => path.includes("/sync-status"))).toBe(true);
    expect(data.current().schema?.entityType).toBe("note");
    expect(data.current().entities).toEqual([]);
    expect(data.current().activeType?.label).toBe("Notes");
    expect(data.current().activeCapabilities?.canAssist).toBe(true);
  });

  it("asks for an open entry's own fields when its type has them per entry", async () => {
    const entity = {
      id: "zh-tw:contact:intro",
      entityType: "site-content",
      frontmatter: {},
      body: "",
      contentHash: "hash",
      created: "2026-12-01T00:00:00.000Z",
      updated: "2026-12-01T00:00:00.000Z",
    };
    const edit = async (entityType: string): Promise<string[]> => {
      const requests: string[] = [];
      await renderData({
        ...baseInput(requests),
        entityType,
        editor: {
          ...initialEditorWorkflowState,
          mode: { kind: "edit", entity: { ...entity, entityType } },
        },
      });
      return requests.filter((path) => path.includes("/schema?"));
    };

    expect(await edit("site-content")).toEqual([
      "/studio/api/schema?type=site-content&id=zh-tw%3Acontact%3Aintro",
    ]);
    expect(await edit("note")).toEqual(["/studio/api/schema?type=note"]);
  });

  it("lists a contained type's entry within its container's collection", async () => {
    const requests: string[] = [];
    const data = await renderData({
      ...baseInput(requests),
      entityType: "memo",
    });

    expect(data.current().collectionType).toBe("note");
    expect(requests.some((path) => path.includes("/schema?type=memo"))).toBe(
      true,
    );
    expect(
      requests
        .filter((path) => path.includes("/hierarchy?"))
        .every((path) => path.includes("type=note")),
    ).toBe(true);
  });

  it("previews a destination only for a named creation", async () => {
    const unnamed: string[] = [];
    await renderData({
      ...baseInput(unnamed),
      entityType: "note",
      editor: { ...initialEditorWorkflowState, mode: { kind: "create" } },
    });
    await act(async () => root.unmount());
    root = createRoot(document.body);
    const named: string[] = [];
    const data = await renderData({
      ...baseInput(named),
      entityType: "note",
      editor: {
        ...initialEditorWorkflowState,
        mode: { kind: "create", segment: "hello" },
      },
    });

    expect(unnamed.some((path) => path.includes("/destination"))).toBe(false);
    expect(named.some((path) => path.includes("/destination"))).toBe(true);
    expect(data.current().createPath).toEqual(["hello"]);
    expect(data.current().destinationQuery.data?.entityId).toBe("hello");
  });

  it("takes the workspace request from the stored query when it matches the location", async () => {
    const requests: string[] = [];
    const data = await renderData({
      ...baseInput(requests),
      activeWorkspaceId: "inbox",
      routeSearch: "?tab=all",
      workspaceQueries: {
        inbox: { query: { tab: "all" }, urlSearch: "?tab=all" },
      },
    });

    expect(data.current().workspaceRequestQuery).toEqual({ tab: "all" });
    expect(data.current().activeDeclarativeWorkspace).toBe(false);
    expect(requests.some((path) => path.includes("/workspace"))).toBe(false);
  });
});
